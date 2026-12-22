const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
function abrir(){
  const dom=new JSDOM('<div id="monitor"></div>',{url:'https://tvd.scad.mx/',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window;
  w.HTMLMediaElement.prototype.play=()=>Promise.resolve();
  w.HTMLMediaElement.prototype.pause=function(){};
  w.HTMLMediaElement.prototype.load=function(){};
  w.HTMLMediaElement.prototype.canPlayType=()=> 'probably';
  for(const n of ['superposiciones','canales','monitor']) w.eval(fs.readFileSync(__dirname+'/../js/'+n+'.js','utf8'));
  return dom;
}
function ficha(texto='Noticias'){
 const r={tipo:'texto',visible:true,texto,x:10,y:65,ancho:80,alto:10};
 return {version:1,habilitado:true,vigenteHasta:new Date(Date.now()+180000).toISOString(),identidad:[{...r,texto:'Identidad',y:12}],operativa:[r]};
}
test('contrato: autorización, vigencia, geometría, tipos permitidos y URLs',()=>{
 const dom=abrir(),s=dom.window.TVD_SUPERPOSICIONES;
 try{
  const f=ficha();
  assert.equal(s.normalizar({...f,habilitado:false},0),null);
  assert.equal(s.normalizar({...f,vigenteHasta:new Date(Date.now()-100).toISOString()},0),null);
  assert.equal(s.normalizar({...f,vigenteHasta:new Date(Date.now()+600000).toISOString()},0),null);
  const r=f.operativa[0];f.operativa.push({...r,tipo:'html'},{...r,x:98},{...r,tipo:'imagen',url:'javascript:alert(1)'},{...r,visible:false});
  assert.equal(s.normalizar(f,0).operativa.length,1);
 } finally {dom.window.close();}
});
test('control de capas: texto literal, activación temporal, vigencia y limpieza',()=>{
 const dom=abrir(),w=dom.window,s=w.TVD_SUPERPOSICIONES,layer=new s.Capa(w.document.querySelector('#monitor'));
 try{
  const f=ficha('<img src=x onerror=alert(1)>');
  f.operativa.push({...f.operativa[0],texto:'Futuro',desde:new Date(Date.now()+50000).toISOString()});
  const datos=s.normalizar(f,0);
  layer.actualizar(datos);assert.equal(layer.el.querySelectorAll('.tv-superposicion').length,2);
  assert.equal(layer.el.querySelector('img'),null);assert(layer.el.textContent.includes('<img src=x'));
  layer.actualizar({...datos,vence:Date.now()-1});
  assert.equal(layer.el.hidden,true);assert.equal(layer.timer,null);
 } finally{layer.destroy();dom.window.close();}
});
test('monitor HLS / virtual: actualizar superposición sin remontar medio y limpiar al sintonizar',()=>{
 const dom=abrir(),w=dom.window;
 let monitor;
 try {
  const canales=w.TVD_CANALES.normalizar([
   {codigo:'CH02',tipo:'VPS',rutaHls:'https://signal.test/live.m3u8',superposiciones:ficha()},
   {codigo:'CH03',tipo:'VIRTUAL',programacion:{cicloOrigen:new Date().toISOString(),videos:[{id:'abcdefghijk',duracion:800}]}},
  ],0);
  monitor=new w.CFCXMonitor(w.document.querySelector('#monitor'),{canales,inicial:'02'});
  const media=monitor.media;
  const identidad=monitor._superposiciones.el.querySelector('[data-nivel=identidad]');
  assert(media);assert.equal(monitor._superposiciones.el.querySelectorAll('.tv-superposicion').length,2);
  const cambios=canales.map(c=>c.codigo==='CH02'?{...c,superposiciones:w.TVD_SUPERPOSICIONES.normalizar(ficha('Cambio'),0)}:c);
  monitor.actualizarCanales(cambios);
  assert.equal(monitor.media,media);assert.equal(monitor._superposiciones.el.querySelector('[data-nivel=identidad]'),identidad);assert(monitor._superposiciones.el.textContent.includes('Cambio'));
  monitor.sintonizar(1,false); assert.equal(monitor._superposiciones.el.hidden,true);
  const virtual=monitor.media;
  monitor.actualizarCanales(cambios.map(c=>c.codigo==='CH03'?{...c,superposiciones:w.TVD_SUPERPOSICIONES.normalizar(ficha(),0)}:c));
  assert.equal(monitor.media,virtual);assert.equal(monitor._superposiciones.el.querySelectorAll('.tv-superposicion').length,2);
  monitor.actualizarCanales(cambios);assert.equal(monitor._superposiciones.el.hidden,true);
 } finally {monitor?.destroy();dom.window.close();}
});
