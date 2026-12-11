import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import wixData from 'wix-data';
import { consultarProgramacion } from 'backend/tvdProgramacion';

const ESTADOS = 'TVD_ProgramacionOAuthEstados';
const CONSUMOS = 'TVD_ProgramacionOAuthConsumos';
const LECTURA = {suppressAuth: true, consistentRead: true};
const ESCRITURA = {suppressAuth: true};
const VIGENCIA = 10 * 60 * 1000;
const HEX = /^[a-f0-9]{64}$/;

function hash(valor) {
  return createHash('sha256').update(valor).digest('hex');
}

export async function iniciarEstadoProgramacion(solicitud, sesionHash) {
  const {codigo, contexto, ocurrenciaId} = solicitud || {};
  if (!HEX.test(sesionHash || '') || (ocurrenciaId && !HEX.test(ocurrenciaId))) {
    throw new Error('PROGRAMACION_AVISO_INVALIDO');
  }
  if (ocurrenciaId) {
    const parrilla = await consultarProgramacion(codigo, contexto);
    const emision = parrilla?.transmisiones.find(item => item.ocurrenciaId === ocurrenciaId);
    if (!emision || !(Date.parse(emision.inicio) > Date.now())) {
      throw new Error('PROGRAMACION_EMISION_NO_DISPONIBLE');
    }
  }
  const estado = randomBytes(32).toString('hex');
  const verificador = randomBytes(32).toString('base64url');
  const desafio = createHash('sha256').update(verificador).digest('base64url');
  await wixData.insert(ESTADOS, {
    _id: hash(estado), sesionHash, verificador,
    regreso: solicitud.regreso || '',
    codigo: codigo || '', contexto: contexto || '', ocurrenciaId: ocurrenciaId || '',
    vence: new Date(Date.now() + VIGENCIA)
  }, ESCRITURA);
  return {estado, desafio};
}

export async function leerEstadoProgramacion(estado) {
  if (!HEX.test(estado || '')) throw new Error('PROGRAMACION_OAUTH_ESTADO_INVALIDO');
  const {items} = await wixData.query(ESTADOS).eq('_id', hash(estado)).limit(1).find(LECTURA);
  const fila = items[0];
  if (!fila || !(Date.parse(fila.vence) > Date.now())) {
    throw new Error('PROGRAMACION_OAUTH_ESTADO_INVALIDO');
  }
  return fila;
}

export async function consumirEstadoProgramacion(estado, sesion) {
  if (!HEX.test(estado || '') || !HEX.test(sesion || '')) {
    throw new Error('PROGRAMACION_OAUTH_ESTADO_INVALIDO');
  }
  const fila = await leerEstadoProgramacion(estado);
  const id = fila._id;
  if (!HEX.test(fila.sesionHash || '')
    || !timingSafeEqual(Buffer.from(fila.sesionHash, 'hex'), Buffer.from(hash(sesion), 'hex'))) {
    throw new Error('PROGRAMACION_OAUTH_ESTADO_INVALIDO');
  }

  // La clave única permite que solo una devolución de Google consuma el intento.
  await wixData.insert(CONSUMOS, {_id: id, vence: fila.vence}, ESCRITURA);
  await wixData.remove(ESTADOS, id, ESCRITURA);
  return {
    codigo: fila.codigo, contexto: fila.contexto,
    ocurrenciaId: fila.ocurrenciaId, verificador: fila.verificador
  };
}
