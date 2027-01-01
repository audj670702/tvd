/* Solo la interfaz. Sin catálogos, permisos, datos EO ni contenido audiovisual. */
const CACHE='tvd-app-v0.4.35';
const SHELL=['./index.html','./css/app.css?v=0.4.35','./css/contexto.css?v=0.4.35','./css/superposiciones.css?v=0.4.35','./js/superposiciones.js?v=0.4.35','./js/config.js?v=0.4.35','./js/contexto.js?v=0.4.35','./js/store.js?v=0.4.35','./js/canales.js?v=0.4.35','./js/monitor.js?v=0.4.35','./js/install.js?v=0.4.35','./js/revista.js?v=0.4.35','./js/audiencia.js?v=0.4.35','./js/app.js?v=0.4.35','./manifest.webmanifest','./assets/icon.svg','./assets/tvd-install-180-v3.png?v=0.4.35','./assets/tvd-install-192-v3.png?v=0.4.35','./assets/tvd-install-512-v3.png?v=0.4.35'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tvd-app-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Sólo manifiestos públicos: la identidad EO es la del enlace, no un permiso.
function manifestEO(url){
  const eo=url.searchParams.get('eo')||'',nombre=(url.searchParams.get('nombre')||'TV Digital').trim().slice(0,100)||'TV Digital';
  if(!/^EO\d{3,}(?:-TVD-[A-Za-z0-9_-]+)?$/.test(eo))return new Response('',{status:400});
  const base=new URL(self.registration.scope),start=new URL(base.href);start.searchParams.set('eo',eo);
  const m={related_applications:[{platform:'webapp',url:url.href}],id:start.href,name:nombre,short_name:nombre.slice(0,20),start_url:start.href+'#/inicio',scope:base.href,display:'standalone',background_color:'#0E0F13',theme_color:'#0E0F13',lang:'es-MX',icons:[192,512].map(n=>({src:new URL('assets/tvd-install-'+n+'-v3.png?v=0.4.35',base).href,sizes:n+'x'+n,type:'image/png',purpose:'any'}))};
  return new Response(JSON.stringify(m),{headers:{'Content-Type':'application/manifest+json','Cache-Control':'no-store'}});
}
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin||e.request.headers.has('range'))return;
  if(u.pathname===new URL('manifest-eo.webmanifest',self.registration.scope).pathname){e.respondWith(manifestEO(u));return;}
  const relative='./'+u.pathname.slice(new URL(self.registration.scope).pathname.length)+u.search;
  if(e.request.mode!=='navigate'&&!SHELL.includes(relative))return;
  e.respondWith(fetch(e.request).catch(()=>caches.match(e.request.mode==='navigate'?'./index.html':e.request).then(r=>r||Response.error())));
});


