function actualizarBackendPlaylist(source){
 function change(a,b){if(source.split(a).length!==2)throw Error('Base distinta: '+a);source=source.replace(a,()=>b);}
 change('backend/tvdPanel.web.js · v2.7.7','backend/tvdPanel.web.js · v2.7.8');
 change("return {elementos:await resumenElementosEO(elementos)};","return {elementos:await resumenElementosEO(elementos),revisionPlaylist:firmaElementosPlaylist(elementos)};");
 change("if(d.borrador)return guardarPlaylistCompletaEO(c,d);","if(d.borrador&&d._id)return guardarEdicionPlaylistEO(c,d);if(d.borrador)return guardarPlaylistCompletaEO(c,d);");
 change('async function guardarPlaylistCompletaEO(c,datos){',`function firmaElementosPlaylist(elementos){
 return catCrypto.createHash('sha256').update(JSON.stringify(elementos.map(e=>[
  e._id,e.titulo,e.descripcion,e.tipoFuente,e.referenciaVideo,e.imagenPortada,e.duracionSegundos,e.activo,e.orden
 ]))).digest('hex');
}
async function guardarEdicionPlaylistEO(c,d){
 const playlist=await playlistEO(c,d._id);
 const nombre=texto(d.nombre,120);
 if(!nombre||!Array.isArray(d.elementos))throw new Error('Completa los datos de la playlist.');
 const llave='playlist-edit-'+playlist._id;
 try{await wixData.insert(CAT_CONFIG,{_id:llave},ESCRITURA);}
 catch(error){
  if(await catGet(CAT_CONFIG,llave))throw new Error('Ya hay un guardado en curso para esta playlist.');
  throw error;
 }
 try{
  const actuales=await listarCompleto(wixData.query(COL.ELEMENTOS).eq('playlistId',playlist._id).ascending('orden'));
  if(d.revisionPlaylist!==firmaElementosPlaylist(actuales))throw new Error('La playlist cambió en otra sesión. Actualiza antes de guardar.');
  const existentes=new Map(actuales.map(e=>[e._id,e]));
  const ids=new Set();
  const nuevos=[];
  for(const [i,entrada] of d.elementos.entries()){
   const fila=datosEO(entrada),id=texto(fila._id,80),anterior=existentes.get(id);
   if(!id||ids.has(id)||(!anterior&&!/^draft-\\d+$/.test(id)))throw new Error('Hay elementos inválidos o repetidos.');
   ids.add(id);
   const orden=i+1;
   if(anterior&&!fila.modificado){
    nuevos.push({...anterior,orden,activo:fila.activo!==false});
    continue;
   }
   const externa=fila.origenContenido==='PLAYLIST_YOUTUBE';
   const referencia=referenciaYoutubeEO(fila.referenciaVideo||fila.url,externa);
   const url=externa?'https://www.youtube.com/playlist?list='+referencia:referencia;
   const duracionSegundos=externa?(await consultarPlaylistYoutubeEO(url)).reduce((s,v)=>s+v.duracionSegundos,0):fila.duracionSegundos;
   const generado='ple-'+catCrypto.randomBytes(16).toString('hex');
   nuevos.push({...anterior,...prepararElementoPlaylist({
    ...fila,playlistId:playlist._id,tipoFuente:externa?'YOUTUBE_PLAYLIST':'YOUTUBE',referenciaVideo:url,duracionSegundos
   }),_id:anterior?._id||generado,orden,registroElemento:anterior?.registroElemento||generado});
  }
  const compensaciones=[];
  try{
   for(const fila of nuevos){
    const anterior=existentes.get(fila._id);
    if(anterior&&firmaElementosPlaylist([anterior])===firmaElementosPlaylist([fila]))continue;
    if(anterior){
     await wixData.update(COL.ELEMENTOS,fila,ESCRITURA);
     compensaciones.push(()=>wixData.save(COL.ELEMENTOS,anterior,ESCRITURA));
    }else{
     await wixData.insert(COL.ELEMENTOS,fila,ESCRITURA);
     compensaciones.push(()=>wixData.remove(COL.ELEMENTOS,fila._id,ESCRITURA));
    }
   }
   for(const fila of actuales){
    if(ids.has(fila._id))continue;
    await wixData.remove(COL.ELEMENTOS,fila._id,ESCRITURA);
    compensaciones.push(()=>wixData.save(COL.ELEMENTOS,fila,ESCRITURA));
   }
   const guardada=await wixData.update(COL.PLAYLISTS,{...playlist,nombre,descripcion:texto(d.descripcion,1000),fechaActualizacion:new Date()},ESCRITURA);
   return {ok:true,playlist:guardada};
  }catch(error){
   for(const restaurar of compensaciones.reverse()){
    try{await restaurar();}
    catch(falla){console.error('No se pudo restaurar un elemento de playlist',falla?.code);}
   }
   throw error;
  }
 }finally{
  try{await wixData.remove(CAT_CONFIG,llave,ESCRITURA);}
  catch(error){console.error('No se pudo liberar la edición de playlist',error?.code);}
 }
}
async function guardarPlaylistCompletaEO(c,datos){`);
 return source;
}
if(typeof module!=='undefined')module.exports=actualizarBackendPlaylist;
