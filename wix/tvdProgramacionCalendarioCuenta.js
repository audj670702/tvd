import { createHash } from 'crypto';
import wixData from 'wix-data';
import { fetch } from 'wix-fetch';

const COLECCION = 'TVD_ProgramacionCalendarios';
const LECTURA = {suppressAuth: true, consistentRead: true};
const ESCRITURA = {suppressAuth: true};

async function leer(id) {
  const {items} = await wixData.query(COLECCION).eq('_id', id).limit(1).find(LECTURA);
  return items[0];
}

export async function resolverCalendarioProgramacion(accessToken) {
  const headers = {Authorization: 'Bearer ' + accessToken};
  const identidad = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {headers});
  if (!identidad.ok) throw new Error('PROGRAMACION_GOOGLE_IDENTIDAD_NO_VERIFICADA');
  const {sub} = await identidad.json();
  if (typeof sub !== 'string' || !sub || sub.length > 255) {
    throw new Error('PROGRAMACION_GOOGLE_IDENTIDAD_NO_VERIFICADA');
  }

  const id = createHash('sha256').update('tvd-programacion:' + sub).digest('hex');
  const anterior = await leer(id);
  if (anterior?.calendarId) return anterior.calendarId;
  if (anterior) throw new Error('PROGRAMACION_CALENDARIO_PENDIENTE');

  let reserva;
  try {
    reserva = await wixData.insert(COLECCION, {_id: id, estado: 'CREANDO'}, ESCRITURA);
  } catch (error) {
    const existente = await leer(id);
    if (existente?.calendarId) return existente.calendarId;
    if (existente) throw new Error('PROGRAMACION_CALENDARIO_PENDIENTE');
    throw error;
  }

  const respuesta = await fetch('https://www.googleapis.com/calendar/v3/calendars', {
    method: 'POST',
    headers: {...headers, 'Content-Type': 'application/json'},
    body: JSON.stringify({summary: 'TV Digital', timeZone: 'America/Mexico_City'})
  });
  if (!respuesta.ok) {
    // Un 5xx puede ocurrir después de que Google haya creado el calendario.
    if (respuesta.status >= 400 && respuesta.status < 500 && respuesta.status !== 408) {
      await wixData.remove(COLECCION, id, ESCRITURA);
    }
    throw new Error('PROGRAMACION_CALENDARIO_NO_DISPONIBLE');
  }
  const calendario = await respuesta.json();
  if (typeof calendario.id !== 'string' || !calendario.id) {
    throw new Error('PROGRAMACION_CALENDARIO_NO_VERIFICADO');
  }
  await wixData.update(COLECCION, {
    ...reserva, calendarId: calendario.id, estado: 'LISTO'
  }, ESCRITURA);
  return calendario.id;
}
