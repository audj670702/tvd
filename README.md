# TV Digital Internet · App EO y portal TVD HUB

**Versión publicada y verificada:** v0.4.34 (separación TV Digital Internet / TVD HUB), 31-12-2026.

Antes de intervenir consultar [AGENTS.md](AGENTS.md), [biblioteca técnica](docs/README.md) y [premisas generales SYS](https://github.com/audj670702/scad-sys/blob/main/AGENTS.md). Este repositorio público contiene la PWA y entregas Wix históricas; no usar una entrega histórica como código vigente sin contraste.

La app usa el modelo visual y las pantallas de CFCX: cabecera, tipografías, monitor, revista de Inicio, portadas/hemeroteca, Videoteca, Arcade, Mi app, temas y navegación inferior. `css/app.css` es una copia exacta del original. Las adaptaciones se concentran en identidad, fuentes públicas por contexto y el componente de dirección HUB/EO.

## Entradas públicas

| Entrada | Modo y comportamiento |
|---|---|
| https://tvd.scad.mx/ | TV Digital Internet (EO016): canales propios, compartidos aceptados y externos habilitados; CH01 insignia. Directorio público de insignias independiente. |
| https://www.scad.mx/tvdigital | TVD HUB: portal principal Wix; catálogo HUB autorizado independiente del selector EO016. |
| https://tvd.scad.mx/?eo=EO013 | EO: identidad de la empresa, canales propios/compartidos y acceso «TVD HUB». |

«Canales insignia» conserva la lista de navegación a las apps particulares; consulta el directorio público HUB sin incorporar sus canales al monitor. El selector integrado cambia canales dentro de la EO confirmada. El enlace difundido por una EO abre directamente su app, sin formularios de empresa, login ni validación del viewer. El enlace superior TVD HUB lleva al portal Wix; desde otras EO, el acceso de Inicio regresa a TV Digital Internet.

El portal comercial está separado en https://www.scad.mx/tvdigital y tiene su propio diseño y propósito. Los paneles administrativos mantienen su validación; no forman parte del acceso público de esta app.

## Datos y límites reales

- No se cargan catálogos ni datos de ejemplo de CFCX. REVISTA comparte expresamente su fuente editorial pública y su respaldo aprobado.
- El servidor debe confirmar la EO solicitada (por defecto EO016). El directorio HUB se valida por separado. Un catálogo global o de otra EO se rechaza.
- REVISTA está conectada al flujo público actual de CFCX, común a HUB y EO. Las pantallas de Videoteca, Espacios, Arcade y Cupones se conservan. Las que aún no tienen una fuente pública por contexto muestran estados vacíos reales. Los RIAs siguen pendientes, como en CFCX; no se simulan partidas, puntos o canjes.
- Mi app conserva el diseño de tarjeta y las opciones de apariencia, con identidad pública del contexto. Se elimina el ingreso simulado de CFCX; no hay registros de espectadores.
- El monitor conserva su lógica HLS/YouTube y de programación sincronizada. Solo se neutraliza un texto que mencionaba CFCX.
- Preferencias y tema separados por APP/EO. No se almacenan catálogos/permisos para reproducción sin conexión.
- Cada dos minutos y al reactivar la pestaña se consulta el catálogo. Ante un error o revocación se retiran los canales previos del monitor.
- La PWA conserva el enlace EO y la identidad al instalarse; la instalación principal conserva su id y URL raíz. Adopta la [instalación transversal SYS](docs/README.md#instalación-pwa-transversal--v0429-y-v0430); sin instrucciones Android ni tutorial duplicado. Validar instalación física en Safari/Chrome antes de anunciarla.

## Conexión Wix · entregas históricas de referencia

Las instrucciones de instalación y versiones siguientes documentan entregas anteriores; contrastar contra las fuentes actuales antes de ejecutarlas. No constituyen una orden de despliegue.

Estas entregas ya están incluidas y no se sustituyen por archivos de frontend:

| Archivo | Destino |
|---|---|
| `wix/tvdNucleo_v2.3.0.txt` | `backend/tvdNucleo.js` |
| `wix/tvdPublico_v2.4.0.txt` | `backend/tvdPublico.js` |

Instalar también, en este orden, `wix/gestion/tvdPanel_web_v2.4.0.txt` en `backend/tvdPanel.web.js`, `wix/gestion/TV_Digital_Velo_v2.3.0.txt` como código de página TV_Digital y `wix/gestion/TVD_GestionCanales_HTML_v0.4.0.txt` en `htmlGestionCanales`. Publicar Wix al terminar.

En Gestión de canales, seleccionar la EO propietaria, marcar «Canal insignia» y «Publicar en HUB». Solo se admite una insignia activa por propietaria; para cambiarla, desmarcar y guardar la anterior antes de marcar la nueva. Compartir un canal no crea otra entrada en el directorio. Solo aparecen EOs activas de TVD con una insignia activa y autorizada para HUB. Si el backend aún no devuelve `directorioEO`, la app muestra que el directorio no está disponible.

**Puente HTTP necesario:** la función existente en `backend/http-functions.js` debe reenviar `request`:

```js
export function get_tvdCanales(request) {
  return tvdPublico.get_tvdCanales(request);
}
```

El fragmento completo está en `wix/http-functions_TVD_ajuste.txt`. Sustituir únicamente esa función, no todo el archivo compartido con otras apps.

El endpoint existente acepta `?hub=1` o `?codigoEO=EO013&app=TVD`. La consulta sin parámetros conserva CFCX. No se crean servicios paralelos ni se intervienen los VPS.

La respuesta pública puede aportar `contenido:{articulos:[],programas:[],espacios:[],cupones:[]}` dentro del mismo contexto confirmado; la conexión editorial de estas fuentes sigue pendiente. Compartir un canal no implica compartir el resto del contenido de su propietaria.

## Publicación y pruebas

GitHub Pages: main / raíz, dominio `tvd.scad.mx`, HTTPS. El archivo CNAME ya pertenece al repositorio. No modificar `tvdigital.scad.mx`, usado por las señales HLS.

Desarrollo: `npm ci`, `npm test`, `npm run serve`. No se requiere compilación para publicar.

Pruebas incluidas: filtrado EO/HUB, exclusión de canales ajenos/inactivos y datos privados, rechazo de contexto incorrecto, programación, preferencias separadas y DOM de los dos modos. Las pruebas DOM verifican cinco pestañas, cabecera, revista, monitor, selector/filtro, navegación del directorio de insignias hacia cada EO, enlace al portal HUB y regreso a TV Digital Internet, rutas, tema y estados de error. Datos aislados, sin escribir en CMS.

## Procedencia

Referencia visual: audj670702/cfcx, commit da339308e57bb957c5c26c224c83277b7762836f, versión v0.2.13. CFCX permanece intacta. Los backends de referencia fueron entregados por Jorge el 24 de noviembre de 2026. Sus funciones de transmisión/precarga/reporte VPS se conservaron.

Versión 0.3.4: selector compacto alineado a la derecha, logotipo de la identidad pública en listado y tarjeta Mi app; código y nombre con estilos separados. Se reutiliza logoEO/logoEo de la cuenta para representar su canal insignia. Sin imagen se muestra un icono; no se inventan logotipos.

## REVISTA compartida · v0.3.4

Usa `https://www.scad.mx/_functions/cfcxRevista` sin parámetros de empresa. Conserva Inicio, carruseles, portadas, hemeroteca con búsqueda, audio y lectura completa en el blog. El respaldo `data/revista-inicial.json` es la misma instantánea aprobada de CFCX y solo se usa si falla el servicio; una lista oficial vacía se respeta. Se actualiza cada dos minutos y al volver a la app. La consulta editorial es independiente del catálogo de canales y no se borra si este falla. No modifica el proceso de creación, aprobación o publicación ni añade modo multiempresa. Requiere permitir TVD en la cabecera CORS del servicio editorial existente; ver `wix/REVISTA_ajuste_CORS.txt`. El respaldo se actualizó con las tres fichas públicas aprobadas consultadas el 24 de noviembre de 2026.

## Panel de empresa

Entrega `wix/panel-eo/INSTALACION.md`: página Panel_TVD_EO, HTML/Velo v0.2.0 y backend existente v2.6.0. Resuelve ADM y empresa con SYS, exige vigencia SYS en cada operación y restringe recursos por contexto. Esta entrega reemplaza backend v2.5.0, mantiene los métodos globales y no modifica la app pública. Recursos heredados sin propietario requieren clasificación antes de editar desde una EO.

## Versión 0.3.5

Históricamente, en Inicio del HUB, «Adquiere tu canal» aparece a la izquierda de «Canales insignia», enlaza a la página comercial configurada en `TVD_CONFIG.portalUrl` y abre una pestaña nueva. No aparece en el contexto EO. Se actualiza la versión y la caché de la PWA; monitor y backend sin cambios.

## Versión 0.3.7

Temporalmente, «Adquiere tu canal» abre la tarjeta nativa Wix Pricing del plan TV Digital mediante `TVD_CONFIG.compraUrl`. Se conserva `portalUrl` para el futuro portal comercial. No cambia el monitor ni el backend.

## Audiencia · v0.4.0

La app envía sesiones anónimas a `/_functions/tvdAudiencia` únicamente cuando el monitor confirma reproducción HLS o YouTube. Usa un identificador aleatorio por navegador/contexto/día; no envía nombres, correo, IP ni perfiles Wix. Las pausas, buffering, errores y pestañas ocultas no acumulan tiempo. Cambiar de canal cierra la sesión anterior; cambiar de video dentro del mismo canal conserva la reproducción.

El servidor valida el contexto público EO/HUB, la disponibilidad comercial y el canal. Las señales se envían cada 30 segundos; una sesión sin señal durante 90 segundos deja de contar como activa. Los acumulados repetidos no suman tiempo dos veces y el incremento se limita al tiempo transcurrido en el servidor. El CMS privado `TVD_AudienciaSesiones` conserva una fila por reproducción. Solo el Panel EO autenticado y vigente consulta su empresa; devuelve datos agregados, nunca identificadores de visitantes. El resumen muestra espectadores simultáneos y reproducciones/tiempo de los últimos 30 días, con actualización cada 30 segundos. El monitor administrativo no instrumenta audiencia pública.

La conexión Wix mantiene `tvdPublico.js`, `tvdPanel.web.js` y `http-functions.js` existentes. El fragmento de puente de audiencia está en `wix/audiencia/http-functions.txt`; no sustituye el archivo HTTP compartido. La medición empieza desde la publicación, sin reconstruir audiencia histórica.


## Canales externos · v0.4.31 (desarrollo)

CH900–CH999: señales oficiales externas HTTPS, HLS, YOUTUBE_LIVE (video oficial incrustable) o EMBED. Sin parrilla, VPS, titularidad, insignia ni complemento de pago. CMS TVD_Canales: fuenteExternaTipo (TEXT), fuenteExternaUrl (TEXT), externosEO (ARRAY de contextos EO). HUB usa publicarHub; EO requiere habilitación individual y canal activo. El backend confirma contexto y permisos. El adaptador público rechaza fuentes inválidas; el monitor reutiliza HLS y monta YouTube Live/EMBED directamente. EMBED depende de controles del proveedor y no acredita audiencia por carga del iframe.

Entrega Wix prevista: tvdNucleo 2.3.13, tvdPublico 2.5.4, tvdComercial 1.3.1, tvdPanel.web 2.7.19, Panel EO Velo 0.2.23 y HTML 0.3.47, Panel central Velo 2.3.1, htmlGestionCanales 0.4.1 y htmlTVDPanel 2.2.1. Versiones preparadas, no acreditadas en producción. Pendientes pruebas de integración, reproducción real, regresión y autorización de publicación. No activar señales sin comprobar permiso de inserción y reproducción.

## Programación pública · v0.4.33

Corrección de la asignación de Programa y Título de la emisión en `js/monitor.js` para títulos compuestos; se conservan los campos explícitos. Sin cambios en Wix, parrilla ni VPS. Versión visible y caché actualizadas desde v0.4.32; validación pública pendiente.



## Separación de identidad y catálogo · v0.4.34

La entrada principal sin parámetros se configura como EO016, titular de CH01 TV Digital Internet. El portal HUB de Wix conserva su propia publicación. El caso CH10 confirmó que un canal podía tener recepción aceptada y contrato vigente en EO016 sin publicarse en HUB; la oferta EO016 lo incluía y la oferta HUB no. La raíz PWA seleccionaba HUB y por eso omitía CH10.

La PWA consulta `tvdCanales?codigoEO=EO016&app=TVD`; no usa `publicarHub` como requisito del selector. `?eo=...` conserva otras EO; el directorio continúa mediante `?hub=1` como consulta de navegación independiente. Si falla el directorio, no se retiran los canales EO; si falla la oferta EO, nunca se sustituye por la del HUB. Las consultas de programación, audiencia y preferencias comparten el contexto EO. La raíz mantiene el ID y start_url del manifiesto existente y migra la referencia de instalación local del antiguo contexto HUB a EO016; otros manifiestos se conservan. No se intervienen registros CMS, señales, VPS ni portal Wix en esta corrección. Publicación y contraste en producción verificados el 31-12-2026: la raíz muestra v0.4.34, identidad TV Digital Internet, CH01 insignia y CH10 en el selector; HUB conserva su catálogo independiente sin CH10. [Despliegue de GitHub Pages concluido con éxito](https://github.com/audj670702/tvd/actions/runs/53014292411). 53 pruebas automatizadas superadas; instalación física Android/iOS no verificada.
