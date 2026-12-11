import { randomBytes } from 'crypto';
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

function leerSesion(request, estado) {
  const valor = Object.entries(request.headers || {})
    .find(([nombre]) => nombre.toLowerCase() === 'cookie')?.[1];
  const nombre = nombreCookie(estado) + '=';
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
    resultado: resultado.id ? 'guardado' : resultado.cancelado ? 'cancelado' : 'error',
    ...(resultado.id ? {id: resultado.id} : {}),
    ...(regreso ? {regreso} : {})
  }).toString();
  const headers = {
    Location: destino.href,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer'
  };
  if (HEX.test(estado || '')) headers['Set-Cookie'] = cookie(estado, '', 0);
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
    const [sesion, ...ruta] = (leerSesion(request, state) || '').split('.');
    regreso = regresoValido(decodeURIComponent(ruta.join('.')));
    if (!HEX.test(sesion || '')) return terminar({error: true}, state);
    const flujo = await flujoGoogle();
    const resultado = await flujo.completar({state, code, error}, sesion);
    return terminar({id: resultado.id, cancelado: resultado.cancelado === true}, state, regreso);
  } catch {
    return terminar({error: true}, state, regreso);
  }
}
