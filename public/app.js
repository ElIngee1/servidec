let currentUser = JSON.parse(localStorage.getItem('servidec_user') || 'null');
let token = localStorage.getItem('servidec_token') || null;
let selectedService = null;
let userCoords = JSON.parse(localStorage.getItem('servidec_coords') || 'null');

// Registrar Service Worker para PWA
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(console.error);
}

// Inicializar aplicación
document.addEventListener('DOMContentLoaded', () => {
  updateUIByRole();
  loadCategories();
  loadServices();

  // Detectar retorno desde Mercado Pago (OAuth o Checkout Pro)
  const params = new URLSearchParams(window.location.search);
  const mpStatus = params.get('mp_status');
  const payStatus = params.get('payment_status');

  if (mpStatus === 'connected') {
    alert('¡Cuenta de Mercado Pago vinculada con éxito! Ya podés recibir pagos automáticos (90% neto).');
    window.history.replaceState({}, document.title, '/');
    showView('perfil');
  } else if (mpStatus === 'error') {
    alert('No se pudo vincular la cuenta de Mercado Pago. Intentá nuevamente.');
    window.history.replaceState({}, document.title, '/');
    showView('perfil');
  }

  if (payStatus === 'success') {
    alert('¡Pago aprobado en Mercado Pago! El trabajo fue registrado y los fondos se dividieron automáticamente.');
    window.history.replaceState({}, document.title, '/');
    showView('solicitudes');
  } else if (payStatus === 'failure') {
    alert('El pago fue rechazado o cancelado en Mercado Pago.');
    window.history.replaceState({}, document.title, '/');
    showView('trabajos');
  } else if (payStatus === 'pending') {
    alert('Tu pago quedó pendiente de acreditación en Mercado Pago.');
    window.history.replaceState({}, document.title, '/');
    showView('solicitudes');
  }
});

// Cambiar entre vistas
function showView(viewName) {
  document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  if (viewName === 'trabajos') loadServices();
  if (viewName === 'solicitudes') loadMyRequests();
  if (viewName === 'perfil') renderProfile();

  if (viewName === 'mercadopago' && !selectedService) {
    const titleEl = document.getElementById('mpServiceTitle');
    const priceEl = document.getElementById('mpServicePrice');
    if (titleEl) titleEl.value = 'Ningún servicio seleccionado (elegí uno en Trabajos)';
    if (priceEl) priceEl.textContent = '$0 ARS';
    const infoBox = document.getElementById('servidecSplitInfoBox');
    if (infoBox) infoBox.innerHTML = '';
  }
}

// Actualizar visibilidad de botones según sesión y rol
function updateUIByRole() {
  const isAuth = Boolean(token && currentUser);
  const isProvider = isAuth && (currentUser.role === 'PROVIDER' || currentUser.role === 'ADMIN');

  document.querySelectorAll('.guest-only').forEach(el => el.classList.toggle('d-none', isAuth));
  document.querySelectorAll('.auth-only').forEach(el => el.classList.toggle('d-none', !isAuth));
  document.querySelectorAll('.provider-only').forEach(el => el.classList.toggle('d-none', !isProvider));
}

// Cargar categorías desde /api/solicitudes/categorias
async function loadCategories() {
  try {
    const res = await fetch('/api/solicitudes/categorias');
    const data = await res.json();
    if (!data.ok) return;

    const filterSelect = document.getElementById('categoryFilter');
    const createSelect = document.getElementById('srvCategory');

    data.categories.forEach(cat => {
      filterSelect.innerHTML += `<option value="${cat.idcategory}">${cat.name}</option>`;
      createSelect.innerHTML += `<option value="${cat.idcategory}">${cat.name}</option>`;
    });
  } catch (err) {
    console.error('Error cargando categorías:', err);
  }
}

// Cargar servicios desde /api/servicios
async function loadServices() {
  const search = document.getElementById('searchInput').value;
  const category = document.getElementById('categoryFilter').value;
  const params = new URLSearchParams();
  if (search) params.append('search', search);
  if (category) params.append('category', category);

  try {
    const res = await fetch(`/api/servicios?${params.toString()}`);
    const data = await res.json();
    const grid = document.getElementById('servicesGrid');

    if (!data.ok || data.servicios.length === 0) {
      grid.innerHTML = `<div class="col-12 text-center py-5 text-muted">No hay servicios publicados aún. ¡Registrate como Prestador y publicá el primero!</div>`;
      return;
    }

    grid.innerHTML = data.servicios.map(srv => {
      const dist = (Math.random() * 4 + 0.8).toFixed(1);
      const provName = srv.users ? `${srv.users.name} ${srv.users.lastname}` : 'Profesional Verificado';
      const provPhone = srv.users?.phone || '';
      const safeSrv = JSON.stringify(srv).replace(/'/g, "&#39;");
      return `
        <div class="col-md-4">
          <div class="card-service p-4 h-100 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge-rubro">${provName}</span>
                <span class="small text-muted"><i class="bi bi-geo-alt-fill text-primary"></i> a ${dist} km</span>
              </div>
              <h5 class="fw-bold mb-2">${srv.title}</h5>
              <p class="text-muted small mb-3">${srv.description}</p>
            </div>
            <div>
              <div class="fw-bold text-success fs-5 mb-3">$${Number(srv.price).toLocaleString('es-AR')} ARS</div>
              <button class="btn btn-mp w-100 mb-2" onclick='goToCheckout(${safeSrv})'>
                <i class="bi bi-shield-check"></i> Contratar con Mercado Pago
              </button>
              ${provPhone ? `<a href="https://wa.me/549${provPhone.replace(/\D/g, '')}" target="_blank" class="btn btn-outline-secondary w-100 rounded-3">Contactar por WhatsApp</a>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    console.error('Error cargando servicios:', err);
  }
}

// Ir al resumen de Checkout Pro
function goToCheckout(srv) {
  if (!token) {
    alert('Iniciá sesión para contratar un servicio.');
    showView('acceso');
    return;
  }
  if (currentUser && Number(srv.provider_id) === Number(currentUser.idusers)) {
    alert('No podés contratar tu propio servicio. Iniciá sesión con una cuenta Cliente.');
    return;
  }

  selectedService = srv;
  const monto = Number(srv.price);
  const netoPrestador = Math.round(monto * 0.90);
  const comisionApp = monto - netoPrestador;

  document.getElementById('mpServiceTitle').value = `${srv.title} — ${srv.users?.name || 'Prestador'}`;
  document.getElementById('mpServicePrice').textContent = `$${monto.toLocaleString('es-AR')} ARS`;

  const mpView = document.getElementById('view-mercadopago');
  let infoBox = document.getElementById('servidecSplitInfoBox');
  if (!infoBox && mpView) {
    infoBox = document.createElement('div');
    infoBox.id = 'servidecSplitInfoBox';
    const priceEl = document.getElementById('mpServicePrice');
    if (priceEl && priceEl.parentElement) {
      priceEl.parentElement.insertAdjacentElement('afterend', infoBox);
    }
  }

  if (infoBox) {
    infoBox.innerHTML = `
      <div class="alert alert-info py-2 px-3 small my-3 mb-3">
        <i class="bi bi-shield-check"></i> <strong>Checkout Pro Marketplace (Split Automático 90% / 10%):</strong> Al confirmar, serás redirigido a la pasarela oficial de Mercado Pago. El <strong>90% ($${netoPrestador.toLocaleString('es-AR')})</strong> se liquida directamente al prestador y el <strong>10% ($${comisionApp.toLocaleString('es-AR')})</strong> corresponde a la comisión de Servidec.
      </div>
    `;
  }

  showView('mercadopago');
}

// Crear preferencia en Mercado Pago y redirigir a Checkout Pro (o registrar si es Efectivo)
async function confirmHireAndPay() {
  if (!selectedService) {
    alert('Primero elegí un servicio desde la pestaña Trabajos.');
    showView('trabajos');
    return;
  }

  const method = document.querySelector('input[name="payMethod"]:checked')?.value || 'MERCADOPAGO';
  const address = document.getElementById('mpAddress').value.trim();

  if (!address) {
    alert('Ingresá la dirección de visita antes de continuar.');
    document.getElementById('mpAddress').focus();
    return;
  }

  // Si elige pagar en efectivo en domicilio, se crea la solicitud directa
  if (method === 'CASH') {
    try {
      const res = await fetch('/api/solicitudes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          service_id: selectedService.idservices,
          address,
          payment_method: 'CASH',
          details: 'Pago en efectivo al finalizar el trabajo'
        })
      });
      const data = await res.json();
      if (data.ok) {
        alert('¡Solicitud enviada! Abonarás en efectivo directamente al prestador al finalizar.');
        selectedService = null;
        showView('solicitudes');
      } else {
        alert(data.mensaje || 'Error al crear la solicitud');
      }
    } catch (err) {
      alert('Error de conexión con el servidor');
    }
    return;
  }

  // Flujo oficial Mercado Pago Checkout Pro con Split 90/10
  try {
    const res = await fetch('/api/mp/create-preference', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        service_id: selectedService.idservices,
        address
      })
    });

    const data = await res.json();
    if (data.ok && data.init_point) {
      window.location.href = data.init_point;
    } else {
      alert(data.mensaje || 'No se pudo iniciar el pago en Mercado Pago. Verificá que el prestador tenga su cuenta vinculada.');
    }
  } catch (err) {
    console.error('Error iniciando Checkout Pro:', err);
    alert('Error de conexión al generar el pago con Mercado Pago.');
  }
}

// Publicar nuevo servicio (/api/servicios)
async function handleCreateService(e) {
  e.preventDefault();
  const payload = {
    title: document.getElementById('srvTitle').value,
    category_id: Number(document.getElementById('srvCategory').value),
    price: Number(document.getElementById('srvPrice').value),
    description: document.getElementById('srvDesc').value
  };

  try {
    const res = await fetch('/api/servicios', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.ok) {
      alert('¡Servicio publicado exitosamente!');
      e.target.reset();
      showView('trabajos');
    } else {
      alert(data.mensaje || 'No se pudo publicar el servicio');
    }
  } catch (err) {
    alert('Error al conectar con el servidor');
  }
}

// Capturar Geolocalización HTML5 de Alta Precisión + Dirección automática
function captureGPS() {
  const statusEl = document.getElementById('gpsStatus');
  const addressInput = document.getElementById('regAddress');

  if (!navigator.geolocation) {
    statusEl.textContent = 'Tu navegador no soporta geolocalización.';
    return;
  }

  statusEl.innerHTML = '<span class="text-primary">Obteniendo ubicación exacta por GPS...</span>';

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lon = Number(pos.coords.longitude.toFixed(6));
      const accuracy = Math.round(pos.coords.accuracy);

      userCoords = { lat, lon, accuracy };
      localStorage.setItem('servidec_coords', JSON.stringify(userCoords));

      statusEl.innerHTML = `<span class="text-success fw-semibold">✔ GPS Activo: Lat ${lat}, Lon ${lon} (±${accuracy}m)</span>`;

      if (addressInput && !addressInput.value.trim()) {
        try {
          const geoRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`);
          const geoData = await geoRes.json();
          if (geoData && geoData.address) {
            const calle = geoData.address.road || '';
            const altura = geoData.address.house_number || '';
            const ciudad = geoData.address.city || geoData.address.town || geoData.address.suburb || '';
            const dirFormateada = `${calle} ${altura}${ciudad ? ', ' + ciudad : ''}`.trim();
            if (dirFormateada) addressInput.value = dirFormateada;
          }
        } catch (_) {}
      }
    },
    (err) => {
      const msg = err.code === 1
        ? 'Permiso de ubicación denegado. Habilitalo en el navegador o ingresá tu dirección abajo.'
        : 'No se pudo obtener señal GPS precisa. Ingresá tu dirección manualmente abajo.';
      statusEl.innerHTML = `<span class="text-danger">${msg}</span>`;
    },
    {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0
    }
  );
}

// Registro (/api/auth/register) enviando ubicación y coordenadas reales
async function handleRegister(e) {
  e.preventDefault();
  const payload = {
    role: document.getElementById('regRole').value,
    name: document.getElementById('regName').value,
    lastname: document.getElementById('regLastname').value,
    phone: document.getElementById('regPhone').value,
    email: document.getElementById('regEmail').value,
    password: document.getElementById('regPassword').value,
    location: document.getElementById('regAddress')?.value.trim() || null,
    latitude: userCoords?.lat || null,
    longitude: userCoords?.lon || null
  };

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.ok) {
      alert('¡Cuenta creada con éxito! Ahora iniciá sesión.');
      showView('acceso');
    } else {
      alert(data.mensaje || 'Error al registrar');
    }
  } catch (err) {
    alert('Error al conectar con el servidor');
  }
}

// Login (/api/auth/login)
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (data.ok) {
      token = data.token;
      currentUser = data.usuario;
      localStorage.setItem('servidec_token', token);
      localStorage.setItem('servidec_user', JSON.stringify(currentUser));
      updateUIByRole();
      showView('trabajos');
    } else {
      alert(data.mensaje || 'Credenciales inválidas');
    }
  } catch (err) {
    alert('Error al iniciar sesión');
  }
}

// Cargar Mis Solicitudes + Liquidación 90% Prestador / 10% Servidec + Chat Interno
async function loadMyRequests() {
  try {
    const res = await fetch('/api/solicitudes/mis-solicitudes', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    const list = document.getElementById('requestsList');

    if (!data.ok || data.requests.length === 0) {
      list.innerHTML = `<div class="col-12 text-center py-4 text-muted">Todavía no tenés solicitudes registradas.</div>`;
      return;
    }

    const isProviderUser = currentUser && (currentUser.role === 'PROVIDER' || currentUser.role === 'ADMIN');

    let retenidoBruto = 0;
    let acreditadoNeto = 0;
    let comisionTotal = 0;

    data.requests.forEach(r => {
      const monto = Number(r.payments?.amount || r.services?.price || 0);
      const neto90 = Math.round(monto * 0.90);
      const com10 = monto - neto90;

      if (r.status === 'COMPLETED') {
        acreditadoNeto += neto90;
        comisionTotal += com10;
      } else if (r.status === 'PENDING' || r.status === 'ACCEPTED') {
        retenidoBruto += isProviderUser ? neto90 : monto;
      }
    });

    const summaryBanner = `
      <div class="col-12 mb-3">
        <div class="row g-3">
          <div class="col-md-6">
            <div class="card border-0 shadow-sm p-3 rounded-4 bg-warning bg-opacity-10">
              <div class="small text-muted fw-semibold">
                <i class="bi bi-shield-lock-fill text-warning"></i>
                ${isProviderUser ? 'Trabajos en curso (90% neto)' : 'Trabajos activos abonados'}
              </div>
              <div class="fs-4 fw-bold text-dark mt-1">$${retenidoBruto.toLocaleString('es-AR')} ARS</div>
            </div>
          </div>
          <div class="col-md-6">
            <div class="card border-0 shadow-sm p-3 rounded-4 bg-success bg-opacity-10">
              <div class="small text-muted fw-semibold">
                <i class="bi bi-wallet2 text-success"></i>
                ${isProviderUser ? 'Total Cobrado Neto (90%)' : 'Total por Trabajos Completados'}
              </div>
              <div class="fs-4 fw-bold text-success mt-1">$${acreditadoNeto.toLocaleString('es-AR')} ARS</div>
              ${isProviderUser ? `<div class="small text-muted">Comisión plataforma (10%): $${comisionTotal.toLocaleString('es-AR')} ARS</div>` : ''}
            </div>
          </div>
        </div>
      </div>
    `;

    const cardsHtml = data.requests.map(req => {
      const isProvider = Number(req.provider_id) === Number(currentUser.idusers);
      const badgeColor = req.status === 'COMPLETED' ? 'success' : req.status === 'ACCEPTED' ? 'primary' : req.status === 'REJECTED' ? 'danger' : 'warning';
      const statusLabel = req.status === 'COMPLETED' ? 'COMPLETADO' : req.status === 'ACCEPTED' ? 'EN CURSO' : req.status === 'REJECTED' ? 'RECHAZADO' : 'PENDIENTE';
      
      const montoTotal = Number(req.payments?.amount || req.services?.price || 0);
      const netoPrestador = Math.round(montoTotal * 0.90);
      const comisionServidec = montoTotal - netoPrestador;
      const metodo = req.payments?.payment_method || 'MERCADOPAGO';

      const escrowText = req.status === 'COMPLETED'
        ? `<span class="text-success fw-semibold">✔ Liquidado 90% ($${netoPrestador.toLocaleString('es-AR')}) al prestador · 10% Servidec ($${comisionServidec.toLocaleString('es-AR')})</span>`
        : req.status === 'REJECTED'
          ? '<span class="text-danger fw-semibold">✖ Rechazado / Cancelado</span>'
          : `<span class="text-primary fw-semibold">💳 Split MP: 90% prestador ($${netoPrestador.toLocaleString('es-AR')}) | 10% app ($${comisionServidec.toLocaleString('es-AR')})</span>`;

      const otherPerson = isProvider
        ? req.users_requests_client_idTousers
        : req.users_requests_provider_idTousers;
      const otherLabel = isProvider ? 'Cliente' : 'Prestador';
      const safeTitle = (req.services?.title || 'Trabajo').replace(/'/g, '');

      return `
        <div class="col-md-6">
          <div class="card border-0 shadow-sm p-3 rounded-4 h-100 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="fw-bold">${req.services?.title || 'Servicio'}</span>
                <span class="badge bg-${badgeColor}">${statusLabel}</span>
              </div>
              <div class="fw-bold text-dark mb-2">
                Total: $${montoTotal.toLocaleString('es-AR')} ARS 
                <span class="badge bg-light text-dark border ms-1">${metodo}</span>
              </div>
              ${otherPerson ? `<div class="small text-muted mb-1"><strong>${otherLabel}:</strong> ${otherPerson.name} ${otherPerson.lastname || ''} ${otherPerson.phone ? `(${otherPerson.phone})` : ''}</div>` : ''}
              <div class="small text-muted mb-1"><strong>Dirección:</strong> ${req.address}</div>
              <div class="small mb-2"><strong>Liquidación:</strong> ${escrowText}</div>
            </div>
            <div>
              ${isProvider && req.status === 'PENDING' ? `
                <div class="d-flex gap-2 mt-2">
                  <button class="btn btn-sm btn-success" onclick="changeReqStatus(${req.idrequest}, 'ACCEPTED')">Aceptar Trabajo</button>
                  <button class="btn btn-sm btn-outline-danger" onclick="changeReqStatus(${req.idrequest}, 'REJECTED')">Rechazar</button>
                </div>
              ` : ''}
              ${isProvider && req.status === 'ACCEPTED' ? `
                <button class="btn btn-sm btn-primary mt-2 w-100" onclick="changeReqStatus(${req.idrequest}, 'COMPLETED')">Marcar Completado</button>
              ` : ''}
              <button class="btn btn-outline-primary btn-sm mt-2 w-100 fw-semibold" onclick="openChat(${req.idrequest}, '${safeTitle}')">
                <i class="bi bi-chat-dots"></i> Abrir Chat
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    list.innerHTML = summaryBanner + cardsHtml;
  } catch (err) {
    console.error(err);
  }
}

async function changeReqStatus(id, status) {
  await fetch(`/api/solicitudes/${id}/estado`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ status })
  });
  loadMyRequests();
}

// Iniciar vinculación OAuth con Mercado Pago (para Prestadores)
async function connectMercadoPago() {
  try {
    const res = await fetch('/api/mp/connect-url', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.ok && data.url) {
      window.location.href = data.url;
    } else {
      alert(data.mensaje || 'No se pudo generar el enlace de vinculación de Mercado Pago.');
    }
  } catch (err) {
    alert('Error de conexión con el servidor al vincular Mercado Pago.');
  }
}

// Renderizar Perfil (con estado real de vinculación MP)
async function renderProfile() {
  if (!currentUser) return;
  const initials = `${currentUser.name[0] || ''}${currentUser.lastname?.[0] || ''}`.toUpperCase();
  const gpsText = userCoords ? `Lat: ${userCoords.lat}, Lon: ${userCoords.lon}` : 'Zona Sur / Lanús (GPS disponible)';
  const isProvider = currentUser.role === 'PROVIDER' || currentUser.role === 'ADMIN';

  let mpSectionHtml = '';
  if (isProvider) {
    mpSectionHtml = `<p class="mb-3"><strong>Cuenta Mercado Pago:</strong> <span id="mpAccountStatus" class="text-muted">Verificando estado...</span></p>`;
  }

  document.getElementById('profileCard').innerHTML = `
    <div class="d-flex align-items-center gap-3 pb-3 border-bottom mb-3">
      <div class="rounded-circle bg-primary bg-opacity-10 text-primary fw-bold fs-4 d-flex align-items-center justify-content-center" style="width:56px;height:56px;">
        ${initials}
      </div>
      <div>
        <h5 class="fw-bold mb-0">${currentUser.name} ${currentUser.lastname || ''}</h5>
        <div class="text-muted small">${currentUser.email}</div>
      </div>
    </div>
    <p class="mb-2"><strong>Tipo de Usuario:</strong> <span class="badge bg-primary bg-opacity-10 text-primary">${currentUser.role}</span></p>
    <p class="mb-2"><strong>Teléfono:</strong> ${currentUser.phone || 'No especificado'}</p>
    <p class="mb-2"><strong>Ubicación GPS Actual:</strong> ${gpsText}</p>
    ${mpSectionHtml}
    <button class="btn btn-outline-danger w-100 rounded-3" onclick="logout()">Cerrar Sesión</button>
  `;

  if (isProvider) {
    try {
      const res = await fetch('/api/mp/status', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      const statusEl = document.getElementById('mpAccountStatus');
      if (!statusEl) return;

      if (data.ok && data.connected) {
        statusEl.innerHTML = `<span class="text-success fw-semibold"><i class="bi bi-check-circle-fill"></i> Vinculada (ID: ${data.mp_user_id} · Liquidación 90% neto)</span>`;
      } else {
        statusEl.innerHTML = `
          <span class="text-warning-emphasis fw-semibold d-block mb-2"><i class="bi bi-exclamation-triangle-fill"></i> No vinculada (requerida para cobrar)</span>
          <button type="button" class="btn btn-mp btn-sm w-100" onclick="connectMercadoPago()">
            <i class="bi bi-link-45deg"></i> Vincular mi Mercado Pago
          </button>
        `;
      }
    } catch (err) {
      console.error('Error consultando estado MP:', err);
    }
  }
}

function logout() {
  localStorage.removeItem('servidec_token');
  localStorage.removeItem('servidec_user');
  token = null;
  currentUser = null;
  updateUIByRole();
  showView('trabajos');
}

// ==========================================
// CHAT INTERNO POR SOLICITUD
// ==========================================
let activeChatRequestId = null;
let chatPollInterval = null;
let chatModalInstance = null;

function openChat(requestId, serviceTitle) {
  activeChatRequestId = requestId;
  document.getElementById('chatModalTitle').innerHTML = `<i class="bi bi-chat-dots-fill"></i> Chat · ${serviceTitle}`;

  const modalEl = document.getElementById('chatModal');
  if (!chatModalInstance) {
    chatModalInstance = new bootstrap.Modal(modalEl);
    modalEl.addEventListener('hidden.bs.modal', () => {
      clearInterval(chatPollInterval);
      activeChatRequestId = null;
    });
  }

  chatModalInstance.show();
  fetchChatMessages();
  clearInterval(chatPollInterval);
  chatPollInterval = setInterval(fetchChatMessages, 4000);
}

async function fetchChatMessages() {
  if (!activeChatRequestId || !token) return;
  const myId = Number(currentUser?.idusers || currentUser?.id);

  try {
    const res = await fetch(`/api/chat/${activeChatRequestId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!data.ok) return;

    const box = document.getElementById('chatMessagesBox');
    if (!data.messages.length) {
      box.innerHTML = '<div class="text-center text-muted small mt-5">Todavía no hay mensajes. ¡Escribí el primero para coordinar!</div>';
      return;
    }

    box.innerHTML = data.messages.map((m) => {
      const isMine = Number(m.sender_id) === myId;
      const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return `
        <div class="d-flex flex-column ${isMine ? 'align-items-end' : 'align-items-start'} mb-2">
          <div class="px-3 py-2 rounded-4 shadow-sm ${isMine ? 'bg-primary text-white' : 'bg-white text-dark border'}" style="max-width: 80%;">
            ${!isMine ? `<div class="fw-bold text-primary" style="font-size: 0.72rem;">${m.users?.name || 'Usuario'}</div>` : ''}
            <div style="font-size: 0.9rem; word-break: break-word;">${m.message}</div>
            <div class="text-end opacity-75" style="font-size: 0.65rem;">${time}</div>
          </div>
        </div>
      `;
    }).join('');

    box.scrollTop = box.scrollHeight;
  } catch (_) {}
}

async function handleSendChat(e) {
  e.preventDefault();
  if (!activeChatRequestId || !token) return;
  const input = document.getElementById('chatInput');
  const message = input.value.trim();
  if (!message) return;

  input.value = '';

  try {
    await fetch(`/api/chat/${activeChatRequestId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ message })
    });
    fetchChatMessages();
  } catch (_) {
    alert('No se pudo enviar el mensaje.');
  }
}