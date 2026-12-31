const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const root=require('node:path').join(__dirname,'..');
function cliente(search, saved=new Map()){const context={window:{TVD_CONFIG:{codigoEOPredeterminado:"EO016"}},location:{search},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},URLSearchParams,URL,Set,AbortController,Date,console};vm.createContext(context);for(const name of ['contexto','store','canales'])vm.runInContext(fs.readFileSync(root+'/js/'+name+'.js','utf8'),context);return context;}
const identidad=n=>({app:'TVD',codigoEO:'EO00'+n,codigoContexto:'EO00'+n+'-TVD-TEST'});
const payload=(n,channels=[])=>({ok:true,ahora:new Date().toISOString(),contexto:identidad(n),eo:{nombre:'Empresa '+n},canales:channels});
test('EO explícita y código validado',()=>{const c=cliente('?eo=EO001');assert.equal(c.window.TVD_CONTEXTO.resolver('?eo=EO001',{}).eo,'EO001');assert.throws(()=>c.window.TVD_CONTEXTO.resolver('?eo=../otra',{}),/EO_INVALIDA/);});
test('catálogo global y otra EO son rechazados',()=>{const c=cliente('');assert.throws(()=>c.window.TVD_CANALES.validar({ok:true,canales:[]},'EO001'),/CONTEXTO_NO_CONFIRMADO/);assert.throws(()=>c.window.TVD_CANALES.validar(payload(2),'EO001'),/CONTEXTO_NO_CONFIRMADO/);assert.equal(c.window.TVD_CANALES.validar(payload(1),'EO001').canales.length,0);});
test('tipos explícitos, sin reservas por numeración; sin señales de contingencia',()=>{const c=cliente(''),x=c.window.TVD_CANALES.validar(payload(1,[{codigo:'CH09',tipo:'VPS',senal:'https://signal.test/live.m3u8'},{codigo:'CH01',tipo:'VIRTUAL',playlistYoutube:'PL123456789'},{codigo:'CH02',tipo:'VPS'}]),'EO001');assert.equal(x.canales.find(x=>x.codigo==='CH09').tipo,'hls');assert.equal(x.canales.find(x=>x.codigo==='CH01').tipo,'youtube');assert.equal(x.canales.find(x=>x.codigo==='CH02').url,'');});
test('programación sincronizada y relación compartida conservadas',()=>{const c=cliente(''),x=c.window.TVD_CANALES.validar(payload(1,[{codigo:'CH07',tipo:'VIRTUAL',relacion:'COMPARTIDO',programacion:{cicloOrigen:'2026-10-13T06:00:00Z',videos:[{id:'abcdefghijk',titulo:'Programa',duracion:30}]}}]),'EO001');assert.equal(x.canales[0].relacion,'COMPARTIDO');assert.equal(x.canales[0].programa.videos[0].duracion,30);});
test('preferencia de canal utiliza APP/EO y no claves CFCX',()=>{const saved=new Map(),c=cliente('?eo=EO001',saved);c.window.CFCX_STORE.setCanalPredeterminado('CH07');assert.equal(c.window.CFCX_STORE.getCanalPredeterminado(),'CH07');assert.equal(cliente('?eo=EO002',saved).window.CFCX_STORE.getCanalPredeterminado(),null);});
test('entrada sin parámetros usa EO016, no el HUB; alias y otras EO respetados',()=>{
 const c=cliente(''),cfg=c.window.TVD_CONFIG,x=c.window.TVD_CONTEXTO.resolver('',cfg);
 assert.equal(x.modo,'EO');assert.equal(x.eo,'EO016');assert.equal(x.principal,true);assert.equal(x.clave,'tvd.TVD.EO016.');
 assert.equal(c.window.TVD_CONTEXTO.resolver('?eo=EO017',cfg).eo,'EO017');
 assert.equal(c.window.TVD_CONTEXTO.resolver('?codigoEO=EO016',cfg).principal,true);
 assert.equal(c.window.TVD_CONTEXTO.resolver('?monitor=1',cfg).eo,'EO016');
 assert.throws(()=>c.window.TVD_CONTEXTO.resolver('',{}),/EO_INVALIDA/);
});
test('la respuesta del HUB no puede alimentar el selector EO016',()=>{
 const c=cliente(''),hub={ok:true,contexto:{app:'TVD',tipo:'HUB'},canales:[{codigo:'CH09',tipo:'VIRTUAL'}]};
 assert.throws(()=>c.window.TVD_CANALES.validar(hub,'EO016'),/CONTEXTO_NO_CONFIRMADO/);
 assert.throws(()=>c.window.TVD_CANALES.validar(hub,''),/CONTEXTO_NO_CONFIRMADO/);
});
test('canal compartido CH10 y directorio son consultas independientes',async()=>{
 const c=cliente(''),cfg={codigoEOPredeterminado:'EO016',canalesPublicosUrl:'https://www.scad.mx/_functions/tvdCanales',timeoutMs:1000};
 c.setTimeout=setTimeout;c.clearTimeout=clearTimeout;
 const urls=[];c.fetch=async url=>{urls.push(new URL(url));return {ok:true,json:async()=>urls.at(-1).searchParams.has('hub')?{ok:true,contexto:{tipo:'HUB',app:'TVD'},canales:[{codigo:'CH09',tipo:'VIRTUAL'}],directorioEO:[{codigoEO:'EO017',nombre:'Foro CX',canalInsignia:{codigo:'CH02',nombre:'Foro CX'}}]}:{ok:true,contexto:{app:'TVD',codigoEO:'EO016',codigoContexto:'EO016-TVD-TVD'},eo:{nombre:'TV Digital Internet'},canales:[{codigo:'CH10',tipo:'VIRTUAL',relacion:'COMPARTIDO'}]}}};
 const x=await c.window.TVD_CANALES.cargar(cfg,c.window.TVD_CONTEXTO.resolver('',cfg));assert.equal(urls[0].searchParams.get('codigoEO'),'EO016');assert.equal(urls[0].searchParams.get('app'),'TVD');assert.equal(urls[0].searchParams.has('hub'),false);
 assert.equal(x.canales.length,1);assert.equal(x.canales[0].codigo,'CH10');assert.equal(x.canales[0].relacion,'COMPARTIDO');
 const d=await c.window.TVD_CANALES.cargarDirectorio(cfg);assert.equal(urls[1].searchParams.get('hub'),'1');assert.equal(d[0].codigoEO,'EO017');assert.equal(d[0].canales,undefined);
});
