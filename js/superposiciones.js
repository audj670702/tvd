/* TVD · Superposiciones de monitor · contrato público v1.
 * No crea reproductores, no modifica el medio ni acepta HTML/CSS arbitrarios.
 */
(function () {
  'use strict';
  var TIPOS = new Set(['texto','imagen','ticker','reloj','cuentaRegresiva']);
  var color = function (v, defecto) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : defecto; };
  var numero = function (v, min, max, defecto) { return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : defecto; };
  function fecha(v) { return typeof v === 'string' && /Z$|[+-]\d\d:\d\d$/.test(v) ? Date.parse(v) : NaN; }
  function imagen(v) {
    try { var u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 2048 ? u.href : ''; }
    catch (_) { return ''; }
  }
  function recurso(r) {
    if (!r || !TIPOS.has(r.tipo) || r.visible !== true) return null;
    var x = numero(r.x,0,100,NaN), y = numero(r.y,0,100,NaN);
    var w = numero(r.ancho,0,100,NaN), h = numero(r.alto,0,100,NaN);
    if (![x,y,w,h].every(Number.isFinite) || w <= 0 || h <= 0 || x+w > 100.000001 || y+h > 100.000001) return null;
    var texto = typeof r.texto === 'string' ? r.texto.slice(0,1200) : '';
    var url = r.tipo === 'imagen' ? imagen(r.url) : '';
    var objetivo = r.tipo === 'cuentaRegresiva' ? fecha(r.objetivo) : null;
    if ((r.tipo === 'imagen' && !url) || (r.tipo === 'cuentaRegresiva' && !Number.isFinite(objetivo)) ||
        (['texto','ticker'].includes(r.tipo) && !texto.trim())) return null;
    var desde = r.desde == null ? null : fecha(r.desde), hasta = r.hasta == null ? null : fecha(r.hasta);
    if ((desde !== null && !Number.isFinite(desde)) || (hasta !== null && !Number.isFinite(hasta)) ||
        (desde !== null && hasta !== null && desde >= hasta)) return null;
    return { tipo:r.tipo,x:x,y:y,ancho:w,alto:h,texto:texto,url:url,objetivo:objetivo,desde:desde,hasta:hasta,
      color:color(r.color,'#ffffff'),fondo:r.fondo==='transparente'?'transparent':color(r.fondo,'#123f6d'),
      opacidad:numero(r.opacidad,0,1,1),fuente:numero(r.fuente,1,10,3),orden:numero(r.orden,0,99,0) };
  }
  function normalizar(datos, desfase) {
    if (!datos || datos.version !== 1 || datos.habilitado !== true) return null;
    var vence = fecha(datos.vigenteHasta), ahora = Date.now() + (desfase || 0);
    // El backend renueva esta autorización corta; no se conserva en caché local.
    if (!Number.isFinite(vence) || vence <= ahora || vence-ahora > 300000) return null;
    var capas = function (v) { return Array.isArray(v) ? v.slice(0,30).map(recurso).filter(Boolean).sort(function(a,b){return a.orden-b.orden;}) : []; };
    return { version:1,vence:vence,desfase:desfase||0,identidad:capas(datos.identidad),operativa:capas(datos.operativa) };
  }
  function pintarReloj(el, r, ahora) {
    if (r.tipo === 'reloj') el.textContent = new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(ahora);
    else if (r.tipo === 'cuentaRegresiva') {
      var seg = Math.max(0,Math.ceil((r.objetivo-ahora)/1000));
      el.textContent = [Math.floor(seg/3600),Math.floor(seg/60)%60,seg%60].map(function(n){return String(n).padStart(2,'0');}).join(':');
    }
  }
  function Capa(screen) {
    this.el = screen.ownerDocument.createElement('div');
    this.el.className = 'tv-superposiciones';
    this.el.setAttribute('aria-hidden','true');
    this.el.hidden = true;
    screen.append(this.el);
    this.timer = null;
    this.firmas = ['', ''];
    this.niveles = [];
    this.dinamicos = [[],[]];
    for(var i=0;i<2;i++){var nivel=screen.ownerDocument.createElement('div');nivel.className='tv-superposicion-nivel';this.el.append(nivel);this.niveles.push(nivel);}
  }
  Capa.prototype.actualizar = function (datos) {
    this.datos = datos || null;
    this.tick();
    if (this.datos && this.timer === null) this.timer = setInterval(this.tick.bind(this),1000);
    else if (!this.datos && this.timer !== null) { clearInterval(this.timer); this.timer=null; }
  };
  Capa.prototype.tick = function () {
    var d=this.datos, ahora=Date.now()+(d?.desfase||0);
    if (!d || ahora>=d.vence) {
      this.niveles.forEach(function(n){n.replaceChildren();});this.el.hidden=true;this.firmas=['',''];this.dinamicos=[[],[]];this.datos=null;
      if(this.timer!==null){clearInterval(this.timer);this.timer=null;}
      return;
    }
    var activos = function(rs){return rs.filter(function(r){return (r.desde===null||r.desde<=ahora)&&(r.hasta===null||r.hasta>ahora);});};
    // La identidad permanece al cambiar recursos operativos.
    var capas=[activos(d.identidad),activos(d.operativa)];
    capas.forEach(function(rs,n){
      var firma=JSON.stringify(rs);
      if(firma!==this.firmas[n]){
        this.firmas[n]=firma;
        var doc=this.el.ownerDocument, frag=doc.createDocumentFragment();
        this.dinamicos[n]=[];
        rs.forEach(function(r){
          var box=doc.createElement('div');
          box.className='tv-superposicion tv-superposicion-'+r.tipo;
          box.dataset.nivel=n===0?'identidad':'operativa';
          Object.assign(box.style,{left:r.x+'%',top:r.y+'%',width:r.ancho+'%',height:r.alto+'%',opacity:String(r.opacidad),color:r.color,backgroundColor:r.fondo,zIndex:String((n===0?100:0)+r.orden)});
          box.style.setProperty('--tvd-super-fuente',r.fuente+'cqw');
          if(r.tipo==='imagen'){
            var img=doc.createElement('img');img.alt='';img.referrerPolicy='no-referrer';img.src=r.url;
            img.addEventListener('error',function(){box.hidden=true;},{once:true});box.append(img);
          }else{
            var texto=doc.createElement('span');texto.textContent=r.texto;box.append(texto);
            if(r.tipo==='reloj'||r.tipo==='cuentaRegresiva')this.dinamicos[n].push([texto,r]);
          }
          frag.append(box);
        },this);
        this.niveles[n].replaceChildren(frag);
      }
      this.dinamicos[n].forEach(function(par){pintarReloj(par[0],par[1],ahora);});
    },this);
    this.el.hidden=!this.niveles.some(function(n){return n.childElementCount;});
  };
  Capa.prototype.destroy = function () { this.actualizar(null);this.el.remove(); };
  window.TVD_SUPERPOSICIONES = { normalizar:normalizar,Capa:Capa };
})();
