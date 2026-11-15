# Servidec — Plataforma Marketplace de Servicios y Oficios (Web App + Mobile PWA)

**Carrera:** Analista de Sistemas — Escuela Superior de Arte Multimedial Leonardo Da Vinci  
**Asignatura:** Seminario Final (Parcial 2 — Año Lectivo 2026)  
**Docente:** Emmanuel Bruno  
**Entorno en Producción:** [https://servidec.onrender.com](https://servidec.onrender.com)

---

## 1. Descripción del Proyecto
**Servidec** es una plataforma digital tipo *marketplace* que conecta a clientes con prestadores de servicios y oficios verificados (gasistas, plomeros, electricistas, técnicos, entre otros) según su cercanía geográfica.

El sistema implementa:
- **Gestión de roles:** Perfiles diferenciados para **Cliente** (`CLIENT`) y **Prestador** (`PROVIDER`).
- **Geolocalización GPS:** Captura de coordenadas de alta precisión (`HTML5 Geolocation API`) y geocodificación inversa con OpenStreetMap Nominatim.
- **Pagos Automatizados Mercado Pago Marketplace (Split 90/10):** Vinculación de cuentas de prestadores mediante flujo **OAuth 2.0** y cobros con **Checkout Pro**, liquidando automáticamente el **90%** al prestador y reteniendo el **10%** como comisión de plataforma (`marketplace_fee`).
- **Gestión de Solicitudes y Chat Interno:** Seguimiento de estados (`PENDING`, `ACCEPTED`, `COMPLETED`, `REJECTED`) y sala de mensajería privada por solicitud entre cliente y prestador.
- **Versión Web + Mobile App (PWA):** Diseño *mobile-first* instalable en dispositivos móviles mediante `manifest.json` y `Service Worker`.

---

## 2. Arquitectura Técnica Resumida

El sistema sigue una arquitectura **Cliente-Servidor en capas** apoyada sobre servicios cloud:

```text
[ Navegador Web / Mobile PWA (HTML5, Bootstrap 5, JS Vanilla, Service Worker) ]
                                      │
                                 HTTPS / REST API (JSON + JWT)
                                      ▼
[ Backend Node.js + Express (Render) ]
   ├── /src/routes       → Enrutamiento modular (auth, servicios, solicitudes, mp, chat)
   ├── /src/middlewares  → Validación de JWT (checkAuth) y control de roles
   ├── /src/controllers  → Lógica de negocio, OAuth MP, Split 90/10 y mensajería
   └── Prisma ORM        → Capa de acceso a datos tipada
                                      │
                ┌─────────────────────┴─────────────────────┐
                ▼                                           ▼
[ Base de Datos MySQL (Aiven Cloud) ]        [ APIs Externas: Mercado Pago & OSM ]