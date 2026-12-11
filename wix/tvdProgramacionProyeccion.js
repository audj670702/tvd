// Proyección de la secuencia efectiva resuelta por tvdNucleo.
import { createHash } from 'crypto';

const DIA_MS = 24 * 60 * 60 * 1000;

function huella(partes) {
  return createHash('sha256').update(JSON.stringify(partes)).digest('hex');
}

export function proyectarProgramacion({
  canal, secuencia, posicion, inicio, ahora, dias, idYoutube
}) {
  if (!Number.isInteger(dias) || dias < 1 || dias > 7) {
    throw new RangeError('Horizonte de publicación inválido.');
  }
  if (!secuencia.length) return [];
  if (!Number.isInteger(posicion) || posicion < 0 || posicion >= secuencia.length) {
    throw new RangeError('Posición de reproducción inválida.');
  }

  const desde = new Date(ahora).getTime();
  const hasta = desde + dias * DIA_MS;
  let cursor = new Date(inicio).getTime();
  if (!Number.isFinite(desde) || !Number.isFinite(cursor)) {
    throw new RangeError('Referencia de programación inválida.');
  }
  const videos = secuencia.map(video => {
    const duracionMs = Math.round(Number(video.duracion) * 1000);
    if (!Number.isSafeInteger(duracionMs) || duracionMs <= 0) {
      throw new RangeError('Duración de programación inválida.');
    }
    const youtube = idYoutube(video.url);
    return {
      duracionMs,
      contenidoId: youtube ? 'youtube:' + youtube : 'fuente:' + huella([video.url]),
      titulo: video.titulo || 'Programa'
    };
  });

  const cicloMs = videos.reduce((suma, video) => suma + video.duracionMs, 0);
  if (cursor < desde) cursor += Math.floor((desde - cursor) / cicloMs) * cicloMs;

  const transmisiones = [];
  let indice = posicion;
  while (cursor < hasta) {
    const { duracionMs, contenidoId, titulo } = videos[indice];
    const fin = cursor + duracionMs;
    if (fin > desde) {
      transmisiones.push({
        contenidoId,
        ocurrenciaId: huella([canal, contenidoId, cursor]),
        titulo,
        inicio: new Date(cursor).toISOString(),
        fin: new Date(fin).toISOString(),
        duracion: duracionMs / 1000
      });
    }
    cursor = fin;
    indice = (indice + 1) % videos.length;
  }
  return transmisiones;
}
