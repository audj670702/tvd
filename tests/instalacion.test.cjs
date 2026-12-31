const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),src=fs.readFileSync(path.join(root,'js/install.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),workerSrc=fs.readFileSync(path.join(root,'service-worker.js'),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function eventTarget(o={}){const listeners=new Map();return Object.assign(o,{addEventListener(n,f){let a=listeners.get(n)||[];a.push(f);listeners.set(n,a);},emit(n,e={}){return Promise.all((listeners.get(n)||[]).map(f=>f(e)));}});}
function sw(url){
  const self=eventTarget({registration:{scope:'https://tvd.scad.mx/'},location:{origin:'https://tvd.scad.mx'}});
  vm.runInNewContext(workerSrc,{self,URL,Response,fetch(){throw Error('No network in test')}});
  let response;self.emit('fetch',{request:{url,method:'GET',headers:new Headers()},respondWith(r){response=r}});
  return response;
}
function abrir({url='https://tvd.scad.mx/',ios=false,control=true,fetchManifest=async u=>sw(u),legacy=false}={}){
  const head={children:[],append(e){this.children.push(e)}},target={replaceChildren(){this.replaced=true}};
  const document=eventTarget({head,createElement:()=>({}),getElementById:id=>id==='installSlot'?target:null});
  const registro=eventTarget({controller:control?{}:null,register:async()=>({})});
  const mounts=[],storage=new Map(legacy?[['tvd.instalada.EO017','1']]:[]);
  const window=eventTarget({document,SCAD_PWA_INSTALL:{mount(o){mounts.push(o)}}});window.self=window;window.top=window;
  for(const n of ['config','contexto'])vm.runInNewContext(fs.readFileSync(path.join(root,'js/'+n+'.js'),'utf8'),{window,URLSearchParams});
  vm.runInNewContext(src,{window,document,navigator:{userAgent:ios?'iPhone':'Android',serviceWorker:registro},location:new URL(url),URL,URLSearchParams,fetch:fetchManifest,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
  return {head,document,window,registro,mounts,storage,target};
}
test('HEAD: SYS compartido captura antes que adaptador; no hay diálogo manual ni duplicado de UI',()=>{
  const common='https://app.scad.mx/shared/pwa/instalacion/v0.1.2/install.js';
  assert.ok(html.indexOf(common)>0&&html.indexOf(common)<html.indexOf('./js/install.js?v=0.4.34'));
  assert.ok(html.indexOf('./js/install.js?v=0.4.34')<html.indexOf('</head>'));
  assert.doesNotMatch(html,/id="installDialog"|id="installInstructions"/);
  assert.doesNotMatch(src,/beforeinstallprompt|\.prompt\(|showModal/);
  assert.match(html,/id="installSlot"/);
});
test('entrada principal: mantiene ID estático y monta identidad EO016 confirmada',async()=>{
  const a=abrir();assert.equal(a.head.children[0].href,'https://tvd.scad.mx/manifest.webmanifest');
  const m=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));assert.equal(m.id,'./');assert.equal(m.start_url,'./#/inicio');assert.equal(m.name,'TV Digital Internet');
  a.storage.set('scad.pwa.instalada.TVD.HUB','1');
  await a.document.emit('DOMContentLoaded');assert.equal(a.mounts.length,0);
  await a.window.emit('tvd-identidad',{detail:{nombre:'Otra EO',eo:'EO017',confirmada:true}});assert.equal(a.mounts.length,0);
  await a.window.emit('tvd-identidad',{detail:{nombre:'TV Digital Internet',eo:'EO016',confirmada:true}});
  assert.equal(a.mounts.length,1);assert.equal(a.mounts[0].context,'EO016');assert.equal(a.storage.get('scad.pwa.instalada.TVD.EO016'),'1');
});
test('EO: espera identidad confirmada y controlador sin anunciar HUB',async()=>{
  const a=abrir({url:'https://tvd.scad.mx/?eo=EO017',control:false,legacy:true});
  await a.window.emit('tvd-identidad',{detail:{nombre:'TV Digital',eo:'EO017',confirmada:false}});
  assert.equal(a.head.children.length,0);assert.equal(a.mounts.length,0);
  await a.window.emit('tvd-identidad',{detail:{nombre:'Canal Foro CX',eo:'EO017',confirmada:true}});
  assert.equal(a.head.children.length,0);
  a.registro.controller={};await a.registro.emit('controllerchange');await flush();
  assert.equal(a.head.children.length,1);assert.ok(a.head.children[0].href.startsWith('https://tvd.scad.mx/manifest-eo.webmanifest?'));
  assert.equal(a.mounts.length,1);assert.equal(a.mounts[0].context,'EO017');assert.equal(a.mounts[0].name,'Canal Foro CX');
  assert.equal(a.storage.get('scad.pwa.instalada.TVD.EO017'),'1');
  await a.window.emit('tvd-identidad',{detail:{nombre:'Canal Foro CX',eo:'EO017',confirmada:true}});
  assert.equal(a.head.children.length,1);assert.equal(a.mounts.length,1);
});
test('EO: respuesta de manifest distinta se rechaza; iOS conserva acceso al tutorial',async()=>{
  const a=abrir({url:'https://tvd.scad.mx/?codigoEO=EO017',fetchManifest:async()=>new Response(JSON.stringify({id:'https://tvd.scad.mx/'}))});
  await a.window.emit('tvd-identidad',{detail:{nombre:'Canal Foro CX',eo:'EO017',confirmada:true}});await flush();
  assert.equal(a.head.children.length,0);assert.equal(a.mounts.length,0);
  const b=abrir({url:'https://tvd.scad.mx/?eo=EO017',ios:true,control:false});
  await b.window.emit('tvd-identidad',{detail:{nombre:'Canal Foro CX',eo:'EO017',confirmada:true}});
  assert.equal(b.mounts.length,1);assert.equal(b.mounts[0].context,'EO017');
});
test('Service worker: identidad, URL de inicio y scope correctos; invalidación de EO incorrecta',async()=>{
  const u='https://tvd.scad.mx/manifest-eo.webmanifest?eo=EO017&nombre=Canal+Foro+CX';
  const response=await sw(u);assert.equal(response.status,200);assert.equal(response.headers.get('Content-Type'),'application/manifest+json');
  const m=await response.json();assert.equal(m.name,'Canal Foro CX');assert.equal(m.id,'https://tvd.scad.mx/?eo=EO017');assert.equal(m.start_url,m.id+'#/inicio');assert.equal(m.scope,'https://tvd.scad.mx/');
  assert.deepEqual(m.icons.map(x=>x.sizes),['192x192','512x512']);
  assert.equal((await sw('https://tvd.scad.mx/manifest-eo.webmanifest?eo=INVALID')).status,400);
});
test('monitor distribuido y enlaces inválidos no montan instalación',async()=>{
  for(const url of ['https://tvd.scad.mx/?monitor=1&eo=EO017','https://tvd.scad.mx/?eo=bad']){
    const a=abrir({url});await a.document.emit('DOMContentLoaded');await a.window.emit('tvd-identidad',{detail:{nombre:'Canal',eo:'EO017',confirmada:true}});
    assert.equal(a.head.children.length,0);assert.equal(a.mounts.length,0);
  }
});

