/* TVD v0.4.30: adaptador de identidad y manifiesto; UI y ejecución pertenecen a SYS. */
(function(){
  'use strict';
  const params=new URLSearchParams(location.search), eo=(params.get('eo')||params.get('codigoEO')||'').trim();
  const monitor=params.get('monitor')==='1'||window.self!==window.top;
  const valid=!eo||/^EO\d{3,}(?:-TVD-[A-Za-z0-9_-]+)?$/.test(eo);
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const base=new URL('./',location.href);
  let manifestLink=null,identity=null,mounted=false,checking=false,checkAgain=false;
  function linkManifest(url){
    if(manifestLink)return;
    manifestLink=document.createElement('link');manifestLink.rel='manifest';manifestLink.href=url;
    document.head.append(manifestLink);
  }
  if(!monitor&&valid&&!eo)linkManifest(new URL('manifest.webmanifest',base).href);

  function mount(){
    if(mounted||monitor||!valid||!identity||(!manifestLink&&!ios))return;
    const target=document.getElementById('installSlot');
    if(!target||!window.SCAD_PWA_INSTALL)return;
    const context=eo||'HUB',key='scad.pwa.instalada.TVD.'+encodeURIComponent(context),legacy='tvd.instalada.'+context;
    try{if(localStorage.getItem(legacy)==='1'&&!localStorage.getItem(key))localStorage.setItem(key,'1');localStorage.removeItem(legacy);}catch(_){}
    target.replaceChildren();
    window.SCAD_PWA_INSTALL.mount({target,app:'TVD',context,name:identity});
    mounted=true;
  }
  // No se anuncia el manifiesto HUB en un enlace EO. La respuesta EO se
  // genera únicamente en el service worker controlador, con URL HTTPS propia.
  async function checkManifest(){
    if(!eo||monitor||!valid||!identity||manifestLink||!navigator.serviceWorker?.controller)return;
    if(checking){checkAgain=true;return;}
    checking=true;
    try{
      const url=new URL('manifest-eo.webmanifest',base);
      url.searchParams.set('eo',eo);url.searchParams.set('nombre',identity);
      const result=await fetch(url.href,{cache:'no-store'});
      if(!result.ok)return;
      const m=await result.json(),start=new URL(base.href);start.searchParams.set('eo',eo);
      if(m.id!==start.href||m.start_url!==start.href+'#/inicio'||m.scope!==base.href)return;
      linkManifest(url.href);mount();
    }catch(_){}finally{
      checking=false;if(checkAgain){checkAgain=false;checkManifest();}
    }
  }
  if('serviceWorker' in navigator){
    navigator.serviceWorker.addEventListener('controllerchange',checkManifest);
    navigator.serviceWorker.register(new URL('service-worker.js',base).href).then(checkManifest).catch(()=>{});
  }
  if(monitor||!valid)return;
  if(!eo){identity='TV Digital';document.addEventListener('DOMContentLoaded',mount);}
  else window.addEventListener('tvd-identidad',function(e){
    if(identity||e.detail?.confirmada!==true||e.detail?.eo!==eo)return;
    identity=String(e.detail.nombre||'TV Digital').trim().slice(0,100)||'TV Digital';
    if(ios)mount();
    checkManifest();
  });
})();
