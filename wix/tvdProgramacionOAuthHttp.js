import { createHash, randomBytes } from 'crypto';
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
    resultado: resultado.id ? 'guardado' : resultado.avisoFallido ? 'aviso-error' : resultado.conectado ? 'conectado' : resultado.cancelado ? 'cancelado' : 'error',
    ...(resultado.id ? {id: resultado.id} : {}),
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
  const {canal, eo, ocurrencia, regreso: solicitado} = request.query || {};
  const regreso = regresoValido(solicitado);
  try {
    const sesion = randomBytes(32).toString('hex');
    const flujo = await flujoGoogle();
    const destino = await flujo.iniciar({codigo: canal, contexto: eo, ocurrenciaId: ocurrencia}, sesion);
    const estado = new URL(destino).searchParams.get('state');
    if (!HEX.test(estado || '')) throw new Error('PROGRAMACION_OAUTH_ESTADO_INVALIDO');
    return response({
      status: 302,
      headers: {Location: destino, 'Cache-Control': 'no-store', 'Set-Cookie': cookie(estado, sesion + (regreso ? "." + encodeURIComponent(regreso) : ""), 600)}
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
    const [sesion, ...ruta] = (leerCookie(request, nombreCookie(state)) || '').split('.');
    regreso = regresoValido(decodeURIComponent(ruta.join('.')));
    if (!HEX.test(sesion || '')) return terminar({error: true}, state);
    const flujo = await flujoGoogle();
    const resultado = await flujo.completar({state, code, error}, sesion);
    if (!resultado.conexion) return terminar(resultado, state, regreso);
    const clave = randomBytes(32).toString('hex');
    const anterior = await buscarConexion(request);
    if (anterior) await wixData.remove(CONEXIONES, anterior._id, ESCRITURA);
    await wixData.insert(CONEXIONES, {
      _id: idConexion(clave), ...resultado.conexion,
      vence: new Date(Date.now() + resultado.segundos * 1000)
    }, ESCRITURA);
    return terminar({
      id: resultado.id, conectado: true, avisoFallido: resultado.avisoFallido,
      cookie: cookieConexion(clave, resultado.segundos)
    }, state, regreso);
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

async function buscarConexion(request) {
  const clave = leerCookie(request, COOKIE_CONEXION);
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

export async function post_tvdAvisoConexion(request) {
  if (!origenMonitor(request)) return responderConexion(403, {});
  try {
    const solicitud = JSON.parse(await request.body.text());
    const conexion = await buscarConexion(request);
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
