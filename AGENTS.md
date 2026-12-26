# SCaD TVD · Instrucciones de desarrollo

APP: TVD · PWA: https://tvd.scad.mx · Portal: https://www.scad.mx/tvdigital

## Fuentes y alcance

- Leer las [premisas generales SYS](https://github.com/audj670702/scad-sys/blob/main/AGENTS.md), este archivo, [README](README.md) y [biblioteca técnica](docs/README.md). Recuperar sólo fuentes pertinentes; no asumir que GitHub coincide con Wix o VPS en producción.
- Distinguir App/HUB/EO pública, Panel_TVD_HUB, Panel_TVD_EO, backend Wix, CMS, servicios SYS y procesos de transmisión VPS. Verificar versiones de cada capa cuando se intervenga.
- Este repositorio es público. Las entregas históricas de `wix/` no acreditan una instalación ni son fuente vigente por sí mismas. No incorporar nuevas fuentes privadas, secretos, datos operativos, claves de transmisión o registros de usuarios aquí.

## Particularidades TVD

- TVD centraliza la gestión de canales, propietarios, asignaciones, suscripciones y complementos. SYS determina identidad y contexto; el backend valida permisos y vigencia. Contexto público HUB/EO y consulta de canales compartidos no conceden permiso administrativo.
- El monitor integrado en otras APPs consume TVD central, no un motor ni programación televisiva particular. Aplicar el [estándar SYS de integración](https://github.com/audj670702/scad-sys/blob/main/docs/README.md#monitor-tvd-referencia-técnica); retirar CH00 legado gradualmente y sólo en intervenciones autorizadas.
- Distinguir canales digitales (señal HLS/infraestructura) y virtuales (reproducción de catálogo/playlist). No modificar la transmisión, VPS o parrilla ajena al requerimiento. Conservar el contexto de canal y los contratos públicos.
- Mantener coherencia de programación, catálogo, señal y estado del monitor; no simular datos ausentes. Superposiciones se presentan en la capa visual según su contrato, no sobre la señal, salvo nueva definición aprobada.
- No duplicar controles comerciales, identidad, autorización o dependencias SYS. Conservar aislamiento entre EO y la distinción entre recursos propios y compartidos.
- Si cambia la PWA, contrastar `js/config.js`, referencias en `index.html`, caché en `service-worker.js` y las pruebas correspondientes. Si cambia un contrato, coordinar compatibilidad Wix/PWA/VPS y la activación.
- No publicar, transmitir, reprogramar ni cambiar canales o CMS sin autorización correspondiente. Mantener las referencias recuperables previas en cambios de riesgo y documentar las versiones efectivamente verificadas.
