(function () {
  var params = new URLSearchParams(location.hash.slice(1));
  var estado = document.getElementById('estado-retorno');
  var resultado = params.get('resultado');
  if (resultado === 'autorizar') {
    estado.textContent = 'Google devolvió la autorización. Vuelve al monitor para ver si se completó la conexión.';
  } else if (resultado === 'cancelado') {
    estado.textContent = 'La autorización de Google Calendar se canceló.';
  } else if (resultado === 'error') {
    estado.textContent = 'TV Digital no pudo recibir la autorización de Google Calendar.';
  }
  var ruta = params.get('regreso');
  if (!ruta || !/^\/(?!\/)/.test(ruta)) return;
  var regreso;
  try { regreso = new URL(ruta, location.origin); } catch (_) { return; }
  if (regreso.origin !== location.origin || !['/', '/index.html'].includes(regreso.pathname)) return;
  var intento = regreso.searchParams.get('tvdAvisoIntento');
  regreso.searchParams.delete('tvdAvisoIntento');
  if (intento && typeof BroadcastChannel === 'function') {
    var canal = new BroadcastChannel('tvd-aviso-' + intento);
    canal.postMessage(params.toString());
    canal.close();
    if (params.has('codigo')) history.replaceState(null, '', location.pathname);
  }
  var enlace = document.getElementById('regresar');
  enlace.href = regreso.href;
  enlace.hidden = false;
})();
