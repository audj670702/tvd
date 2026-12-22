# TVD · SUPERPOSICIONES — Etapa 0/1
Fecha: 22 de diciembre de 2026. Candidato App v0.4.28.
Base: main 46f59c61c63b654b0fbe73ab63fc6637dc761179 (App v0.4.27).
Referencia Panel EO del repositorio: HTML v0.3.22.

## Alcance aprobado
Superposición HTML sobre el monitor compartido HUB/EO/iframe, nunca sobre la señal.
Dos niveles independientes: identidad permanente y composición operativa (la identidad tiene prioridad visual).
Recursos reutilizables por EO; composiciones de recursos; asignación a canal propio; compartir un canal permite visualizar su composición publicada, no editarla. Edición independiente de operación, con aplicación explícita.
La autorización debe seguir el complemento y la vigencia SYS existentes. No usar una regla de suscripción paralela.

## Primera entrega de código
Motor independiente `js/superposiciones.js`, estilos aislados `css/superposiciones.css`.
El motor se monta sobre `tv-screen` y permanece separado de `tv-media`.
Recursos iniciales: texto (cintillo/indicador), imagen (incluye logo o QR ya generado),
ticker, reloj (centro de México), cuenta regresiva. Posiciones y dimensiones en %, fuente relativa al ancho,
colores controlados, transparencia, orden y ventana temporal de cada recurso.
Los cambios de gráficos no forman parte de firmaCanal. No se tocan HLS, YouTube, sonido, parrilla, VPS ni RTMPS.
La identidad no se remonta si solo cambia la composición operativa.
Los estados nativos del monitor se mantienen delante. La capa no captura eventos de puntero.
La pantalla completa del monitor conserva la capa; el PiP nativo no la transmite, y Document PiP virtual queda fuera de esta etapa. Validación visual real pendiente.
La actualización aprovecha el catálogo actual (cada 120 s y al reactivar la pestaña); la ventana temporal se evalúa localmente cada segundo con el reloj sincronizado recibido. No es una activación instantánea remota: esa funcionalidad exige un canal de actualización independiente, a definir sin sobrecargar el backend.
No se muestran recursos sin autorización explícita, ni recursos fuera de su ventana temporal. Se limpian al cambiar a un canal sin complemento, desaparecer el canal o expirar la autorización.

## Contrato candidato del endpoint existente
Cada canal permitido del resultado confirmado de tvdCanales podrá incluir:
```json
{
  "superposiciones": {
    "version": 1,
    "habilitado": true,
    "vigenteHasta": "2026-12-22T23:03:00Z",
    "identidad": [
      {
        "tipo": "imagen",
        "visible": true,
        "url": "https://static.wixstatic.com/media/RECURSO",
        "x": 4, "y": 14, "ancho": 16, "alto": 12,
        "fondo": "transparente", "opacidad": 1, "orden": 1
      }
    ],
    "operativa": [
      {
        "tipo": "texto",
        "visible": true,
        "texto": "Titular",
        "x": 5, "y": 65, "ancho": 90, "alto": 12,
        "color": "#ffffff", "fondo": "#123f6d", "fuente": 3, "orden": 1,
        "desde": "2026-12-22T23:00:00Z", "hasta": "2026-12-22T23:01:00Z"
      }
    ]
  }
}
```
Ejemplo ilustrativo, no datos reales. vigenteHasta debe calcularse en cada consulta autorizada (recomendado ahora + 180 s, nunca más de 300 s y nunca más allá de vencimiento conocido).
Fechas con zona explícita. Recurso cuentaRegresiva añade objetivo. Máximo 30 recursos por nivel; 1200 caracteres por texto. URL de imagen HTTPS, no HTML, JS, iframes, enlaces ni CSS arbitrario.
El backend debe restringir las imágenes a activos autorizados por la EO y proyectar solo recursos públicos; la normalización frontend no sustituye las comprobaciones del servidor.
Si no hay complemento o no hay composición publicada, omitir el objeto.
No devolver borradores, credenciales, identificadores privados ni información de otras EOs.

## Pendiente de integración Wix
El repo incluye backend y Velo de versiones anteriores a la UI vigente; no se han sustituido ni se ha comprobado su versión publicada. Antes de conectar:
1. Obtener copia exacta actual de tvdPanel.web.js, tvdPublico.js, Velo Panel EO y HTML vigente, más módulos de complemento SYS/TVD relevantes.
2. Auditar el complemento SUPERPOSICIONES y su id/configuración real; confirmar el acceso por propietario y solo lectura para compartidos.
3. Diseñar almacenamiento privado multiempresa: recursos, composiciones, asignaciones y revisión publicada. Evitar sobreescribir datos de canales y evitar colecciones duplicadas.
4. Integrar los RPC de gestión en el puente existente conservando su control de permisos. Separar guardar borrador y aplicar transición publicada. Añadir UI de editor y selector de canal al panel.
5. Proyectar únicamente autorizaciones y revisiones publicadas en tvdCanales, usar CORS y contexto existentes.
6. Probar dos EOs y canales virtual/digital, revocación, edición sin aplicar, cambio de canal, fullscreen y móvil; validar en navegador real. La activación manual de baja latencia y fuentes dinámicas MRD pertenecen a etapas posteriores.

## Pruebas
Las tres pruebas nuevas verifican normalización, vigencia, texto literal, programación temporal, limpieza,
cambio de composición sin sustituir reproductor HLS/virtual y conservación de nodo de identidad.
Suite anterior en main: 46/48 aprobadas; fallan audiencia (fixture de playlist sin programa) y diseño (espera 5 pestañas, existen 6).
Candidato: 49/51 aprobadas, mismos dos fallos preexistentes. No se cambian pruebas ni módulos ajenos para ocultarlos.
La rama no se publica en main ni se ha tocado Wix o la transmisión.
