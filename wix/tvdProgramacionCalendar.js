import { fetch } from 'wix-fetch';
import { consultarProgramacion } from 'backend/tvdProgramacion';

const API_CALENDAR = 'https://www.googleapis.com/calendar/v3/calendars/';
const ZONA = 'America/Mexico_City';

// La conexión de Google la resuelve el backend mediante la sesión del espectador.
export async function agregarEmisionAlCalendario(conexion, solicitud) {
  const {codigo, contexto, ocurrenciaId} = solicitud;
  const {calendarId, accessToken} = conexion;
  if (!calendarId || !accessToken || !/^[a-f0-9]{64}$/.test(ocurrenciaId || '')) {
    throw new Error('PROGRAMACION_AVISO_INVALIDO');
  }
  const parrilla = await consultarProgramacion(codigo, contexto);
  const emision = parrilla?.transmisiones.find(item => item.ocurrenciaId === ocurrenciaId);
  if (!emision || !(Date.parse(emision.inicio) > Date.now())) {
    throw new Error('PROGRAMACION_EMISION_NO_DISPONIBLE');
  }

  // El hash hexadecimal de la ocurrencia es un ID válido de Calendar.
  const id = 'tvd' + emision.ocurrenciaId;
  const enlace = new URL('https://tvd.scad.mx/');
  enlace.searchParams.set('canal', parrilla.canal);
  if (contexto) enlace.searchParams.set('eo', contexto);
  const evento = {
    id,
    summary: emision.titulo + ' · ' + parrilla.nombre,
    description: 'Ver transmisión: ' + enlace.href + '\nLa programación puede cambiar sin previo aviso.',
    start: {dateTime: emision.inicio, timeZone: ZONA},
    end: {dateTime: emision.fin, timeZone: ZONA},
    extendedProperties: {private: {tvdOcurrencia: ocurrenciaId}}
  };

  const url = API_CALENDAR + encodeURIComponent(calendarId) + '/events';
  const headers = {'Authorization': 'Bearer ' + accessToken, 'Content-Type': 'application/json'};
  let respuesta = await fetch(url, {method: 'POST', headers, body: JSON.stringify(evento)});
  if (respuesta.status === 409) respuesta = await fetch(url + '/' + id, {headers});
  if (!respuesta.ok) throw new Error('PROGRAMACION_AVISO_NO_GUARDADO');
  const guardado = await respuesta.json();
  if (guardado.id !== id || guardado.status === 'cancelled'
    || guardado.extendedProperties?.private?.tvdOcurrencia !== ocurrenciaId) {
    throw new Error('PROGRAMACION_AVISO_NO_VERIFICADO');
  }
  return {id, enlace: guardado.htmlLink || ''};
}
