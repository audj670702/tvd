function actualizarImportacionCatalogo(source){
 const start=source.indexOf('async function catImportar(c,d){');
 const end=source.indexOf('async function catSeleccion',start);
 if(start<0||end<0||!source.slice(start,end).includes('No deduplicar'))throw Error('No coincide la función de importación');
 const updated=`async function catImportar(c,d){
 await catExigir(c);
 if(!Array.isArray(d.videos)||!d.videos.length)catError('Selecciona los videos que deseas importar.');
 const ids=[...new Set(d.videos.map(catVideoId))];
 const llave='import-'+c.eo._id;
 try{await wixData.insert(CAT_CONFIG,{_id:llave},ESCRITURA);}
 catch(error){
  if(await catGet(CAT_CONFIG,llave))catError('Ya hay una importación en curso. Inténtalo cuando termine.');
  throw error;
 }
 try{
  const filas=await catItems(c);
  const existentes=new Set(filas.map(x=>x.videoId));
  const nuevos=ids.filter(id=>!existentes.has(id));
  const omitidos=d.videos.length-nuevos.length;
  if(!nuevos.length)return {ok:true,creados:0,omitidos,mensaje:'La selección ya está en tu Catálogo.'};
  const ocupados=new Set(filas.map(x=>x.slot));
  const libres=Array.from({length:CAT_CUPO},(_,i)=>i+1).filter(slot=>!ocupados.has(slot));
  if(nuevos.length>libres.length)catError('La selección supera el cupo disponible.');
  const {token}=await catYTToken(c),map=await catVideos(token,nuevos);
  if(nuevos.some(id=>!map.get(id)?.disponible))catError('Hay videos que no están disponibles para reproducir. Revisa la selección.');
  let creados=0;
  for(const videoId of nuevos){
   const slot=libres.shift();
   await wixData.insert(CAT_COL,{_id:c.eo._id+'-'+slot,eoId:c.eo._id,slot,...map.get(videoId),actualizadoEn:new Date(),clasificacion:'',etiquetas:''},ESCRITURA);
   creados++;
  }
  const aviso=omitidos?' Se omitieron '+omitidos+' selecciones repetidas.':'';
  return {ok:true,creados,omitidos,mensaje:'Videos incorporados: '+creados+'.'+aviso};
 }finally{
  try{await wixData.remove(CAT_CONFIG,llave,ESCRITURA);}
  catch(error){console.error('No se pudo liberar la importación del Catálogo',error?.code);}
 }
}
`;
 return (source.slice(0,start)+updated+source.slice(end)).replace('backend/tvdPanel.web.js · v2.7.6','backend/tvdPanel.web.js · v2.7.7');
}
if(typeof module!=='undefined')module.exports=actualizarImportacionCatalogo;
