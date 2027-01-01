# TVD · Biblioteca técnica

Consultar [AGENTS](../AGENTS.md), [README](../README.md) y [SYS](https://github.com/audj670702/scad-sys/blob/main/AGENTS.md).

## Código cliente
Base previa de referencia: [63d4b70](https://github.com/audj670702/tvd/tree/63d4b70eb0c0f2871f1fe013dba4a89863c43102), consultada el 25-12-2026. `js/config.js`, `index.html` y `service-worker.js` coinciden en v0.4.28; publicación no comprobada. `package.json` indica 0.4.2; no debe usarse como versión visible de la PWA.

| Área | Fuente |
|---|---|
| App HUB/EO, navegación y presentación | [index.html](../index.html), [js/app.js](../js/app.js), [css/app.css](../css/app.css) |
| Contexto, catálogo y preferencias | [js/config.js](../js/config.js), [js/contexto.js](../js/contexto.js), [js/canales.js](../js/canales.js), [js/store.js](../js/store.js), [css/contexto.css](../css/contexto.css) |
| Monitor y reproducción | [js/monitor.js](../js/monitor.js), [integración transversal SYS](https://github.com/audj670702/scad-sys/blob/main/docs/README.md#monitor-tvd-referencia-técnica) |
| Superposiciones | [js/superposiciones.js](../js/superposiciones.js), [css/superposiciones.css](../css/superposiciones.css), [contrato y estado de la entrega](superposiciones.md) |
| Audiencia | [js/audiencia.js](../js/audiencia.js) |
| Revista | [js/revista.js](../js/revista.js), [data/revista-inicial.json](../data/revista-inicial.json) |
| [Programación Pública](#programación-pública--canales-digitales) y retorno de avisos | `js/monitor.js`, [js/aviso-retorno.js](../js/aviso-retorno.js), [aviso-retorno.html](../aviso-retorno.html) |
| [Instalación PWA transversal](#instalación-pwa-transversal--v0429-y-v0430) y caché | [adaptador TVD](../js/install.js), [manifest.webmanifest](../manifest.webmanifest), [service-worker.js](../service-worker.js), [fuente común SYS](https://github.com/audj670702/scad-sys/tree/main/pwa/instalacion) |
| Contrato público | [contrato-publico.md](contrato-publico.md) (referencia histórica; contrastar backend actual) |
| Pruebas | [tests/](../tests/), [package.json](../package.json) |

## Programación Pública · Canales digitales

- **Fuente de la programación.** La revisión activa de la parrilla determina el contenido, el orden y las duraciones programadas. La activación de una revisión sigue el flujo del Panel TVD EO.
- **Ajuste de horarios.** En Wix, `backend/tvdNucleo.js` v2.3.12 reconoce los reportes del VPS por ID de YouTube o por el identificador de Drive que usa el servicio de transmisión. El reporte ajusta la hora de inicio solo si corresponde a la parrilla activa y pasa los controles de vigencia y corte. Si dos archivos de Drive comparten el mismo identificador abreviado, el reporte no ajusta la proyección.
- **Validación en producción, 28-12-2026.** CH02 publicó «Neftalí al Aire · Dónde está Gus» con inicio a las 14:43:29, hora del centro de México, igual al inicio reportado por el VPS. La guía conservó el orden de la revisión activa. La versión del núcleo corresponde al archivo sincronizado y publicado en Wix. Las entregas de `wix/` siguen siendo referencias históricas.
- **Consulta pública.** [Programación de CH02](https://www.scad.mx/_functions/tvdProgramacion?canal=CH02&eo=EO017).


## Instalación PWA transversal · v0.4.29 y v0.4.30

Base operativa v0.4.28 contrastada en navegador el 28-12-2026. **Publicación v0.4.29 verificada el 28-12-2026:** [commit 14f1b79](https://github.com/audj670702/tvd/commit/14f1b7911127116ed134ade20a020704ec3ad2e6) y [despliegue GitHub Pages satisfactorio](https://github.com/audj670702/tvd/actions/runs/52394179746). El componente SYS v0.1.1 fue publicado primero y comprobado con tipos JS/CSS correctos. En navegador, HUB y EO017 mostraron v0.4.29, recursos comunes y referencia local «App instalada». Canal Foro CX conservó su manifiesto propio HTTPS, asociado tras confirmación de identidad; esto no acredita instalación nativa física. TVD es la primera APP en aplicar el [estándar SYS](https://github.com/audj670702/scad-sys/blob/main/docs/README.md#instalación-pwa--componente-transversal) con el componente v0.1.1. La distribución común utiliza las rutas versionadas `https://app.scad.mx/shared/pwa/instalacion/v0.1.1/install.js` y `install.css`; el MP4 de iPhone ya existe en ese dominio, no se copia a TVD.

- Android: un toque al botón habilitado ejecuta el diálogo nativo mediante el componente SYS. No se muestran instrucciones si la instalación no está disponible. iOS: tutorial único en video. Después de instalación confirmada aparece «App instalada»; conservar estado por contexto, migrando la marca local previa cuando exista.
- El adaptador TVD no duplica ni el diálogo ni la lógica de instalación. Carga primero SYS en el head y mantiene el manifiesto HTTPS estable para HUB. En EO, espera confirmación del contexto público y service worker controlador, comprueba que la respuesta pertenece a la EO solicitada antes de asociar el manifiesto con URL HTTPS, y monta la interfaz. El nombre y contexto se conservan durante el documento; no reutilizar el prompt del HUB ni reemplazar continuamente el manifiesto. Si no hay controlador, se mantiene deshabilitada la instalación nativa; iOS puede abrir el tutorial tras confirmar la EO.
- La ruta `manifest-eo.webmanifest?eo=...&nombre=...` es virtual y generada por el service worker del cliente. No existe como recurso estático de GitHub Pages; su acceso fuera de un cliente controlado no está garantizado. Debe contrastarse en Android/WebAPK real (incluida actualización del manifiesto); si el navegador requiere recuperación de red sin service worker, será necesario un endpoint HTTPS permanente por identidad EO. No confundir la prueba simulada con validación de instalación real.
- El monitor distribuido, iframe y enlaces inválidos no ofrecen instalación. No cambia el backend Wix, los canales, la parrilla, la señal ni la audiencia.
- Versionado: HTML, configuración y caché de interfaz v0.4.29; los iconos siguen siendo los existentes. Seis pruebas TVD de integración/manifest simuladas y siete pruebas SYS aprobadas; la suite DOM completa no pudo ejecutarse sin dependencias npm disponibles. Se publicaron primero los recursos comunes, se confirmó su disponibilidad y después TVD. Validación física Android/iPhone pendiente.

**Corrección v0.4.30 (28-12-2026):** Reporte real de Android Chrome, HUB, botón activo sin apertura. Se adopta SYS v0.1.2 desde `app.scad.mx/shared/pwa/instalacion/v0.1.2/`: ejecución nativa inmediata antes de cambios visuales, prioridad a API moderna con evento compatible preservado para nuevo toque ante rechazo, código de error visible y confirmación explícita. No se cambia el manifiesto EO ni el monitor. Diez pruebas SYS y seis TVD aprobadas. La causa exacta del rechazo del dispositivo y la instalación efectiva se comprobarán físicamente; no se prescribe instalación manual en Android.

## Fuentes fuera de la PWA

- Wix: portal comercial, Panel_TVD_HUB, Panel_TVD_EO, TV_Digital_HUB, núcleo y servicios backend; contratos HTTP y CMS. El directorio [wix/](../wix/) contiene entregas históricas, algunas en múltiples versiones. No elegir una por su nombre de archivo: contrastar las fuentes actuales directamente con Wix.
- Transmisión digital: procesos VPS y su contrato de integración con Wix; inventariar las fuentes efectivas, los destinos y las dependencias sin incluir credenciales, archivos multimedia ni registros operativos.
- SYS: identidad, autorización, comercial, servicios comunes y su documentación. [Biblioteca SYS](https://github.com/audj670702/scad-sys).

La biblioteca privada de TVD está pendiente de creación y recuperación de las fuentes internas verificadas. No guardar nuevas fuentes privadas en este repositorio público. La entrega de instalación PWA no cambia las fuentes Wix/VPS ni la infraestructura de transmisión.


## Monitor · v0.4.32
Etiqueta visual «TRANSMISIÓN CONTINUA» sustituye «EN VIVO» en HUB/EO. Se conserva la condición de visibilidad y toda la lógica de reproducción. Paneles Wix pendientes de contraste de fuentes vigentes. Prueba visual en producción pendiente.



## Separación del portal HUB y la app TV Digital Internet · v0.4.34

- **APP:** `https://tvd.scad.mx/` resuelve EO016 por defecto, con insignia CH01. La autoridad del selector es el catálogo público EO confirmado, no el indicador de publicación HUB.
- **Portal:** `https://www.scad.mx/tvdigital` conserva el contexto y catálogo propios de HUB. Su publicación y CMS no se alteran.
- **Navegación:** el directorio de insignias sigue siendo una consulta separada, sin fusionar listas. Desde otra EO, el acceso de Inicio vuelve a TV Digital Internet; TVD HUB abre Wix.
- **Auditoría:** la consulta pública EO016 devolvió CH10 como COMPARTIDO; la consulta HUB no. En la versión publicada v0.4.33 la raíz resolvía HUB (configuración EO por defecto vacía), causa de la ausencia. La consulta EO explícita ya funcionaba.
- **Fuentes de corrección:** config/contexto/canales/app/install, index, manifiesto y service worker. Preferencias, programación, monitor y audiencia derivan el contexto confirmado; no se modifica su motor. El manifiesto principal conserva ID y ruta anteriores. 53 pruebas automatizadas de contrato, DOM, instalación y regresión superadas. Publicación verificada el 31-12-2026: [despliegue exitoso](https://github.com/audj670702/tvd/actions/runs/53014292411); la raíz muestra v0.4.34, CH01 insignia y CH10 en el selector de EO016; el endpoint HUB continúa sin CH10. El enlace TVD HUB abre el portal Wix. Validación física de instalación Android/iOS pendiente.

## Instalación v0.4.35 · candidata

Requiere distribuir primero SYS v0.1.3 desde scad-pwa. La entrada principal y EO016 explícita comparten manifiesto estático y no esperan la carga de canales. Las demás EO mantienen validación del manifiesto virtual. Monitor excluido. Estado confirmado visible en Mi app → Información de la app. El indicador depende de ejecución independiente, confirmación nativa o consulta de la app relacionada por URL de manifiesto. No inferir instalación por ausencia del evento. Validar Chrome Android y escritorio en producción con perfil limpio, cancelar, reintentar, instalar, abrir y desinstalar. Sin cambios de transmisión.
