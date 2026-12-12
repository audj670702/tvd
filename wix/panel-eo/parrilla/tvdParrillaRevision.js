// Modelo de revisiones de parrilla. Las rutas Wix proporcionan autorización,
// validación de fuentes y persistencia con comparación de versión.
export function seleccionarParrillaAlAire(estado, ahora) {
  if (!estado) return null;
  return ahora >= estado.programada.desde ? estado.programada : estado.anterior;
}

export async function prepararRevisionParrilla({
  canalId, revision, filas, estado, heredadas, validarFuente, crearId, finVideo, ahora, resolverCorte
}) {
  const ultima = estado?.programada ?? heredadas;
  if (revision !== ultima.revision) {
    throw new Error('La parrilla cambió en otra sesión. Recarga antes de guardar.');
  }
  if (!Array.isArray(filas)) throw new Error('Se requiere el orden completo de la parrilla.');

  const existentes = new Map(ultima.filas.map(fila => [fila._id, fila]));
  const usadas = new Set();
  const nuevas = [];
  for (const fila of filas) {
    const {id, publicado, datos} = fila;
    if (typeof id !== 'string' || typeof publicado !== 'boolean' || usadas.has(id)) {
      throw new Error('Hay filas repetidas o incompletas.');
    }
    usadas.add(id);
    const anterior = existentes.get(id);
    if (!anterior && (!/^draft-\d+$/.test(id) || !datos)) {
      throw new Error('La fila no pertenece a esta parrilla.');
    }
    const fuente = datos ? await validarFuente(datos, anterior) : anterior;
    nuevas.push({
      ...fuente,
      _id: anterior?._id ?? crearId(),
      canalId,
      publicado,
      orden: nuevas.length + 1
    });
  }

  const corte = resolverCorte ? await resolverCorte() : {ahora,finVideo};
  const vigente = seleccionarParrillaAlAire(estado,corte.ahora) ?? heredadas;
  const limite = Number(corte.finVideo);
  const desde = Number.isFinite(limite) && limite > corte.ahora ? limite : corte.ahora;
  return {
    anterior: vigente,
    programada: {revision: crearId(), filas: nuevas, desde}
  };
}

// Este repositorio usa un único documento por canal para publicar el cambio
// completo. La llave de bloqueo evita dos publicaciones concurrentes.
export function crearRepositorioParrilla(wixData, coleccion) {
  const lectura = {suppressAuth:true,consistentRead:true};
  const escritura = {suppressAuth:true};
  const idRevision = canalId => 'parrilla-' + canalId;

  async function leer(canalId) {
    const resultado = await wixData.query(coleccion).eq('_id',idRevision(canalId)).limit(1).find(lectura);
    return resultado.items[0] ?? null;
  }

  async function guardar(canalId, preparar) {
    const bloqueo = 'bloqueo-parrilla-' + canalId;
    try {
      await wixData.insert(coleccion,{_id:bloqueo,canalId},escritura);
    } catch (error) {
      if (error?.code !== 'WDE0074') throw error;
      throw new Error('Ya se está guardando la parrilla de este canal.');
    }
    try {
      const actual = await leer(canalId);
      const revision = await preparar(actual);
      return await wixData.save(coleccion, {
        _id:idRevision(canalId),canalId,
        anterior:revision.anterior,programada:revision.programada
      }, escritura);
    } finally {
      try { await wixData.remove(coleccion,bloqueo,escritura); }
      catch (error) { console.error('No se pudo liberar el bloqueo de parrilla',canalId,error?.code); }
    }
  }
  return {leer, guardar};
}
