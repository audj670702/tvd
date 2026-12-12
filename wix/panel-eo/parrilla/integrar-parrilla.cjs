function integrarParrilla(nucleo, panel, velo, revisionModule) {
  function change(source, before, after) {
    if (source.split(before).length!==2) throw Error('Código base distinto: '+before.slice(0,100));
    return source.replace(before,()=>after);
  }
  const n=(before,after)=>{nucleo=change(nucleo,before,after);};
  const p=(before,after)=>{panel=change(panel,before,after);};
  n('backend/tvdNucleo.js · v2.3.7','backend/tvdNucleo.js · v2.3.8');
  n("import wixData from 'wix-data';", `import wixData from 'wix-data';
${revisionModule}`);
  n('export async function obtenerFilas(codigo) {',`export const revisionesParrilla = crearRepositorioParrilla(wixData, 'TVD_ParrillaRevisiones');

export async function obtenerFilas(codigo, seleccion = 'aire', ahora = Date.now(), estadoRevision) {`);
  n('const r = await wixData.query(COL.PARRILLA).eq(\'canalId\', cod)\n    .ascending(\'orden\').ascending(\'_createdDate\').limit(1000).find(OPC);\nconst filas = r.items.map',`const snapshot = estadoRevision === undefined ? await revisionesParrilla.leer(cod) : estadoRevision;
const revision = seleccion === 'edicion' ? snapshot?.programada : seleccionarParrillaAlAire(snapshot, ahora);
const filasBase = revision?.filas ?? (await wixData.query(COL.PARRILLA).eq('canalId', cod)
    .ascending('orden').ascending('_createdDate').limit(1000).find(OPC)).items;
const filas = filasBase.map`);
  n('const [canal, estado, filas] = await Promise.all([obtenerCanal(cod), obtenerEstadoCanal(cod), obtenerFilas(cod)]);',`const [canal, estado, snapshot] = await Promise.all([obtenerCanal(cod), obtenerEstadoCanal(cod), revisionesParrilla.leer(cod)]);
const filas = await obtenerFilas(cod, 'aire', momento.getTime(), snapshot);
const revision = seleccionarParrillaAlAire(snapshot, momento.getTime());`);
  n("const anclaDesde = fechaValida(estado?.anclaDesde);\nconst posAncla = anclaDesde ? secuencia.findIndex((v) => v.filaId === estado?.anclaEntradaId) : -1;\nlet pos0 = posAncla >= 0 ? posAncla : 0;\nlet t0 = posAncla >= 0 || (canal.tipo==='VIRTUAL'&&!canal.playlistInterna&&!canal.playlistYoutube&&anclaDesde) ? anclaDesde : ORIGEN_CICLO;",`const anclaManual = fechaValida(estado?.anclaDesde);
const usarRevision = revision?.desde != null && (!anclaManual || revision.desde > anclaManual.getTime());
const anclaDesde = usarRevision ? new Date(revision.desde) : anclaManual;
const posAncla = !usarRevision && anclaDesde ? secuencia.findIndex((v) => v.filaId === estado?.anclaEntradaId) : -1;
let pos0 = posAncla >= 0 ? posAncla : 0;
let t0 = usarRevision || posAncla >= 0 || (canal.tipo==='VIRTUAL'&&!canal.playlistInterna&&!canal.playlistYoutube&&anclaDesde) ? anclaDesde : ORIGEN_CICLO;`);
  n('    anclaDesde,\n    vpsRelleno:', '    anclaDesde,\n    anclaManual,\n    vpsRelleno:');
  n('inicioEmision: lt.anclaDesde || null,','inicioEmision: lt.anclaManual || null,');
  n('cicloOrigen:fechaValida(lt.estado?.anclaDesde)||ORIGEN_CICLO,videos:lt.rotada','cicloOrigen:lt.anclaDesde||ORIGEN_CICLO,videos:lt.rotada');

  p('backend/tvdPanel.web.js · v2.7.4','backend/tvdPanel.web.js · v2.7.5');
  p("import wixData from 'wix-data';",`import wixData from 'wix-data';
import { obtenerFilas as obtenerFilasRevision, revisionesParrilla, prepararRevisionParrilla } from 'backend/tvdNucleo';`);
  p('async function op_tvdGuardarFila(admin, datos = {}) {','async function prepararFilaParrilla(datos = {}) {');
  p("if (!registro.titulo) throw new Error('TITULO_REQUERIDO');\nconst id = texto(datos._id, 80);",`if (!registro.titulo) throw new Error('TITULO_REQUERIDO');
return registro;
}
async function op_tvdGuardarFila(admin, datos = {}) {
const cod = normalizarCodigo(datos.canalId);
await exigirParrillaSinRevision(cod);
const registro = await prepararFilaParrilla(datos);
const id = texto(datos._id, 80);`);
  p("async function op_tvdReordenarFilas(admin, canalId, ids = []) {\nconst cod = normalizarCodigo(canalId);", "async function op_tvdReordenarFilas(admin, canalId, ids = []) {\nconst cod = normalizarCodigo(canalId);\nawait exigirParrillaSinRevision(cod);");
  for (const method of ['op_tvdCambiarActiva','op_tvdEliminarFila']) {
    const offset=panel.indexOf('async function '+method);
    const mark="if (!actual) throw new Error('FILA_NO_ENCONTRADA');";
    const index=panel.indexOf(mark,offset)+mark.length;
    if(offset<0||index<mark.length)throw Error('No se encontró '+method);
    panel=panel.slice(0,index)+'\nawait exigirParrillaSinRevision(actual.canalId);'+panel.slice(index);
  }
  p("const fila = await wixData.get(COL.PARRILLA, texto(filaId, 80), OPC);", "const fila = (await obtenerFilasRevision(cod)).find(f=>f._id===texto(filaId,80));");
  p(" if(metodo==='guardarFila'){",` if(metodo==='guardarParrillaBorrador'){
  return guardarParrillaDesdeEO(c,datosEO(args[0]));
 }
 if(metodo==='guardarFila'){`);
  p("'guardarFila','reordenarFilas'","'guardarFila','guardarParrillaBorrador','reordenarFilas'");
  p("  if(!fuenteDirectaVirtual(canal))return op_tvdParrilla(c.admin,args[0]);",`  if(!fuenteDirectaVirtual(canal)){
   const resultado=await op_tvdParrilla(c.admin,args[0]);
   if(canal.enteOperador!==contexto)return resultado;
   const revision=await revisionesParrilla.leer(canal.codigo);
   const original=revision?.programada??await parrillaHeredada(canal.codigo);
   return {
    ...resultado, revisionParrilla:original.revision,
    filasEdicion:revision ? (await obtenerFilasRevision(canal.codigo,'edicion',Date.now(),revision)).map(resumenFila) : resultado.filas,
    vigenciaParrilla:revision?.programada.desde ?? null
   };
  }`);
  p("async function prepararFilaParrilla(datos = {}) {",`async function exigirParrillaSinRevision(codigo) {
 if(await revisionesParrilla.leer(codigo))throw new Error('Edita la parrilla desde el Panel TVD EO y pulsa Guardar.');
}
async function parrillaHeredada(codigo) {
 const filas=await filasOrdenadas(codigo);
 const revision=catCrypto.createHash('sha256').update(JSON.stringify(filas)).digest('hex');
 return {revision,filas,desde:null};
}
async function guardarParrillaDesdeEO(c,d) {
 const canal=await canalEO(c,d.canalId,true);
 exigirParrillaEditable(canal);
 const codigo=canal.codigo;
 const guardado=await revisionesParrilla.guardar(codigo,async estado=>{
  const heredadas=await parrillaHeredada(codigo);
  return prepararRevisionParrilla({
   canalId:codigo,revision:d.revision,filas:d.filas,estado,heredadas,
   resolverCorte:async()=>{
    const linea=await calcularLineaDeTiempo(codigo);
    return {ahora:linea.ahora.getTime(),finVideo:linea.alAire?.videoFin?.getTime()};
   },
   crearId:()=>catCrypto.randomBytes(16).toString('hex'),
   validarFuente:async datos=>{
    const fila={...datosEO(datos),canalId:codigo};
    fila.tipoContenido=texto(fila.tipoContenido,40).toUpperCase();
    if(fila.tipoContenido==='PLAYLIST')await playlistEO(c,await resolverPlaylistId(fila.contenidoId));
    if(fila.tipoContenido==='URL'&&fila.tipoFuente!=='YOUTUBE_PLAYLIST'&&!fila.catalogoId)fila.url=referenciaYoutubeEO(fila.url,false);
    if(fila.catalogoId) {
     const item=await wixData.get(COL.CATALOGO,texto(fila.catalogoId,80),OPC);
     if(!item||item.enteOperador!==c.eo._id)throw new Error('CATALOGO_NO_AUTORIZADO');
    }
    return prepararFilaParrilla(fila);
   }
  });
 });
 return {ok:true,revisionParrilla:guardado.programada.revision,desde:guardado.programada.desde};
}

async function prepararFilaParrilla(datos = {}) {`);
  p(' let agregados=0;for(const x of rows){if(playlist)',` if(canal&&!playlist){
  const revision=await revisionesParrilla.leer(canal.codigo);
  if(revision){
   const filas=revision.programada.filas.map(f=>({id:f._id,publicado:f.publicado!==false,datos:null}));
   rows.forEach((x,i)=>filas.push({id:'draft-'+i,publicado:true,datos:{
    tipoContenido:'URL',titulo:x.titulo,url:'https://www.youtube.com/watch?v='+x.videoId,duracionSegundos:x.duracionSegundos
   }}));
   await guardarParrillaDesdeEO(c,{canalId:canal.codigo,revision:revision.programada.revision,filas});
   return {ok:true,agregados:rows.length};
  }
 }
 let agregados=0;for(const x of rows){if(playlist)`);
  velo=change(velo,"'guardarFila','reordenarFilas'","'guardarFila','guardarParrillaBorrador','reordenarFilas'");
  velo=change(velo,'#htmlPanel · v0.2.17','#htmlPanel · v0.2.18');
  return {nucleo,panel,velo,revisionModule};
}
if(typeof module!=='undefined') module.exports=integrarParrilla;
