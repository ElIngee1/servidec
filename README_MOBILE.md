# Servidec Mobile App — Progressive Web App (PWA)

Documentación específica correspondiente a la versión móvil de **Servidec** (Entrega Parcial 2 — Seminario Final 2026).

---

## 1. Enfoque Tecnológico Mobile
La aplicación móvil de **Servidec** fue implementada como una **Progressive Web App (PWA)** multiplataforma (*Android / iOS / Desktop Mobile View*) con arquitectura **Mobile-First**, permitiendo su instalación nativa en la pantalla de inicio del teléfono sin depender de tiendas de terceros y compartiendo la misma API REST y base de datos en tiempo real con la Web App.

### Características Mobile Implementadas
- **Instalabilidad Nativa (`public/manifest.json`):** Definición de iconos, `display: standalone`, orientación vertical (`portrait`) y color de barra de estado (`#0284c7`).
- **Service Worker (`public/sw.js`):** Estrategia *Network-First* con respaldo en caché local para assets estáticos (`/`, `/index.html`, `/app.js`, `/manifest.json`), garantizando carga instantánea en redes móviles.
- **Navegación Inferior Táctil (`.bottom-nav`):** Barra de navegación fija en pantalla inferior exclusiva para dispositivos móviles (`d-md-none`), adaptada dinámicamente al rol del usuario (Invitado, Cliente o Prestador).
- **Geolocalización GPS por Hardware (`enableHighAccuracy: true`):** Acceso directo al sensor GPS del smartphone con cálculo de margen de error en metros y autocompletado de dirección.
- **Integración Directa con Apps Nativas:** Apertura directa de **WhatsApp** (`wa.me`), redirección nativa a la app de **Mercado Pago** durante el Checkout Pro y chat interno optimizado para pantallas táctiles.

---

## 2. Instalación y Ejecución en Dispositivo Móvil

### Opción A: Instalación directa desde Producción (Recomendada)
1. Abrir **Google Chrome** (Android) o **Safari** (iOS) en el teléfono móvil.
2. Ingresar a **`https://servidec.onrender.com`**.
3. En Android: tocar el menú superior derecho (`⋮`) → **"Instalar aplicación"** o **"Agregar a la pantalla principal"**.  
   En iOS: tocar el botón **Compartir** → **"Agregar a inicio"**.
4. Abrir el ícono **Servidec** desde el escritorio del teléfono (se ejecutará en modo pantalla completa sin barra de navegador).

### Opción B: Ejecución y Prueba Local en Red Wi-Fi
1. Levantar el servidor backend siguiendo los pasos de `README.md` (`npm start`).
2. Abrir Chrome DevTools (`F12`) → activar **Toggle Device Toolbar (`Ctrl + Shift + M`)** para emular resolución móvil (`390x844`) y probar la barra de navegación inferior, sensores GPS simulados y Service Worker en la pestaña **Application**.