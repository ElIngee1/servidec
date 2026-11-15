let currentUser = JSON.parse(localStorage.getItem('servidec_user') || 'null');
let token = localStorage.getItem('servidec_token') || null;
let selectedService = null;
let userCoords = JSON.parse(localStorage.getItem('servidec_coords') || 'null');

const SERVIDEC_ALIAS = 'servidec.pago.mp';
const SERVIDEC_CVU = '0000003100055983365934';
const qrImgUrl = '/qr1.jpeg';

// Registrar Service Worker para PWA
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(console.error);
}

// Inicializar aplicación
document.addEventListener('DOMContentLoaded', () => {
  updateUIByRole();
  loadCategories();
  loadServices();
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
    const qrBox = document.getElementById('servidecQrPaymentBox');
    if (qrBox) qrBox.innerHTML = '';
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
                <i class="bi bi-qr-code-scan"></i> Contratar y Pagar (QR / CVU)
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

// Copiar texto al portapapeles con feedback visual
function copyPaymentData(text, btnEl) {
  navigator.clipboard.writeText(text).then(() => {
    const original = btnEl.innerHTML;
    btnEl.innerHTML = '<i class="bi bi-check2"></i> Copiado';
    btnEl.classList.replace('btn-outline-primary', 'btn-success');
    setTimeout(() => {
      btnEl.innerHTML = original;
      btnEl.classList.replace('btn-success', 'btn-outline-primary');
    }, 1800);
  });
}

// Ir al checkout con QR y CVU/Alias de Servidec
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

  // Inyectar tarjeta de QR + CVU/Alias de Servidec dentro de la vista de pago
  const mpView = document.getElementById('view-mercadopago');
  let qrBox = document.getElementById('servidecQrPaymentBox');
  if (!qrBox && mpView) {
    qrBox = document.createElement('div');
    qrBox.id = 'servidecQrPaymentBox';
    const priceEl = document.getElementById('mpServicePrice');
    if (priceEl && priceEl.parentElement) {
      priceEl.parentElement.insertAdjacentElement('afterend', qrBox);
    }
  }

  if (qrBox) {
    const qrPayload = encodeURIComponent(`SERVIDEC-MP|CVU:${SERVIDEC_CVU}|ALIAS:${SERVIDEC_ALIAS}|MONTO:${monto}|SRV:${srv.idservices}`);
    const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${qrPayload}`;

    qrBox.innerHTML = `
      <div class="border rounded-4 p-3 my-3 bg-light text-center">
        <div class="fw-bold text-primary mb-1"><i class="bi bi-qr-code-scan"></i> Escaneá con Mercado Pago o transferí al CVU de Servidec</div>
        <div class="small text-muted mb-3">Cuenta recaudadora oficial: <strong>Daniel Ezequiel Cisneros (Mercado Pago)</strong></div>
        
        <img src="${qrImgUrl}" alt="QR Mercado Pago Servidec" class="img-fluid rounded-3 border bg-white p-2 mb-3" style="width:170px;height:170px;">

        <div class="text-start bg-white p-3 rounded-3 border mb-2">
          <div class="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
            <div>
              <div class="small text-muted">Alias Mercado Pago</div>
              <div class="fw-bold font-monospace">${SERVIDEC_ALIAS}</div>
            </div>
            <button type="button" class="btn btn-sm btn-outline-primary" onclick="copyPaymentData('${SERVIDEC_ALIAS}', this)">
              <i class="bi bi-clipboard"></i> Copiar
            </button>
          </div>
          <div class="d-flex justify-content-between align-items-center">
            <div>
              <div class="small text-muted">CVU Mercado Pago</div>
              <div class="fw-bold font-monospace">${SERVIDEC_CVU}</div>
            </div>
            <button type="button" class="btn btn-sm btn-outline-primary" onclick="copyPaymentData('${SERVIDEC_CVU}', this)">
              <i class="bi bi-clipboard"></i> Copiar
            </button>
          </div>
        </div>

        <div class="alert alert-info py-2 px-3 small text-start mb-0">
          <i class="bi bi-shield-check"></i> <strong>Garantía Escrow (90% / 10%):</strong> Tu pago de <strong>$${monto.toLocaleString('es-AR')}</strong> queda retenido en Servidec. Cuando el prestador finalice el trabajo, se le acredita el <strong>90% ($${netoPrestador.toLocaleString('es-AR')})</strong> y el <strong>10% ($${comisionApp.toLocaleString('es-AR')})</strong> corresponde a comisión de plataforma.
        </div>
      </div>
    `;
  }

  showView('mercadopago');
}

// Confirmar transferencia realizada y registrar pago en custodia
async function confirmHireAndPay() {
  if (!selectedService) {
    alert('Primero elegí un servicio desde la pestaña Trabajos.');
    showView('trabajos');
    return;
  }

  const method = document.querySelector('input[name="payMethod"]:checked')?.value || 'MERCADOPAGO';
  const address = document.getElementById('mpAddress').value || 'Domicilio registrado del cliente';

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
        payment_method: method,
        details: `Transferencia a ${SERVIDEC_ALIAS} (${method})`
      })
    });

    const data = await res.json();
    if (data.ok) {
      alert('¡Transferencia registrada! El dinero quedó protegido en custodia de Servidec hasta que se complete el trabajo.');
      selectedService = null;
      showView('solicitudes');
    } else {
      alert(data.mensaje || 'Error al procesar la solicitud');
    }
  } catch (err) {
    alert('Error de conexión con el servidor');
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

// Capturar Geolocalización HTML5
function captureGPS() {
  const statusEl = document.getElementById('gpsStatus');
  if (!navigator.geolocation) {
    statusEl.textContent = 'Tu navegador no soporta geolocalización.';
    return;
  }
  statusEl.textContent = 'Obteniendo coordenadas GPS...';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      userCoords = { lat: pos.coords.latitude.toFixed(4), lon: pos.coords.longitude.toFixed(4) };
      localStorage.setItem('servidec_coords', JSON.stringify(userCoords));
      statusEl.innerHTML = `<span class="text-success fw-semibold">✔ GPS Activo: Lat ${userCoords.lat}, Lon ${userCoords.lon}</span>`;
    },
    () => {
      statusEl.textContent = 'No se pudo obtener ubicación. Podés ingresarla manualmente abajo.';
    }
  );
}

// Registro (/api/auth/register)
async function handleRegister(e) {
  e.preventDefault();
  const payload = {
    role: document.getElementById('regRole').value,
    name: document.getElementById('regName').value,
    lastname: document.getElementById('regLastname').value,
    phone: document.getElementById('regPhone').value,
    email: document.getElementById('regEmail').value,
    password: document.getElementById('regPassword').value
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

// Cargar Mis Solicitudes + Liquidación 90% Prestador / 10% Servidec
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
                ${isProviderUser ? 'A cobrar al finalizar (90% neto en custodia)' : 'Dinero Transferido en Custodia Servidec'}
              </div>
              <div class="fs-4 fw-bold text-dark mt-1">$${retenidoBruto.toLocaleString('es-AR')} ARS</div>
            </div>
          </div>
          <div class="col-md-6">
            <div class="card border-0 shadow-sm p-3 rounded-4 bg-success bg-opacity-10">
              <div class="small text-muted fw-semibold">
                <i class="bi bi-wallet2 text-success"></i>
                ${isProviderUser ? 'Saldo Acreditado al Prestador (90% ya liberado)' : 'Total Liberado por Trabajos Completados'}
              </div>
              <div class="fs-4 fw-bold text-success mt-1">$${acreditadoNeto.toLocaleString('es-AR')} ARS</div>
              ${isProviderUser ? `<div class="small text-muted">Comisión plataforma descontada (10%): $${comisionTotal.toLocaleString('es-AR')} ARS</div>` : ''}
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
        ? `<span class="text-success fw-semibold">✔ Acreditado 90% ($${netoPrestador.toLocaleString('es-AR')}) al prestador · 10% Servidec ($${comisionServidec.toLocaleString('es-AR')})</span>`
        : req.status === 'REJECTED'
          ? '<span class="text-danger fw-semibold">✖ Reembolsado / Cancelado</span>'
          : `<span class="text-warning-emphasis fw-semibold">🔒 En custodia de Servidec (90% prestador: $${netoPrestador.toLocaleString('es-AR')} | 10% app: $${comisionServidec.toLocaleString('es-AR')})</span>`;

      const otherPerson = isProvider
        ? req.users_requests_client_idTousers
        : req.users_requests_provider_idTousers;
      const otherLabel = isProvider ? 'Cliente' : 'Prestador';

      return `
        <div class="col-md-6">
          <div class="card border-0 shadow-sm p-3 rounded-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <span class="fw-bold">${req.services?.title || 'Servicio'}</span>
              <span class="badge bg-${badgeColor}">${statusLabel}</span>
            </div>
            <div class="fw-bold text-dark mb-2">
              Total cliente: $${montoTotal.toLocaleString('es-AR')} ARS 
              <span class="badge bg-light text-dark border ms-1">${metodo}</span>
            </div>
            ${otherPerson ? `<div class="small text-muted mb-1"><strong>${otherLabel}:</strong> ${otherPerson.name} ${otherPerson.lastname || ''} ${otherPerson.phone ? `(${otherPerson.phone})` : ''}</div>` : ''}
            <div class="small text-muted mb-1"><strong>Dirección:</strong> ${req.address}</div>
            <div class="small mb-2"><strong>Liquidación:</strong> ${escrowText}</div>
            ${isProvider && req.status === 'PENDING' ? `
              <div class="d-flex gap-2 mt-2">
                <button class="btn btn-sm btn-success" onclick="changeReqStatus(${req.idrequest}, 'ACCEPTED')">Aceptar Trabajo</button>
                <button class="btn btn-sm btn-outline-danger" onclick="changeReqStatus(${req.idrequest}, 'REJECTED')">Rechazar</button>
              </div>
            ` : ''}
            ${isProvider && req.status === 'ACCEPTED' ? `
              <button class="btn btn-sm btn-primary mt-2" onclick="changeReqStatus(${req.idrequest}, 'COMPLETED')">Marcar Completado (Acreditar 90%)</button>
            ` : ''}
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

// Renderizar Perfil
function renderProfile() {
  if (!currentUser) return;
  const initials = `${currentUser.name[0] || ''}${currentUser.lastname?.[0] || ''}`.toUpperCase();
  const gpsText = userCoords ? `Lat: ${userCoords.lat}, Lon: ${userCoords.lon}` : 'Zona Sur / Lanús (GPS disponible)';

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
    <p class="mb-3"><strong>Cuenta Mercado Pago:</strong> <span class="text-success fw-semibold"><i class="bi bi-check-circle-fill"></i> Vinculada (Liquidación 90% neto)</span></p>
    <button class="btn btn-outline-danger w-100 rounded-3" onclick="logout()">Cerrar Sesión</button>
  `;
}

function logout() {
  localStorage.removeItem('servidec_token');
  localStorage.removeItem('servidec_user');
  token = null;
  currentUser = null;
  updateUIByRole();
  showView('trabajos');
}