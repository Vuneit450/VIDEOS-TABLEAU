/* Piso 3D en vivo dentro de Tableau.
   - El Piso se abre en un iframe encima del data app (ya no navega fuera), así
     el data app conserva la Extensions API y le pasa datos vivos.
   - Al abrir y cada 15 min consulta la fuente publicada «Agent Activity»
     (extracción con refresco lun–vie 7–23 h) para el último día con datos y se
     la entrega al Piso como datos/actividad-AAAA-MM-DD.json; también los KPI
     del mes en curso calculados con la consulta de llamadas ya cargada.
   - En los tableros «Portada» y «Piso 3D» (la hoja con la extensión vive ahí)
     muestra la portada empaquetada o abre el Piso directo, todo dentro del paquete. */
(function () {
  var CADA = 15 * 60e3, ifr = null, cap = null, ultimo = null, tmr = null, pidiendo = false;
  var MOTIVO = { 'Bano': 'bano', 'Comida': 'comida', 'Capacitacion': 'cap', 'Coaching supervisor': 'cap', 'Coaching calidad': 'cap', 'Clima y Cultura': 'cap', 'Emision': 'trabajo', 'WhatsApp - Correo': 'trabajo', 'Llamada de Seguimiento': 'trabajo' };
  function estado(act, det) { if (act === 'INBOUND_CALL' || act === 'OUTBOUND_CALL') return 'llamada'; if (act === 'READY') return 'libre'; if (act === 'NOT_READY') return MOTIVO[det] || 'pausa'; return null; }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function hoyCDMX() { return iso(new Date(Date.now() - 6 * 3600e3)); }
  function fuente(nombre) { return (window.__daDS ? window.__daDS() : Promise.resolve([])).then(function (l) { var w = nombre.toLowerCase().replace(/[^a-z0-9]/g, ''), ds = null; (l || []).forEach(function (d) { if (!ds && d && String(d.name).toLowerCase().replace(/[^a-z0-9]/g, '') === w) ds = d; }); if (!ds) throw new Error('No se encontró la fuente ' + nombre); return ds; }); }
  function q(ds, filtroDias) {
    return ds.queryAsync({ fields: [
      { fieldCaption: 'Login Id', fieldAlias: 'L' }, { fieldCaption: 'Start Time', fieldAlias: 'T' },
      { fieldCaption: 'Duration', fieldAlias: 'D' }, { fieldCaption: 'Activity', fieldAlias: 'A' }, { fieldCaption: 'Detail', fieldAlias: 'X' },
      { fieldCaption: 'N', calculation: 'MIN([Id])' }],
      filters: [{ field: { calculation: 'LEFT([Start Time],10)' }, filterType: 'SET', values: filtroDias },
        { field: { fieldCaption: 'Activity' }, filterType: 'SET', values: ['SUPERVISION'], exclude: true }] });
  }
  function ultimoDia(ds) { return ds.queryAsync({ fields: [{ fieldCaption: 'U', calculation: 'MAX([Start Time])' }] }).then(function (r) { var u = r && r.data && r.data[0] && r.data[0].U; if (!u) return hoyCDMX(); var t = new Date(String(u).replace(' ', 'T') + 'Z'); return iso(new Date(t.getTime() - 6 * 3600e3)); }); }
  function actividad() {
    var ds;
    return fuente('Agent Activity').then(function (d) { ds = d; return ultimoDia(ds); }).then(function (dia) {
      var d0 = new Date(dia + 'T06:00:00Z'), dias = [iso(d0), iso(new Date(d0.getTime() + 23 * 3600e3))].filter(function (v, i, a) { return a.indexOf(v) === i; });
      return q(ds, dias).then(function (r) {
        var out = [];
        ((r && r.data) || []).forEach(function (x) {
          var e = estado(x.A, x.X || ''), l = String(x.L || '').toLowerCase(); if (!e || !l) return;
          var seg = Math.round((new Date(String(x.T).replace(' ', 'T') + 'Z') - d0) / 1000); if (!(seg >= 0 && seg < 86400)) return;
          out.push([l, seg, Math.round(+x.D || 0), e]);
        });
        out.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]; });
        return { dia: dia, registros: out };
      });
    });
  }
  // KPI del mes en curso con la consulta de llamadas del data app (mismas fórmulas del glosario).
  function kpisMes() {
    var st = window.__daState; if (!st || !st.data || !st.data.llamadas) return null;
    var m = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 7), o = { rec: 0, at: 0, ab5: 0, dem: 0, t: 0 };
    st.data.llamadas.forEach(function (r) { if (r.Mes !== m) return; var n = +r.Llamadas || 0;
      if (r.Estado === 'Atendida') { o.at += n; o.rec += n; if (/^(21|31|61)/.test(r.Banda)) o.dem += n; o.t += (+r.Talk || 0) + (+r.Hold || 0) + (+r.Acw || 0) + (+r.Pend || 0); }
      else if (r.Estado === 'Abandonada') { o.rec += n; if (r.Banda !== '0-5 s') o.ab5 += n; } });
    if (!o.rec) return null;
    return { mes: m, ns: o.at ? Math.round((1 - o.dem / o.at) * 1000) / 10 : null, recibidas: o.rec, atendidas: o.at, abandono: Math.round(o.ab5 / o.rec * 1000) / 10, tmo: o.at ? Math.round(o.t / o.at) : null };
  }
  function avisar(t) { if (cap) cap.textContent = t; }
  function enviar() {
    if (!ifr || !ifr.contentWindow || !ultimo) return;
    try { ifr.contentWindow.postMessage({ pisoVivo: ultimo }, '*'); } catch (e) { /* iframe cerrado */ }
  }
  function refrescar() {
    if (pidiendo || !window.__daDS) return; pidiendo = true; avisar('Consultando datos en vivo…');
    actividad().then(function (a) {
      ultimo = { dia: a.dia, registros: a.registros, kpis: kpisMes(), consultado: new Date().toISOString() };
      var h = new Date(); avisar('En vivo · ' + a.registros.length + ' eventos del ' + a.dia + ' · consultado ' + (h.getHours() < 10 ? '0' : '') + h.getHours() + ':' + (h.getMinutes() < 10 ? '0' : '') + h.getMinutes() + ' · se actualiza cada 15 min');
      enviar();
    }).catch(function (e) { avisar('Sin datos en vivo (' + ((e && e.message) || e) + '); se muestra el último corte'); })
      .then(function () { pidiendo = false; });
  }
  function abrirPiso(solo) {
    if (ifr) { ifr.parentNode.hidden = false; refrescar(); return; }
    var c = document.createElement('div'); c.id = 'pisoCapa';
    c.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#0e1830;display:flex;flex-direction:column';
    var bar = document.createElement('div'); bar.style.cssText = 'display:flex;align-items:center;gap:10px;padding:4px 10px;background:#14213d;color:#cfe3ff;font:600 12px system-ui';
    cap = document.createElement('span'); cap.id = 'pisoVivoCap'; cap.setAttribute('role', 'status'); cap.style.flex = '1'; bar.appendChild(cap);
    var rb = document.createElement('button'); rb.textContent = '↻ Actualizar'; rb.title = 'Volver a consultar las fuentes publicadas'; rb.style.cssText = 'background:#1f63b8;color:#fff;border:0;border-radius:6px;padding:3px 10px;font:600 12px system-ui;cursor:pointer'; rb.onclick = refrescar; bar.appendChild(rb);
    if (!solo) { var vb = document.createElement('button'); vb.textContent = '← Volver al tablero'; vb.style.cssText = rb.style.cssText; vb.onclick = function () { c.hidden = true; }; bar.appendChild(vb); }
    ifr = document.createElement('iframe'); ifr.title = 'Piso 3D'; ifr.src = 'piso/index.html?solo=1&enTableau=1'; ifr.style.cssText = 'flex:1;border:0;width:100%';
    ifr.addEventListener('load', function () { setTimeout(enviar, 300); });
    c.appendChild(bar); c.appendChild(ifr); document.body.appendChild(c);
    refrescar(); clearInterval(tmr); tmr = setInterval(function () { if (!c.hidden) refrescar(); }, CADA);
  }
  window.addEventListener('message', function (e) { var d = e.data || {}; if (d.piso === 'pedirVivo') { if (ultimo) enviar(); else refrescar(); } });
  window.__pisoVivo = { abrir: abrirPiso, refrescar: refrescar, actividad: actividad, ultimo: function () { return ultimo; } };
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('#btnPiso'); if (b) { e.preventDefault(); e.stopImmediatePropagation(); abrirPiso(false); } }, true);
  function tablero() { try { var ws = tableau.extensions.worksheetContent.worksheet, d = ws.parentDashboard; return d && d.name || ''; } catch (e) { return ''; } }
  var ruteado = false;
  function rutear() { if (ruteado) return; ruteado = true; var t = tablero();
    if (/portada/i.test(t)) location.replace('portada/index.html');
    else if (/piso/i.test(t)) abrirPiso(true); }
  window.addEventListener('da-listo', rutear);
  if (window.__daDS) rutear(); // la API pudo quedar lista antes de cargar este archivo
})();
