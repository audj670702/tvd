import wixData from 'wix-data';
import { orders } from 'wix-pricing-plans.v2';
import { elevate } from 'wix-auth';
import { forbidden, ok, serverError } from 'wix-http-functions';
import {
  OPC, calcularLineaDeTiempo, idYoutube, obtenerCanal, resolverEOAppPublica,
  estadoRecepcionCanal
} from 'backend/tvdNucleo';
import { tvdVigenciaEO } from 'backend/tvdComercial';
import { proyectarProgramacion } from 'backend/tvdProgramacionProyeccion';

export const PLAN_PROGRAMACION = '630d135e-4d32-41aa-8e87-a5f7059d2d20';
const CONFIG = 'TVD_ProgramacionConfig';
const SUSCRIPCIONES = 'TVD_ProgramacionSuscripciones';
const listarOrdenes = elevate(orders.managementListOrders);
const headers = {'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store'};

async function cuentaPorContexto(contexto) {
  const resultado = await wixData.query('SCaD_EO').eq('app', 'TVD')
    .eq('activo', true).eq('codigoContexto', contexto).limit(2).find(OPC);
  return resultado.items.length === 1 ? resultado.items[0] : null;
}

export async function programacionVigente(eo) {
  const resultado = await wixData.query(SUSCRIPCIONES).eq('eoId', eo._id).limit(100).find(OPC);
  const vigencia = await tvdVigenciaEO(eo);
  if (vigencia !== true && vigencia?.vigente !== true) return false;
  const porComprador = new Map();
  for (const enlace of resultado.items) {
    if (!enlace.buyerMemberId || enlace.planId !== PLAN_PROGRAMACION) continue;
    if (!porComprador.has(enlace.buyerMemberId)) porComprador.set(enlace.buyerMemberId, new Set());
    porComprador.get(enlace.buyerMemberId).add(enlace._id);
  }
  const ahora = Date.now();
  for (const [memberId, ids] of porComprador) {
    for (let offset = 0; ; offset += 50) {
      const respuesta = await listarOrdenes({
        buyerIds: [memberId], planIds: [PLAN_PROGRAMACION], fieldSet: 'FULL', limit: 50, offset
      });
      if (!Array.isArray(respuesta.orders)) throw new Error('PROGRAMACION_VIGENCIA_NO_VERIFICADA');
      if (respuesta.orders.some(orden => ids.has(orden._id || orden.id)
        && orden.buyer?.memberId === memberId && orden.planId === PLAN_PROGRAMACION
        && orden.status === 'ACTIVE'
        && (!orden.startDate || Date.parse(orden.startDate) <= ahora)
        && (!orden.endDate || Date.parse(orden.endDate) > ahora))) return true;
      if (respuesta.orders.length < 50) break;
    }
  }
  return false;
}

export async function programacionPublicaHabilitada(canal) {
  const propietaria = await cuentaPorContexto(canal.enteOperador);
  if (!propietaria) return false;
  const config = await configuracion(canal, propietaria);
  return config.habilitada && await programacionVigente(propietaria);
}

async function configuracion(canal, eo) {
  const resultado = await wixData.query(CONFIG).eq('_id', canal._id).eq('eoId', eo._id)
    .limit(1).find(OPC);
  const fila = resultado.items[0];
  const dias = fila?.dias;
  return {habilitada: fila?.habilitada === true && Number.isInteger(dias) && dias >= 1 && dias <= 7, dias};
}

// Invocar únicamente después de resolver al administrador principal en tvdPanel.
export async function guardarProgramacion(cuenta, codigo, datos) {
  const canal = await obtenerCanal(codigo);
  if (cuenta.rol !== 'ADM_PRINCIPAL' || !canal
    || canal.enteOperador !== cuenta.eo.codigoContexto
    || !await programacionVigente(cuenta.eo)) throw new Error('PROGRAMACION_NO_AUTORIZADA');
  const {habilitada, dias} = datos;
  if (typeof habilitada !== 'boolean' || !Number.isInteger(dias) || dias < 1 || dias > 7) {
    throw new Error('PROGRAMACION_CONFIGURACION_INVALIDA');
  }
  await wixData.save(CONFIG, {_id: canal._id, eoId: cuenta.eo._id, habilitada, dias}, {suppressAuth: true});
  return {habilitada, dias};
}

export async function get_tvdProgramacion(request) {
  try {
    const {canal: codigo, eo: contexto} = request.query || {};
    if (typeof codigo !== 'string' || !/^CH\d{2,}$/.test(codigo)) return denegada();
    const canal = await obtenerCanal(codigo);
    if (!canal || canal.activo !== true) return denegada();
    if (contexto) {
      const identidad = await resolverEOAppPublica(contexto);
      const cuenta = await cuentaPorContexto(identidad.contexto.codigoContexto);
      if (!cuenta || (canal.enteOperador !== cuenta.codigoContexto
        && (!canal.eoCompartidas?.includes(cuenta.codigoContexto)
          || estadoRecepcionCanal(canal, cuenta) !== 'HABILITADO'))) return denegada();
    } else if (canal.publicarHub !== true) return denegada();

    const propietaria = await cuentaPorContexto(canal.enteOperador);
    if (!propietaria) return denegada();
    const config = await configuracion(canal, propietaria);
    if (!config.habilitada || !await programacionVigente(propietaria)) return denegada();

    const ahora = new Date();
    const linea = await calcularLineaDeTiempo(codigo, ahora);
    const alAire = linea.alAire;
    const posicion = linea.secuencia.findIndex(video => video.filaId === alAire?.filaId
      && video.idxVideo + 1 === alAire.videoIndice);
    const transmisiones = posicion < 0 ? [] : proyectarProgramacion({
      canal: codigo, secuencia: linea.secuencia, posicion, inicio: alAire.videoInicio,
      ahora, dias: config.dias, idYoutube
    });
    return ok({headers, body: {canal: codigo, nombre: canal.nombre || codigo, transmisiones}});
  } catch (error) {
    console.error('TVD Programación', error);
    return serverError({headers, body: {codigo: 'PROGRAMACION_NO_DISPONIBLE'}});
  }
}

function denegada() {
  return forbidden({headers, body: {codigo: 'PROGRAMACION_NO_HABILITADA'}});
}
