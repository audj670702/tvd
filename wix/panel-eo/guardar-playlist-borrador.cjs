function backendPlaylist(source) {
 function change(a,b) {
  if(source.split(a).length!==2)throw Error('Base distinta: '+a);
  source=source.replace(a,()=>b);
 }
 change('backend/tvdPanel.web.js · v2.7.5','backend/tvdPanel.web.js · v2.7.6');
 change("if(metodo==='guardarPlaylist'){const d=datosEO(args[0]);if(d._id)await playlistEO(c,d._id);", "if(metodo==='guardarPlaylist'){const d=datosEO(args[0]);if(d.borrador)return guardarPlaylistCompletaEO(c,d);if(d._id)await playlistEO(c,d._id);");
 change("  const d=datosEO(args[0]);await playlistEO(c,d.playlistId);if(d._id)await elementoEO(c,d._id);",`  const d=datosEO(args[0]);
  if(d.borradorNuevo===true && d.soloConsultar===true && d.origenContenido==='PLAYLIST_YOUTUBE'){
   const id=referenciaYoutubeEO(d.referenciaVideo||d.url,true);
   const videos=await consultarPlaylistYoutubeEO('https://www.youtube.com/playlist?list='+id);
   return {ok:true,videos,total:videos.length,duracionSegundos:videos.reduce((s,v)=>s+v.duracionSegundos,0)};
  }
  await playlistEO(c,d.playlistId);if(d._id)await elementoEO(c,d._id);`);
 change('async function op_tvdGuardarElemento(admin, datos = {}) {','function prepararElementoPlaylist(datos = {}) {');
 change("if (registro.duracionSegundos <= 0) throw new Error('DURACION_REQUERIDA');\nconst id = texto(datos._id, 80);",`if (registro.duracionSegundos <= 0) throw new Error('DURACION_REQUERIDA');
return registro;
}
async function op_tvdGuardarElemento(admin, datos = {}) {
const registro=prepararElementoPlaylist(datos);
const id = texto(datos._id, 80);`);
 change('async function op_tvdGuardarPlaylist(admin, datos = {}) {',`async function guardarPlaylistCompletaEO(c,datos){
 const nombre=texto(datos.nombre,120),descripcion=texto(datos.descripcion,1000);
 if(!nombre)throw new Error('Escribe el nombre de la playlist.');
 if(!/^[a-f0-9-]{32,36}$/i.test(String(datos.borrador))||!Array.isArray(datos.elementos)||datos._id)throw new Error('Borrador de playlist inválido.');
 const firma=catCrypto.createHash('sha256').update(JSON.stringify([c.eo._id,datos.borrador,nombre,descripcion,datos.elementos])).digest('hex');
 const id='ply-'+firma.slice(0,32);
 const existe=await catGet(COL.PLAYLISTS,id);
 if(existe){
  if(existe.enteOperador!==c.admin.enteOperador)throw new Error('Playlist no autorizada.');
  return {ok:true,playlist:existe};
 }
 const registros=await Promise.all(datos.elementos.map(async (entrada,i)=>{
  const d=datosEO(entrada),externa=d.origenContenido==='PLAYLIST_YOUTUBE';
  const referencia=referenciaYoutubeEO(d.referenciaVideo||d.url,externa);
  const url=externa?'https://www.youtube.com/playlist?list='+referencia:referencia;
  const duracionSegundos=externa?(await consultarPlaylistYoutubeEO(url)).reduce((total,v)=>total+v.duracionSegundos,0):d.duracionSegundos;
  return {
   ...prepararElementoPlaylist({...d,playlistId:id,titulo:texto(d.titulo,180)||(externa?'Playlist de YouTube':''),tipoFuente:externa?'YOUTUBE_PLAYLIST':'YOUTUBE',referenciaVideo:url,duracionSegundos}),
   _id:id+'-'+i,orden:i+1,registroElemento:'PLE-'+firma.slice(0,20)+'-'+i
  };
 }));
 // La playlist se vuelve visible al insertar su registro, después de persistir todos los elementos.
 // Los IDs deterministas permiten reintentar la misma operación sin crear duplicados.
 for(const registro of registros){
  try{await wixData.insert(COL.ELEMENTOS,registro,ESCRITURA);}
  catch(error){if(!(await catGet(COL.ELEMENTOS,registro._id)))throw error;}
 }
 const playlist={
  _id:id,enteOperador:c.admin.enteOperador,nombre,descripcion,activa:true,repetir:true,orden:1,
  fechaActualizacion:new Date(),registroPlaylist:'PLY-'+firma.slice(0,20)
 };
 try{return {ok:true,playlist:await wixData.insert(COL.PLAYLISTS,playlist,ESCRITURA)};}
 catch(error){
  const guardada=await catGet(COL.PLAYLISTS,id);
  if(!guardada||guardada.enteOperador!==c.admin.enteOperador)throw error;
  return {ok:true,playlist:guardada};
 }
}
async function op_tvdGuardarPlaylist(admin, datos = {}) {`);
 return source;
}
if(typeof module!=='undefined')module.exports=backendPlaylist;
