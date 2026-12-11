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

function terminar(resultado, estado) {
  const destino = new URL('/aviso-retorno.html', ORIGEN_MONITOR);
  destino.hash = new URLSearchParams({
    resultado: resultado.id ? 'guardado' : resultado.cancelado ? 'cancelado' : 'error',
    ...(resultado.id ? {id: resultado.id} : {})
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
  try {
    const {canal, eo, ocurrencia} = request.query || {};
    const sesion = randomBytes(32).toString('hex');
    const flujo = await flujoGoogle();
    const destino = await flujo.iniciar({codigo: canal, contexto: eo, ocurrenciaId: ocurrencia}, sesion);
    const estado = new URL(destino).searchParams.get('state');
    if (!HEX.test(estado || '')) throw new Error('PROGRAMACION_OAUTH_ESTADO_INVALIDO');
    return response({
      status: 302,
      headers: {Location: destino, 'Cache-Control': 'no-store', 'Set-Cookie': cookie(estado, sesion, 600)}
    });
  } catch {
    return terminar({error: true});
  }
}

export async function get_tvdAvisoRetorno(request) {
  const {state, code, error} = request.query || {};
  if (!HEX.test(state || '')) return terminar({error: true});
  try {
    const sesion = leerSesion(request, state);
    if (!HEX.test(sesion || '')) return terminar({error: true}, state);
    const flujo = await flujoGoogle();
    const resultado = await flujo.completar({state, code, error}, sesion);
    return terminar({id: resultado.id, cancelado: resultado.cancelado === true}, state);
  } catch {
    return terminar({error: true}, state);
  }
}
