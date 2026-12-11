import { createHash, randomBytes } from 'crypto';
import wixData from 'wix-data';
import { orders } from 'wix-pricing-plans.v2';
import { elevate } from 'wix-auth';
import { forbidden, ok, serverError } from 'wix-http-functions';
import {
  COL, OPC, calcularLineaDeTiempo, idYoutube, obtenerCanal, resolverEOAppPublica,
  estadoRecepcionCanal, listarCanalesPublicos
} from 'backend/tvdNucleo';
import { tvdVigenciaEO } from 'backend/tvdComercial';
import { proyectarProgramacion } from 'backend/tvdProgramacionProyeccion';

export const PLAN_PROGRAMACION = '630d135e-4d32-41aa-8e87-a5f7059d2d20';
const CONFIG = 'TVD_ProgramacionConfig';
const SUSCRIPCIONES = 'TVD_ProgramacionSuscripciones';
const INTENCIONES = 'TVD_ProgramacionCompras';
const ESCRITURA = {suppressAuth: true};
const VENTANA_COMPRA = 24 * 60 * 60 * 1000;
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
  for (const [memberId, ids] of porComprador) {
    if ((await ordenesActivas(memberId)).some(orden => ids.has(orden._id || orden.id))) return true;
  }
  return false;
}

async function ordenesActivas(memberId) {
  const ahora = Date.now();
  const ordenes = [];
  for (let offset = 0; offset < 10000; offset += 50) {
    const respuesta = await listarOrdenes({
      buyerIds: [memberId], planIds: [PLAN_PROGRAMACION], fieldSet: 'FULL', limit: 50, offset
    });
    if (!Array.isArray(respuesta.orders)) throw new Error('PROGRAMACION_VIGENCIA_NO_VERIFICADA');
    ordenes.push(...respuesta.orders.filter(orden => orden.buyer?.memberId === memberId
      && orden.planId === PLAN_PROGRAMACION && orden.status === 'ACTIVE'
      && (!orden.startDate || Date.parse(orden.startDate) <= ahora)
      && (!orden.endDate || Date.parse(orden.endDate) > ahora)));
    if (respuesta.orders.length < 50) return ordenes;
  }
  throw new Error('PROGRAMACION_VIGENCIA_NO_VERIFICADA');
}

function hash(valor) {
  return createHash('sha256').update(valor).digest('hex');
}

async function registro(coleccion, id) {
  const resultado = await wixData.query(coleccion).eq('_id', id).limit(1).find(OPC);
  return resultado.items[0];
}

function comprador(cuenta) {
  if (cuenta.rol !== 'ADM_PRINCIPAL' || !cuenta.vigente || !cuenta.admin?.memberId) {
    throw new Error('PROGRAMACION_NO_AUTORIZADA');
  }
  return cuenta.admin.memberId;
}

// Ambos métodos requieren la cuenta resuelta en el backend mediante la sesión Wix.
export async function prepararCompraProgramacion(cuenta) {
  const memberId = comprador(cuenta);
  if ((await ordenesActivas(memberId)).length || await programacionVigente(cuenta.eo)) {
    throw new Error('PROGRAMACION_YA_CONTRATADA');
  }
  const actual = await registro(INTENCIONES, memberId);
  const ahora = Date.now();
  if (actual && Date.parse(actual.vence) > ahora && actual.eoId !== cuenta.eo._id) {
    throw new Error('PROGRAMACION_COMPRA_EN_OTRA_CUENTA');
  }
  const token = randomBytes(32).toString('hex');
  await wixData.save(INTENCIONES, {
    _id: memberId, eoId: cuenta.eo._id, tokenHash: hash(token),
    desde: new Date(ahora), vence: new Date(ahora + VENTANA_COMPRA)
  }, ESCRITURA);
  return {planId: PLAN_PROGRAMACION, token};
}

export async function vincularCompraProgramacion(cuenta, datos) {
  const memberId = comprador(cuenta);
  const {orderId, token} = datos || {};
  if (typeof orderId !== 'string' || !/^[a-f0-9-]{36}$/i.test(orderId)
    || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    throw new Error('PROGRAMACION_COMPRA_INVALIDA');
  }
  const previo = await registro(SUSCRIPCIONES, orderId);
  if (previo) {
    if (previo.eoId !== cuenta.eo._id || previo.buyerMemberId !== memberId) {
      throw new Error('PROGRAMACION_ORDEN_YA_VINCULADA');
    }
    return {vigente: await programacionVigente(cuenta.eo)};
  }
  const intento = await registro(INTENCIONES, memberId);
  if (!intento || intento.eoId !== cuenta.eo._id || intento.tokenHash !== hash(token)
    || !(Date.parse(intento.vence) > Date.now())) throw new Error('PROGRAMACION_COMPRA_VENCIDA');

  const orden = (await ordenesActivas(memberId)).find(item => (item._id || item.id) === orderId);
  if (!orden || !(Date.parse(orden._createdDate || orden.createdDate) >= Date.parse(intento.desde) - 60000)) {
    throw new Error('PROGRAMACION_COMPRA_PENDIENTE');
  }
  try {
    await wixData.insert(SUSCRIPCIONES, {
      _id: orderId, eoId: cuenta.eo._id, buyerMemberId: memberId, planId: PLAN_PROGRAMACION
    }, ESCRITURA);
  } catch (error) {
    const enlace = await registro(SUSCRIPCIONES, orderId);
    if (!enlace || enlace.eoId !== cuenta.eo._id || enlace.buyerMemberId !== memberId) throw error;
  }
  return {vigente: await programacionVigente(cuenta.eo)};
}

async function consultarPorLotes(coleccion, campo, valores) {
  const items = [];
  for (let inicio = 0; inicio < valores.length; inicio += 50) {
    let pagina = await wixData.query(coleccion).hasSome(campo, valores.slice(inicio, inicio + 50))
      .limit(100).find(OPC);
    items.push(...pagina.items);
    while (pagina.hasNext()) {
      pagina = await pagina.next();
      items.push(...pagina.items);
    }
  }
  return items;
}

export async function agregarDisponibilidadProgramacion(oferta) {
  if (!oferta.length) return oferta;
  try {
    const canales = await consultarPorLotes(COL.CANALES, 'codigo', [...new Set(oferta.map(c => c.codigo))]);
    const activos = canales.filter(canal => canal.activo === true);
    const ajustes = await consultarPorLotes(CONFIG, '_id', activos.map(canal => canal._id));
    const configurados = new Map(ajustes
      .filter(fila => fila.habilitada === true && Number.isInteger(fila.dias) && fila.dias >= 1 && fila.dias <= 7)
      .map(fila => [fila._id, fila]));
    const cuentas = new Map();
    const habilitados = new Set();

    for (const canal of activos) {
      const config = configurados.get(canal._id);
      if (!config) continue;
      if (!cuentas.has(canal.enteOperador)) {
        // Una consulta de suscripción por cuenta propietaria, incluso en canales compartidos.
        const propietaria = await cuentaPorContexto(canal.enteOperador);
        let vigente = false;
        try {
          vigente = !!propietaria && await programacionVigente(propietaria);
        } catch (error) {
          console.warn('TVD Programación: vigencia no disponible', error?.message);
        }
        cuentas.set(canal.enteOperador, {propietaria, vigente});
      }
      const {propietaria, vigente} = cuentas.get(canal.enteOperador);
      if (vigente && propietaria._id === config.eoId) habilitados.add(canal.codigo);
    }
    return oferta.map(canal => ({...canal, programacionPublica: habilitados.has(canal.codigo)}));
  } catch (error) {
    console.warn('TVD Programación: disponibilidad no disponible', error?.message);
    return oferta.map(canal => ({...canal, programacionPublica: false}));
  }
}

async function configuracion(canal, eo) {
  const resultado = await wixData.query(CONFIG).eq('_id', canal._id).eq('eoId', eo._id)
    .limit(1).find(OPC);
  const fila = resultado.items[0];
  const dias = fila?.dias;
  return {habilitada: fila?.habilitada === true && Number.isInteger(dias) && dias >= 1 && dias <= 7, dias};
}

export async function leerProgramacion(cuenta, codigo) {
  comprador(cuenta);
  const canal = await obtenerCanal(codigo);
  if (!canal || canal.enteOperador !== cuenta.eo.codigoContexto) {
    throw new Error('PROGRAMACION_NO_AUTORIZADA');
  }
  const vigente = await programacionVigente(cuenta.eo);
  const config = await configuracion(canal, cuenta.eo);
  return {
    planId: PLAN_PROGRAMACION, vigente,
    habilitada: vigente && config.habilitada,
    dias: Number.isInteger(config.dias) && config.dias >= 1 && config.dias <= 7 ? config.dias : 1
  };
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

export async function consultarProgramacion(codigo, contexto) {
  if (typeof codigo !== 'string' || !/^CH\d{2,}$/.test(codigo)) return null;
  const canal = await obtenerCanal(codigo);
  if (!canal || canal.activo !== true) return null;
  if (contexto) {
    const identidad = await resolverEOAppPublica(contexto);
    const cuenta = await cuentaPorContexto(identidad.contexto.codigoContexto);
    if (!cuenta || (canal.enteOperador !== cuenta.codigoContexto
      && (!canal.eoCompartidas?.includes(cuenta.codigoContexto)
        || estadoRecepcionCanal(canal, cuenta) !== 'HABILITADO'))) return null;
  } else if (canal.publicarHub !== true) return null;

  const propietaria = await cuentaPorContexto(canal.enteOperador);
  if (!propietaria) return null;
  const config = await configuracion(canal, propietaria);
  if (!config.habilitada || !await programacionVigente(propietaria)) return null;

  const ahora = new Date();
  const transmisiones = await proyectarCanal(canal, ahora, config.dias);
  return {canal: codigo, nombre: canal.nombre || codigo, transmisiones};
}

export async function get_tvdProgramacion(request) {
  try {
    const {canal, eo} = request.query || {};
    const programa = await consultarProgramacion(canal, eo);
    return programa ? ok({headers, body: programa}) : denegada();
  } catch (error) {
    console.error('TVD Programación', error);
    return serverError({headers, body: {codigo: 'PROGRAMACION_NO_DISPONIBLE'}});
  }
}

async function proyectarCanal(canal, ahora, dias) {
  const opciones = {canal: canal.codigo, ahora, dias, idYoutube};
  if (String(canal.tipo).toUpperCase() !== 'VPS') {
    const canales = await listarCanalesPublicos({codigoContexto: canal.enteOperador});
    const programa = canales.find(item => item.codigo === canal.codigo)?.programacion;
    if (!Number.isFinite(Date.parse(programa?.cicloOrigen))) return [];
    const secuencia = (programa.videos || []).filter(video =>
      /^[\w-]{11}$/.test(video.id) && Math.floor(Number(video.duracion)) > 0
    ).map(video => ({
      url: 'https://www.youtube.com/watch?v=' + video.id,
      titulo: video.titulo, duracion: Math.floor(Number(video.duracion))
    }));
    return proyectarProgramacion({
      ...opciones, secuencia, posicion: 0, inicio: programa.cicloOrigen
    });
  }

  const linea = await calcularLineaDeTiempo(canal.codigo, ahora);
  const alAire = linea.alAire;
  if (!alAire) return [];
  const posicion = linea.secuencia.findIndex(video => video.filaId === alAire.filaId
    && video.idxVideo + 1 === alAire.videoIndice);
  if (posicion < 0) return [];
  return proyectarProgramacion({
    ...opciones, secuencia: linea.secuencia, posicion, inicio: alAire.videoInicio
  });
}

function denegada() {
  return forbidden({headers, body: {codigo: 'PROGRAMACION_NO_HABILITADA'}});
}
