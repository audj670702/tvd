/* TVD · adaptador público HUB/EO v0.3.0. Nunca acepta el catálogo global de CFCX. */
(function () {
  'use strict';
  function programaDe(item, desfase) {
    var p = item && item.programacion;
    if (!p || !Array.isArray(p.videos)) return null;
    var origen = Date.parse(p.cicloOrigen);
    if (!Number.isFinite(origen)) return null;
    var videos = p.videos.map(function (v) {
      return { id:String(v && v.id || '').trim(),titulo:String(v && v.titulo || '').slice(0,200),duracion:Math.floor(Number(v && v.duracion)||0) };
    }).filter(function (v) { return /^[\w-]{11}$/.test(v.id) && v.duracion > 0; });
    return videos.length ? { videos:videos,origen:origen,desfase:desfase } : null;
  }
  function normalizar(items, desfase) {
    var vistos = new Set();
    return items.map(function (c) {
      if (!c || typeof c !== 'object') return null;
      var codigo=String(c.codigo||'').trim().toUpperCase(),tipo=String(c.tipo||'').toUpperCase();
      if (!/^CH\d{2,}$/.test(codigo)||vistos.has(codigo)||c.activo===false||!['VPS','VIRTUAL','EXTERNO'].includes(tipo)) return null;
      if (tipo==='EXTERNO') {
        if (!/^CH9\d{2}$/.test(codigo)) return null;
        var fuente=String(c.fuenteExternaTipo||''), u;
        try { u=new URL(c.fuenteExternaUrl); } catch (_) { return null; }
        if(u.protocol!=='https:'||u.username||u.password||!['HLS','YOUTUBE_LIVE','EMBED'].includes(fuente)) return null;
        if(fuente==='YOUTUBE_LIVE'&&(u.hostname!=='www.youtube.com'||!/^\/embed\/[\w-]{11}$/.test(u.pathname))) return null;
        vistos.add(codigo);
        return {codigo:codigo,numero:codigo.slice(2),nombre:String(c.nombre||codigo).slice(0,100),
          logo:/^https:\/\//i.test(c.logo||'')?c.logo:'',tipo:fuente==='HLS'?'hls':fuente==='YOUTUBE_LIVE'?'youtube-live':'embed',
          url:u.href,externo:true,playlist:'',programa:null,programacionPublica:false,superposiciones:null,
          esInsigniaEO:false,relacion:'EXTERNO',orden:Number(codigo.slice(2))};
      }
      if (/^CH9\d{2}$/.test(codigo)) return null;
      vistos.add(codigo);
      var url=String(c.rutaHls||c.senal||c.url||'').trim(),playlist=String(c.playlistYoutube||'').trim();
      var match=/[?&]list=([\w-]+)/.exec(playlist);if(match)playlist=match[1];
      return { codigo:codigo,numero:codigo.slice(2),nombre:String(c.nombre||codigo).slice(0,100),
        logo:/^https:\/\//i.test(c.logo||'')?c.logo:'',
        tipo:tipo==='VPS'?'hls':'youtube',url:tipo==='VPS'&&/^https:\/\//i.test(url)?url:'',
        playlist:tipo==='VIRTUAL'&&/^[\w-]{8,}$/.test(playlist)?playlist:'',
        superposiciones:window.TVD_SUPERPOSICIONES?.normalizar(c.superposiciones,desfase)||null,
        programacionPublica:c.programacionPublica===true,programa:tipo==='VIRTUAL'?programaDe(c,desfase):null,espacio:c.espacio||null,esInsigniaEO:c.esInsigniaEO===true,
        eo:c.eo&&typeof c.eo.nombre==='string'?{nombre:c.eo.nombre,codigoEO:c.eo.codigoEO}:null,
        relacion:c.relacion==='COMPARTIDO'?'COMPARTIDO':'PROPIO',orden:Number(c.orden)||Number(codigo.slice(2)) };
    }).filter(Boolean).sort(function(a,b){return a.orden-b.orden || a.codigo.localeCompare(b.codigo);});
  }
  function directorio(items) {
    var vistos=new Set();
    return (Array.isArray(items)?items:[]).filter(function(e){
      if(!e || !/^EO\d{3,}$/.test(e.codigoEO||'') || vistos.has(e.codigoEO) ||
        typeof e.nombre!=='string' || !e.nombre.trim() || !e.canalInsignia ||
        !/^CH\d{2,}$/.test(e.canalInsignia.codigo||'') || typeof e.canalInsignia.nombre!=='string')return false;
      vistos.add(e.codigoEO);return true;
    }).map(function(e){return {codigoEO:e.codigoEO,nombre:e.nombre.slice(0,120),logo:/^https:\/\//i.test(e.logo||'')?e.logo:'',
      canalInsignia:{codigo:e.canalInsignia.codigo,nombre:e.canalInsignia.nombre.slice(0,120)}};});
  }
  function validar(datos, eo) {
    if (!datos || datos.ok!==true || !Array.isArray(datos.canales)) throw new Error('RESPUESTA_INVALIDA');
    if (!eo || !window.TVD_CONTEXTO.coincide(datos.contexto,eo)) throw new Error('CONTEXTO_NO_CONFIRMADO');
    if (!datos.eo || typeof datos.eo.nombre!=='string' || !datos.eo.nombre.trim()) throw new Error('IDENTIDAD_NO_CONFIRMADA');
    var servidor=Date.parse(datos.ahora);
    return { canales:normalizar(datos.canales,Number.isFinite(servidor)?servidor-Date.now():0),
      contexto:datos.contexto,eo:datos.eo,contenido:datos.contenido || {},origen:'PANEL_TV' };
  }
  async function consultar(cfg, url) {
    var controller=new AbortController(),timer=setTimeout(function(){controller.abort();},cfg.timeoutMs);
    try {
      var r=await fetch(url.href,{cache:'no-store',mode:'cors',credentials:'omit',signal:controller.signal});
      if (!r.ok) throw new Error('HTTP_'+r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  async function cargar(cfg, contexto) {
    if (contexto.modo!=='EO' || !contexto.eo) throw new Error('EO_REQUERIDA');
    var url=new URL(cfg.canalesPublicosUrl);
    url.searchParams.set('codigoEO',contexto.eo);url.searchParams.set('app','TVD');
    return validar(await consultar(cfg,url),contexto.eo);
  }
  // El HUB sólo aporta el directorio de navegación pública; sus canales
  // nunca se incorporan al selector del monitor de TV Digital Internet.
  async function cargarDirectorio(cfg) {
    var url=new URL(cfg.canalesPublicosUrl);url.searchParams.set('hub','1');
    var datos=await consultar(cfg,url);
    if (!datos || datos.ok!==true || datos.contexto?.app!=='TVD' || datos.contexto?.tipo!=='HUB' || !Array.isArray(datos.directorioEO)) throw new Error('DIRECTORIO_NO_CONFIRMADO');
    return directorio(datos.directorioEO);
  }
  window.TVD_CANALES={cargar:cargar,cargarDirectorio:cargarDirectorio,validar:validar,normalizar:normalizar,directorio:directorio};
})();
