// Componente para Mi Canal. ejecutar envía las operaciones de tvdEOEjecutar.
export async function montarProgramacionPublica(contenedor, codigo, ejecutar) {
  contenedor.replaceChildren();
  const seccion = document.createElement('section');
  seccion.setAttribute('aria-label', 'Programación pública');
  contenedor.append(seccion);

  const estado = document.createElement('p');
  estado.setAttribute('role', 'status');
  estado.textContent = 'Consultando programación…';
  seccion.append(estado);

  let datos;
  try {
    datos = await ejecutar('programacionEstado', [codigo]);
  } catch {
    estado.textContent = 'No se pudo consultar la programación pública.';
    return;
  }
  if (seccion.parentNode !== contenedor) return;
  if (!datos.vigente) {
    seccion.remove();
    return;
  }

  const interruptor = document.createElement('input');
  interruptor.type = 'checkbox';
  interruptor.setAttribute('role', 'switch');
  const habilitar = document.createElement('label');
  habilitar.append(interruptor, ' Programación pública');

  const dias = document.createElement('select');
  for (let valor = 1; valor <= 7; valor += 1) {
    dias.add(new Option(valor === 1 ? '24 horas' : valor + ' días', String(valor)));
  }
  const horizonte = document.createElement('label');
  horizonte.append('Horizonte de publicación ', dias);
  seccion.prepend(habilitar, horizonte);

  function reflejar() {
    interruptor.checked = datos.habilitada;
    dias.value = String(datos.dias);
    horizonte.hidden = !datos.habilitada;
  }

  async function guardar() {
    interruptor.disabled = true;
    dias.disabled = true;
    estado.textContent = 'Guardando…';
    try {
      datos = await ejecutar('programacionGuardar', [codigo, {
        habilitada: interruptor.checked, dias: Number(dias.value)
      }]);
      estado.textContent = 'Guardado.';
    } catch {
      estado.textContent = 'No se pudo guardar. Vuelve a intentarlo.';
    } finally {
      reflejar();
      interruptor.disabled = false;
      dias.disabled = false;
    }
  }
  estado.textContent = '';
  reflejar();
  interruptor.addEventListener('change', guardar);
  dias.addEventListener('change', guardar);
}
