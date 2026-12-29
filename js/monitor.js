/* ==========================================================
   App CFCX · Monitor TV
   - Modelo visual CPC v0.5.35: marco oscuro, identificación sobre imagen,
     barra compacta y selector desplegable de canales.
   - CH01 y CH02: señales HLS independientes.
   - CH03+: listas de YouTube; CH00 opcional y propio de la EO.
   - CH03+ con playlist del Panel TV (c.programa): un video a la vez con
     reloj compartido; todos los monitores ven el mismo video al mismo tiempo.
   Inicia silenciado (requisito de los navegadores para
   reproducir automáticamente); el usuario activa el sonido.
   ========================================================== */
(function () {
  var ICON = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>',
    muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/></svg>',
    sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
    pip: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1"/></svg>',
    schedule: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/></svg>',
    channels: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2"/><path d="m8 2 4 4 4-4"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function textoFiltro(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
  }

  function indiceDeNumero(canales, numero) {
    for (var i = 0; i < canales.length; i++) {
      if (canales[i].numero === numero) return i;
    }
    return 0;
  }

  /*
   * Canal inicial al abrir el monitor:
   *  1) Canal elegido por el usuario (USR), si sigue activo en el catálogo.
   *  2) SYS: CH00 si existe (configuración de la EO).
   *  3) SYS: CH01 si no hay CH00.
   *  4) Primer canal disponible.
   */
  function indicePredeterminado(canales) {
    var store = window.CFCX_STORE;
    var pref = store && store.getCanalPredeterminado ? store.getCanalPredeterminado() : null;
    if (pref) {
      for (var p = 0; p < canales.length; p++) {
        if (canales[p].codigo === pref) return p;
      }
    }
    for (var c = 0; c < canales.length; c++) {
      if (canales[c].codigo === 'CH00') return c;
    }
    return indiceDeNumero(canales, '01');
  }

  /**
   * @param {HTMLElement} root  contenedor donde se dibuja el monitor
   * @param {object} opts
   *   canales: catálogo público TV Digital normalizado
   *   Cada canal VPS lleva su URL HLS propia (rutaHls en Panel TV).
   *   inicial: número de canal inicial ("01")
   *   mostrarCanales: muestra el selector de canales
   */
  function Monitor(root, opts) {
    this.operarCalendario = opts.operarCalendario;
    this.conectarCalendario = opts.conectarCalendario;
    this.calendarioConectado = false;
    this.calendarioOcupado = false;
    this.avisoPendiente = null;
    this.avisosRegistrados = new Set();
    this.onAudiencia = typeof opts.onAudiencia === 'function' ? opts.onAudiencia : null;
    this.root = root;
    this.canales = opts.canales || [];
    this.mostrarCanales = opts.mostrarCanales !== false;
    this.muted = true;
    this.hls = null;
    this.media = null;
    this.fullscreenFallback = false;
    this.idx = opts.inicial ? indiceDeNumero(this.canales, opts.inicial) : indicePredeterminado(this.canales);
    this.render();
    if (this.canales.length) this.sintonizar(this.idx, false);
    else this.mensaje('Sin canales activos', 'El catálogo no tiene canales disponibles.');
  }

  Monitor.prototype.notificarAudiencia = function (reproduciendo, finalizar) {
    if (!this.onAudiencia) return;
    var c = this.canales[this.idx], codigo = c && c.codigo || '';
    var firma = codigo + '|' + reproduciendo + '|' + !!finalizar;
    if (this._firmaAudiencia === firma) return;
    this._firmaAudiencia = firma;
    this.onAudiencia({ codigo: codigo, reproduciendo: !!reproduciendo, finalizar: !!finalizar });
  };

  Monitor.prototype.render = function () {
    var self = this;
    var menu = this.mostrarCanales
      ? '<div class="tv-options" data-role="options" role="dialog" aria-label="Elegir canal" hidden>' +
          '<div class="tv-options-head"><strong>Canales</strong>' +
            '<button type="button" class="tv-options-close" data-act="close-menu" aria-label="Cerrar menú">' + ICON.close + '</button></div>' +
          '<input type="search" class="tv-channel-search" data-role="channel-search" placeholder="Buscar canal…" aria-label="Buscar por código o nombre" autocomplete="off">' +
          '<div class="tv-options-list" data-role="channel-list"></div>' +
          '<p class="tv-options-foot" data-role="menu-foot"></p>' +
        '</div>'
      : '';
    var selector = this.mostrarCanales
      ? '<button type="button" class="tv-btn tv-channel-trigger" data-act="channels" aria-haspopup="dialog" aria-expanded="false" aria-label="Elegir canal">' +
          '<span class="tv-channel-symbol">' + ICON.channels + ICON.down + '</span><span>Canales</span></button>'
      : '<span class="tv-channel-label">Monitor TV</span>';

    this.root.innerHTML =
      '<div class="tv" data-role="console">' +
        '<div class="tv-screen" data-role="screen">' +
          '<div class="tv-media" data-role="media"></div>' +
          '<div class="tv-caption" aria-live="polite">' +
            '<div class="tv-channel-heading"><strong data-role="osd">CH --</strong>' +
              '<span class="tv-channel-name" data-role="now"></span></div>' +
            '<span class="tv-live" data-role="live" hidden>TRANSMISIÓN CONTINUA</span>' +
          '</div>' +
          '<div class="tv-status" data-role="status" hidden><span data-role="status-text"></span>' +
            '<span class="tv-status-line" aria-hidden="true"></span></div>' +
          '<div class="tv-static" data-role="static" aria-hidden="true"></div>' +
          '<button type="button" class="tv-fs-close" data-act="exit-full" aria-label="Salir de pantalla completa" hidden>' +
            ICON.close + '</button>' +
        '</div>' +
        '<button type="button" class="tv-resume" data-act="resume" hidden>▶ Reproducir señal</button>' +
        '<div class="tv-controls">' +
          '<button type="button" class="tv-btn" data-act="sound" aria-label="Activar sonido">' + '<span data-role="sound-icon">' + ICON.muted + '</span><span>Audio</span></button>' +
          '<button type="button" class="tv-btn" data-act="schedule" aria-expanded="false" hidden>' + ICON.schedule + '<span>Programación</span></button>' +
          selector +
          '<button type="button" class="tv-btn" data-act="pip" aria-label="Monitor flotante" aria-pressed="false" title="Monitor flotante" hidden style="display:none">' + ICON.pip + '<span>Monitor</span></button>' +
          '<button type="button" class="tv-btn" data-act="full" aria-label="Pantalla completa">' + ICON.full + '<span>Pantalla</span></button>' +
        '</div>' + menu +
      '</div>' +
      '<dialog class="tv-schedule" data-role="schedule" aria-labelledby="tv-schedule-title">' +
        '<header class="tv-schedule-header"><div><h2 id="tv-schedule-title">Programación</h2>' +
          '<p data-role="schedule-channel"></p></div>' +
          '<button type="button" class="tv-schedule-calendar" data-act="calendar" hidden aria-label="Conectar Google Calendar">' +
            '<span class="tv-google-calendar" aria-hidden="true">31</span><span>Conectar</span></button>' +
          '<button type="button" data-act="close-schedule" aria-label="Cerrar programación">' + ICON.close + '</button></header>' +
        '<div class="tv-schedule-filters"><input type="search" aria-label="Buscar programa o emisión" placeholder="Buscar programa o emisión">' +
          '<button type="button" data-act="clear-schedule" hidden aria-label="Limpiar búsqueda">×</button>' +
          '<select aria-label="Fecha de transmisión" hidden></select></div>' +
        '<div class="tv-schedule-scroll"><table aria-label="Horario de programación">' +
          '<thead><tr><th scope="col">Hora</th><th scope="col">Programa</th><th scope="col">Título de la emisión</th><th scope="col" aria-label="Calendario">' + ICON.schedule + '</th></tr></thead>' +
          '<tbody></tbody></table></div>' +
        '<footer><p role="status"></p><p data-role="aviso-estado" aria-live="polite"></p></footer>' +
      '</dialog>';

    this.el = {
      console: this.root.querySelector('[data-role="console"]'),
      screen: this.root.querySelector('[data-role="screen"]'),
      media: this.root.querySelector('[data-role="media"]'),
      live: this.root.querySelector('[data-role="live"]'),
      osd: this.root.querySelector('[data-role="osd"]'),
      stat: this.root.querySelector('[data-role="static"]'),
      now: this.root.querySelector('[data-role="now"]'),
      sound: this.root.querySelector('[data-act="sound"]'),
      soundIcon: this.root.querySelector('[data-role="sound-icon"]'),
      scheduleButton: this.root.querySelector('[data-act="schedule"]'),
      schedule: this.root.querySelector('[data-role="schedule"]'),
      pip: this.root.querySelector('[data-act="pip"]'),
      menu: this.root.querySelector('[data-role="options"]'),
      menuTrigger: this.root.querySelector('[data-act="channels"]'),
      channelSearch: this.root.querySelector('[data-role="channel-search"]'),
      channelList: this.root.querySelector('[data-role="channel-list"]'),
      menuFoot: this.root.querySelector('[data-role="menu-foot"]'),
      status: this.root.querySelector('[data-role="status"]'),
      statusText: this.root.querySelector('[data-role="status-text"]'),
      resume: this.root.querySelector('[data-act="resume"]'),
      fullClose: this.root.querySelector('[data-act="exit-full"]')
    };

    if (this._superposiciones) this._superposiciones.destroy();
    this._superposiciones = window.TVD_SUPERPOSICIONES ? new window.TVD_SUPERPOSICIONES.Capa(this.el.screen) : null;

    this.onClick = function (event) {
      var button = event.target.closest('button');
      if (!button || !self.root.contains(button)) return;
      var action = button.getAttribute('data-act');
      if (action === 'sound') self.alternarSonido();
      else if (action === 'schedule') self.alternarProgramacion();
      else if (action === 'calendar') self.alternarCalendario();
      else if (action === 'close-schedule') self.cerrarProgramacion(true);
      else if (action === 'clear-schedule') {
        var buscador = self.el.schedule.querySelector('input');
        buscador.value = '';
        self.pintarProgramacion();
        buscador.focus();
      }
      else if (action === 'channels') self.alternarMenu();
      else if (action === 'close-menu') self.cerrarMenu();
      else if (action === 'pip') self.alternarPiP();
      else if (action === 'full') self.pantallaCompleta();
      else if (action === 'exit-full') self.cerrarPantallaCompleta();
      else if (action === 'resume') self.reanudar();
      else if (button.hasAttribute('data-pin')) {
        self.alternarPredeterminado(Number(button.getAttribute('data-pin')));
      }
      else if (button.hasAttribute('data-ch')) {
        var index = Number(button.getAttribute('data-ch'));
        self.cerrarMenu();
        if (Number.isInteger(index) && index >= 0 && index < self.canales.length) {
          self.sintonizar(index, true);
        }
      }
    };
    this.root.addEventListener('click', this.onClick);
    this.el.schedule.addEventListener('cancel', function (event) {
      event.preventDefault();
      self.cerrarProgramacion(true);
    });
    this.el.schedule.addEventListener('click', function (event) {
      if (event.target !== self.el.schedule) return;
      var rect = self.el.schedule.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom) self.cerrarProgramacion(true);
    });
    this.el.schedule.querySelector('input').addEventListener('input', function () {
      self.pintarProgramacion();
    });
    this.el.schedule.querySelector('select').addEventListener('change', function () {
      self.pintarProgramacion();
    });
    if (this.el.channelSearch) this.el.channelSearch.addEventListener('input', function () { self.pintarMenu(); });
    this.onDocumentPointer = function (event) {
      if (self.el.menu && !self.el.menu.hidden && !self.el.console.contains(event.target)) self.cerrarMenu();
    };
    this.onDocumentKey = function (event) {
      if (event.key !== 'Escape') return;
      if (self.fullscreenFallback) self.cerrarPantallaCompleta();
      else self.cerrarMenu();
    };
    document.addEventListener('pointerdown', this.onDocumentPointer);
    document.addEventListener('keydown', this.onDocumentKey);
    this.pintarMenu();
  };

  Monitor.prototype.pintarMenu = function () {
    if (!this.el.channelList) return;
    var self = this;
    var pref = this.preferido();
    var filtro = textoFiltro(this.el.channelSearch && this.el.channelSearch.value);
    this.el.channelList.innerHTML = this.canales.map(function (c, i) {
      if (filtro && textoFiltro(c.codigo + ' ' + c.numero + ' ' + c.nombre).indexOf(filtro) === -1) return '';
      var logo = typeof c.logo === 'string' && /^https:\/\//i.test(c.logo) ? c.logo : '';
      var fijado = pref === c.codigo;
      return '<div class="tv-channel-row">' +
        '<button type="button" class="tv-channel-option' + (i === self.idx ? ' is-active' : '') +
        '" data-ch="' + i + '" aria-pressed="' + (i === self.idx) + '">' +
        '<span class="tv-option-logo" aria-hidden="true">' + ICON.channels +
        (logo ? '<img alt="" loading="lazy" src="' + esc(logo) + '">' : '') + '</span>' +
        '<span class="tv-option-code">CH ' + esc(c.numero) + '</span>' +
        '<span class="tv-option-name">' + esc(c.nombre) + '</span>' +
        '<span class="tv-option-check" aria-hidden="true">' + (i === self.idx ? '✓' : '') + '</span>' +
        '</button>' +
        '<button type="button" class="tv-pin' + (fijado ? ' is-pinned' : '') + '" data-pin="' + i +
        '" aria-pressed="' + fijado + '" aria-label="' +
        (fijado ? 'Quitar CH ' + esc(c.numero) + ' como predeterminado' : 'Fijar CH ' + esc(c.numero) + ' como predeterminado') +
        '" title="' + (fijado ? 'Quitar predeterminado' : 'Fijar como predeterminado') + '">★</button>' +
        '</div>';
    }).join('') || '<p class="tv-options-empty">' + (filtro ? 'No se encontraron canales' : 'Sin canales disponibles') + '</p>';
    this.el.channelList.querySelectorAll('.tv-option-logo img').forEach(function (img) {
      function fallo() { img.remove(); }
      img.addEventListener('error', fallo, { once: true });
      if (img.complete && !img.naturalWidth) fallo();
    });
    if (this.el.menuFoot) {
      var fijo = this.canales.filter(function (c) { return c.codigo === pref; })[0];
      this.el.menuFoot.textContent = fijo
        ? 'Predeterminado: CH ' + fijo.numero + ' (elegido por ti)'
        : 'Predeterminado: ' + (this.canales.some(function (c) { return c.codigo === 'CH00'; }) ? 'CH 00' : 'CH 01') + ' (sistema)';
    }
  };

  Monitor.prototype.preferido = function () {
    var store = window.CFCX_STORE;
    return store && store.getCanalPredeterminado ? store.getCanalPredeterminado() : null;
  };

  Monitor.prototype.alternarPredeterminado = function (index) {
    var store = window.CFCX_STORE;
    var canal = this.canales[index];
    if (!canal || !store || !store.setCanalPredeterminado) return;
    if (this.preferido() === canal.codigo) store.quitarCanalPredeterminado();
    else store.setCanalPredeterminado(canal.codigo);
    this.pintarMenu();
  };

  Monitor.prototype.alternarMenu = function () {
    if (!this.el.menu) return;
    var abrir = this.el.menu.hidden;
    this.el.menu.hidden = !abrir;
    if (this.el.menuTrigger) this.el.menuTrigger.setAttribute('aria-expanded', String(abrir));
    if (abrir) {
      if (this.el.channelSearch) this.el.channelSearch.value = '';
      this.pintarMenu();
    }
  };

  Monitor.prototype.cerrarMenu = function () {
    if (this.el.menu) this.el.menu.hidden = true;
    if (this.el.menuTrigger) this.el.menuTrigger.setAttribute('aria-expanded', 'false');
  };

  Monitor.prototype.estado = function (state, text) {
    if (!this.el.status) return;
    this.el.status.hidden = !text;
    this.el.status.dataset.state = state || 'idle';
    this.el.statusText.textContent = text || '';
  };

  Monitor.prototype.reanudar = function () {
    if (this.el.resume) this.el.resume.hidden = true;
    var v = this.media;
    if (v && v.tagName === 'IFRAME') { this.pedirReproduccion(v); return; }
    if (v && v.tagName === 'VIDEO') {
      var result = v.play();
      if (result && result.catch) {
        var self = this;
        result.catch(function () {
          self.estado('action', 'Pulsa Reproducir para iniciar');
          if (self.el.resume) self.el.resume.hidden = false;
        });
      }
      return;
    }
    this.sintonizar(this.idx, false);
  };

  Monitor.prototype.activarPantallaCompletaInterna = function () {
    this.fullscreenFallback = true;
    document.body.classList.add('cfcx-tv-fs');
    if (this.el.fullClose) this.el.fullClose.hidden = false;
  };

  Monitor.prototype.cerrarPantallaCompleta = function () {
    if (this.fullscreenFallback) {
      this.fullscreenFallback = false;
      document.body.classList.remove('cfcx-tv-fs');
      if (this.el.fullClose) this.el.fullClose.hidden = true;
    } else if (document.fullscreenElement === this.el.screen && document.exitFullscreen) {
      document.exitFullscreen();
    }
  };

  // PiP nativo: únicamente el video HLS existente; no se duplica la señal.
  Monitor.prototype.modoPiP = function (v) {
    if (v && v.tagName === 'IFRAME') return window.top === window && window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function' ? 'document' : '';
    if (!v || v.tagName !== 'VIDEO' || v.readyState < 1 || !v.videoWidth || v.disablePictureInPicture) return '';
    if (document.pictureInPictureEnabled && typeof v.requestPictureInPicture === 'function') return 'standard';
    try {
      if (typeof v.webkitSetPresentationMode === 'function' && typeof v.webkitSupportsPresentationMode === 'function' && v.webkitSupportsPresentationMode('picture-in-picture')) return 'webkit';
    } catch (_) {}
    return '';
  };

  Monitor.prototype.pintarPiP = function () {
    var b = this.el.pip, v = this.media;
    if (!b) return;
    var activo = !!v && (document.pictureInPictureElement === v || v.webkitPresentationMode === 'picture-in-picture' || !!this._pipVirtual);
    var visible = activo || !!this.modoPiP(v);
    b.hidden = !visible;
    b.style.display = visible ? '' : 'none';
    b.classList.toggle('on', activo);
    b.setAttribute('aria-pressed', String(activo));
    b.setAttribute('aria-label', activo ? 'Cerrar monitor flotante' : 'Monitor flotante');
    b.title = b.getAttribute('aria-label');
  };

  Monitor.prototype.avisoPiP = function (texto) {
    if (!this.el || !this.el.console) return;
    clearTimeout(this._pipAvisoTimer);
    var aviso = this.el.console.querySelector('[data-role="pip-aviso"]');
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.dataset.role = 'pip-aviso';
      aviso.setAttribute('role', 'status');
      aviso.style.cssText = 'position:absolute;bottom:48px;left:8px;right:8px;z-index:70;background:#152338ee;color:#fff;padding:9px 12px;border-radius:7px;font-size:12px;line-height:1.4;pointer-events:none;overflow-wrap:anywhere';
      this.el.console.appendChild(aviso);
    }
    aviso.textContent = texto;
    this._pipAvisoTimer = setTimeout(function () { aviso.remove(); }, 10000);
  };

  Monitor.prototype.alternarPiP = async function () {
    var v = this.media, modo = this.modoPiP(v);
    if (this._pipPendiente) return;
    if (!v || !modo) { this.avisoPiP('Monitor flotante no disponible para este reproductor.'); return; }
    this._pipPendiente = true;
    var cerrando = document.pictureInPictureElement === v || v.webkitPresentationMode === 'picture-in-picture' || !!this._pipVirtual;
    try {
      if (modo === 'document') await this.alternarPiPVirtual(v);
      else if (document.pictureInPictureElement === v) await document.exitPictureInPicture();
      else if (v.webkitPresentationMode === 'picture-in-picture') v.webkitSetPresentationMode('inline');
      else if (modo === 'standard') {
        try { await v.requestPictureInPicture(); }
        catch (error) {
          if (this.media !== v) return;
          if (typeof v.webkitSetPresentationMode === 'function' && typeof v.webkitSupportsPresentationMode === 'function' && v.webkitSupportsPresentationMode('picture-in-picture')) {
            try { v.webkitSetPresentationMode('picture-in-picture'); }
            catch (alternativo) { throw new Error((error.name || 'PiP') + ': ' + (error.message || '') + ' / Safari: ' + (alternativo.message || alternativo.name)); }
          } else throw error;
        }
      } else v.webkitSetPresentationMode('picture-in-picture');
      if (this.media !== v && document.pictureInPictureElement === v) await document.exitPictureInPicture();
      if (this.media === v && modo !== 'document') {
        var self = this;
        setTimeout(function () {
          if (self.media !== v) return;
          var activo = document.pictureInPictureElement === v || v.webkitPresentationMode === 'picture-in-picture';
          if (activo === cerrando) self.avisoPiP('El navegador no confirmó ' + (cerrando ? 'el cierre' : 'la apertura') + ' del monitor flotante.');
          self.pintarPiP();
        }, 900);
      }
    } catch (error) {
      if (this.media === v) {
        console.warn('TVD PiP', error);
        this.avisoPiP('Monitor flotante: ' + (error.name || 'Error') + ' · ' + (error.message || 'El navegador rechazó la solicitud.'));
      }
    } finally {
      this._pipPendiente = false;
      this.pintarPiP();
    }
  };

  // Prueba Document PiP: un solo iframe, con resincronización tras cada traslado.
  Monitor.prototype.alternarPiPVirtual = async function (v) {
    if (this._pipVirtual) { this._pipVirtual.close(); return; }
    var self = this, canal = this.canales[this.idx];
    var w = await window.documentPictureInPicture.requestWindow({width: 360, height: 300});
    if (this.media !== v) { w.close(); return; }
    this._pipVirtual = w;
    var d = w.document;
    d.title = 'TV Digital Internet';
    var css = d.createElement('style');
    css.textContent = 'body{margin:0;background:#152338;color:#edf4fc;font:12px system-ui,sans-serif;display:flex;flex-direction:column;height:100vh}header,footer{display:flex;align-items:center;justify-content:space-between;padding:5px 10px;gap:8px}header{min-height:24px}main{flex:1;min-height:0;background:#071a33;display:flex;align-items:center;justify-content:center}iframe{width:100%;height:100%;border:0;display:block}button{background:transparent;color:inherit;border:0;border-radius:7px;cursor:pointer;padding:6px}button:hover{background:#ffffff20}button svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}button.on{color:#ffce72}';
    d.head.appendChild(css);
    var h = d.createElement('header'), m = d.createElement('main'), foot = d.createElement('footer');
    var label = d.createElement('strong'); label.textContent = 'CH ' + canal.numero + ' · ' + canal.nombre; h.appendChild(label);
    var audio = d.createElement('button'); audio.type = 'button';
    function sonido() { audio.innerHTML = self.muted ? ICON.muted : ICON.sound; audio.classList.toggle('on', !self.muted); audio.setAttribute('aria-label', self.muted ? 'Activar sonido' : 'Silenciar'); }
    sonido(); audio.onclick = function () { self.alternarSonido(); sonido(); };
    var regresar = d.createElement('button'); regresar.type = 'button'; regresar.textContent = 'Regresar al monitor'; regresar.onclick = function () { w.close(); };
    foot.append(audio, regresar); d.body.append(h, m, foot);
    w.addEventListener('message', function (e) {
      if (!/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(e.origin) || self.media !== v || e.source !== v.contentWindow) return;
      if (self._onYtEstado) self._onYtEstado(e);
      if (self._onYtMensaje) self._onYtMensaje(e);
      sonido();
    });
    w.addEventListener('pagehide', function () {
      if (self._pipVirtual !== w) return;
      self._pipVirtual = null;
      if (self.media === v) self.sintonizar(self.idx, false);
      else self.pintarPiP();
    }, {once:true});
    // El cambio de documento puede recargar YouTube; se conserva el reloj de TVD.
    var aviso = document.createElement('div'); aviso.className = 'tv-msg';
    aviso.textContent = 'Reproducción en ventana flotante';
    this.el.media.appendChild(aviso);
    this.notificarAudiencia(false);
    m.appendChild(v);
    if (canal.programa) {
      clearTimeout(this._programaT);
      this.avanzarPrograma(canal);
      v.addEventListener('load', function () {
        if (self._pipVirtual === w && self.media === v) {
          clearTimeout(self._programaT);
          self.avanzarPrograma(canal);
        }
      }, {once:true});
    }
    this.pintarPiP();
  };

  Monitor.prototype.limpiarMedia = function () {
    if (this._pipVirtual) {
      var flotante = this._pipVirtual;
      this._pipVirtual = null;
      try { flotante.close(); } catch (_) {}
    }
    var anterior = this.media;
    if (anterior && anterior.tagName === 'VIDEO') {
      try {
        if (document.pictureInPictureElement === anterior && document.exitPictureInPicture) document.exitPictureInPicture().catch(function () {});
        else if (anterior.webkitPresentationMode === 'picture-in-picture') anterior.webkitSetPresentationMode('inline');
      } catch (_) {}
    }
    this.notificarAudiencia(false);
    clearTimeout(this._programaT); this._programaT = null;
    clearTimeout(this._vigilaT); clearTimeout(this._reintentoT);
    if (this.hls) { try { this.hls.destroy(); } catch (e) {} this.hls = null; }
    if (this.media && this.media.tagName === 'VIDEO') {
      try { this.media.pause(); this.media.removeAttribute('src'); this.media.load(); } catch (e) {}
    }
    this.media = null;
    this.pintarPiP();
    this.el.media.innerHTML = '';
  };

  Monitor.prototype.mensaje = function (titulo, detalle) {
    this.estado('error', titulo);
    this.el.media.innerHTML = '<div class="tv-msg"><strong>' + esc(titulo) + '</strong><span>' + esc(detalle) + '</span></div>';
  };

  Monitor.prototype.cerrarProgramacion = function (devolverFoco) {
    clearTimeout(this._actualizarProgramacion);
    this._consultaProgramacion?.abort();
    this._consultaProgramacion = null;
    this._transmisiones = [];
    this._programacionRecibida = '';
    this.avisoPendiente = null;
    if (this.el.schedule.open) this.el.schedule.close();
    if (devolverFoco) this.el.scheduleButton.focus({preventScroll: true});
    this.el.schedule.querySelector('input').value = '';
    this.el.schedule.querySelector('[data-role="aviso-estado"]').textContent = '';
    this.el.scheduleButton.setAttribute('aria-expanded', 'false');
  };

  var zonaProgramacion = 'America/Mexico_City';
  var fechaProgramacion = new Intl.DateTimeFormat('es-MX', {
    timeZone: zonaProgramacion, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });
  var horaProgramacion = new Intl.DateTimeFormat('es-MX', {
    timeZone: zonaProgramacion, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });

  function etiquetaEmision(valor) {
    return String(valor || '').replace(/(?:https?:\/\/|www\.)\S+|\b[\w.-]+\.(?:com|mx|org|net|tv|be|io|info)(?:\/\S*)?/gi, '').trim();
  }

  function nombresEmision(evento) {
    if (evento.programa) return [etiquetaEmision(evento.programa) || 'Programa', etiquetaEmision(evento.tituloEmision)];
    var titulo = String(evento.titulo || '');
    var corte = titulo.lastIndexOf(' - ');
    if (corte >= 0) return [etiquetaEmision(titulo.slice(corte + 3)) || 'Programa', etiquetaEmision(titulo.slice(0, corte))];
    return [etiquetaEmision(titulo) || 'Programa', ''];
  }

  Monitor.prototype.pintarProgramacion = function () {
    var panel = this.el.schedule;
    var filtro = textoFiltro(panel.querySelector('input').value);
    var emision = this._emisionCompartida;
    var selector = panel.querySelector('select');
    var seleccion = selector.value;
    var porFecha = new Map();
    var coincidencias = [];
    for (var evento of this._transmisiones) {
      if (emision && evento.ocurrenciaId !== emision) continue;
      var inicio = new Date(evento.inicio);
      if (!Number.isFinite(inicio.getTime())) continue;
      var nombres = nombresEmision(evento);
      var fecha = fechaProgramacion.format(inicio);
      var fila = {evento: evento, inicio: inicio, nombres: nombres, fecha: fecha};
      if (!porFecha.has(fecha)) porFecha.set(fecha, []);
      porFecha.get(fecha).push(fila);
      if (filtro && textoFiltro(nombres.join(' ')).includes(filtro)) coincidencias.push(fila);
    }

    selector.replaceChildren();
    for (var fecha of porFecha.keys()) selector.add(new Option(fecha, fecha));
    if (porFecha.has(seleccion)) selector.value = seleccion;
    selector.hidden = !!emision || !!filtro || !porFecha.size;
    panel.querySelector('[data-act="clear-schedule"]').hidden = !filtro;

    var filas = filtro && !emision ? coincidencias : porFecha.get(selector.value) || [];
    var fragmento = document.createDocumentFragment();
    for (var dato of filas) {
      var renglon = document.createElement('tr');
      var hora = renglon.insertCell();
      var tiempo = document.createElement('time');
      tiempo.dateTime = dato.evento.inicio;
      tiempo.textContent = horaProgramacion.format(dato.inicio);
      hora.append(tiempo);
      if (filtro) {
        var dia = document.createElement('small');
        dia.textContent = dato.fecha;
        hora.append(dia);
      }
      renglon.insertCell().textContent = dato.nombres[0];
      renglon.insertCell().textContent = dato.nombres[1];
      renglon.classList.toggle('tv-schedule-saved', this.avisosRegistrados.has(dato.evento.ocurrenciaId));
      renglon.classList.toggle('tv-schedule-pending', this.avisoPendiente?.ocurrenciaId === dato.evento.ocurrenciaId);
      var aviso = renglon.insertCell();
      if (this.operarCalendario && dato.evento.ocurrenciaId && dato.inicio.getTime() > Date.now()) {
        aviso.append(this.crearControlAviso(dato.evento, dato.nombres[0], !!emision));
      }
      fragmento.append(renglon);
    }
    panel.querySelector('tbody').replaceChildren(fragmento);
    panel.querySelector('[role="status"]').textContent = filas.length
      ? 'Hora del centro de México · Programación sujeta a cambios.'
      : emision ? 'Esta emisión ya no figura en la programación del canal.' : 'No hay programas para mostrar.';
  };

  Monitor.prototype.crearControlAviso = function (evento, programa, mostrarEtiqueta) {
    var boton = document.createElement('button');
    var guardado = this.avisosRegistrados.has(evento.ocurrenciaId);
    boton.type = 'button';
    boton.className = 'tv-schedule-alert';
    var pendiente = this.avisoPendiente?.ocurrenciaId === evento.ocurrenciaId;
    var etiqueta = guardado ? 'Aviso agregado' : pendiente ? (this.calendarioOcupado ? 'Guardando…' : 'Pendiente') : 'Avisarme';
    boton.innerHTML = guardado ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>' : ICON.schedule;
    if (guardado || pendiente || mostrarEtiqueta) {
      var texto = document.createElement('span');
      texto.textContent = etiqueta;
      boton.append(texto);
    }
    boton.title = etiqueta;
    boton.setAttribute('aria-label', boton.title + ' · ' + programa);
    boton.classList.toggle('is-saved', guardado);
    boton.disabled = guardado || this.calendarioOcupado;
    boton.addEventListener('click', () => this.gestionarCalendario({
      accion: 'avisar', codigo: this.canales[this.idx].codigo, ocurrenciaId: evento.ocurrenciaId
    }));
    return boton;
  };

  Monitor.prototype.pintarControlCalendario = function () {
    var boton = this.el.schedule.querySelector('[data-act="calendar"]');
    var etiqueta = this.calendarioConectado ? 'Desconectar' : 'Conectar';
    boton.hidden = !this.operarCalendario;
    boton.disabled = this.calendarioOcupado;
    boton.lastElementChild.textContent = etiqueta;
    boton.setAttribute('aria-label', etiqueta + ' Google Calendar');
    this.el.schedule.querySelectorAll('.tv-schedule-alert').forEach(function (aviso) {
      aviso.disabled = boton.disabled || aviso.classList.contains('is-saved');
    });
  };

  Monitor.prototype.alternarCalendario = function () {
    var solicitud = this.calendarioConectado ? {accion: 'desconectar'} : this.avisoPendiente;
    return this.gestionarCalendario(solicitud, !this.calendarioConectado);
  };

  Monitor.prototype.gestionarCalendario = async function (solicitud, conectar) {
    if (this.calendarioOcupado) return;
    var estado = this.el.schedule.querySelector('[data-role="aviso-estado"]');
    if (!conectar && solicitud.accion === 'avisar' && !this.calendarioConectado) {
      this.avisoPendiente = solicitud;
      this.pintarProgramacion();
      estado.textContent = 'Pulsa Conectar para agregar este aviso a Google Calendar.';
      this.el.schedule.querySelector('[data-act="calendar"]').focus();
      return;
    }

    var consulta = this._consultaProgramacion;
    this.calendarioOcupado = true;
    if (solicitud?.accion === 'avisar') {
      this.avisoPendiente = solicitud;
      this.pintarProgramacion();
    }
    this.pintarControlCalendario();
    estado.textContent = conectar ? 'Conectando con Google Calendar…' : 'Procesando…';
    var mensaje;
    try {
      var resultado = await (conectar ? this.conectarCalendario(solicitud) : this.operarCalendario(solicitud));
      if (typeof resultado.conectado === 'boolean') this.calendarioConectado = resultado.conectado;
      if (resultado.id && resultado.id === 'tvd' + solicitud?.ocurrenciaId) {
        this.avisosRegistrados.add(solicitud.ocurrenciaId);
        this.avisoPendiente = null;
        mensaje = 'Aviso agregado a Google Calendar.';
      } else if (solicitud?.accion === 'desconectar') {
        this.avisosRegistrados.clear();
        this.avisoPendiente = null;
        mensaje = 'Google Calendar desconectado.';
      } else if (resultado.cancelado) {
        mensaje = 'Conexión cancelada.';
      } else if (!this.calendarioConectado && solicitud) {
        if (consulta === this._consultaProgramacion) this.avisoPendiente = solicitud;
        mensaje = 'Pulsa Conectar para agregar este aviso a Google Calendar.';
      } else if (solicitud) {
        this.avisoPendiente = null;
        mensaje = 'Google Calendar conectado. No se pudo agregar el aviso. Vuelve a intentarlo.';
      } else {
        mensaje = 'Google Calendar conectado.';
      }
    } catch (error) {
      if (consulta === this._consultaProgramacion) this.avisoPendiente = null;
      mensaje = error.mensajeVisible || (conectar ? 'No se pudo conectar con Google Calendar.' : 'No se pudo completar la solicitud. Vuelve a intentarlo.');
    } finally {
      this.calendarioOcupado = false;
      if (consulta === this._consultaProgramacion && this.el.schedule.open) {
        estado.textContent = mensaje;
      }
      if (this.el.schedule.open && this._transmisiones.length) this.pintarProgramacion();
      this.pintarControlCalendario();
    }
  };

  Monitor.prototype.consultarCalendario = async function () {
    if (!this.operarCalendario || this.calendarioOcupado) return;
    this.calendarioOcupado = true;
    this.pintarControlCalendario();
    try {
      var resultado = await this.operarCalendario();
      if (this.calendarioConectado && !resultado.conectado) {
        this.avisosRegistrados.clear();
        if (this.el.schedule.open && this._transmisiones.length) this.pintarProgramacion();
      }
      this.calendarioConectado = resultado.conectado;
    } catch {
      /* Una falla de red no confirma que la conexión haya terminado. */
    } finally {
      this.calendarioOcupado = false;
      this.pintarControlCalendario();
    }
  };

  Monitor.prototype.alternarProgramacion = async function (emision, avisarme) {
    var canal = this.canales[this.idx];
    if (this.el.schedule.open) { this.cerrarProgramacion(true); return; }
    if (!canal?.programacionPublica) return;
    var consulta = new AbortController();
    this._consultaProgramacion = consulta;
    this._emisionCompartida = typeof emision === 'string' ? emision : null;
    var buscador = this.el.schedule.querySelector('input');
    buscador.value = '';
    buscador.hidden = !!this._emisionCompartida;
    this._transmisiones = [];
    var panel = this.el.schedule;
    var estado = panel.querySelector('[role="status"]');
    panel.querySelector('tbody').replaceChildren();
    panel.querySelector('select').hidden = true;
    panel.querySelector('[data-act="clear-schedule"]').hidden = true;
    this.cerrarMenu();
    panel.querySelector('[data-role="schedule-channel"]').textContent = canal.nombre;
    var ancla = this.el.scheduleButton.getBoundingClientRect();
    var ancho = Math.min(540, window.innerWidth - 16);
    var debajo = window.innerHeight - ancla.bottom - 16;
    var arriba = ancla.top - 16;
    var sobre = debajo < 300 && arriba > debajo;
    var espacio = sobre ? arriba : debajo;
    panel.style.width = ancho + 'px';
    panel.style.left = Math.max(8, Math.min(ancla.left, window.innerWidth - ancho - 8)) + 'px';
    panel.style.maxHeight = (espacio >= 160 ? Math.min(420, espacio) : window.innerHeight - 16) + 'px';
    panel.style.top = espacio < 160 ? '8px' : sobre ? 'auto' : (ancla.bottom + 8) + 'px';
    panel.style.bottom = espacio >= 160 && sobre ? (window.innerHeight - ancla.top + 8) + 'px' : 'auto';
    panel.showModal();
    this.consultarCalendario();
    this.el.scheduleButton.setAttribute('aria-expanded', 'true');
    estado.textContent = 'Cargando programación…';
    await this.actualizarProgramacion(canal.codigo, consulta);
    if (avisarme && !consulta.signal.aborted && this._emisionCompartida) {
      panel.querySelector('.tv-schedule-alert:not(:disabled)')?.focus();
    }
  };

  Monitor.prototype.actualizarProgramacion = async function (codigo, consulta) {
    var estado = this.el.schedule.querySelector('[role="status"]');
    var url = new URL('tvdProgramacion', window.TVD_CONFIG.canalesPublicosUrl);
    url.searchParams.set('canal', codigo);
    var contexto = window.TVD_CONTEXTO.resolver(location.search, window.TVD_CONFIG);
    if (contexto.eo) url.searchParams.set('eo', contexto.eo);
    try {
      var respuesta = await fetch(url, {signal: consulta.signal});
      if (consulta.signal.aborted) return;
      if (respuesta.status === 403 || respuesta.status === 404) {
        this.cerrarProgramacion();
        this.el.scheduleButton.hidden = true;
        return;
      }
      if (!respuesta.ok) throw new Error('PROGRAMACION_NO_DISPONIBLE');
      var datos = await respuesta.json();
      if (consulta.signal.aborted) return;
      var transmisiones = Array.isArray(datos.transmisiones) ? datos.transmisiones : [];
      var recibido = JSON.stringify(transmisiones);
      if (recibido !== this._programacionRecibida || estado.dataset.error) {
        this._programacionRecibida = recibido;
        this._transmisiones = transmisiones;
        delete estado.dataset.error;
        this.pintarProgramacion();
      }
    } catch (error) {
      if (!consulta.signal.aborted) {
        estado.dataset.error = 'true';
        estado.textContent = this._transmisiones.length
          ? 'No se pudo actualizar. Se muestra la última programación recibida.'
          : 'No se pudo consultar la programación.';
      }
    } finally {
      if (!consulta.signal.aborted) {
        this._actualizarProgramacion = setTimeout(() => this.actualizarProgramacion(codigo, consulta), 15000);
      }
    }
  };

  Monitor.prototype.sintonizar = function (i, conEfecto) {
    var c = this.canales[i];
    if (!c) return;
    this.idx = i;
    this.cerrarProgramacion();
    this.el.scheduleButton.hidden = !c.programacionPublica;
    this._ultimoAjusteReloj = 0;
    this.cerrarMenu();
    this.limpiarMedia();
    this.estado('', '');
    if (this.el.resume) this.el.resume.hidden = true;

    if (conEfecto) {
      var st = this.el.stat;
      st.classList.remove('on');
      void st.offsetWidth;
      st.classList.add('on');
    }
    this.el.osd.textContent = 'CH ' + c.numero;
    this.el.live.hidden = c.tipo !== 'hls' && c.tipo !== 'youtube-live';
    if (this.el.sound) this.el.sound.hidden = c.tipo === 'embed';
    this.el.now.textContent = c.nombre;
    this._superposiciones?.actualizar(c.superposiciones);
    this.pintarMenu();

    if (c.tipo === 'hls') this.montarHls(c);
    else if (c.tipo === 'youtube-live' || c.tipo === 'embed') this.montarExterno(c);
    else if (c.tipo === 'youtube' && c.programa) this.montarPrograma(c);
    else if (c.tipo === 'youtube') this.mensaje('Programación no disponible', 'Esperando programación sincronizada');
    else this.mensaje('Canal en preparación', 'Contenido aún no disponible.');

  };

  Monitor.prototype.montarHls = function (canal) {
    var self = this;
    var url = canal.url;
    this._reintento = false;
    if (!url) { this.mensaje('Señal no configurada', 'Falta la URL HLS del canal en Panel TV.'); return; }
    this.estado('loading', 'Cargando señal…');

    var v = document.createElement('video');
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.autoplay = true;
    v.muted = this.muted;
    v.controls = false;
    this.el.media.appendChild(v);
    this.media = v;
    ['loadedmetadata','loadeddata','resize','playing','enterpictureinpicture','leavepictureinpicture','webkitpresentationmodechanged','emptied'].forEach(function (evento) {
      v.addEventListener(evento, function () { if (self.media === v) self.pintarPiP(); });
    });
    this.pintarPiP();
    v.addEventListener('playing', function () {
      if (self.media === v) { self.estado('', ''); self.notificarAudiencia(true); }
    });
    v.addEventListener('waiting', function () {
      if (self.media === v) { self.estado('reconnecting', 'Recuperando señal…'); self.notificarAudiencia(false); }
    });
    ['pause','ended','error','stalled'].forEach(function (evento) { v.addEventListener(evento, function () { if (self.media === v) self.notificarAudiencia(false); }); });
    var reproducir = function () {
      var p = v.play();
      if (p && p.catch) p.catch(function (err) {
        if (self.media !== v || !err || err.name === 'AbortError') return;
        self.estado('action', 'Pulsa Reproducir para iniciar');
        if (self.el.resume) self.el.resume.hidden = false;
      });
    };
    var fallo = function () {
      if (self.media !== v) return;
      self.limpiarMedia();
      self.estado('error', 'Señal no disponible');
      self.mensaje('Señal no disponible por el momento', 'Intenta de nuevo en unos minutos');
      if (self.el.resume) { self.el.resume.textContent = '↻ Reintentar señal'; self.el.resume.hidden = false; }
    };

    if (window.Hls && window.Hls.isSupported()) {
      var hls = new window.Hls({ lowLatencyMode: false, backBufferLength: 30 });
      this.hls = hls;
      hls.loadSource(url);
      hls.attachMedia(v);
      hls.on(window.Hls.Events.MANIFEST_PARSED, function () { if (self.hls === hls) reproducir(); });
      hls.on(window.Hls.Events.ERROR, function (_e, data) {
        if (!data || !data.fatal || self.hls !== hls) return;
        if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
          // reintento único de red antes de mostrar el aviso
          if (!self._reintento) { self._reintento = true; hls.startLoad(); return; }
        } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }
        fallo();
      });
    } else if (v.canPlayType('application/vnd.apple.mpegurl')) {
      v.src = url;
      v.addEventListener('error', fallo, { once: true });
      reproducir();
    } else {
      fallo();
    }
  };

  Monitor.prototype.montarExterno = function (c) {
    var u;
    try { u = new URL(c.url); } catch (_) { this.mensaje('Fuente inválida','Verifica la configuración del canal.'); return; }
    if (u.protocol !== 'https:' || u.username || u.password) { this.mensaje('Fuente inválida','Se requiere HTTPS.'); return; }
    var f = document.createElement('iframe'), self = this;
    f.title = 'Canal ' + c.nombre;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.setAttribute('allowfullscreen','');
    if (c.tipo === 'youtube-live') {
      if (u.hostname !== 'www.youtube.com' || !/^\/embed\/[\w-]{11}$/.test(u.pathname)) { this.mensaje('Fuente inválida','Se requiere un video oficial de YouTube.'); return; }
      u.search = new URLSearchParams({autoplay:'1',mute:this.muted?'1':'0',playsinline:'1',enablejsapi:'1',origin:location.origin}).toString();
      this.vigilarReproduccion(f);
    } else {
      f.addEventListener('load',function(){if(self.media===f)self.estado('','');});
    }
    this.estado('loading','Cargando señal externa…');
    this.media=f;
    f.src=u.href;
    this.el.media.appendChild(f);
    this.pintarPiP();
  };

  Monitor.prototype.montarYoutube = function (c) {
    if (!c.playlist) { this.mensaje('Canal ' + c.nombre, 'Lista de reproducción por definir'); return; }
    var src = 'https://www.youtube.com/embed/videoseries' +
      '?list=' + encodeURIComponent(c.playlist) +
      '&autoplay=1&mute=' + (this.muted ? '1' : '0') +
      '&playsinline=1&rel=0&modestbranding=1&enablejsapi=1&loop=1';
    this.estado('loading', 'Cargando contenido…');
    var f = document.createElement('iframe');
    f.src = src;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    var self = this;
    this.vigilarReproduccion(f);
    f.title = 'Canal ' + c.nombre;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.setAttribute('allowfullscreen', '');
    this.el.media.appendChild(f);
    this.media = f;
    this.pintarPiP();
  };

  // Playlist del Panel TV: posición = (hora del servidor - origen del ciclo) mod duración total.
  Monitor.prototype.montarPrograma = function (c) {
    var self = this;
    var p = c.programa;
    var total = p.videos.reduce(function (t, v) { return t + v.duracion; }, 0);
    var pos = Math.floor((Date.now() + p.desfase - p.origen) / 1000) % total;
    if (pos < 0) pos += total;
    var i = 0;
    while (pos >= p.videos[i].duracion) { pos -= p.videos[i].duracion; i += 1; }
    var v = p.videos[i];
    var restante = (v.duracion - pos) * 1000 + 500;
    var siguiente = function () { self.avanzarPrograma(c); };
    this.estado('loading', 'Cargando contenido…');
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube.com/embed/' + encodeURIComponent(v.id) +
      '?start=' + pos + '&autoplay=1&mute=' + (this.muted ? '1' : '0') +
      '&playsinline=1&rel=0&modestbranding=1&controls=0&enablejsapi=1';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.title = 'Canal ' + c.nombre;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.setAttribute('allowfullscreen', '');
    this.vigilarReproduccion(f);
    this.el.media.appendChild(f);
    this.media = f;
    this.pintarPiP();
    this.el.now.textContent = c.nombre + (v.titulo ? ' · ' + v.titulo : '');
    // Video no disponible: se espera su horario sin romper el reloj compartido.
    if (!this._onYtMensaje) {
      this._onYtMensaje = function (event) {
        if (!/youtube(-nocookie)?\.com$/.test(String(event.origin || '').replace(/^https:\/\/(www\.)?/, ''))) return;
        var m = self.media;
        if (!m || m.tagName !== 'IFRAME' || event.source !== m.contentWindow || !/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(event.origin)) return;
        var d = null;
        try { d = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch (e) { return; }
        if (d && d.event === 'onError') {
          self.limpiarMedia();
          self.mensaje('Programa no disponible', 'El siguiente programa inicia en breve');
          var canal = self.canales[self.idx];
          self._programaT = setTimeout(function () {
            var vigente = self.canales[self.idx];
            if (vigente && canal && vigente.codigo === canal.codigo) { self.limpiarMedia(); self.estado('', ''); self.montarPrograma(vigente); }
          }, self._restante || 5000);
        }
      };
      window.addEventListener('message', this._onYtMensaje);
    }
    this._restante = restante;
    this._programaT = setTimeout(siguiente, restante);
  };

  // Cambio de video dentro de un programa: se carga el siguiente en el mismo
  // iframe (sin recargarlo), así no hay corte visible ni se pierde el sonido.
  Monitor.prototype.avanzarPrograma = function (c) {
    var self = this;
    var actual = this.canales[this.idx];
    if (!actual || actual.codigo !== c.codigo) return;
    var f = this.media;
    if (!f || f.tagName !== 'IFRAME') { this.limpiarMedia(); this.montarPrograma(actual); return; }
    var p = actual.programa;
    var total = p.videos.reduce(function (t, v) { return t + v.duracion; }, 0);
    var pos = Math.floor((Date.now() + p.desfase - p.origen) / 1000) % total;
    if (pos < 0) pos += total;
    var i = 0;
    while (pos >= p.videos[i].duracion) { pos -= p.videos[i].duracion; i += 1; }
    var v = p.videos[i];
    var restante = (v.duracion - pos) * 1000 + 500;
    this._restante = restante;
    this._programaT = setTimeout(function () { self.avanzarPrograma(actual); }, restante);
    this.el.now.textContent = actual.nombre + (v.titulo ? ' · ' + v.titulo : '');
    try {
      f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'loadVideoById', args: [v.id, pos] }), '*');
    } catch (e) {}
  };

  // Pide a YouTube reproducir en silencio y solicita informes de estado.
  Monitor.prototype.pedirReproduccion = function (f) {
    var cmd = function (func) {
      try { f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: [] }), '*'); } catch (e) {}
    };
    try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'cfcx' }), '*'); } catch (e) {}
    // Respeta el sonido que eligió el usuario también tras un cambio de playlist.
    this._pedidoT = Date.now();
    cmd(this.muted ? 'mute' : 'unMute');
    cmd('playVideo');
  };

  // El navegador bloqueó el sonido en el video nuevo: el monitor lo muestra como silenciado.
  Monitor.prototype.reflejarSilencio = function () {
    this.muted = true;
    if (this.el.sound) {
      this.el.soundIcon.innerHTML = ICON.muted;
      this.el.sound.classList.remove('on');
      this.el.sound.setAttribute('aria-label', 'Activar sonido');
    }
    this.estado('action', 'Pulsa el botón de sonido para escuchar');
  };

  // Canales YouTube: arrancan solos en silencio. Si YouTube no confirma la
  // reproducción, se ofrece el botón "Reproducir señal" (no se pide play en los canales virtuales por defecto).
  Monitor.prototype.vigilarReproduccion = function (f) {
    var self = this;
    this._sonando = false;
    clearTimeout(this._vigilaT); clearTimeout(this._reintentoT);
    f.addEventListener('load', function () {
      if (self.media !== f) return;
      self.estado('', '');
      self.pedirReproduccion(f);
      self._reintentoT = setTimeout(function () { if (self.media === f && !self._sonando) self.pedirReproduccion(f); }, 1500);
      self._vigilaT = setTimeout(function () {
        if (self.media !== f || self._sonando) return;
        if (self.el.resume) { self.el.resume.textContent = '▶ Reproducir señal'; self.el.resume.hidden = false; }
      }, 6000);
    });
    if (!this._onYtEstado) {
      this._onYtEstado = function (event) {
        var m = self.media;
        if (!m || m.tagName !== 'IFRAME' || event.source !== m.contentWindow) return;
        var d = null;
        try { d = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch (e) { return; }
        if (d && d.event === 'onStateChange' && typeof d.info === 'number') self.notificarAudiencia(d.info === 1);
        if (d && d.event === 'infoDelivery' && d.info) {
          if (typeof d.info.playerState === 'number') self.notificarAudiencia(d.info.playerState === 1);
          if (d.info.playerState === 1) {
            var canal = self.canales[self.idx], p = canal && canal.programa;
            if (p && Number.isFinite(d.info.currentTime) && Date.now() - (self._ultimoAjusteReloj || 0) > 5000) {
              var total = p.videos.reduce(function (t, v) { return t + v.duracion; }, 0);
              var pos = ((Math.floor((Date.now() + p.desfase - p.origen) / 1000) % total) + total) % total;
              var i = 0;
              while (pos >= p.videos[i].duracion) { pos -= p.videos[i].duracion; i++; }
              var id = d.info.videoData && d.info.videoData.video_id;
              if (id && id !== p.videos[i].id) {
                self._ultimoAjusteReloj = Date.now();
                clearTimeout(self._programaT);
                self.avanzarPrograma(canal);
              } else if (id === p.videos[i].id && Math.abs(d.info.currentTime - pos) > 4) {
                self._ultimoAjusteReloj = Date.now();
                try { m.contentWindow.postMessage(JSON.stringify({event:'command',func:'seekTo',args:[pos,true]}),'https://www.youtube.com'); } catch (e) {}
              }
            }
            self._sonando = true;
            if (self.el.resume) self.el.resume.hidden = true;
          }
          // Reproduce, pero el navegador lo tiene silenciado: se refleja en el botón.
          // Se ignora el primer segundo tras pedir el sonido: YouTube tarda en aplicarlo.
          if (d.info.muted === true && !self.muted && Date.now() - (self._pedidoT || 0) > 3000) self.reflejarSilencio();
        }
      };
      window.addEventListener('message', this._onYtEstado);
    }
  };

  Monitor.prototype.alternarSonido = function () {
    this.muted = !this.muted;
    var m = this.media;
    if (m && m.tagName === 'VIDEO') {
      m.muted = this.muted;
      if (!this.muted) { var p = m.play(); if (p && p.catch) p.catch(function () {}); }
    } else if (m && m.tagName === 'IFRAME') {
      try {
        m.contentWindow.postMessage(JSON.stringify({ event: 'command', func: this.muted ? 'mute' : 'unMute', args: [] }), '*');
        if (!this.muted) m.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
      } catch (e) {}
    }
    this.el.soundIcon.innerHTML = this.muted ? ICON.muted : ICON.sound;
    this.el.sound.classList.toggle('on', !this.muted);
    this.el.sound.setAttribute('aria-label', this.muted ? 'Activar sonido' : 'Silenciar');
  };

  Monitor.prototype.pantallaCompleta = function () {
    var screen = this.el.screen;
    if (this.fullscreenFallback) { this.cerrarPantallaCompleta(); return; }
    if (document.fullscreenElement === screen && document.exitFullscreen) {
      document.exitFullscreen();
      return;
    }
    var self = this;
    if (this._pipVirtual) { this._pipVirtual.close(); return; }
    if (screen.requestFullscreen) {
      try {
        var result = screen.requestFullscreen();
        if (result && result.catch) result.catch(function () { self.activarPantallaCompletaInterna(); });
      } catch (_) { this.activarPantallaCompletaInterna(); }
    } else if (screen.webkitRequestFullscreen) {
      try { screen.webkitRequestFullscreen(); } catch (_) { this.activarPantallaCompletaInterna(); }
    } else {
      // iPhone: alternativa dentro de la app, como CPC.
      this.activarPantallaCompletaInterna();
    }
  };

  // Firma de lo que se reproduce; el desfase del reloj no cuenta como cambio.
  function firmaCanal(c) {
    var p = c.programa;
    return [c.codigo, c.numero, c.nombre, c.tipo, c.url, c.playlist,
      p ? p.origen + '|' + p.videos.map(function (v) { return v.id + ':' + v.duracion; }).join(',') : ''].join('#');
  }

  Monitor.prototype.actualizarCanales = function (canales) {
    var actual = this.canales[this.idx];
    var nuevos = Array.isArray(canales) ? canales : [];
    var nuevoIdx = actual ? nuevos.findIndex(function (c) { return c.codigo === actual.codigo; }) : -1;
    // Sin cambios en el canal en pantalla: no se reinicia el video ni el sonido.
    if (nuevoIdx >= 0 && firmaCanal(actual) === firmaCanal(nuevos[nuevoIdx])) {
      this.canales = nuevos;
      this.idx = nuevoIdx;
      if (!nuevos[nuevoIdx].programacionPublica) this.cerrarProgramacion();
      this.el.scheduleButton.hidden = !nuevos[nuevoIdx].programacionPublica;
      this._superposiciones?.actualizar(nuevos[nuevoIdx].superposiciones);
      this.pintarMenu();
      return;
    }
    this.cerrarProgramacion();
    var codigoActual = actual && actual.codigo;
    this.limpiarMedia();
    this.cerrarPantallaCompleta();
    this.root.removeEventListener('click', this.onClick);
    document.removeEventListener('pointerdown', this.onDocumentPointer);
    document.removeEventListener('keydown', this.onDocumentKey);
    this.canales = Array.isArray(canales) ? canales : [];
    var indice = this.canales.findIndex(function (c) { return c.codigo === codigoActual; });
    this.idx = indice >= 0 ? indice : 0;
    this.render();
    if (this.canales.length) this.sintonizar(this.idx, false);
    else this.mensaje('Sin canales activos', 'El catálogo no tiene canales disponibles.');
  };

  Monitor.prototype.destroy = function () {
    this._superposiciones?.destroy(); this._superposiciones = null;
    this.cerrarProgramacion();
    this.notificarAudiencia(false, true); this.onAudiencia = null;
    if (this._onYtMensaje) { window.removeEventListener('message', this._onYtMensaje); this._onYtMensaje = null; }
    if (this._onYtEstado) { window.removeEventListener('message', this._onYtEstado); this._onYtEstado = null; }
    this.cerrarPantallaCompleta();
    this.limpiarMedia();
    this.root.removeEventListener('click', this.onClick);
    document.removeEventListener('pointerdown', this.onDocumentPointer);
    document.removeEventListener('keydown', this.onDocumentKey);
  };

  window.CFCXMonitor = Monitor;
})();
