import { createHash, randomBytes } from 'crypto';
import { leerEstadoProgramacion } from 'backend/tvdProgramacionOAuthEstado';
import wixData from 'wix-data';
import { agregarEmisionAlCalendario } from 'backend/tvdProgramacionCalendar';
import { response } from 'wix-http-functions';
import { getSecret } from 'wix-secrets-backend';
import { crearOAuthProgramacion } from 'backend/tvdProgramacionOAuth';

const ORIGEN_MONITOR = 'https://tvd.scad.mx';
const RETORNO = 'https://www.scad.mx/_functions/tvdAvisoRetorno';
const HEX = /^[a-f0-9]{64}$/;

async function flujoGoogle() {
  const [clientId, clientSecret] = await Promise.all([
    getSecret('GOOGLE_OAUTH_CLIENT_ID'),
    getSecret('GOOGLE_OAUTH_CLIENT_SECRET')
  ]);
  return crearOAuthProgramacion({clientId, clientSecret, redirectUri: RETORNO});
}

function nombreCookie(estado) {
  return '__Host-tvdAviso_' + estado;
}

function cookie(estado, valor, segundos) {
  return nombreCookie(estado) + '=' + valor + '; Path=/; Max-Age=' + segundos
    + '; Secure; HttpOnly; SameSite=Lax';
}

function leerCookie(request, clave) {
  const valor = Object.entries(request.headers || {})
    .find(([nombre]) => nombre.toLowerCase() === 'cookie')?.[1];
  const nombre = clave + '=';
  return String(valor || '').split(';').map(parte => parte.trim())
    .find(parte => parte.startsWith(nombre))?.slice(nombre.length);
}

function regresoValido(valor) {
  if (typeof valor !== 'string' || valor.length > 700 || !/^\/(?!\/)/.test(valor)) return '';
  try {
    const url = new URL(valor, ORIGEN_MONITOR);
    if (url.origin === ORIGEN_MONITOR && ['/', '/index.html'].includes(url.pathname)) {
      return url.pathname + url.search + url.hash;
    }
  } catch { /* La sesión puede provenir de una versión anterior. */ }
  return '';
}

function terminar(resultado, estado, regreso) {
  const destino = new URL('/aviso-retorno.html', ORIGEN_MONITOR);
  destino.hash = new URLSearchParams({
    resultado: resultado.retorno ? 'autorizar' : resultado.id ? 'guardado' : resultado.avisoFallido ? 'aviso-error' : resultado.conectado ? 'conectado' : resultado.cancelado ? 'cancelado' : 'error',
    ...(resultado.id ? {id: resultado.id} : {}),
    ...(resultado.retorno ? {estado: resultado.retorno.state, codigo: resultado.retorno.code} : {}),
    ...(regreso ? {regreso} : {})
  }).toString();
  const headers = {
    Location: destino.href,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer'
  };
  if (resultado.cookie) headers['Set-Cookie'] = resultado.cookie;
  else if (HEX.test(estado || '')) headers['Set-Cookie'] = cookie(estado, '', 0);
  return response({status: 303, headers});
}

export async function get_tvdAvisoInicio(request) {
  const {canal, eo, ocurrencia, prueba, regreso: solicitado} = request.query || {};
  const regreso = regresoValido(solicitado);
  try {
    if (!HEX.test(prueba || '') || !regreso) return terminar({error: true}, undefined, regreso);
    const flujo = await flujoGoogle();
    const destino = await flujo.iniciar({codigo: canal, contexto: eo, ocurrenciaId: ocurrencia, regreso}, prueba);
    const estado = new URL(destino).searchParams.get('state');
    if (!HEX.test(estado || '')) throw new Error('PROGRAMACION_OAUTH_ESTADO_INVALIDO');
    return response({
      status: 302,
      headers: {Location: destino, 'Cache-Control': 'no-store'}
    });
  } catch {
    return terminar({error: true}, undefined, regreso);
  }
}

export async function get_tvdAvisoRetorno(request) {
  const {state, code, error} = request.query || {};
  if (!HEX.test(state || '')) return terminar({error: true});
  let regreso = '';
  try {
    const intento = await leerEstadoProgramacion(state);
    regreso = regresoValido(intento.regreso);
    if (!regreso) return terminar({error: true}, state);
    if (error) return terminar({cancelado: true}, state, regreso);
    if (typeof code !== 'string' || !code || code.length > 4096) return terminar({error: true}, state, regreso);
    return terminar({retorno: {state, code}}, state, regreso);
  } catch {
    return terminar({error: true}, state, regreso);
  }
}

const CONEXIONES = 'TVD_ProgramacionConexiones';
const COOKIE_CONEXION = '__Host-tvdCalendar';
const ESCRITURA = {suppressAuth: true};

function idConexion(clave) {
  return createHash('sha256').update(clave).digest('hex');
}

function cookieConexion(clave, segundos) {
  return COOKIE_CONEXION + '=' + clave + '; Path=/; Max-Age=' + segundos + '; Secure; HttpOnly; SameSite=Lax';
}

async function buscarConexion(request, prueba) {
  const clave = prueba || leerCookie(request, COOKIE_CONEXION);
  if (!HEX.test(clave || '')) return null;
  const {items} = await wixData.query(CONEXIONES).eq('_id', idConexion(clave)).limit(1)
    .find({suppressAuth: true, consistentRead: true});
  return items[0] || null;
}

function responderConexion(status, datos, cookie) {
  return response({
    status,
    body: JSON.stringify(datos),
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': ORIGEN_MONITOR,
      'Access-Control-Allow-Credentials': 'true',
      ...(cookie ? {'Set-Cookie': cookie} : {})
    }
  });
}

function origenMonitor(request) {
  return Object.entries(request.headers || {})
    .some(([nombre, valor]) => nombre.toLowerCase() === 'origin' && valor === ORIGEN_MONITOR);
}

export async function get_tvdAvisoConexion(request) {
  if (!origenMonitor(request)) return responderConexion(403, {});
  try {
    const conexion = await buscarConexion(request);
    return responderConexion(200, {conectado: Date.parse(conexion?.vence) > Date.now()});
  } catch {
    return responderConexion(503, {});
  }
}

const ERRORES_CONEXION = new Set([
  'PROGRAMACION_OAUTH_CLIENTE_RECHAZADO', 'PROGRAMACION_OAUTH_CODIGO_RECHAZADO',
  'PROGRAMACION_OAUTH_RETORNO_RECHAZADO', 'PROGRAMACION_OAUTH_CANJE_FALLIDO',
  'PROGRAMACION_OAUTH_PERMISO_FALTANTE', 'PROGRAMACION_OAUTH_TOKEN_VENCIDO',
  'PROGRAMACION_GOOGLE_IDENTIDAD_NO_VERIFICADA', 'PROGRAMACION_CALENDARIO_NO_DISPONIBLE',
  'PROGRAMACION_CALENDARIO_NO_VERIFICADO', 'PROGRAMACION_CALENDARIO_PENDIENTE',
  'PROGRAMACION_OAUTH_ESTADO_INVALIDO'
]);

export async function post_tvdAvisoConexion(request) {
  if (!origenMonitor(request)) return responderConexion(403, {});
  try {
    const solicitud = JSON.parse(await request.body.text());
    if (solicitud.accion === 'completar') return completarConexion(solicitud);
    const conexion = await buscarConexion(request, solicitud.sesion);
    if (solicitud.accion === 'estado') {
      return responderConexion(200, {conectado: Date.parse(conexion?.vence) > Date.now()});
    }
    if (solicitud.accion === 'desconectar') {
      if (conexion) await wixData.remove(CONEXIONES, conexion._id, ESCRITURA);
      return responderConexion(200, {conectado: false}, cookieConexion('', 0));
    }
    if (solicitud.accion !== 'avisar') return responderConexion(400, {});
    if (!(Date.parse(conexion?.vence) > Date.now())) return responderConexion(401, {conectado: false});
    const aviso = await agregarEmisionAlCalendario(conexion, solicitud);
    return responderConexion(200, aviso);
  } catch {
    return responderConexion(503, {});
  }
}

async function completarConexion(solicitud) {
  try {
    if (!HEX.test(solicitud.prueba || '')) return responderConexion(400, {});
    const flujo = await flujoGoogle();
    const resultado = await flujo.completar({state: solicitud.estado, code: solicitud.codigo, error: undefined}, solicitud.prueba);
    if (!resultado.conexion) return responderConexion(400, {});
    const clave = randomBytes(32).toString('hex');
    await wixData.insert(CONEXIONES, {
      _id: idConexion(clave), ...resultado.conexion,
      vence: new Date(Date.now() + resultado.segundos * 1000)
    }, ESCRITURA);
    return responderConexion(200, {conectado: true, id: 'id' in resultado ? resultado.id : undefined, sesion: clave});
  } catch (error) {
    const motivo = ERRORES_CONEXION.has(error?.message) ? error.message : 'PROGRAMACION_CONEXION_NO_DISPONIBLE';
    console.warn('TVD Calendar:', motivo);
    return responderConexion(502, {motivo});
  }
}
