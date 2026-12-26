# TVD · Biblioteca técnica

Consultar [AGENTS](../AGENTS.md), [README](../README.md) y [SYS](https://github.com/audj670702/scad-sys/blob/main/AGENTS.md).

## Código cliente
Instantánea de referencia: [63d4b70](https://github.com/audj670702/tvd/tree/63d4b70eb0c0f2871f1fe013dba4a89863c43102), consultada el 25-12-2026. `js/config.js`, `index.html` y `service-worker.js` coinciden en v0.4.28; publicación no comprobada. `package.json` indica 0.4.2; no debe usarse como versión visible de la PWA.

| Área | Fuente |
|---|---|
| App HUB/EO, navegación y presentación | [index.html](../index.html), [js/app.js](../js/app.js), [css/app.css](../css/app.css) |
| Contexto, catálogo y preferencias | [js/config.js](../js/config.js), [js/contexto.js](../js/contexto.js), [js/canales.js](../js/canales.js), [js/store.js](../js/store.js), [css/contexto.css](../css/contexto.css) |
| Monitor y reproducción | [js/monitor.js](../js/monitor.js), [integración transversal SYS](https://github.com/audj670702/scad-sys/blob/main/docs/README.md#monitor-tvd-referencia-técnica) |
| Superposiciones | [js/superposiciones.js](../js/superposiciones.js), [css/superposiciones.css](../css/superposiciones.css), [contrato y estado de la entrega](superposiciones.md) |
| Audiencia | [js/audiencia.js](../js/audiencia.js) |
| Revista | [js/revista.js](../js/revista.js), [data/revista-inicial.json](../data/revista-inicial.json) |
| Programación y retorno de avisos | `js/monitor.js`, [js/aviso-retorno.js](../js/aviso-retorno.js), [aviso-retorno.html](../aviso-retorno.html) |
| Instalación y caché | [js/install.js](../js/install.js), [manifest.webmanifest](../manifest.webmanifest), [service-worker.js](../service-worker.js) |
| Contrato público | [contrato-publico.md](contrato-publico.md) (referencia histórica; contrastar backend actual) |
| Pruebas | [tests/](../tests/), [package.json](../package.json) |

## Fuentes fuera de la PWA

- Wix: portal comercial, Panel_TVD_HUB, Panel_TVD_EO, TV_Digital_HUB, núcleo y servicios backend; contratos HTTP y CMS. El directorio [wix/](../wix/) contiene entregas históricas, algunas en múltiples versiones. No elegir una por su nombre de archivo: contrastar las fuentes actuales directamente con Wix.
- Transmisión digital: procesos VPS y su contrato de integración con Wix; inventariar las fuentes efectivas, los destinos y las dependencias sin incluir credenciales, archivos multimedia ni registros operativos.
- SYS: identidad, autorización, comercial, servicios comunes y su documentación. [Biblioteca SYS](https://github.com/audj670702/scad-sys).

La biblioteca privada de TVD está pendiente de creación y recuperación de las fuentes internas verificadas. No guardar nuevas fuentes privadas en este repositorio público. No se ha cambiado código funcional, infraestructura ni publicación en esta etapa.
