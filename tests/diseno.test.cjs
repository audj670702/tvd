const {JSDOM}=require('jsdom');
const fs=require('fs'),assert=require('assert/strict'),path=require('path');
const root=path.join(__dirname,'..');
async function abrir(eo,fallo=false,falloDirectorio=false){
 const dom=new JSDOM(fs.readFileSync(root+'/index.html','utf8'),{url:'https://tvd.scad.mx/'+(eo?'?eo='+eo:''),runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
 w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.scrollTo=()=>{};
 w.URL.createObjectURL=()=> 'blob:https://tvd.scad.mx/test';w.URL.revokeObjectURL=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 w.HTMLMediaElement.prototype.play=()=>Promise.resolve();w.HTMLMediaElement.prototype.pause=function(){};w.HTMLMediaElement.prototype.load=function(){};w.HTMLMediaElement.prototype.canPlayType=()=> 'probably';
 const peticiones=[];w.fetch=async url=>{
   const u=new URL(url,w.location.href);peticiones.push(u);
   if(u.href.includes('cfcxRevista')||u.href.includes('revista-inicial'))return {ok:true,json:async()=>({articulos:[{id:'editorial',titulo:'Artículo editorial compartido',fecha:'2026-11-14',resumen:'Contenido aprobado',portadaDisenada:'https://images.test/portada.png',audioUrl:'https://audio.test/articulo.mp3',publicacionUrl:'https://www.scad.mx/post/editorial',enBanner:true}]})};
   if(u.searchParams.get('hub')==='1')return {ok:!falloDirectorio,json:async()=>({ok:true,contexto:{app:'TVD',tipo:'HUB'},directorioEO:[{codigoEO:'EO013',nombre:'Empresa Uno',logo:'https://images.test/uno.png',canalInsignia:{codigo:'CH01',nombre:'Insignia Uno'}},{codigoEO:'EO015',nombre:'De Tocho Morocho',canalInsignia:{codigo:'CH07',nombre:'De Tocho Morocho'}}],canales:[{codigo:'CH09',tipo:'VIRTUAL',nombre:'SOLO HUB'}]})};
   const solicitado=u.searchParams.get('codigoEO');assert.equal(solicitado,eo||'EO016');
   return {ok:true,json:async()=>fallo?{ok:true,canales:[]}:{ok:true,ahora:new Date().toISOString(),contexto:{app:'TVD',codigoEO:solicitado,codigoContexto:solicitado+'-TVD-DEMO'},eo:{nombre:eo?'Empresa de prueba':'TV Digital Internet',logo:'https://images.test/eo.png'},canales:[{codigo:'CH01',tipo:'VPS',senal:'https://signal.test/live.m3u8',nombre:eo?'Canal Uno':'TV Digital Internet',esInsigniaEO:!eo},{codigo:'CH07',tipo:'VPS',senal:'https://signal.test/dos.m3u8',nombre:'Canal Siete',esInsigniaEO:!!eo},...(!eo?[{codigo:'CH10',tipo:'VIRTUAL',nombre:'Canal CH10',relacion:'COMPARTIDO'}]:[])]}};
 };

 let errores=[];w.addEventListener('error',e=>errores.push(e.error));w.console.warn=()=>{};
 for(const name of ['config','contexto','store','canales','monitor','install','revista','app'])w.eval(fs.readFileSync(root+'/js/'+name+'.js','utf8'));
 await new Promise(r=>setTimeout(r,30));assert.equal(errores.length,0,String(errores));return dom;
}
(async()=>{
 for(const eo of ['', 'EO013']){
  const dom=await abrir(eo),w=dom.window,d=w.document;
  assert.equal(d.querySelector('#sessionLink').textContent,'TVD HUB');assert.equal(d.querySelector('#sessionLink').href,'https://www.scad.mx/tvdigital');if(eo){assert.equal(d.querySelector('.wordmark .context-logo').src,'https://images.test/eo.png');assert(d.querySelector('.wordmark .context-name').textContent.includes('CANAL SIETE'));}assert(d.querySelector('.revista-home').textContent.includes('Artículo editorial compartido'));assert.equal(d.querySelector('.revista-home audio').src,'https://audio.test/articulo.mp3');assert.equal(d.querySelector('.revista-home-cover').href,'https://www.scad.mx/post/editorial');assert.equal(d.querySelectorAll('.tabbar a').length,6);assert(d.querySelector('.revista-home'));assert(d.querySelector('#monitor .tv-screen'));assert.equal(d.querySelector('#codigoEO'),null);assert.equal(d.querySelector('#login'),null);
  if(!eo){
   assert(d.querySelector('.wordmark').textContent.includes('TV DIGITAL INTERNET'));
   const lista=d.querySelector('[data-role="channel-list"]');assert(lista.textContent.includes('Canal CH10'));assert(!lista.textContent.includes('SOLO HUB'));
   assert.equal(new URL(d.querySelector('#openMonitor').href).searchParams.get('monitor'),'1');
   d.querySelector('#abrirCanalesEO').click();assert.equal(d.querySelector('#canalesEO').hidden,false);assert.equal(d.querySelector('#abrirCanalesEO').textContent,'Canales insignia');assert.equal(d.querySelector('dialog#canalesEO'),null);assert.equal(d.querySelector('#abrirCanalesEO').getAttribute('aria-expanded'),'true');assert.equal(d.querySelector('#listaCanalesEO .channel-code').textContent,'CH01');assert.equal(d.querySelector('#listaCanalesEO .channel-name').textContent,'Insignia Uno');assert.equal(d.querySelector('#listaCanalesEO .flagship-logo img').src,'https://images.test/uno.png');assert.equal(d.querySelectorAll('#listaCanalesEO .row').length,2);
   d.querySelector('#buscarCanalEO').value='Tocho';d.querySelector('#buscarCanalEO').dispatchEvent(new w.Event('input'));assert.equal(d.querySelectorAll('#listaCanalesEO .row').length,1);
   const enlace=d.querySelector('#listaCanalesEO .row');assert.equal(enlace.tagName,'A');assert.equal(new URL(enlace.href).searchParams.get('eo'),'EO015');assert.equal(w.location.search,'');assert(d.querySelector('[data-role=osd]').textContent.includes('01'));d.querySelector('#limpiarCanalEO').click();assert.equal(d.querySelectorAll('#listaCanalesEO .row').length,2);d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));assert(d.querySelector('#canalesEO').hidden);d.querySelector('#abrirCanalesEO').click();d.body.click();assert(d.querySelector('#canalesEO').hidden);
  }else{
   assert(d.querySelector('.wordmark').textContent.includes('CANAL SIETE'));
   assert(d.querySelector('[data-role=osd]').textContent.includes('07'));
   assert.equal(new URL(d.querySelector('.context-direction a').href).search,'');assert(d.querySelector('.context-direction a').classList.contains('context-toggle'));assert(d.querySelector('.context-direction a').textContent.includes('TV Digital Internet'));
  }
  for(const route of ['revista','videoteca','arcade','mi']){w.location.hash='/'+route;await new Promise(r=>setTimeout(r,20));assert(d.querySelector('#view .h1'));assert.equal(d.querySelector('#login'),null);if(route==='revista'){assert(d.querySelector('#hemerotecaLista').textContent.includes('Artículo editorial compartido'));d.querySelector('#buscarRevista').value='sin coincidencias';d.querySelector('#buscarRevista').dispatchEvent(new w.Event('input'));assert(!d.querySelector('#hemerotecaLista').textContent.includes('Artículo editorial compartido'));}}
  if(eo){assert.equal(d.querySelector('.identity-channel-logo img').src,'https://images.test/eo.png');assert.equal(d.querySelector('.idcard .channel-code').textContent,'CH07');}d.querySelector('[data-theme=light]').click();assert.equal(d.documentElement.getAttribute('data-theme'),'light');dom.window.close();
 }
 const dom=await abrir('',true);assert(dom.window.document.querySelector('.revista-home').textContent.includes('Artículo editorial compartido'));assert(dom.window.document.querySelector('#canalesEstado').textContent.includes('No se pudieron cargar'));assert.equal(dom.window.document.querySelector('#codigoEO'),null);assert(!dom.window.document.querySelector('[data-role="channel-list"]').textContent.includes('SOLO HUB'));dom.window.close();
 const sinDirectorio=await abrir('',false,true);assert(sinDirectorio.window.document.querySelector('[data-role="channel-list"]').textContent.includes('Canal CH10'));sinDirectorio.window.close();
 assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(root+'/css/app.css')).digest('hex'),'4982d9949af81278c9830e841d2b1ca773edcf84fae0aab2cf6958f082dafdd7');
 console.log('PASS: CSS TVD vigente sin cambios; cabecera, monitor y revista; cinco pestañas y acceso al monitor; EO016/EO explícita sin login/código; directorio separado; CH10 compartido; enlace al portal Wix y regreso a TV Digital Internet; rutas, tema y estados de error.');
})().catch(e=>{console.error(e);process.exit(1)});

