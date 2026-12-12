import assert from 'node:assert/strict';
import {test} from 'node:test';
import {prepararRevisionParrilla, seleccionarParrillaAlAire} from './tvdParrillaRevision.js';

function contexto(cambios = {}) {
  let contador = 0;
  return {
    canalId:'CH02', revision:'original', estado:null, ahora:1000, finVideo:1500,
    heredadas:{revision:'original', filas:[{_id:'aire',titulo:'Al aire'},{_id:'siguiente',titulo:'Siguiente'}]},
    filas:[{id:'siguiente',publicado:true,datos:null},{id:'draft-1',publicado:true,datos:{titulo:'Nuevo'}}],
    crearId:()=> 'rev-'+ ++contador,
    validarFuente:async datos=>({titulo:datos.titulo}),
    ...cambios
  };
}

test('conserva la revisión anterior hasta que termine un video eliminado del borrador', async()=>{
  const entrada = contexto();
  const estado = await prepararRevisionParrilla(entrada);
  assert.equal(seleccionarParrillaAlAire(estado,1499).filas[0]._id,'aire');
  assert.deepEqual(seleccionarParrillaAlAire(estado,1500).filas.map(f=>f.titulo),['Siguiente','Nuevo']);
});

test('otro guardado durante el mismo video sustituye la revisión pendiente', async()=>{
  const entrada = contexto();
  const primera = await prepararRevisionParrilla(entrada);
  const segunda = await prepararRevisionParrilla(contexto({
    estado:primera, revision:primera.programada.revision, ahora:1200,
    filas:[{id:'siguiente',publicado:false,datos:null}]
  }));
  assert.equal(segunda.anterior.revision,'original');
  assert.equal(segunda.programada.filas[0].publicado,false);
  assert.equal(segunda.programada.desde,1500);
});

test('rechaza revisión obsoleta, filas de otro canal y fuentes inválidas', async()=>{
  await assert.rejects(prepararRevisionParrilla(contexto({revision:'vieja'})),/otra sesión/);
  await assert.rejects(prepararRevisionParrilla(contexto({filas:[{id:'otro',publicado:true,datos:null}]})),/no pertenece/);
  await assert.rejects(prepararRevisionParrilla(contexto({validarFuente:async()=>{throw Error('URL inválida');}})),/URL inválida/);
});

test('una validación fallida conserva el documento completo y libera el bloqueo',async()=>{
  const registros = new Map();
  const {crearRepositorioParrilla} = await import('./tvdParrillaRevision.js');
  const wixData = {
    query:()=>({eq:(_,id)=>({limit:()=>({find:async()=>({items:registros.has(id)?[registros.get(id)]:[]})})})}),
    insert:async(_,doc)=>{
      if(registros.has(doc._id))throw Object.assign(Error('Duplicado'),{code:'WDE0074'});
      registros.set(doc._id,doc);
    },
    save:async(_,doc)=>{registros.set(doc._id,doc);return doc;},
    remove:async(_,id)=>registros.delete(id)
  };
  const repo=crearRepositorioParrilla(wixData,'prueba');
  const anterior=await repo.guardar('CH02',()=>prepararRevisionParrilla(contexto()));
  await assert.rejects(repo.guardar('CH02',async()=>{throw Error('Validación fallida');}),/Validación fallida/);
  assert.deepEqual(await repo.leer('CH02'),anterior);
  assert.equal(registros.size,1);
});
