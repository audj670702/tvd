import { fetch } from 'wix-fetch';
import { iniciarEstadoProgramacion, consumirEstadoProgramacion } from 'backend/tvdProgramacionOAuthEstado';
import { resolverCalendarioProgramacion } from 'backend/tvdProgramacionCalendarioCuenta';
import { agregarEmisionAlCalendario } from 'backend/tvdProgramacionCalendar';

const PERMISO = 'https://www.googleapis.com/auth/calendar.app.created';
const AUTORIZACION = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';

export function crearOAuthProgramacion({clientId, clientSecret, redirectUri, resolverCalendario = resolverCalendarioProgramacion}) {
  const retorno = new URL(redirectUri);
  if (!clientId || !clientSecret || retorno.protocol !== 'https:' || retorno.username
    || retorno.password || retorno.search || retorno.hash || typeof resolverCalendario !== 'function') {
    throw new Error('PROGRAMACION_OAUTH_CONFIG_INVALIDA');
  }

  return {
    async iniciar(solicitud, sesion) {
      const {estado, desafio} = await iniciarEstadoProgramacion(solicitud, sesion);
      const url = new URL(AUTORIZACION);
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: retorno.href,
        response_type: 'code',
        scope: 'openid ' + PERMISO,
        state: estado,
        code_challenge: desafio,
        code_challenge_method: 'S256'
      }).toString();
      return url.href;
    },

    async completar({state, code, error}, sesion) {
      const emision = await consumirEstadoProgramacion(state, sesion);
      if (error) return {cancelado: true};
      if (typeof code !== 'string' || !code || code.length > 4096) {
        throw new Error('PROGRAMACION_OAUTH_CODIGO_INVALIDO');
      }

      const respuesta = await fetch(TOKEN, {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams({
          client_id: clientId, client_secret: clientSecret, code,
          redirect_uri: retorno.href, grant_type: 'authorization_code',
          code_verifier: emision.verificador
        }).toString()
      });
      if (!respuesta.ok) {
        const rechazo = await respuesta.json().catch(() => ({}));
        const motivos = {
          invalid_client: 'PROGRAMACION_OAUTH_CLIENTE_RECHAZADO',
          invalid_grant: 'PROGRAMACION_OAUTH_CODIGO_RECHAZADO',
          redirect_uri_mismatch: 'PROGRAMACION_OAUTH_RETORNO_RECHAZADO'
        };
        throw new Error(Object.prototype.hasOwnProperty.call(motivos, rechazo?.error)
          ? motivos[rechazo.error] : 'PROGRAMACION_OAUTH_CANJE_FALLIDO');
      }
      const token = await respuesta.json();
      if (!token.access_token || String(token.token_type).toLowerCase() !== 'bearer'
        || !String(token.scope || '').split(/\s+/).includes(PERMISO)) {
        throw new Error('PROGRAMACION_OAUTH_PERMISO_FALTANTE');
      }
      const calendarId = await resolverCalendario(token.access_token);
      const conexion = {calendarId, accessToken: token.access_token};
      const segundos = Math.min(3600, Math.floor(Number(token.expires_in) || 0) - 30);
      if (segundos <= 0) throw new Error('PROGRAMACION_OAUTH_TOKEN_VENCIDO');
      if (!emision.ocurrenciaId) return {conexion, segundos};
      try {
        const aviso = await agregarEmisionAlCalendario(conexion, emision);
        return {...aviso, conexion, segundos};
      } catch {
        return {conexion, segundos, avisoFallido: true};
      }
    }
  };
}
