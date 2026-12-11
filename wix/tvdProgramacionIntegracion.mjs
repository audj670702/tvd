const metodos = {
  programacionEstado: 'leerProgramacion(c,args[0])',
  programacionGuardar: 'guardarProgramacion(c,args[0],args[1])',
  programacionCompraPreparar: 'prepararCompraProgramacion(c)',
  programacionCompraVincular: 'vincularCompraProgramacion(c,args[0])'
};

function reemplazarUnaVez(codigo, ancla, reemplazo) {
  if (codigo.split(ancla).length !== 2) {
    throw new Error('No se encontró un punto de integración único: ' + ancla);
  }
  return codigo.replace(ancla, () => reemplazo);
}

export function integrarPanelProgramacion(codigo) {
  const entrada = 'export const tvdEOEjecutar=webMethod';
  const posicion = codigo.indexOf(entrada);
  if (posicion < 0) throw new Error('No se encontró tvdEOEjecutar.');
  const previo = codigo.slice(0, posicion);
  let ejecutor = codigo.slice(posicion);
  const nombres = Object.keys(metodos).map(nombre => "'" + nombre + "'").join(',');
  ejecutor = reemplazarUnaVez(ejecutor, "const permitidos=['audienciaEstado'",
    "const permitidos=[" + nombres + ",'audienciaEstado'");
  const ancla = " if(metodo==='audienciaEstado')return audRecuperarCompra(c);";
  const acciones = Object.entries(metodos).map(([nombre, operacion]) =>
    " if(metodo==='" + nombre + "')return " + operacion + ';').join('\n');
  ejecutor = reemplazarUnaVez(ejecutor, ancla, acciones + '\n' + ancla);
  return "import { leerProgramacion, guardarProgramacion, prepararCompraProgramacion, vincularCompraProgramacion } from 'backend/tvdProgramacion';\n"
    + previo + ejecutor;
}

export function integrarHttpProgramacion(codigo) {
  if (!/export\s+(?:async\s+)?function\s+get_tvdCanales\b/.test(codigo)
    || /\bget_tvdProgramacion\b/.test(codigo)) {
    throw new Error('El archivo HTTP no coincide con el contrato de integración.');
  }
  return "import { get_tvdProgramacion as programacionPublica } from 'backend/tvdProgramacion';\n"
    + codigo.trimEnd()
    + '\n\nexport function get_tvdProgramacion(request) {\n  return programacionPublica(request);\n}\n';
}

export function integrarHttpAvisos(codigo) {
  const inicio = /export\s+(?:async\s+)?function\s+get_tvdAvisoInicio\b/.test(codigo);
  const retorno = /export\s+(?:async\s+)?function\s+get_tvdAvisoRetorno\b/.test(codigo);
  if (!/export\s+(?:async\s+)?function\s+get_tvdProgramacion\b/.test(codigo)
    || inicio !== retorno || /\b(?:get|post)_tvdAvisoConexion\b/.test(codigo)) {
    throw new Error('El archivo HTTP no coincide con el contrato de Avisarme.');
  }
  const modulo = " from 'backend/tvdProgramacionOAuthHttp';\n";
  const importAvisos = inicio ? '' : 'import { get_tvdAvisoInicio as avisoInicio, get_tvdAvisoRetorno as avisoRetorno }' + modulo;
  const rutasAvisos = inicio ? '' :
    '\nexport function get_tvdAvisoInicio(request) { return avisoInicio(request); }'
    + '\nexport function get_tvdAvisoRetorno(request) { return avisoRetorno(request); }\n';
  return importAvisos
    + 'import { get_tvdAvisoConexion as leerConexion, post_tvdAvisoConexion as operarConexion }' + modulo
    + codigo.trimEnd() + '\n' + rutasAvisos
    + '\nexport function get_tvdAvisoConexion(request) { return leerConexion(request); }\n'
    + 'export function post_tvdAvisoConexion(request) { return operarConexion(request); }\n';
}

export function integrarCatalogoProgramacion(codigo) {
  const comienzo = codigo.search(/export\s+(?:async\s+)?function\s+get_tvdCanales\b/);
  if (comienzo < 0 || codigo.includes('agregarDisponibilidadProgramacion')) {
    throw new Error('El catálogo público no coincide con el contrato de Programación.');
  }
  const resto = codigo.slice(comienzo + 1).search(/\nexport\s+/);
  if (resto < 0) throw new Error('No se encontró el final de get_tvdCanales.');
  const fin = comienzo + 1 + resto;
  const seccion = codigo.slice(comienzo, fin);
  const ancla = 'canales:oferta.canales';
  if (seccion.split(ancla).length !== 3) {
    throw new Error('No se encontraron las dos respuestas del catálogo público.');
  }
  return "import { agregarDisponibilidadProgramacion } from 'backend/tvdProgramacion';\n"
    + codigo.slice(0, comienzo)
    + seccion.replaceAll(ancla, 'canales:await agregarDisponibilidadProgramacion(oferta.canales)')
    + codigo.slice(fin);
}
