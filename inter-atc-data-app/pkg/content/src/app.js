(function () {
  'use strict';
  // ===== INTER ATC · data app de nivel directivo =====
  // Definiciones del GLOSARIO de TABLERO INTER. Dos campañas: ATC y BRADES Retención; los servicios salientes quedan fuera.
  // Cartera = skill de la fuente (agrupación oficial). Salientes por nombre del servicio.
  // Regla TABLERO INTER (2026-11-30, "Iguala al otro libro"): abandonadas solo ABANDONED_QUEUE/RINGING/NO_ANSWER; fuera "default bridge scenario"; COUNTD([Call Id] + "|" + [Start Time]); fecha CST (Start Time - 6 h). NS = 1 - dem/at (sin cambio).
  var CAMP = "IF STARTSWITH([service_name],'.') OR CONTAINS(UPPER([service_name]),'_OUT') OR CONTAINS(UPPER([service_name]),'OUTBOUND') THEN 'SALIENTE' ELSE IFNULL([skill], 'SIN SKILL') END";
  var ATENDIDA = "([Disposition] = 'CALLER_TERMINATED' OR [Disposition] = 'CALLEE_TERMINATED' OR [Disposition] = 'CONFERENCED' OR [Disposition] = 'TRANSFERRED')";
  // Mes en CST: [Start Time] es string 'YYYY-MM-DD HH:mm:ss' (UTC); el libro lo parsea (DATEPARSE) y resta 6 h. La actividad (VDS) no se desplaza, como el publicador.
  var MES_CST = "(STR(DATEPART('year',DATEADD('hour',-6,DATEPARSE(\"yyyy-MM-dd HH:mm:ss\",[Start Time])))) + '-' + RIGHT('0' + STR(DATEPART('month',DATEADD('hour',-6,DATEPARSE(\"yyyy-MM-dd HH:mm:ss\",[Start Time])))),2))";
  var ESPERA = "(ZN(INT([Queue Time])) + ZN(INT([Pending Time])))";
  var BRD = "(CONTAINS(UPPER([service_name]),'ASISTENCIAS') OR CONTAINS(UPPER([service_name]),'BRADESCARD'))";
  var NPSP = "SUM(IF [Nps] = '' THEN 0 ELSEIF " + BRD + " THEN (IF INT([Nps]) >= 4 THEN 1 ELSE 0 END) ELSEIF CONTAINS(UPPER([service_name]),'BIMBO') THEN (IF INT([Nps]) >= 9 THEN 1 ELSE 0 END) ELSEIF INT([Nps]) >= 8 THEN 1 ELSE 0 END)";
  var NPSD = "SUM(IF [Nps] = '' THEN 0 ELSEIF " + BRD + " THEN (IF INT([Nps]) <= 2 THEN 1 ELSE 0 END) ELSEIF CONTAINS(UPPER([service_name]),'BIMBO') THEN (IF INT([Nps]) <= 6 THEN 1 ELSE 0 END) ELSEIF INT([Nps]) <= 5 THEN 1 ELSE 0 END)";
  var FIL = [{ field: { calculation: CAMP }, filterType: 'SET', values: ['SALIENTE'], exclude: true }];
  // El escenario "default bridge scenario" queda fuera de todo (WHERE del publicador). Solo en CALL_SOLO: Agent Activity no tiene [Scenario Name].
  var FIL_LLAM = FIL.concat([{ field: { fieldCaption: 'Scenario Name' }, filterType: 'SET', values: ['default bridge scenario'], exclude: true }]);
  var SOURCES = {
    llamadas: { name: 'CALL_SOLO_SERVICE_NAME', query: { fields: [
      { fieldCaption: 'Mes', calculation: MES_CST },
      { fieldCaption: 'Campana', calculation: CAMP },
      { fieldCaption: 'Servicio', calculation: "IFNULL([skill], 'SIN SKILL')" },
      { fieldCaption: 'Estado', calculation: "IF " + ATENDIDA + " THEN 'Atendida' ELSEIF [Disposition] = 'ABANDONED_QUEUE' OR [Disposition] = 'ABANDONED_RINGING' OR [Disposition] = 'NO_ANSWER' THEN 'Abandonada' ELSE 'Excluida' END" },
      { fieldCaption: 'Banda', calculation: "IF " + ESPERA + " <= 5 THEN '0-5 s' ELSEIF " + ESPERA + " <= 20 THEN '6-20 s' ELSEIF " + ESPERA + " <= 30 THEN '21-30 s' ELSEIF " + ESPERA + " <= 60 THEN '31-60 s' ELSE '61+ s' END" },
      { fieldCaption: 'Llamadas', calculation: "COUNTD([Call Id] + '|' + [Start Time])" },
      { fieldCaption: 'Espera', calculation: 'SUM' + ESPERA },
      { fieldCaption: 'Talk', calculation: 'SUM(ZN(INT([Talk Time])))' },
      { fieldCaption: 'Hold', calculation: 'SUM(ZN(INT([Hold Time])))' },
      { fieldCaption: 'Acw', calculation: 'SUM(ZN(INT([Acw Time])))' },
      { fieldCaption: 'Pend', calculation: 'SUM(ZN(INT([Pending Time])))' },
      { fieldCaption: 'FcrSi', calculation: "SUM(IF [Fcr] = 'true' THEN 1 ELSE 0 END)" },
      { fieldCaption: 'FcrN', calculation: "SUM(IF [Fcr] = 'true' OR [Fcr] = 'false' THEN 1 ELSE 0 END)" },
      { fieldCaption: 'NpsProm', calculation: NPSP }, { fieldCaption: 'NpsDet', calculation: NPSD },
      { fieldCaption: 'NpsN', calculation: "SUM(IF [Nps] <> '' THEN 1 ELSE 0 END)" }
    ], filters: FIL_LLAM } },
    asesores: { name: 'CALL_SOLO_SERVICE_NAME', query: { fields: [
      { fieldCaption: 'Mes', calculation: MES_CST },
      { fieldCaption: 'Campana', calculation: CAMP },
      { fieldCaption: 'Callee Login Id', fieldAlias: 'Login' },
      { fieldCaption: 'Atendidas', calculation: "COUNTD(IF " + ATENDIDA + " THEN [Call Id] + '|' + [Start Time] END)" },
      { fieldCaption: 'Demoradas', calculation: "COUNTD(IF " + ATENDIDA + " AND " + ESPERA + " > 20 THEN [Call Id] + '|' + [Start Time] END)" },
      { fieldCaption: 'Talk', calculation: 'SUM(ZN(INT([Talk Time])))' },
      { fieldCaption: 'Hold', calculation: 'SUM(ZN(INT([Hold Time])))' },
      { fieldCaption: 'Acw', calculation: 'SUM(ZN(INT([Acw Time])))' },
      { fieldCaption: 'Pend', calculation: 'SUM(ZN(INT([Pending Time])))' },
      { fieldCaption: 'Transferidas', calculation: "SUM(IF [Disposition] = 'TRANSFERRED' THEN 1 ELSE 0 END)" },
      { fieldCaption: 'FcrSi', calculation: "SUM(IF [Fcr] = 'true' THEN 1 ELSE 0 END)" },
      { fieldCaption: 'FcrN', calculation: "SUM(IF [Fcr] = 'true' OR [Fcr] = 'false' THEN 1 ELSE 0 END)" },
      { fieldCaption: 'NpsProm', calculation: NPSP }, { fieldCaption: 'NpsDet', calculation: NPSD },
      { fieldCaption: 'NpsN', calculation: "SUM(IF [Nps] <> '' THEN 1 ELSE 0 END)" }
    ], filters: FIL_LLAM.concat([{ field: { fieldCaption: 'Callee Login Id' }, filterType: 'SET', values: [''], exclude: true }]) } },
    actividad: { name: 'Agent Activity', query: { fields: [
      { fieldCaption: 'Mes', calculation: 'LEFT([Start Time],7)' },
      { fieldCaption: 'Login Id', fieldAlias: 'Login' },
      { fieldCaption: 'Nombre', calculation: "TRIM([First Name] + ' ' + [Last Name])" },
      { fieldCaption: 'Activity' },
      { fieldCaption: 'Segundos', calculation: 'SUM(INT([Duration]))' },
      { fieldCaption: 'Eventos', calculation: 'COUNT([Id])' }
    ], filters: [{ field: { fieldCaption: 'Activity' }, filterType: 'SET', values: ['READY', 'NOT_READY', 'INBOUND_CALL', 'OUTBOUND_CALL'] }] } }
  };
  var ORDER = ['llamadas', 'asesores', 'actividad'];
  var NPER = 12;
  function tr(t) { return t; }
  var C = { s1: '#2a78d6', s2: '#eb6834', s3: '#1baf7a', s4: '#eda100', s5: '#e87ba4', s7: '#6250d6', s8: '#e34948', mute: '#a3acbf' };
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var BANDAS = ['0-5 s', '6-20 s', '21-30 s', '31-60 s', '61+ s'];
  var BAND_COL = { '0-5 s': '#0f8a5f', '6-20 s': '#5fcca0', '21-30 s': '#eda100', '31-60 s': '#eb6834', '61+ s': '#e34948' };
  var state = { sel: { banda: '', serv: '', estado: '' }, ases: '', view: 'dir', data: {}, status: {}, error: {}, dsList: null, mes: '', camp: '', linea: 'ATC', sort: { k: 'rec', d: -1 }, prevAt: {} };
  var $ = function (id) { return document.getElementById(id); };

  // Campaña (línea de negocio): una a la vez, nunca las dos juntas; ATC por omisión.
  var LINEA0 = 'ATC';
  // Pestañas que son vistas: «Piso 3D» (#btnPiso, data-v="piso") vive en el mismo grupo
  // pero no es una vista; su clic lo maneja src/piso-tab.js (navega a piso/index.html).
  function viewTabs() { return Array.prototype.filter.call($('tabs').querySelectorAll('button[data-v]'), function (b) { return b.getAttribute('data-v') !== 'piso'; }); }
  function lineaDe(c) { return /^BRADES/.test(c || '') ? 'BRADES RETENCIÓN' : 'ATC'; }
  // ===== Formato es-MX =====
  var fInt = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
  var fMon2 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var fPct = new Intl.NumberFormat('es-MX', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var fPct0 = new Intl.NumberFormat('es-MX', { style: 'percent', maximumFractionDigits: 0 });
  function mon(v) {
    var a = Math.abs(v);
    if (a >= 1e6) return '$' + (v / 1e6).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' M';
    if (a >= 1e3) return '$' + (v / 1e3).toLocaleString('es-MX', { maximumFractionDigits: 0 }) + ' K';
    return '$' + fInt.format(v);
  }
  function mesLabel(m, largo) { if (m && m.length >= 10) return (+m.slice(8, 10)) + (largo ? ' de ' + MESES_L[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4) : ' ' + MESES[+m.slice(5, 7) - 1]); return (largo ? MESES_L : MESES)[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4); }
  function num(v) { return typeof v === 'number' ? v : (v == null || v === '' ? 0 : Number(v) || 0); }

  // ===== DOM / SVG =====
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = tr(text); return e; }
  var NS = 'http://www.w3.org/2000/svg';
  function s(tag, a, text) { if (text != null) text = tr(text); var e = document.createElementNS(NS, tag); for (var k in a) { var v = a[k]; if ((k === 'width' || k === 'height' || k === 'r') && typeof v === 'number') v = isFinite(v) && v > 0 ? v : 0; e.setAttribute(k, k === 'aria-label' ? tr(v) : v); } if (a && a['font-size'] && tag === 'text') e.style.fontSize = a['font-size'] + 'px'; if (text != null) e.textContent = text; return e; }
  var tip = el('div', 'tip'); tip.hidden = true; document.body.appendChild(tip);
  // Tooltip tipo tarjeta: "Título · Etiqueta: valor · Etiqueta: valor"
  function fillTip(text, color) {
    tip.textContent = '';
    var parts = String(text).split(' · '), head = parts.shift(), tt = el('div', 'tt'), first = null;
    var hi = head.indexOf(': ');
    if (hi > 0) { first = [head.slice(0, hi), head.slice(hi + 2)]; }
    if (color) { var sw = el('i'); sw.style.background = color; tt.appendChild(sw); }
    tt.appendChild(document.createTextNode(first ? first[0] : head)); tip.appendChild(tt);
    if (first) parts.unshift('Valor: ' + first[1]);
    parts.forEach(function (pt) {
      var k = pt.indexOf(': '), row = el('div', 'tr' + (k < 0 ? ' solo' : ''));
      if (k < 0) row.appendChild(el('span', null, pt));
      else { row.appendChild(el('span', null, pt.slice(0, k))); row.appendChild(el('b', null, pt.slice(k + 2))); }
      tip.appendChild(row);
    });
  }
  // ---- Mini gráficos animados dentro del tooltip (SVG propio, sin librerías) ----
  var SHARE_KEYS = /^(Participación|Del bucket|De las cumplidas|Cumplidas|Recuperado)$/;
  function miniSvg(spec) {
    var W = 236, H = spec.type === 'bars' ? Math.min(18 * spec.values.length + 6, 120) : 62;
    var wrap = el('div', 'mini'); if (spec.title) wrap.appendChild(el('div', 'mt', spec.title));
    var svg = s('svg', { width: W, height: H, class: 'msvg' }), col = spec.color || C.s1, fmt = spec.fmt || function (v) { return fInt.format(v); };
    if (spec.type === 'line') spec.values = (spec.values || []).map(function (v) { return isFinite(v) ? +v : 0; });
    if (spec.type === 'line' && spec.values.length < 2) { wrap.appendChild(el('div', 'mt', 'Sin historial suficiente para la tendencia')); return wrap; }
    if (spec.type === 'bars') spec.values = (spec.values || []).map(function (v) { return isFinite(v) ? +v : 0; });
    if (spec.type === 'line') {
      var vs = spec.values, mx = Math.max.apply(null, vs), mn = Math.min.apply(null, vs.concat([0])), rg = mx - mn || 1, T = 12, B = 14;
      var pts = vs.map(function (v, i) { return [6 + i * (W - 12) / Math.max(vs.length - 1, 1), T + (H - T - B) * (1 - (v - mn) / rg)]; });
      var gid = 'mg' + Math.random().toString(36).slice(2, 7), defs = s('defs'), lg = s('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
      lg.appendChild(s('stop', { offset: '0%', 'stop-color': col, 'stop-opacity': 0.35 })); lg.appendChild(s('stop', { offset: '100%', 'stop-color': col, 'stop-opacity': 0 }));
      defs.appendChild(lg); svg.appendChild(defs);
      svg.appendChild(s('path', { d: smooth(pts) + ' L' + pts[pts.length - 1][0] + ',' + (H - B) + ' L' + pts[0][0] + ',' + (H - B) + ' Z', fill: 'url(#' + gid + ')', class: 'mfade' }));
      svg.appendChild(s('path', { d: smooth(pts), fill: 'none', stroke: col, 'stroke-width': 2.2, class: 'mdraw', pathLength: 100 }));
      if (spec.hi != null && pts[spec.hi]) {
        var h = pts[spec.hi];
        svg.appendChild(s('line', { x1: h[0], x2: h[0], y1: T - 4, y2: H - B, stroke: col, 'stroke-dasharray': '2 2', 'stroke-opacity': 0.6 }));
        svg.appendChild(s('circle', { cx: h[0], cy: h[1], r: 4, fill: '#fff', stroke: col, 'stroke-width': 2, class: 'mpop' }));
        svg.appendChild(s('text', { x: Math.min(Math.max(h[0], 22), W - 22), y: Math.max(h[1] - 7, 9), 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, class: 'mfade2' }, fmt(vs[spec.hi])));
      }
      if (spec.labels) { svg.appendChild(s('text', { x: 4, y: H - 2, class: 'mut', 'font-size': 9.5 }, spec.labels[0])); svg.appendChild(s('text', { x: W - 4, y: H - 2, 'text-anchor': 'end', class: 'mut', 'font-size': 9.5 }, spec.labels[spec.labels.length - 1])); }
    } else if (spec.type === 'bars') {
      var mxb = Math.max.apply(null, spec.values.concat([1])), rh = (H - 6) / spec.values.length, LW = 92;
      W = 260; svg.setAttribute('width', W);
      spec.values.forEach(function (v, i) {
        var y = 3 + i * rh, w = Math.max(2, v / mxb * (W - LW - 64)), c = (spec.colors && spec.colors[i]) || col;
        svg.appendChild(s('text', { x: LW - 6, y: y + rh / 2 + 3.5, 'text-anchor': 'end', class: 'ax', 'font-size': 10 }, String(spec.labels[i]).slice(0, 15)));
        var r = s('rect', { x: LW, y: y + 2, width: w, height: rh - 4, rx: 3, fill: c, class: 'mgrow' }); r.style.animationDelay = (i * 45) + 'ms'; svg.appendChild(r);
        svg.appendChild(s('text', { x: LW + w + 5, y: y + rh / 2 + 3.5, 'font-size': 10, 'font-weight': 600, class: 'mfade2' }, fmt(v)));
      });
    } else if (spec.type === 'share') {
      H = 26; svg.setAttribute('height', H);
      svg.appendChild(s('rect', { x: 0, y: 6, width: W, height: 12, rx: 6, fill: '#eef1f6' }));
      svg.appendChild(s('rect', { x: 0, y: 6, width: Math.max(4, Math.min(1, spec.value) * W), height: 12, rx: 6, fill: col, class: 'mgrow' }));
    }
    wrap.appendChild(svg); return wrap;
  }
  function autoMini(text, color) {
    var m = null;
    String(text).split(' · ').forEach(function (pt) {
      var k = pt.indexOf(': '); if (k < 0 || m) return;
      var lab = pt.slice(0, k), v = pt.slice(k + 2).match(/(-?[\d.,]+)\s*%/);
      if (SHARE_KEYS.test(lab) && v) m = { type: 'share', value: parseFloat(v[1].replace(/,/g, '')) / 100, color: color, title: lab };
    });
    return m;
  }
  // Ítem 30 (Hallmark, microinteractions): tooltip con retardo 800-1000 ms en
  // hover y 0 ms en foco (teclado). showTipAt(..., delayMs) retrasa solo el
  // primer pintado; si el tooltip ya está sobre ese nodo, solo se recoloca.
  function showTipAt(node, text, color, x, y, delayMs) {
    var col = color || node.getAttribute('fill'); col = col && col.charAt(0) === '#' ? col : null;
    if (tip.__node === node) {
      tip.hidden = false;
      if (x + 14 + tip.offsetWidth > window.innerWidth - 6) x = x - tip.offsetWidth - 24;
      if (y + 14 + tip.offsetHeight > window.innerHeight - 6) y = y - tip.offsetHeight - 24;
      tip.style.left = Math.max(4, x + 14) + 'px'; tip.style.top = Math.max(4, y + 14) + 'px';
      return;
    }
    if (tip.__t) { clearTimeout(tip.__t); tip.__t = null; }
    var mostrar = function () {
      tip.__t = null;
      if (tip.__node !== node) {
        var txt = typeof text === 'function' ? text() : text;
        fillTip(tr(txt), col);
        var spec = node.__mini ? node.__mini() : autoMini(txt, col);
        if (spec) { if (!spec.color) spec.color = col || C.s1; tip.appendChild(miniSvg(spec)); }
        tip.__node = node; tip.classList.remove('tin'); void tip.offsetWidth; tip.classList.add('tin');
      }
      tip.hidden = false;
      if (x + 14 + tip.offsetWidth > window.innerWidth - 6) x = x - tip.offsetWidth - 24;
      if (y + 14 + tip.offsetHeight > window.innerHeight - 6) y = y - tip.offsetHeight - 24;
      tip.style.left = Math.max(4, x + 14) + 'px'; tip.style.top = Math.max(4, y + 14) + 'px';
    };
    if (delayMs) tip.__t = setTimeout(mostrar, delayMs); else mostrar();
  }
  function bindTip(node, text, color) {
    // Accesible con teclado: Tab llega a la marca, el tooltip aparece al enfocar y Enter/Espacio hace clic.
    var isSvg = node.namespaceURI === NS;
    if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '0');
    node.setAttribute('role', 'button');
    try { node.setAttribute('aria-label', String(typeof text === 'function' ? text() : text).replace(/ · /g, '. ')); } catch (e) { /* sin etiqueta */ }
    node.addEventListener('focus', function () { var r = node.getBoundingClientRect(); showTipAt(node, text, color, r.right, r.top, 0); });
    node.addEventListener('blur', function () { if (tip.__t) { clearTimeout(tip.__t); tip.__t = null; } tip.hidden = true; tip.__node = null; });
    node.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); node.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    });
    if (isSvg) node.classList.add('kb');
    node.addEventListener('mouseleave', function () { if (tip.__t) { clearTimeout(tip.__t); tip.__t = null; } tip.hidden = true; tip.__node = null; });
    node.addEventListener('mousemove', function (ev) {
      if (tip.__node !== node) {
        // Ítem 30 (Hallmark): el tooltip de hover espera 800 ms; el de foco es
        // inmediato (ver showTipAt). Aquí solo se deja el retardo pendiente:
        // showTipAt hace el resto y recoloca sin retardo una vez visible.
        if (tip.__t) { clearTimeout(tip.__t); tip.__t = null; }
        tip.__t = setTimeout(function () { showTipAt(node, text, color, ev.clientX, ev.clientY, 0); }, 800);
        return;
      }
      showTipAt(node, text, color, ev.clientX, ev.clientY, 0);
    });
  }
  function legend(items) {
    var lg = el('div', 'legend');
    items.forEach(function (it) { var sp = el('span'); var sw = el('span', 'sw'); sw.style.background = it[1]; sp.appendChild(sw); sp.appendChild(document.createTextNode(it[0])); lg.appendChild(sp); });
    return lg;
  }

  function niceMax(v) { if (v <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))); var n = v / p, st = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]; for (var i = 0; i < st.length; i++) if (n <= st[i]) return st[i] * p; return 10 * p; }
  function arc(cx, cy, r0, r1, a0, a1) {
    var la = a1 - a0 > Math.PI ? 1 : 0, c = Math.cos, sn = Math.sin;
    return 'M' + (cx + r1 * c(a0)) + ',' + (cy + r1 * sn(a0)) + ' A' + r1 + ',' + r1 + ' 0 ' + la + ' 1 ' + (cx + r1 * c(a1)) + ',' + (cy + r1 * sn(a1)) +
      ' L' + (cx + r0 * c(a1)) + ',' + (cy + r0 * sn(a1)) + ' A' + r0 + ',' + r0 + ' 0 ' + la + ' 0 ' + (cx + r0 * c(a0)) + ',' + (cy + r0 * sn(a0)) + ' Z';
  }
  // curva suave (Catmull-Rom → Bézier)
  function smooth(pts) {
    pts = (pts || []).filter(function (q) { return isFinite(q[0]) && isFinite(q[1]); });
    if (!pts.length) return '';
    var d = 'M' + pts[0][0] + ',' + pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6) + ',' + (p1[1] + (p2[1] - p0[1]) / 6) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6) + ',' + (p2[1] - (p3[1] - p1[1]) / 6) + ' ' + p2[0] + ',' + p2[1];
    }
    return d;
  }
  function mshort(m, first) { if (m && m.length >= 10) return (+m.slice(8, 10)) + (first || m.slice(8, 10) === '01' ? ' ' + MESES[+m.slice(5, 7) - 1] : ''); return MESES[+m.slice(5) - 1] + (m.slice(5) === '01' || first ? ' ' + m.slice(2, 4) : ''); }
  function squarify(items, x, y, w, h) {
    var out = [], tot = items.reduce(function (a, b) { return a + b.v; }, 0), list = items.slice().sort(function (a, b) { return b.v - a.v; });
    function worst(row, side, scale) { var sum = 0, mx = 0, mn = Infinity; row.forEach(function (r) { var a = r.v * scale; sum += a; mx = Math.max(mx, a); mn = Math.min(mn, a); }); return Math.max(side * side * mx / (sum * sum), sum * sum / (side * side * mn)); }
    var scale = w * h / tot;
    while (list.length) {
      var side = Math.min(w, h), row = [list[0]], i = 1;
      while (i < list.length && worst(row.concat([list[i]]), side, scale) <= worst(row, side, scale)) { row.push(list[i]); i++; }
      list = list.slice(i);
      var rs = row.reduce(function (a, b) { return a + b.v; }, 0) * scale, thick = rs / side, off = 0;
      row.forEach(function (r) {
        var len = r.v * scale / thick;
        if (w >= h) out.push({ d: r, x: x, y: y + off, w: thick, h: len }); else out.push({ d: r, x: x + off, y: y, w: len, h: thick });
        off += len;
      });
      if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    }
    return out;
  }
  var tour = { on: false, i: 0, list: [] };
  function openGuide(startKey) {
    tour.opener = document.activeElement; tour.list = TOURS[state.view] || TOURS.dir; tour.i = Math.max(0, tour.list.indexOf(startKey)); tour.on = true; drawGuide();
  }
  function closeGuide() { tour.on = false; var o = $('gOverlay'); if (o) o.remove(); if (tour.opener && tour.opener.focus && document.body.contains(tour.opener)) tour.opener.focus(); else $('btnGuide').focus(); }
  function drawGuide() {
    var old = $('gOverlay'); if (old) old.remove();
    var key = tour.list[tour.i], g = GUIDE[key], tgt = document.querySelector(g.sel); if (!tgt) return;
    tgt.scrollIntoView({ block: 'nearest' });
    var r = tgt.getBoundingClientRect(), ov = el('div', 'gov'); ov.id = 'gOverlay';
    var spot = el('div', 'gspot'); spot.style.left = (r.left - 6) + 'px'; spot.style.top = (r.top - 6) + 'px'; spot.style.width = (r.width + 12) + 'px'; spot.style.height = (r.height + 12) + 'px'; ov.appendChild(spot);
    var card = el('div', 'gcard'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', 'Guía, paso ' + (tour.i + 1) + ' de ' + tour.list.length + ': ' + g.t);
    var top = el('div', 'gtop'); top.appendChild(el('span', 'gstep', 'Paso ' + (tour.i + 1) + ' de ' + tour.list.length));
    var x = el('button', 'gx', '×'); x.title = 'Cerrar guía (Esc)'; x.addEventListener('click', closeGuide); top.appendChild(x); card.appendChild(top);
    var bar = el('div', 'gbar'), bi = el('i'); bi.style.width = ((tour.i + 1) / tour.list.length * 100) + '%'; bar.appendChild(bi); card.appendChild(bar);
    card.appendChild(el('h4', null, g.t));
    [['👀', 'Qué es', g.q], ['📖', 'Cómo leerlo', g.l], ['👉', 'Qué hacer', g.h]].forEach(function (row, n) {
      var d = el('div', 'grow'); d.style.animationDelay = (n * 90) + 'ms';
      var ic = el('span', 'gic', row[0]); ic.setAttribute('aria-hidden', 'true'); d.appendChild(ic); var tx = el('div'); tx.appendChild(el('b', null, row[1])); tx.appendChild(el('p', null, row[2])); d.appendChild(tx); card.appendChild(d);
    });
    var dots = el('div', 'gdots'); tour.list.forEach(function (k, n) { var dd = el('button', n === tour.i ? 'on' : ''); dd.title = GUIDE[k].t; dd.setAttribute('aria-label', 'Ir al paso ' + (n + 1) + ': ' + GUIDE[k].t); if (n === tour.i) dd.setAttribute('aria-current', 'step'); dd.addEventListener('click', function () { tour.i = n; drawGuide(); }); dots.appendChild(dd); }); card.appendChild(dots);
    var nav = el('div', 'gnav'), pv = el('button', 'gbtn sec', '← Anterior'), nx = el('button', 'gbtn', tour.i === tour.list.length - 1 ? '¡Listo! ✓' : 'Siguiente →');
    pv.disabled = tour.i === 0; pv.addEventListener('click', function () { tour.i--; drawGuide(); });
    nx.addEventListener('click', function () { if (tour.i === tour.list.length - 1) closeGuide(); else { tour.i++; drawGuide(); } });
    nav.appendChild(pv); nav.appendChild(el('span', 'gkeys', 'Teclas ← → · Esc')); nav.appendChild(nx); card.appendChild(nav);
    ov.appendChild(card); document.body.appendChild(ov);
    var cw = 360, ch = card.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, cx, cy;
    if (r.right + cw + 24 < vw) { cx = r.right + 18; cy = r.top; } else if (r.left - cw - 24 > 0) { cx = r.left - cw - 18; cy = r.top; } else { cx = Math.min(Math.max(12, r.left), vw - cw - 12); cy = r.bottom + 14 + ch > vh ? Math.max(12, r.top - ch - 14) : r.bottom + 14; }
    card.style.left = cx + 'px'; card.style.top = Math.min(Math.max(12, cy), vh - ch - 12) + 'px';
    ov.addEventListener('click', function (ev) { if (ev.target === ov) closeGuide(); });
    nx.focus();
  }
  document.addEventListener('keydown', function (ev) {
    if (!tour.on) return;
    if (ev.key === 'Tab') {
      var f = $('gOverlay') ? $('gOverlay').querySelectorAll('button:not([disabled])') : [];
      if (f.length) { var first = f[0], last = f[f.length - 1]; if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); } else if (!$('gOverlay').contains(document.activeElement)) { ev.preventDefault(); first.focus(); } }
      return;
    }
    if (ev.key === 'Escape') closeGuide();
    else if (ev.key === 'ArrowRight' && tour.i < tour.list.length - 1) { tour.i++; drawGuide(); }
    else if (ev.key === 'ArrowLeft' && tour.i > 0) { tour.i--; drawGuide(); }
  });
  function addHelpButtons() {
    Object.keys(GUIDE).forEach(function (k) {
      var p = document.querySelector(GUIDE[k].sel); if (!p || !p.classList.contains('panel')) return;
      var h2 = p.querySelector('h2'); if (!h2 || h2.querySelector('.qh')) return;
      var b = el('button', 'qh', '?'); b.title = '¿Cómo leo esta gráfica?'; b.setAttribute('aria-label', 'Guía de la gráfica ' + GUIDE[k].t); b.addEventListener('click', function (ev) { ev.stopPropagation(); openGuide(k); }); h2.appendChild(b);
    });
  }

  function holt(vals, h) {
    var a = 0.5, b = 0.3, L = vals[0], T = vals.length > 1 ? vals[1] - vals[0] : 0, res = [];
    for (var i = 1; i < vals.length; i++) { var f = L + T; res.push(vals[i] - f); var L0 = L; L = a * vals[i] + (1 - a) * (L + T); T = b * (L - L0) + (1 - b) * T; }
    var sd = res.length > 2 ? Math.sqrt(res.reduce(function (s2, r) { return s2 + r * r; }, 0) / (res.length - 1)) : Math.abs(L) * 0.15;
    var out = []; for (var k = 1; k <= h; k++) { var v = Math.max(0, L + k * T), w = 1.2816 * sd * Math.sqrt(k); out.push({ v: v, lo: Math.max(0, v - w), hi: v + w }); }
    return out;
  }
  function addMonth(m, k) { if (m && m.length >= 10) { var d = new Date(m + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); } var y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + k; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + '-' + (mo < 9 ? '0' : '') + (mo + 1); }
  function execBlock(body, cards, paras) {
    body.textContent = '';
    var grid = el('div', 'sc');
    cards.forEach(function (cd) {
      // Ítem 26 (Celebración de meta): cd.celebra marca la tarjeta como "en
      // meta" para el global LifeFX celebracion (destellos) sin cambiar su
      // color de semáforo (st manda en el borde; .scc.warn va después en CSS).
      var c = el('div', 'scc ' + (cd.st || '') + (cd.celebra ? ' ok' : ''));
      c.appendChild(el('div', 'scl', cd.l)); c.appendChild(el('div', 'scv', cd.v));
      if (cd.d) { var up = cd.d.length > 2 ? cd.d[2] : cd.d[0] >= 0; c.appendChild(el('div', 'scd ' + (cd.d[0] >= 0 ? 'up' : 'dn'), (up ? '▲ ' : '▼ ') + cd.d[1])); }
      c.appendChild(el('div', 'scs', cd.sub || ''));
      if (cd.spark && cd.spark.vals && cd.spark.vals.length > 1) {
        var vs = cd.spark.vals, W = 96, H = 26, mx = Math.max.apply(null, vs), mn = Math.min.apply(null, vs), rg = mx - mn || 1;
        var pts = vs.map(function (v, i) { return [i * W / (vs.length - 1), H - 3 - (v - mn) / rg * (H - 6)]; });
        var sv = s('svg', { width: W, height: H, class: 'scsp', 'aria-hidden': 'true' });
        sv.appendChild(s('path', { d: smooth(pts), fill: 'none', stroke: cd.spark.color || C.s1, 'stroke-width': 1.8 }));
        sv.appendChild(s('circle', { cx: pts[pts.length - 1][0] - 2, cy: pts[pts.length - 1][1], r: 2.6, fill: cd.spark.color || C.s1 }));
        c.appendChild(sv);
      }
      if (cd.sem) { // semáforo de umbrales (LifeFX): la tarjeta expone valor y umbrales
        c.classList.add('kpi'); var vv = c.querySelector('.scv'); if (vv) vv.classList.add('v');
        Object.keys(cd.sem).forEach(function (k) { if (cd.sem[k] != null) c.setAttribute('data-' + k, cd.sem[k]); });
      }
      grid.appendChild(c);
    });
    body.appendChild(grid);
    var nar = el('div', 'nar');
    paras.forEach(function (p) { if (!p || !p[2]) return; var d = el('div', 'np ' + p[1]); d.appendChild(el('span', 'nt', p[0])); d.appendChild(el('p', null, p[2])); nar.appendChild(d); });
    body.appendChild(nar);
    if (cards.some(function (cd) { return cd.sem; })) { body.setAttribute('data-semaforo', ''); if (window.LifeFX && LifeFX.semaforo) { try { LifeFX.semaforo(body); } catch (e) { /* semáforo opcional */ } } }
  }
  // ===== Carga: cada consulta una sola vez por sesión, sin reintento automático =====
  function norm(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function getDataSources() {
    if (state.dsList) return Promise.resolve(state.dsList);
    var wb = tableau.extensions.workbook, wc = tableau.extensions.worksheetContent;
    var a = (wb && wb.getAllDataSourcesAsync) ? wb.getAllDataSourcesAsync().catch(function () { return []; }) : Promise.resolve([]);
    var b = (wc && wc.worksheet && wc.worksheet.getDataSourcesAsync) ? wc.worksheet.getDataSourcesAsync().catch(function () { return []; }) : Promise.resolve([]);
    return Promise.all([a, b]).then(function (r) {
      var seen = {}, out = [];
      (r[0] || []).concat(r[1] || []).forEach(function (d) { if (d && !seen[d.id || d.name]) { seen[d.id || d.name] = 1; out.push(d); } });
      state.dsList = out; return out;
    });
  }
  // Nombre del asesor: catálogo de Agent Activity (nombre + apellido por login, el más reciente);
  // si el login no está en el catálogo, se muestra el usuario (parte antes de la @).
  var NAMEMAP = {};
  function alias(login) {
    if (login == null || login === '') return '';
    var n = NAMEMAP[login]; if (n) return n;
    return String(login).split('@')[0];
  }
  function buildNames() {
    NAMEMAP = {};
    (state.data.actividad || []).slice().sort(function (a, b) { return a.Mes < b.Mes ? -1 : a.Mes > b.Mes ? 1 : 0; }).forEach(function (r) { var n = String(r.Nombre || '').replace(/\s+/g, ' ').trim(); if (r.Login && n) NAMEMAP[r.Login] = n.toUpperCase(); });
    ['asesores', 'actividad'].forEach(function (k) { (state.data[k] || []).forEach(function (r) { r.Asesor = alias(r.Login); }); });
  }
  function okMes(m) { return typeof m === 'string' && /^\d{4}-\d{2}$/.test(m) ? m : null; }
  function finish(key, rows) {
    rows = (rows || []).map(function (r) {
      var o = Object.assign({}, r); o.Mes = okMes(r.Mes);
      if (key !== 'llamadas') o.Asesor = alias(r.Login);
      return o;
    }).filter(function (r) { return r.Mes; });
    state.data[key] = rows; state.status[key] = 'ok';
    // Ítem 26 (Datos en vivo): la hora del sello es la de la última consulta
    // completa a Tableau (las 3 fuentes), no la hora de cada render.
    if (ORDER.every(function (k) { return state.status[k] === 'ok'; })) state.consultadoISO = new Date().toISOString();
    if (key !== 'llamadas') buildNames();
  }
  function load(key) {
    if (state.status[key] === 'ok' || state.status[key] === 'loading') return Promise.resolve();
    state.status[key] = 'loading'; state.error[key] = null; render();
    return getDataSources().then(function (list) {
      var want = norm(SOURCES[key].name), ds = null;
      list.forEach(function (d) { if (d && !ds && norm(d.name) === want) ds = d; });
      if (!ds) list.forEach(function (d) { if (d && !ds && norm(d.name).indexOf(want) >= 0) ds = d; });
      if (!ds) throw new Error('No se encontró "' + SOURCES[key].name + '". Fuentes visibles: ' + (list.length ? list.map(function (d) { return d && d.name; }).join(', ') : '(ninguna)'));
      return ds.queryAsync(SOURCES[key].query);
    }).then(function (res) { finish(key, (res && Array.isArray(res.data)) ? res.data : []); })
      .catch(function (err) { state.status[key] = 'error'; state.error[key] = (err && (err.message || err.errorCode)) || String(err); })
      .then(render);
  }
  function isQuota(m) { return /429|rate|limit|quota|throttl|too many/i.test(m || ''); }

  // ===== Métricas (glosario TABLERO INTER) =====
  var LATE = { '21-30 s': 1, '31-60 s': 1, '61+ s': 1 };
  function zero() { return { rec: 0, at: 0, ab: 0, ab5: 0, ghost: 0, dem: 0, esp: 0, talk: 0, hold: 0, acw: 0, pend: 0, fcrS: 0, fcrN: 0, np: 0, nd: 0, nn: 0 }; }
  function add(o, r) {
    var n = num(r.Llamadas);
    if (r.Estado === 'Atendida') {
      o.at += n; o.rec += n; if (LATE[r.Banda]) o.dem += n;
      o.esp += num(r.Espera); o.talk += num(r.Talk); o.hold += num(r.Hold); o.acw += num(r.Acw); o.pend += num(r.Pend);
    } else if (r.Estado === 'Abandonada') { o.ab += n; o.rec += n; if (r.Banda !== '0-5 s') o.ab5 += n; else o.ghost += n; }
    o.fcrS += num(r.FcrSi); o.fcrN += num(r.FcrN); o.np += num(r.NpsProm); o.nd += num(r.NpsDet); o.nn += num(r.NpsN);
    return o;
  }
  function kpis(o) {
    return { rec: o.rec, at: o.at, ab: o.ab, dem: o.dem,
      ns: o.at ? 1 - o.dem / o.at : null, na: o.rec ? o.at / o.rec : null, ab5: o.rec ? o.ab5 / o.rec : null,
      asa: o.at ? o.esp / o.at : null, tmo: o.at ? (o.pend + o.talk + o.hold + o.acw) / o.at : null,
      fcr: o.fcrN ? o.fcrS / o.fcrN : null, nps: o.nn ? (o.np - o.nd) / o.nn : null, nn: o.nn,
      talk: o.at ? o.talk / o.at : 0, hold: o.at ? o.hold / o.at : 0, acw: o.at ? o.acw / o.at : 0, pend: o.at ? o.pend / o.at : 0 };
  }
  function callR(skip) {
    skip = skip || {};
    return (state.data.llamadas || []).filter(function (r) {
      return (!state.linea || lineaDe(r.Campana) === state.linea) && (skip.camp || !state.camp || r.Campana === state.camp) &&
        (skip.serv || !state.sel.serv || r.Servicio === state.sel.serv) && (skip.banda || !state.sel.banda || r.Banda === state.sel.banda) &&
        (skip.estado || !state.sel.estado || r.Estado === state.sel.estado);
    });
  }
  function byKey(rows, f) { var by = {}; rows.forEach(function (r) { var k = f(r); if (k == null) return; add(by[k] || (by[k] = zero()), r); }); return by; }
  function curMonth() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1); }
  function months(skip) { var by = byKey(callR(skip), function (r) { return r.Mes; }); return { by: by, ms: Object.keys(by).sort().slice(-NPER) }; }
  function focusMes() { var m = months(); return state.mes && m.by[state.mes] ? state.mes : m.ms[m.ms.length - 1]; }
  function prevMes(m) { return addMonth(m, -1); }
  function snap(mes, skip) { var o = zero(); callR(skip).forEach(function (r) { if (r.Mes === mes) add(o, r); }); return kpis(o); }
  function mesLabel(m, largo) { if (!m) return ''; return (largo ? MESES_L : MESES)[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4); }
  function semNS(p) { return p == null ? C.mute : (p >= 0.95 ? C.s3 : (p >= 0.90 ? C.s4 : C.s8)); }
  function semAB(p) { return p == null ? C.mute : (p <= 0.05 ? C.s3 : (p <= 0.10 ? C.s4 : C.s8)); }
  function semASA(v) { return v == null ? C.mute : (v <= 20 ? C.s3 : (v <= 30 ? C.s4 : C.s8)); }
  function stOf(col) { return col === C.s3 ? 'ok' : (col === C.s4 ? 'warn' : (col === C.s8 ? 'bad' : '')); }
  function pc(v) { return v == null ? 's/d' : fPct.format(v); }
  function hms(v) { if (v == null || !isFinite(v)) return 's/d'; v = Math.round(v); var m = Math.floor(v / 60), s2 = v % 60; return m ? m + ' min ' + (s2 < 10 ? '0' : '') + s2 + ' s' : s2 + ' s'; }
  function npsT(v) { return v == null ? 's/d' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1); }
  function pts(a, b) { return a == null || b == null ? null : (a - b) * 100; }
  function dTxt(d, unit, invert) { if (d == null || !isFinite(d)) return null; return [invert ? -d : d, Math.abs(d).toFixed(1) + (unit.charAt(0) === '%' ? unit : ' ' + unit), d >= 0]; }

  // ===== Asesores =====
  function asesR() { return (state.data.asesores || []).filter(function (r) { return (!state.linea || lineaDe(r.Campana) === state.linea) && (!state.camp || r.Campana === state.camp); }); }
  function occBy(mes) {
    var by = {};
    (state.data.actividad || []).forEach(function (r) {
      if (mes && r.Mes !== mes) return;
      var o = by[r.Asesor] || (by[r.Asesor] = { call: 0, ready: 0, nr: 0 });
      if (/CALL/.test(r.Activity)) o.call += num(r.Segundos); else if (r.Activity === 'READY') o.ready += num(r.Segundos); else o.nr += num(r.Segundos);
    });
    return by;
  }
  function asesAgg(mes) {
    var by = {}, occ = occBy(mes);
    asesR().forEach(function (r) {
      if (mes && r.Mes !== mes) return;
      var o = by[r.Asesor] || (by[r.Asesor] = { id: r.Asesor, at: 0, dem: 0, talk: 0, hold: 0, acw: 0, pend: 0, tr: 0, fcrS: 0, fcrN: 0, np: 0, nd: 0, nn: 0, camps: {} });
      o.at += num(r.Atendidas); o.dem += num(r.Demoradas); o.talk += num(r.Talk); o.hold += num(r.Hold); o.acw += num(r.Acw); o.pend += num(r.Pend);
      o.tr += num(r.Transferidas); o.fcrS += num(r.FcrSi); o.fcrN += num(r.FcrN); o.np += num(r.NpsProm); o.nd += num(r.NpsDet); o.nn += num(r.NpsN);
      o.camps[r.Campana] = (o.camps[r.Campana] || 0) + num(r.Atendidas);
    });
    return Object.keys(by).map(function (k) {
      var o = by[k], oc = occ[k];
      o.tmo = o.at ? (o.talk + o.hold + o.acw + o.pend) / o.at : null; o.holdP = o.at ? o.hold / o.at : null; o.acwP = o.at ? o.acw / o.at : null;
      o.trP = o.at ? o.tr / o.at : null; o.fcr = o.fcrN ? o.fcrS / o.fcrN : null; o.nps = o.nn >= 5 ? (o.np - o.nd) / o.nn : null;
      o.occ = oc && (oc.call + oc.ready) > 0 ? oc.call / (oc.call + oc.ready) : null;
      o.camp = Object.keys(o.camps).sort(function (a, b) { return o.camps[b] - o.camps[a]; })[0] || '';
      return o;
    }).filter(function (o) { return o.at > 0; }).sort(function (a, b) { return b.at - a.at; });
  }
  function pctRank(arr, v, inv) { var xs = arr.filter(function (x) { return x != null; }); if (v == null || !xs.length) return null; var n = xs.filter(function (x) { return inv ? x > v : x < v; }).length, e = xs.filter(function (x) { return x === v; }).length; return (n + e / 2) / xs.length; }
  // ===== Detalle de la cartera elegida =====
  // Con una cartera elegida (state.camp), las gráficas «por cartera» o «por skill» ya no resaltan una
  // barra ni muestran un solo bloque: cambian al detalle de esa cartera por asesor (consulta asesores,
  // ya filtrada por campaña y cartera en asesR). Sin cartera, todo queda como antes.
  function cut(t, n) { t = String(t == null ? '' : t); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function corto(n) { var w = String(n || '').split(/\s+/); return w.length > 2 ? w[0] + ' ' + w[1] : String(n || ''); }
  // Título del panel en detalle: «BRADESCARD ASISTE… · por asesor» (cabe aun en los paneles angostos).
  function campTit() { return cut(state.camp, 19) + ' · por asesor'; }
  function asesCamp(mes) { return asesAgg(mes).map(function (o) { o.ns = o.at ? 1 - o.dem / o.at : null; return o; }); }
  function verAsesor(id) { state.ases = id; state.view = 'gest'; tip.hidden = true; render(); }
  // Título y subtítulo del panel según el modo (sin argumentos = los originales del HTML).
  function setHead(id, t, sub) {
    var p = $(id); if (!p) return; var h2 = p.querySelector('.ph h2'), pp = p.querySelector('.ph p'); if (!h2) return;
    var tn = h2.firstChild && h2.firstChild.nodeType === 3 ? h2.firstChild : h2.insertBefore(document.createTextNode(''), h2.firstChild);
    if (!p.__h) p.__h = [tn.nodeValue, pp ? pp.textContent : ''];
    tn.nodeValue = t || p.__h[0]; if (pp) pp.textContent = sub || p.__h[1];
  }
  // Cuántas filas de ~17 px caben en el cuerpo (debajo de la leyenda); mínimo 4.
  function filasCaben(body, rowH) { var lg = body.querySelector('.legend'), h = dims(body).h - (lg ? lg.offsetHeight + 4 : 0); return Math.max(4, Math.floor((h - 6) / (rowH || 17))); }
  function notaTop(lg, n, tot, por) { if (n < tot) lg.appendChild(el('span', 'dn', 'Top ' + n + ' de ' + tot + ' asesores por ' + (por || 'atendidas') + ' · todos en la vista Asesores')); else lg.appendChild(el('span', 'dn', tot + ' asesores · clic: ficha del asesor')); }
  function sinAses(body, m1) { msg(body, 'Sin asesores con llamadas de ' + state.camp + ' en ' + mesLabel(m1) + '.'); }
  function quant(arr, q) { var xs = arr.filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; }); if (!xs.length) return null; var p = (xs.length - 1) * q, i = Math.floor(p); return xs[i] + (xs[Math.min(i + 1, xs.length - 1)] - xs[i]) * (p - i); }

  // ===== Render general =====
  function render() {
    var ae = document.activeElement, keepLbl = ae && ae.getAttribute ? ae.getAttribute('aria-label') : null, keepId = ae && ae.id;
    renderAll();
    var over = desborde();
    if (over && !render.__again) { render.__again = true; renderAll(); render.__again = false; }
    encajar();
    // El sello «Actualizado…» de LifeFX puede terminar de llenarse después del render y encoger el cuerpo
    // de algún panel: una revisión tardía vuelve a dibujar (sin animación) solo si algo quedó desbordado.
    clearTimeout(render.__t); render.__t = setTimeout(function () { if (!desborde()) return; document.body.classList.add('noanim'); renderAll(); encajar(); setTimeout(function () { document.body.classList.remove('noanim'); }, 50); }, 450);
    if (keepId && $(keepId)) $(keepId).focus();
    else if (keepLbl) { var all = document.querySelectorAll('[aria-label]'); for (var i = 0; i < all.length; i++) if (all[i].getAttribute('aria-label') === keepLbl && all[i].offsetParent !== null) { all[i].focus(); break; } }
  }
  // Último recurso en pantallas chicas: si una gráfica aún no cabe en su panel, se escala (misma proporción)
  // al alto disponible en vez de quedar cortada.
  function encajar() { [].forEach.call(document.querySelectorAll('.view:not([hidden]) .panel .body > svg'), function (sv) {
    var b = sv.parentNode, av = Math.floor(b.getBoundingClientRect().bottom - sv.getBoundingClientRect().top - 2), h = +sv.getAttribute('height'), w = +sv.getAttribute('width');
    if (!h || !w || av >= h || av < 40) return; if (!sv.getAttribute('viewBox')) sv.setAttribute('viewBox', '0 0 ' + w + ' ' + h); sv.setAttribute('height', av); }); }
  function desborde() { return [].some.call(document.querySelectorAll('.view:not([hidden]) .panel .body > svg'), function (sv) { var b = sv.parentNode; return sv.getBoundingClientRect().bottom > b.getBoundingClientRect().bottom + 3; }); }
  function renderAll() {
    renderBanner(); renderFbar();
    if (state.status.llamadas === 'ok') { buildMes(); buildCamp(); }
    var ok = ORDER.filter(function (k) { return state.status[k] === 'ok'; }).length, loading = ORDER.some(function (k) { return state.status[k] === 'loading'; });
    $('sub').textContent = loading ? 'Consultando fuentes publicadas en vivo…' : ok + ' de 3 consultas en vivo · NS = atendidas en ≤20 s · meta 90%' + (' · ' + (state.linea || 'ATC')) + (state.mes ? ' · ' + mesLabel(state.mes, true) : '') + (state.camp ? ' · ' + state.camp : '');
    ['dir', 'op', 'gest', 'ana'].forEach(function (v) { $('v' + v.charAt(0).toUpperCase() + v.slice(1)).hidden = state.view !== v; });
    viewTabs().forEach(function (b) { var on = b.getAttribute('data-v') === state.view; b.classList.toggle('on', on); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    if (state.view === 'dir') { renderXDir(); renderTrend(); renderCamp(); renderEspera(); renderEnc(); renderMapa(); }
    else if (state.view === 'op') { renderXOp(); renderMatrix(); renderServ(); renderBandas(); renderTmo(); renderAsa(); }
    else if (state.view === 'gest') renderGestView();
    else { renderExec(); renderBridge(); renderForecast(); renderSim(); renderCohort(); renderPareto(); renderSPC(); }
    sellosVivo();
  }
  function buildMes() {
    var sel = $('fMes'), cur = state.mes, ms = months({ banda: 1, serv: 1, estado: 1 }).ms;
    var key = ms.join(','); if (sel.__k === key) { sel.value = cur; return; } sel.__k = key; sel.textContent = '';
    var o = el('option', null, 'Último mes (' + mesLabel(ms[ms.length - 1]) + ')'); o.value = ''; sel.appendChild(o);
    ms.slice().reverse().forEach(function (m) { var op = el('option', null, mesLabel(m, true)); op.value = m; sel.appendChild(op); });
    sel.value = cur; if (sel.value !== cur) { state.mes = ''; sel.value = ''; }
  }
  function buildCamp() {
    var sel = $('fCamp'), cs = {}; (state.data.llamadas || []).forEach(function (r) { if (state.linea && lineaDe(r.Campana) !== state.linea) return; cs[r.Campana] = (cs[r.Campana] || 0) + num(r.Llamadas); });
    var keys = Object.keys(cs).sort(function (a, b) { return cs[b] - cs[a]; }), key = keys.join(',');
    if (sel.__k !== key) { sel.__k = key; sel.textContent = ''; var o = el('option', null, 'Todas las carteras'); o.value = ''; sel.appendChild(o); keys.forEach(function (k) { var op = el('option', null, k); op.value = k; sel.appendChild(op); }); }
    sel.value = state.camp; if (sel.value !== state.camp) { state.camp = ''; sel.value = ''; }
    $('fLinea').value = state.linea;
  }
  function renderFbar() {
    var fb = $('fbar'); fb.textContent = ''; var items = [];
    if (state.mes) items.push(['Mes', mesLabel(state.mes, true), function () { state.mes = ''; }]);
    // Una sola campaña a la vez (ATC por omisión): la ficha solo aparece si no es la de omisión y al quitarla vuelve a ATC.
    if (state.linea && state.linea !== LINEA0) items.push(['Campaña', state.linea, function () { state.linea = LINEA0; state.camp = ''; state.sel.serv = ''; }]);
    if (state.camp) items.push(['Cartera', state.camp, function () { state.camp = ''; }]);
    if (state.sel.serv) items.push(['Skill', state.sel.serv, function () { state.sel.serv = ''; }]);
    if (state.sel.banda) items.push(['Espera', state.sel.banda, function () { state.sel.banda = ''; }]);
    if (state.sel.estado) items.push(['Estado', state.sel.estado, function () { state.sel.estado = ''; }]);
    fb.hidden = !items.length; if (!items.length) return;
    fb.appendChild(el('span', 'fl', 'Filtros activos'));
    items.forEach(function (it) { var c = el('button', 'fchip'); c.title = 'Clic para quitar'; c.appendChild(el('span', 'fk', it[0])); c.appendChild(document.createTextNode(it[1])); c.appendChild(el('span', 'fx', '×')); c.addEventListener('click', function () { it[2](); render(); }); fb.appendChild(c); });
    var clr = el('button', 'fclear', 'Limpiar todo'); clr.addEventListener('click', function () { state.mes = ''; state.camp = ''; state.linea = LINEA0; state.sel = { banda: '', serv: '', estado: '' }; render(); }); fb.appendChild(clr);
    var fn = el('span', 'fnote', 'Skill, espera y estado filtran las llamadas; asesores solo por mes, campaña y cartera'); fb.appendChild(fn);
  }
  function renderBanner() {
    var b = $('banner'); b.textContent = '';
    var failed = ORDER.filter(function (k) { return state.status[k] === 'error'; });
    if (!failed.length) { b.hidden = true; return; }
    b.hidden = false;
    var quota = failed.some(function (k) { return isQuota(state.error[k]); });
    b.appendChild(el('span', null, quota ? 'Se agotó el tope de consultas del sitio (≈20 por hora, compartido). Espera unos minutos y pulsa Reintentar.' : 'No se pudieron cargar: ' + failed.map(function (k) { return k + ' · ' + SOURCES[k].name + ' (' + state.error[k] + ')'; }).join('; ')));
    var btn = el('button', null, 'Reintentar'); btn.addEventListener('click', function () { failed.forEach(function (k) { state.status[k] = null; load(k); }); }); b.appendChild(btn);
  }
  function bodyOf(id, key) {
    var body = $(id).querySelector('.body'); body.textContent = '';
    var st = state.status[key]; if (st === 'ok') return body;
    body.appendChild(el('div', 'msg' + (st === 'error' ? ' err' : ''), st === 'error' ? 'Sin datos de ' + SOURCES[key].name + '. Usa Reintentar arriba.' : 'Cargando…'));
    return null;
  }
  // La altura (y el ancho) son las del cuerpo: el piso minH de antes hacía
  // que el svg superara al cuerpo cuando este era más bajo que minH (p. ej.
  // la dona, minH 150, en un cuerpo de 144 por el sello «Actualizado…» del
  // encabezado). El piso queda en 40 px para no dibujar un svg degenerado
  // si el cuerpo colapsa (vista oculta); minH ya no se usa como piso.
  function dims(body, minH) { return { w: Math.max(40, body.clientWidth - 2), h: Math.max(40, body.clientHeight - 4) }; }
  function toggle(k, v) { state.sel[k] = state.sel[k] === v ? '' : v; tip.hidden = true; render(); }
  function msg(body, t) { body.appendChild(el('div', 'msg', t)); }

  // ===== Ejes comunes =====
  function axisPct(svg, L, W, T, H, lo, hi, step) {
    for (var v = lo; v <= hi + 1e-9; v += step) { var y = T + H - (v - lo) / (hi - lo) * H; svg.appendChild(s('line', { x1: L, x2: L + W, y1: y, y2: y, stroke: '#e8ecf2' })); svg.appendChild(s('text', { x: L - 5, y: y + 3, 'text-anchor': 'end', class: 'mut' }, Math.round(v * 100) + '%')); }
  }
  function axisNum(svg, L, W, T, H, max, fmt) {
    for (var i = 0; i <= 4; i++) { var y = T + H - H * i / 4; svg.appendChild(s('line', { x1: L, x2: L + W, y1: y, y2: y, stroke: '#e8ecf2' })); svg.appendChild(s('text', { x: L - 5, y: y + 3, 'text-anchor': 'end', class: 'mut' }, (fmt || fInt.format)(max * i / 4))); }
  }

  // ================= DIRECCIÓN =================
  function series(skip) { var m = months(skip); return m.ms.map(function (k) { return kpis(m.by[k]); }); }
  function campContrib(m1, m0) {
    var b1 = byKey(callR({ camp: 1 }).filter(function (r) { return r.Mes === m1 && (!state.camp || r.Campana === state.camp); }), function (r) { return r.Campana; });
    var b0 = byKey(callR({ camp: 1 }).filter(function (r) { return r.Mes === m0 && (!state.camp || r.Campana === state.camp); }), function (r) { return r.Campana; });
    var at1 = 0, at0 = 0; Object.keys(b1).forEach(function (k) { at1 += b1[k].at; }); Object.keys(b0).forEach(function (k) { at0 += b0[k].at; });
    var out = [];
    Object.keys(b1).concat(Object.keys(b0)).filter(function (k, i, a) { return a.indexOf(k) === i; }).forEach(function (k) {
      var x1 = b1[k] || zero(), x0 = b0[k] || zero(), w1 = at1 ? x1.at / at1 : 0, w0 = at0 ? x0.at / at0 : 0;
      var ns1 = x1.at ? 1 - x1.dem / x1.at : 0, ns0 = x0.at ? 1 - x0.dem / x0.at : ns1;
      out.push({ k: k, mix: (w1 - w0) * ns0, des: w1 * (ns1 - ns0), w1: w1, ns1: ns1, ns0: ns0, at1: x1.at, dem1: x1.dem });
    });
    return out;
  }
  // ================= Ítems 24-26 · alarma, tick, sellos en vivo =================
  // Alarma de número (LifeFX alarma-numero): solo si el elemento está en rojo
  // (data-rojo="1") y no hay reduced motion; LifeFX.alarma ya lo comprueba.
  function alarmaNumero(elm) { try { if (window.LifeFX && LifeFX.alarma) LifeFX.alarma(elm); } catch (e) { /* alarma opcional */ } }
  // Envuelve la primera aparición de `texto` dentro de <p> en un <span> con
  // data-rojo para poder alarmarlo sin reescribir la frase.
  function envolverNumero(p, texto) {
    if (!p || !texto) return null;
    var nodo = p.firstChild;
    while (nodo) {
      if (nodo.nodeType === 3) {
        var i = nodo.nodeValue.indexOf(texto);
        if (i >= 0) {
          var sp = document.createElement('span');
          sp.setAttribute('data-rojo', '1'); sp.setAttribute('data-fx-num', 'alarma-numero');
          sp.textContent = texto;
          var match = nodo.splitText(i); match.splitText(texto.length);
          p.replaceChild(sp, match);
          return sp;
        }
      }
      nodo = nodo.nextSibling;
    }
    return null;
  }
  // Ítem 25 (variante Hallmark number tick, backlog 8): la cifra cuenta desde
  // su valor ANTERIOR (no desde 0) en 400-800 ms con ease-out y formato
  // Intl es-MX; con reduced motion salta al valor final.
  var fTick = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
  function hallmarkTick(elm, prev, next) {
    if (!elm) return;
    var finalTxt = fTick.format(next);
    var reducido = false;
    try { reducido = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* sin matchMedia */ }
    if (reducido || prev == null || prev === next) { elm.textContent = finalTxt; return; }
    var t0 = null, D = 600;
    function paso(now) {
      if (!elm.isConnected) return;
      if (t0 == null) t0 = now;
      var p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 3);
      elm.textContent = fTick.format(Math.round(prev + (next - prev) * e));
      if (p < 1) requestAnimationFrame(paso); else elm.textContent = finalTxt;
    }
    requestAnimationFrame(paso);
  }
  // Ítem 26 (Datos en vivo): el global LifeFX datos-vivo arranca solo, pero
  // solo actúa sobre paneles con ranura [data-vivo-sello]. Aquí se inyecta la
  // ranura en cada panel y se le entregan los datos de frescura: la hora es la
  // de la última consulta a Tableau (state.consultadoISO), no "ahora".
  function vivoDatos() {
    return { actualizadoISO: state.consultadoISO || new Date().toISOString(),
      fuente: 'INTER ATC · extracto Tableau (refresco horario)', cadenciaMinutos: 60, maxMinutos: 60 };
  }
  function sellosVivo() {
    if (state.status.llamadas !== 'ok') return;
    var datos = vivoDatos();
    [].forEach.call(document.querySelectorAll('.panel'), function (p) {
      // La ficha del asesor (#kpisG) no tiene encabezado .ph y execBlock la vacía en cada render: un sello
      // agregado al final la hacía crecer después de dibujar y desbordaba las gráficas de abajo.
      if (!p.querySelector('.ph')) return;
      if (!p.querySelector('[data-vivo-sello]')) {
        p.classList.add('vivo-panel');
        var sello = el('div', 'vivo-sello'); sello.setAttribute('data-vivo-sello', '');
        var badge = el('span', 'vivo-badge'); badge.setAttribute('data-vivo-badge', '');
        badge.hidden = true; badge.textContent = 'Dato desactualizado';
        badge.title = 'El extracto no se ha refrescado en más de una hora; los números son del último refresco y siguen valiendo para comparar.';
        var ph = p.querySelector('.ph'); if (ph) { ph.appendChild(sello); ph.appendChild(badge); } else { p.appendChild(sello); p.appendChild(badge); }
      }
      try { if (window.LifeFX && LifeFX.vivo) LifeFX.vivo.render(p, datos); } catch (e) { /* sello opcional */ }
    });
  }
  // Fuente: los propios datos de la extensión (API de extensiones de Tableau),
  // no el JSON del worker. Mapeo al contrato de LifeFX.direccion:
  // ofrecidas = atendidas; aTiempo = atendidas − demoradas (NS = 1 − dem/at);
  // por cartera = por skill (servRows), con ofrecidas/aTiempo por skill.
  // NOTA: NO se usa LifeFX.direccion.mostrar/renderizar tal cual: su
  // mostrarRanking trae una nota de ejemplo fija ("JAC tiene el 2.º peor NS…")
  // y su narrativa añade siempre una rama de ejemplo ("Cartera A…E") con datos
  // inventados. Aquí se usan solo sus funciones puras (calcular, narrativa,
  // ranking, sparkline, fmt): mismo motor, solo números en vivo.
  function buildDireccionData(m1, m0, k1, k0, sr) {
    var rows = servRows(m1).filter(function (q) { return q.at > 0; });
    return {
      titulo: 'INTER ATC · ' + mesLabel(m1, true), meta: 90, mesAnterior: mesLabel(m0, true), limiteAbandono: 5,
      actual: { ns: k1.ns == null ? null : k1.ns * 100, ofrecidas: k1.at, aTiempo: k1.at - k1.dem,
        abandono: k1.ab5 == null ? null : k1.ab5 * 100, nps: k1.nps == null ? null : k1.nps * 100,
        recibidas: k1.rec, atendidas: k1.at },
      anterior: { ns: k0.ns == null ? null : k0.ns * 100,
        abandono: k0.ab5 == null ? null : k0.ab5 * 100, nps: k0.nps == null ? null : k0.nps * 100,
        recibidas: k0.rec, atendidas: k0.at },
      historiaNs: sr.slice(-6).map(function (x) { return x.ns == null ? null : x.ns * 100; }).filter(function (v) { return v != null; }),
      carteras: rows.map(function (q) { return { nombre: q.k, ofrecidas: q.at, aTiempo: q.at - q.dem }; })
    };
  }
  function renderDireccionLifeFX(body, m1, m0, k1, k0, sr) {
    if (!window.LifeFX || !LifeFX.direccion || k1.ns == null || !k1.at) return;
    var D = LifeFX.direccion, d = buildDireccionData(m1, m0, k1, k0, sr), r = D.calcular(d);
    var host = el('div', 'lifeDirHost');
    host.appendChild(el('div', 'lifeDirTit', d.titulo + ' · Dirección'));
    // 18 · delta y meta bajo la cifra (NS + sparkline + faltan para la meta).
    var secD = el('section', 'lifeDirSec');
    secD.appendChild(el('div', 'lifeDirTit', 'Delta y meta bajo la cifra'));
    var kpi = el('div', 'lifeDirKpi');
    kpi.appendChild(el('div', 'lifeDirL', 'Nivel de servicio'));
    kpi.appendChild(el('div', 'lifeDirBig', D.fmt(r.ns, 1) + '%'));
    var sub = el('div', 'lifeDirSub');
    if (r.deltaNs == null) {
      sub.appendChild(el('span', 'lifeDirAnt', 'Sin mes anterior para comparar.'));
    } else {
      var flecha = r.deltaNs > 0.005 ? '↑' : r.deltaNs < -0.005 ? '↓' : '→';
      sub.appendChild(el('span', 'lifeDirDelta ' + (r.deltaNs > 0.005 ? 'lifeDirBien' : r.deltaNs < -0.005 ? 'lifeDirMal' : ''), flecha + ' ' + D.fmt(Math.abs(r.deltaNs), 1) + ' pts'));
      sub.appendChild(el('span', 'lifeDirAnt', ' anterior: ' + D.fmt(r.nsAnterior, 1) + '% (' + d.mesAnterior + ')'));
    }
    kpi.appendChild(sub);
    var sp = el('div', 'lifeDirSparkWrap'); sp.innerHTML = D.sparkline(r.historiaNs, r.meta, 220, 40); kpi.appendChild(sp);
    kpi.appendChild(el('div', 'lifeDirMeses', 'últimos 6 meses · línea punteada: meta 90%'));
    kpi.appendChild(el('div', 'lifeDirCierre', r.faltan > 0 ? 'Faltan ' + D.fmt(r.faltan, 0) + ' llamadas atendidas a tiempo para llegar al ' + D.fmt(r.meta, 0) + '%.' : 'Meta del ' + D.fmt(r.meta, 0) + '% alcanzada.'));
    secD.appendChild(kpi);
    host.appendChild(secD);
    // 19 · ranking por contribución (volumen × brecha = aporte en puntos).
    var secR = el('section', 'lifeDirSec');
    secR.appendChild(el('div', 'lifeDirTit', 'Top 3 por contribución al NS'));
    var t = el('table', 'lifeDirTabla');
    t.innerHTML = '<thead><tr><th>#</th><th>Cartera</th><th>NS</th><th>Demoradas (peso)</th><th>Aporte</th></tr></thead>';
    var tb = document.createElement('tbody');
    r.ranking.slice(0, 3).forEach(function (c, i) {
      var tr = document.createElement('tr');
      [String(i + 1), c.nombre, D.fmt(c.ns, 1) + '%', D.fmt(c.demoradas, 0) + ' (' + D.fmt(c.peso, 1) + '%)', D.fmt(c.aporte, 2) + ' pts'].forEach(function (cell, j) {
        var td = document.createElement(j === 1 ? 'th' : 'td'); td.textContent = cell; tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb); secR.appendChild(t);
    secR.appendChild(el('div', 'lifeDirNota', 'Aporte i = demoradas_i / atendidas_global × 100. Suma de las ' + r.carteras.length + ' carteras: ' + D.fmt(r.sumaAportes, 2) + ' pts = 100 − ' + D.fmt(r.ns, 2) + '. Ordenado por aporte, no por NS.'));
    host.appendChild(secR);
    // 20 · narrativa automática (3 frases deterministas; "causa no
    // identificada" si ninguna cartera concentra la mitad de las demoradas).
    var secN = el('section', 'lifeDirSec');
    secN.appendChild(el('div', 'lifeDirTit', 'Narrativa automática'));
    var ol = el('ol', 'lifeDirFrases');
    D.narrativa(r, d).forEach(function (f) { var li = document.createElement('li'); li.textContent = f; ol.appendChild(li); });
    secN.appendChild(ol);
    host.appendChild(secN);
    if (r.avisos.length) host.appendChild(el('div', 'lifeDirAviso', r.avisos.join(' ')));
    body.appendChild(host);
  }

  function renderXDir() {
    var body = bodyOf('pXDir', 'llamadas'); if (!body) return;
    var m1 = focusMes(); if (!m1) { msg(body, 'Sin llamadas para los filtros elegidos.'); return; }
    var m0 = prevMes(m1), k1 = snap(m1), k0 = snap(m0), sr = series(), isCur = m1 === curMonth();
    var cards = [
      { l: 'Nivel de servicio · ' + mesLabel(m1), v: pc(k1.ns), st: stOf(semNS(k1.ns)), celebra: k1.ns != null && k1.ns >= 0.9, sem: k1.ns != null ? { kpi: 'ns', nombre: 'NS', valor: (k1.ns * 100).toFixed(1) } : null, d: dTxt(pts(k1.ns, k0.ns), 'pts vs ' + mesLabel(m0)), sub: 'Meta 90% · verde ≥95% · ' + fInt.format(k1.dem) + ' demoradas >20 s', spark: { vals: sr.map(function (x) { return x.ns || 0; }), color: semNS(k1.ns) } },
      { l: 'Llamadas recibidas', v: fInt.format(k1.rec), d: k0.rec ? dTxt((k1.rec / k0.rec - 1) * 100, '% vs ' + mesLabel(m0)) : null, sub: fInt.format(k1.at) + ' atendidas · nivel de atención ' + pc(k1.na) + (isCur ? ' · mes en curso' : ''), spark: { vals: sr.map(function (x) { return x.rec; }), color: C.s1 } },
      { l: '% Abandono >5 s', v: pc(k1.ab5), st: stOf(semAB(k1.ab5)), sem: k1.ab5 != null ? { kpi: 'abandono', nombre: 'Abandono >5 s', valor: (k1.ab5 * 100).toFixed(1) } : null, d: dTxt(pts(k1.ab5, k0.ab5), 'pts', true), sub: 'Verde ≤5% · rojo >10% · ' + fInt.format(k1.ab) + ' abandonadas', spark: { vals: sr.map(function (x) { return x.ab5 || 0; }), color: semAB(k1.ab5) } },
      { l: 'TMO por llamada', v: hms(k1.tmo), sem: k1.tmo != null ? { kpi: 'tmo', nombre: 'TMO', valor: Math.round(k1.tmo) } : null, d: k1.tmo != null && k0.tmo ? dTxt((k1.tmo / k0.tmo - 1) * 100, '%', true) : null, sub: 'ASA ' + hms(k1.asa) + ' · NPS ' + npsT(k1.nps), spark: { vals: sr.map(function (x) { return x.tmo || 0; }), color: C.s7 } }
    ];
    var cc = campContrib(m1, m0).sort(function (a, b) { return a.des - b.des; }), worst = cc[0], best = cc[cc.length - 1];
    var dNS = pts(k1.ns, k0.ns), late = campContrib(m1, m0).sort(function (a, b) { return b.dem1 - a.dem1; })[0];
    var gap = k1.ns != null && k1.ns < 0.9 ? Math.ceil(k1.at * (0.9 - k1.ns)) : 0;
    execBlock(body, cards, [
      ['Situación', 'n1', 'En ' + mesLabel(m1, true) + (isCur ? ' (mes en curso)' : '') + ' entraron ' + fInt.format(k1.rec) + ' llamadas y se atendieron ' + fInt.format(k1.at) + ' (' + pc(k1.na) + '). El nivel de servicio fue ' + pc(k1.ns) + (k1.ns >= 0.9 ? ', en meta.' : ', debajo de la meta de 90%.')],
      ['Por qué', 'n2', dNS == null ? 'Sin mes anterior para comparar.' : 'Contra ' + mesLabel(m0, true) + ' el NS ' + (dNS >= 0 ? 'subió ' : 'bajó ') + Math.abs(dNS).toFixed(1) + ' pts. ' + (worst && worst.des * 100 <= -0.05 ? 'La campaña que más restó fue ' + worst.k + ' (' + (worst.des * 100).toFixed(1) + ' pts)' : '') + (best && best.des * 100 >= 0.05 ? (worst && worst.des * 100 <= -0.05 ? '; la que más sumó, ' : 'La que más sumó fue ') + best.k + ' (+' + (best.des * 100).toFixed(1) + ' pts).' : '.')],
      ['Riesgo', 'n3', (late && late.dem1 ? late.k + ' concentra ' + fInt.format(late.dem1) + ' de las ' + fInt.format(k1.dem) + ' llamadas demoradas. ' : '') + 'El abandono >5 s está en ' + pc(k1.ab5) + (k1.ab5 > 0.1 ? ' (rojo).' : k1.ab5 > 0.05 ? ' (amarillo).' : ' (verde).')],
      ['Decisión', 'n4', gap ? 'Para llegar a 90% hacía falta contestar a tiempo ~' + fInt.format(gap) + ' llamadas más. Reforzar la plantilla en las franjas pico de ' + (late ? late.k : 'la campaña con más demoradas') + ' (vista Operación).' : 'El NS está en meta: cuidar el abandono y el TMO para sostenerlo (vista Operación).']
    ]);
    renderDireccionLifeFX(body, m1, m0, k1, k0, sr);
  }
  function renderTrend() {
    var body = bodyOf('pTrend', 'llamadas'); if (!body) return;
    var m = months(), ms = m.ms; if (!ms.length) { msg(body, 'Sin llamadas.'); return; }
    body.appendChild(legend([['Recibidas', '#c9d8ee'], ['Nivel de servicio', C.s1], ['Meta 90%', C.s4], ['Verde ≥95%', C.s3]]));
    var z = dims(body, 170), L = 54, R = 46, T = 14, B = 24, W = z.w - L - R, H = z.h - T - B - 22;
    var svg = s('svg', { width: z.w, height: H + T + B, role: 'img', 'aria-label': 'Nivel de servicio y llamadas por mes' });
    var mx = niceMax(Math.max.apply(null, ms.map(function (k) { return m.by[k].rec; }))), bw = W / ms.length;
    var vals = ms.map(function (k) { return kpis(m.by[k]).ns; }), lo = Math.max(0, Math.floor((Math.min.apply(null, vals.filter(function (v) { return v != null; }).concat([0.9])) - 0.03) * 20) / 20), hi = 1;
    axisPct(svg, L, W, T, H, lo, hi, (hi - lo) / 4);
    var Y = function (v) { return T + H - (v - lo) / (hi - lo) * H; };
    ms.forEach(function (k, i) {
      var o = m.by[k], h = o.rec / mx * H * 0.9, x = L + i * bw + bw * 0.18, on = !state.mes || state.mes === k;
      var r = s('rect', { x: x, y: T + H - h, width: bw * 0.64, height: h, rx: 3, fill: '#c9d8ee', opacity: on ? 1 : 0.35, class: 'hit' });
      bindTip(r, mesLabel(k, true) + ' · Recibidas: ' + fInt.format(o.rec) + ' · Nivel de servicio: ' + pc(vals[i]) + ' · Abandono >5 s: ' + pc(kpis(o).ab5) + ' · Clic: filtrar el mes', C.s1);
      r.__mini = function () { return { type: 'line', values: vals.map(function (v) { return (v || 0) * 100; }), hi: i, labels: [mesLabel(ms[0]), mesLabel(ms[ms.length - 1])], fmt: function (v) { return v.toFixed(1) + '%'; }, title: 'Nivel de servicio, 12 meses' }; };
      r.addEventListener('click', function () { state.mes = state.mes === k ? '' : k; render(); }); svg.appendChild(r);
      svg.appendChild(s('text', { x: L + i * bw + bw / 2, y: T + H + 15, 'text-anchor': 'middle', class: 'ax', 'font-size': 10.5 }, mshort(k, i === 0)));
    });
    [[0.95, C.s3], [0.9, C.s4]].forEach(function (g) { if (g[0] >= lo) { svg.appendChild(s('line', { x1: L, x2: L + W, y1: Y(g[0]), y2: Y(g[0]), stroke: g[1], 'stroke-dasharray': '5 4', 'stroke-width': 1.5 })); svg.appendChild(s('text', { x: L + W + 4, y: Y(g[0]) + 4, 'font-size': 10.5, fill: g[1], 'font-weight': 700 }, Math.round(g[0] * 100) + '%')); } });
    var p = []; vals.forEach(function (v, i) { if (v != null) p.push([L + i * bw + bw / 2, Y(v)]); });
    svg.appendChild(s('path', { d: smooth(p), fill: 'none', stroke: C.s1, 'stroke-width': 2.6 }));
    vals.forEach(function (v, i) { if (v == null) return; var c = s('circle', { cx: L + i * bw + bw / 2, cy: Y(v), r: 4.5, fill: semNS(v), stroke: '#fff', 'stroke-width': 1.5, 'pointer-events': 'none' }); svg.appendChild(c); if (i === vals.length - 1 || ms[i] === state.mes) svg.appendChild(s('text', { x: L + i * bw + bw / 2, y: Y(v) - 9, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: '#16203a' }, pc(v))); });
    body.appendChild(svg);
  }
  function hbars(body, items, opt) {
    // items: [{k, v, lab, col, tip, on, click}]
    // Altura disponible: el cuerpo menos la leyenda (si la hay). La altura de
    // fila se ajusta para que TODAS las filas quepan en el cuerpo: sin el piso
    // de 16 px (con 12 carteras el svg medía 198 px en un cuerpo de 165 y las
    // filas de abajo quedaban recortadas por el overflow del cuerpo).
    var z = dims(body, 140), leg = body.querySelector('.legend'), legH = leg ? leg.offsetHeight + 4 : 0, hDisp = Math.max(60, z.h - legH), rh = Math.min(40, (hDisp - 6) / Math.max(items.length, 1)), L = opt.L || 118, Rr = opt.R || 120, W = z.w - L - Rr;
    var svg = s('svg', { width: z.w, height: rh * items.length + 6, role: 'img', 'aria-label': opt.aria });
    var mx = opt.max || Math.max.apply(null, items.map(function (i) { return i.v; }).concat([1e-9]));
    if (opt.ref != null) { var xr = L + opt.ref / mx * W; svg.appendChild(s('line', { x1: xr, x2: xr, y1: 0, y2: rh * items.length, stroke: C.s4, 'stroke-dasharray': '4 3', 'stroke-width': 1.5 })); }
    items.forEach(function (it, i) {
      var y = 3 + i * rh, w = Math.max(2, Math.max(0, it.v) / mx * W);
      svg.appendChild(s('text', { x: L - 6, y: y + rh / 2 + 4, 'text-anchor': 'end', 'font-size': 11.5, 'font-weight': it.on ? 700 : 500, fill: '#16203a' }, cut(it.k, opt.maxCh || 18)));
      var r = s('rect', { x: L, y: y + 3, width: w, height: rh - 7, rx: 4, fill: it.col, opacity: it.dim ? 0.3 : 1, class: 'hit' });
      bindTip(r, it.tip, it.col); if (it.click) r.addEventListener('click', it.click); if (it.mini) r.__mini = it.mini; svg.appendChild(r);
      svg.appendChild(s('text', { x: L + w + 6, y: y + rh / 2 + 4, 'font-size': 11, 'font-weight': 600, fill: '#16203a', 'pointer-events': 'none' }, it.lab));
    });
    body.appendChild(svg);
  }
  function renderCamp() {
    if (state.camp) return renderCampAses();
    setHead('pCamp');
    var body = bodyOf('pCamp', 'llamadas'); if (!body) return;
    var m1 = focusMes(), by = byKey(callR({ camp: 1 }).filter(function (r) { return r.Mes === m1; }), function (r) { return r.Campana; });
    var ks = Object.keys(by).sort(function (a, b) { return by[b].rec - by[a].rec; });
    if (!ks.length) { msg(body, 'Sin llamadas en el mes.'); return; }
    body.appendChild(legend([['≥95%', C.s3], ['90–95%', C.s4], ['<90%', C.s8], ['Meta 90%', C.s4]]));
    hbars(body, ks.map(function (k) {
      var q = kpis(by[k]);
      return { k: k, v: q.ns || 0, col: semNS(q.ns), on: state.camp === k, dim: state.camp && state.camp !== k, lab: pc(q.ns) + ' · ' + fInt.format(q.rec) + ' llamadas',
        tip: k + ' · Nivel de servicio: ' + pc(q.ns) + ' · Recibidas: ' + fInt.format(q.rec) + ' · Abandono >5 s: ' + pc(q.ab5) + ' · ASA: ' + hms(q.asa) + ' · TMO: ' + hms(q.tmo) + ' · Clic: filtrar cartera',
        click: function () { state.camp = state.camp === k ? '' : k; render(); },
        mini: function () { var m = byKey(callR({ camp: 1 }).filter(function (r) { return r.Campana === k; }), function (r) { return r.Mes; }), ms = Object.keys(m).sort().slice(-12); return { type: 'line', values: ms.map(function (x) { return (kpis(m[x]).ns || 0) * 100; }), hi: ms.indexOf(m1), labels: [mesLabel(ms[0]), mesLabel(ms[ms.length - 1])], fmt: function (v) { return v.toFixed(1) + '%'; }, title: 'NS de ' + k + ', 12 meses' }; } };
    }), { aria: 'Nivel de servicio por cartera', max: 1, ref: 0.9, L: 140, R: 150 });
  }
  function renderCampAses() {
    setHead('pCamp', campTit(), 'Nivel de servicio de cada asesor · mes elegido · punteada = meta 90% · clic: ficha del asesor');
    var body = bodyOf('pCamp', 'asesores'); if (!body) return;
    var m1 = focusMes(), rows = asesCamp(m1); if (!rows.length) { sinAses(body, m1); return; }
    var lg = legend([['≥95%', C.s3], ['90–95%', C.s4], ['<90%', C.s8], ['Meta 90%', C.s4]]); body.appendChild(lg);
    var show = rows.slice(0, filasCaben(body)); notaTop(lg, show.length, rows.length);
    hbars(body, show.map(function (a) {
      return { k: a.id, v: a.ns || 0, col: semNS(a.ns), on: state.ases === a.id, lab: pc(a.ns) + ' · ' + fInt.format(a.at) + ' atendidas',
        tip: a.id + ' · Nivel de servicio: ' + pc(a.ns) + ' · Atendidas: ' + fInt.format(a.at) + ' · Demoradas >20 s: ' + fInt.format(a.dem) + ' · TMO: ' + hms(a.tmo) + ' · Cartera: ' + state.camp + ' · Clic: ver ficha del asesor',
        click: function () { verAsesor(a.id); } };
    }), { aria: 'Nivel de servicio por asesor de ' + state.camp, max: 1, ref: 0.9, L: 176, R: 150, maxCh: 21 });
  }
  function donut(body, items, center, sub, aria, opts) {
    opts = opts || {};
    // El radio crecía solo hasta 120 px: en paneles altos la dona quedaba chica
    // con mucho vacío alrededor. Ahora crece hasta 160 px y se limita para que
    // nada se recorte: en modo lado, la leyenda (2R+36 + ~200 px) debe caber
    // en el ancho; en modo abajo, el svg completo (2R+12+n·18) debe caber en
    // la altura del cuerpo.
    var z = dims(body, 150), side = z.w > z.h * 1.5, R = Math.min(side ? z.h / 2 - 8 : z.w / 2 - 10, 170);
    if (side) R = Math.min(R, (z.w - 240) / 2); else R = Math.min(R, (z.h - 12 - items.length * 18) / 2);
    if (!isFinite(R) || R < 24) R = 24;
    var cx = side ? R + 14 : z.w / 2, cy = R + 6, r0 = R * 0.62;
    var svg = s('svg', { width: z.w, height: side ? z.h : R * 2 + 12 + items.length * 18, role: 'img', 'aria-label': aria });
    var tot = items.reduce(function (a, b) { return a + b.v; }, 0) || 1, a0 = -Math.PI / 2;
    items.forEach(function (it, i) {
      var a1 = a0 + it.v / tot * Math.PI * 2; if (it.v > 0) { var p = s('path', { d: arc(cx, cy, r0, R, a0, Math.max(a0 + 0.002, a1 - 0.004)), fill: it.col, opacity: it.dim ? 0.3 : 1, class: 'hit' }); if (i === 0 && opts.valor != null) p.setAttribute('data-valor', opts.valor); bindTip(p, it.tip, it.col); if (it.click) p.addEventListener('click', it.click); svg.appendChild(p); } a0 = a1;
      var lx = side ? cx + R + 22 : 10, ly = side ? cy - items.length * 11 + i * 22 + 6 : R * 2 + 26 + i * 18;
      svg.appendChild(s('rect', { x: lx, y: ly - 9, width: 11, height: 11, rx: 2, fill: it.col }));
      svg.appendChild(s('text', { x: lx + 17, y: ly, 'font-size': 11.5, fill: '#16203a' }, it.k + ' · ' + fPct.format(it.v / tot) + ' · ' + (it.lbl != null ? it.lbl : fInt.format(it.v))));
    });
    // Ítem 21 (Aguja del medidor): la aguja apunta al NS sobre el semicírculo
    // superior (0% a la izquierda, 100% a la derecha). Se dibuja apuntando a
    // la izquierda (ángulo π, posición de reposo del efecto) y LifeFX la barre
    // hasta data-valor con sobreimpulso. Sin aguja el efecto no hace nada: por
    // eso la dona de espera la lleva puesta y no solo el data-fx.
    if (opts.aguja && opts.valor != null) {
      var L = r0 * 0.92;
      var ag = s('polygon', { points: (cx - L) + ',' + cy + ' ' + cx + ',' + (cy - 5) + ' ' + cx + ',' + (cy + 5), fill: '#16203a', 'pointer-events': 'none', 'data-fx-aguja': '1' });
      svg.appendChild(ag);
    }
    // Con aguja, la etiqueta baja a la mitad inferior del hueco (la aguja solo
    // recorre el semicírculo superior) para que no se encimen.
    if (opts.aguja && opts.valor != null) {
      svg.appendChild(s('circle', { cx: cx, cy: cy, r: 5, fill: '#16203a', 'pointer-events': 'none' }));
      // valor en la mitad inferior del hueco; el subtítulo («NS de …») no cabe en la cuerda del
      // hueco en paneles chicos: va como rótulo de la leyenda.
      var fz = Math.max(12, Math.min(r0 * 0.4, 30));
      svg.appendChild(s('text', { x: cx, y: cy + 6 + fz, 'text-anchor': 'middle', 'font-size': fz, 'font-weight': 800, fill: '#16203a' }, center));
      var lx0 = side ? cx + R + 22 : 10, ly0 = side ? cy - items.length * 11 - 14 : R * 2 + 12;
      if (side) svg.appendChild(s('text', { x: lx0, y: ly0, 'font-size': 10.5, 'font-weight': 700, class: 'ax' }, 'Aguja = ' + sub + ' (' + center + ')'));
      else { var st = s('text', { x: cx, y: cy + 6 + fz + 12, 'text-anchor': 'middle', 'font-size': 9.5, class: 'ax' }, sub); svg.appendChild(st); }
    } else {
    svg.appendChild(s('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', 'font-size': Math.max(15, R * 0.26), 'font-weight': 800, fill: '#16203a' }, center));
    svg.appendChild(s('text', { x: cx, y: cy + 4 + Math.max(14, R * 0.2), 'text-anchor': 'middle', 'font-size': 10.5, class: 'ax' }, sub));
    }
    body.appendChild(svg);
  }
  function renderEspera() {
    var body = bodyOf('pEspera', 'llamadas'); if (!body) return;
    var m1 = focusMes(), by = {}; BANDAS.forEach(function (b) { by[b] = 0; });
    callR({ banda: 1 }).forEach(function (r) { if (r.Mes === m1 && r.Estado !== 'Excluida') by[r.Banda] = (by[r.Banda] || 0) + num(r.Llamadas); });
    var k1 = snap(m1, { banda: 1 });
    donut(body, BANDAS.map(function (b) { return { k: b, v: by[b] || 0, col: BAND_COL[b], dim: state.sel.banda && state.sel.banda !== b, tip: 'Espera ' + b + ' · Llamadas: ' + fInt.format(by[b] || 0) + ' · Participación: ' + fPct.format((by[b] || 0) / Math.max(1, k1.rec)) + ' · Clic: filtrar esa espera', click: function () { toggle('banda', b); } }; }), pc(k1.ns), 'NS de ' + mesLabel(m1), 'Llamadas por tiempo de espera', { aguja: k1.ns != null, valor: k1.ns });
  }
  function renderEnc() {
    if (state.camp) return renderEncAses();
    setHead('pEnc');
    var body = bodyOf('pEnc', 'llamadas'); if (!body) return;
    var m1 = focusMes(), by = byKey(callR({ camp: 1 }).filter(function (r) { return r.Mes === m1; }), function (r) { return r.Campana; });
    var ks = Object.keys(by).filter(function (k) { return by[k].nn >= 10; }).sort(function (a, b) { return kpis(by[b]).nps - kpis(by[a]).nps; });
    if (!ks.length) { msg(body, 'Sin encuestas suficientes en el mes (mínimo 10 por campaña).'); return; }
    body.appendChild(legend([['NPS ≥ 50', C.s3], ['0–50', C.s4], ['< 0', C.s8]]));
    hbars(body, ks.map(function (k) {
      var q = kpis(by[k]), col = q.nps >= 0.5 ? C.s3 : (q.nps >= 0 ? C.s4 : C.s8);
      return { k: k, v: Math.max(0, (q.nps + 1) / 2), col: col, on: state.camp === k, dim: state.camp && state.camp !== k, lab: 'NPS ' + npsT(q.nps) + ' · FCR ' + pc(q.fcr),
        tip: k + ' · NPS: ' + npsT(q.nps) + ' · Encuestas: ' + fInt.format(q.nn) + ' · FCR: ' + pc(q.fcr) + ' · Escala: ATC 0–10 (promotor 8–10, detractor 0–5; Bimbo 9–10 / 0–6); BRADES 1–5 (promotor 4–5, detractor 0–2) · Clic: filtrar cartera', click: function () { state.camp = state.camp === k ? '' : k; render(); } };
    }), { aria: 'NPS por cartera', max: 1, L: 140, R: 130 });
  }
  function renderEncAses() {
    setHead('pEnc', campTit(), 'NPS y FCR de cada asesor (5+ encuestas) · clic: ficha del asesor');
    var body = bodyOf('pEnc', 'asesores'); if (!body) return;
    var m1 = focusMes(), all = asesCamp(m1).filter(function (a) { return a.nps != null; });
    if (!all.length) { msg(body, 'Sin asesores con 5+ encuestas de ' + state.camp + ' en ' + mesLabel(m1) + '.'); return; }
    var lg = legend([['NPS ≥ 50', C.s3], ['0–50', C.s4], ['< 0', C.s8]]); body.appendChild(lg);
    var show = all.slice().sort(function (a, b) { return b.nn - a.nn; }).slice(0, filasCaben(body)).sort(function (a, b) { return b.nps - a.nps; });
    notaTop(lg, show.length, all.length, 'encuestas');
    hbars(body, show.map(function (a) {
      var col = a.nps >= 0.5 ? C.s3 : (a.nps >= 0 ? C.s4 : C.s8);
      return { k: a.id, v: Math.max(0, (a.nps + 1) / 2), col: col, on: state.ases === a.id, lab: 'NPS ' + npsT(a.nps) + ' · FCR ' + pc(a.fcr),
        tip: a.id + ' · NPS: ' + npsT(a.nps) + ' · Encuestas: ' + fInt.format(a.nn) + ' · FCR: ' + pc(a.fcr) + ' · Atendidas: ' + fInt.format(a.at) + ' · Cartera: ' + state.camp + ' · Clic: ver ficha del asesor',
        click: function () { verAsesor(a.id); } };
    }), { aria: 'NPS por asesor de ' + state.camp, max: 1, L: 150, R: 130, maxCh: 18 });
  }
  function renderMapaAses() {
    setHead('pMapa', campTit(), 'Tamaño = atendidas · color = semáforo de NS · clic: ficha del asesor');
    var body = bodyOf('pMapa', 'asesores'); if (!body) return;
    var m1 = focusMes(), rows = asesCamp(m1); if (!rows.length) { sinAses(body, m1); return; }
    var z = dims(body, 150), svg = s('svg', { width: z.w, height: z.h, role: 'img', 'aria-label': 'Asesores de ' + state.camp + ' por atendidas y nivel de servicio' });
    squarify(rows.map(function (a) { return { k: a.id, v: a.at, a: a }; }), 0, 0, z.w, z.h).forEach(function (c) {
      var a = c.d.a, col = semNS(a.ns), r = s('rect', { x: c.x + 1, y: c.y + 1, width: Math.max(0, c.w - 2), height: Math.max(0, c.h - 2), rx: 4, fill: col, 'fill-opacity': state.ases && state.ases !== a.id ? 0.6 : 0.85, class: 'hit' });
      bindTip(r, a.id + ' · Atendidas: ' + fInt.format(a.at) + ' · Nivel de servicio: ' + pc(a.ns) + ' · TMO: ' + hms(a.tmo) + ' · NPS: ' + (a.nps == null ? 's/d' : npsT(a.nps)) + ' · Clic: ver ficha del asesor', col);
      r.addEventListener('click', function () { verAsesor(a.id); }); svg.appendChild(r);
      if (c.w > 44 && c.h > 28) { var tc = a.ns != null && a.ns >= 0.9 && a.ns < 0.95 ? '#16203a' : '#fff'; svg.appendChild(s('text', { x: c.x + 6, y: c.y + 15, 'font-size': 10.5, 'font-weight': 700, fill: tc, 'pointer-events': 'none' }, cut(c.w > 110 ? corto(a.id) : String(a.id).split(/\s+/)[0], Math.floor((c.w - 8) / 7.6)))); svg.appendChild(s('text', { x: c.x + 6, y: c.y + 27, 'font-size': 10, fill: tc, 'pointer-events': 'none' }, c.w > 90 ? pc(a.ns) + ' · ' + fInt.format(a.at) : fPct0.format(a.ns || 0))); }
    });
    body.appendChild(svg);
  }
  function renderMapa() {
    if (state.camp) return renderMapaAses();
    setHead('pMapa');
    var body = bodyOf('pMapa', 'llamadas'); if (!body) return;
    var m1 = focusMes(), by = byKey(callR({ serv: 1 }).filter(function (r) { return r.Mes === m1; }), function (r) { return r.Servicio; });
    var items = Object.keys(by).map(function (k) { return { k: k, v: by[k].rec, q: kpis(by[k]) }; }).filter(function (i) { return i.v > 0; });
    if (!items.length) { msg(body, 'Sin llamadas en el mes.'); return; }
    var z = dims(body, 150), svg = s('svg', { width: z.w, height: z.h, role: 'img', 'aria-label': 'Mapa de servicios por volumen y nivel de servicio' });
    squarify(items, 0, 0, z.w, z.h).forEach(function (c) {
      var it = c.d, col = semNS(it.q.ns), r = s('rect', { x: c.x + 1, y: c.y + 1, width: Math.max(0, c.w - 2), height: Math.max(0, c.h - 2), rx: 4, fill: col, 'fill-opacity': state.sel.serv && state.sel.serv !== it.k ? 0.25 : 0.85, class: 'hit' });
      bindTip(r, it.k + ' · Recibidas: ' + fInt.format(it.v) + ' · Nivel de servicio: ' + pc(it.q.ns) + ' · Abandono >5 s: ' + pc(it.q.ab5) + ' · TMO: ' + hms(it.q.tmo) + ' · Clic: filtrar skill', col);
      r.addEventListener('click', function () { toggle('serv', it.k); }); svg.appendChild(r);
      if (c.w > 80 && c.h > 30) { svg.appendChild(s('text', { x: c.x + 7, y: c.y + 16, 'font-size': 11, 'font-weight': 700, fill: '#fff', 'pointer-events': 'none' }, it.k.replace(/^GABSSA_/, '').slice(0, Math.floor(c.w / 7)))); svg.appendChild(s('text', { x: c.x + 7, y: c.y + 30, 'font-size': 10.5, fill: '#fff', 'pointer-events': 'none' }, pc(it.q.ns) + ' · ' + fInt.format(it.v))); }
    });
    body.appendChild(svg);
  }

  // ================= OPERACIÓN =================
  function servRows(m1) { var by = byKey(callR({ serv: 1 }).filter(function (r) { return r.Mes === m1; }), function (r) { return r.Servicio; }), camp = {}; callR({ serv: 1 }).forEach(function (r) { camp[r.Servicio] = r.Campana; }); return Object.keys(by).map(function (k) { var q = kpis(by[k]); q.k = k; q.camp = camp[k]; return q; }).filter(function (q) { return q.rec > 0; }); }
  function renderXOp() {
    var body = bodyOf('pXOp', 'llamadas'); if (!body) return;
    var m1 = focusMes(), rows = servRows(m1), k1 = snap(m1); if (!rows.length) { msg(body, 'Sin llamadas.'); return; }
    var byDem = rows.slice().sort(function (a, b) { return b.dem - a.dem; }), byAb = rows.slice().sort(function (a, b) { return (b.ab5 || 0) * b.rec - (a.ab5 || 0) * a.rec; });
    var as = state.status.asesores === 'ok' ? asesAgg(m1) : [], tmoP75 = quant(as.map(function (a) { return a.tmo; }), 0.75), slow = as.filter(function (a) { return a.at >= 30 && a.tmo > tmoP75; });
    var red = rows.filter(function (q) { return q.ns < 0.9 && q.rec >= 50; });
    execBlock(body, [
      { l: 'Skills en rojo (NS <90%)', v: fInt.format(red.length), st: red.length ? 'bad' : 'ok', sub: 'con 50+ llamadas en ' + mesLabel(m1) },
      { l: 'Llamadas demoradas >20 s', v: fInt.format(k1.dem), st: stOf(semNS(k1.ns)), sub: pc(k1.at ? k1.dem / k1.at : null) + ' de las atendidas' },
      { l: 'ASA (espera promedio)', v: hms(k1.asa), st: stOf(semASA(k1.asa)), sub: 'Verde ≤20 s · rojo >30 s' },
      { l: 'Asesores con TMO alto', v: fInt.format(slow.length), st: slow.length ? 'warn' : 'ok', sub: 'arriba del percentil 75 (' + hms(tmoP75) + ')' }
    ], [
      ['Prioridad 1', 'n3', byDem[0] && byDem[0].dem ? byDem[0].k + ': ' + fInt.format(byDem[0].dem) + ' llamadas demoradas (NS ' + pc(byDem[0].ns) + '). Revisar plantilla y horarios de ese skill.' : 'Sin demoradas en el mes.'],
      ['Prioridad 2', 'n2', byAb[0] && byAb[0].ab5 ? byAb[0].k + ': abandono >5 s de ' + pc(byAb[0].ab5) + ' (' + fInt.format(Math.round(byAb[0].ab5 * byAb[0].rec)) + ' llamadas). Mensaje en cola o devolución de llamada.' : 'Sin abandono relevante.'],
      ['Prioridad 3', 'n4', slow.length ? slow.slice(0, 3).map(function (a) { return a.id + ' (' + hms(a.tmo) + ')'; }).join(', ') + ' tienen el TMO más alto con volumen. Escuchar llamadas y revisar poscierre (ACW).' : 'TMO del equipo sin valores atípicos.'],
      ['Contexto', 'n1', 'TMO del mes ' + hms(k1.tmo) + ' = pendiente ' + hms(k1.pend) + ' + conversación ' + hms(k1.talk) + ' + espera ' + hms(k1.hold) + ' + poscierre ' + hms(k1.acw) + '.']
    ]);
    // Ítem 24 (Alarma de número, P1): si el peor abandono >5 s supera el rojo
    // del glosario (>10%), esa cifra late en rojo. En vivo (nov 2026) los
    // peores son COPPEL VIDA 12,1% y BIMBO 12,5% — no CREDIAUTO/ASISTENCIAS
    // (snapshot viejo de la propuesta: 16,7% / 14,7%); la alarma es por dato,
    // no por nombre, así que sigue al peor real de cada mes.
    if (byAb[0] && byAb[0].ab5 > 0.10) {
      var p2 = body.querySelector('.np.n2 p');
      var sp = envolverNumero(p2, pc(byAb[0].ab5));
      if (sp) alarmaNumero(sp);
    }
  }
  function renderMatrixAses() {
    setHead('pMatrix', campTit(), 'Atendidas contra NS de cada asesor · tamaño = demoradas >20 s · clic: ficha del asesor');
    var body = bodyOf('pMatrix', 'asesores'); if (!body) return;
    var m1 = focusMes(), rows = asesCamp(m1).filter(function (a) { return a.ns != null; }); if (!rows.length) { sinAses(body, m1); return; }
    var z = dims(body, 180), L = 46, R = 24, T = 18, B = 30, W = z.w - L - R, H = z.h - T - B;
    var svg = s('svg', { width: z.w, height: z.h, role: 'img', 'aria-label': 'Asesores de ' + state.camp + ': atendidas contra nivel de servicio' });
    var mxv = Math.log10(Math.max.apply(null, rows.map(function (a) { return a.at; })) + 1) || 1, lo = Math.max(0, Math.floor(Math.min.apply(null, rows.map(function (a) { return a.ns; }).concat([0.85])) * 10) / 10);
    var X = function (v) { return L + Math.log10(v + 1) / mxv * W; }, Y = function (v) { return T + H - (v - lo) / (1 - lo) * H; };
    svg.appendChild(s('rect', { x: L, y: Y(0.9), width: W, height: T + H - Y(0.9), fill: '#fdecec', class: 'noan' }));
    axisPct(svg, L, W, T, H, lo, 1, (1 - lo) / 4);
    svg.appendChild(s('line', { x1: L, x2: L + W, y1: Y(0.9), y2: Y(0.9), stroke: C.s4, 'stroke-dasharray': '5 4', 'stroke-width': 1.5 }));
    svg.appendChild(s('text', { x: L + 6, y: T + H - 6, 'font-size': 10.5, fill: C.s8, 'font-weight': 700 }, 'Debajo de meta'));
    svg.appendChild(s('text', { x: L + W / 2, y: z.h - 4, 'text-anchor': 'middle', class: 'ax', 'font-size': 10.5 }, 'Llamadas atendidas por el asesor (escala log) →'));
    var mxd = Math.max.apply(null, rows.map(function (a) { return a.dem; }).concat([1]));
    rows.slice().sort(function (a, b) { return b.dem - a.dem; }).forEach(function (a) {
      var c = s('circle', { cx: X(a.at), cy: Y(Math.max(lo, a.ns)), r: 4 + Math.sqrt(a.dem / mxd) * 12, fill: semNS(a.ns), 'fill-opacity': state.ases && state.ases !== a.id ? 0.35 : 0.7, stroke: '#fff', class: 'hit' });
      bindTip(c, a.id + ' · Atendidas: ' + fInt.format(a.at) + ' · Nivel de servicio: ' + pc(a.ns) + ' · Demoradas >20 s: ' + fInt.format(a.dem) + ' · TMO: ' + hms(a.tmo) + ' · Clic: ver ficha del asesor', semNS(a.ns));
      c.addEventListener('click', function () { verAsesor(a.id); }); svg.appendChild(c);
    });
    rows.slice().sort(function (a, b) { return b.dem - a.dem; }).slice(0, 2).forEach(function (a, j) { if (!a.dem) return; svg.appendChild(s('text', { x: Math.min(X(a.at) + 10, L + W - 140), y: Y(Math.max(lo, a.ns)) + (j ? 16 : -10), 'font-size': 10.5, 'font-weight': 700, fill: '#16203a', 'pointer-events': 'none' }, cut(corto(a.id), 22))); });
    body.appendChild(svg);
  }
  function renderMatrix() {
    if (state.camp) return renderMatrixAses();
    setHead('pMatrix');
    var body = bodyOf('pMatrix', 'llamadas'); if (!body) return;
    var rows = servRows(focusMes()).filter(function (q) { return q.ns != null; }); if (!rows.length) { msg(body, 'Sin llamadas.'); return; }
    var z = dims(body, 180), L = 46, R = 14, T = 12, B = 30, W = z.w - L - R, H = z.h - T - B;
    var svg = s('svg', { width: z.w, height: z.h, role: 'img', 'aria-label': 'Matriz de servicios: volumen contra nivel de servicio' });
    var mxv = Math.log10(Math.max.apply(null, rows.map(function (q) { return q.rec; })) + 1), lo = Math.max(0, Math.floor(Math.min.apply(null, rows.map(function (q) { return q.ns; }).concat([0.85])) * 10) / 10);
    var X = function (v) { return L + Math.log10(v + 1) / mxv * W; }, Y = function (v) { return T + H - (v - lo) / (1 - lo) * H; };
    svg.appendChild(s('rect', { x: L, y: Y(0.9), width: W, height: T + H - Y(0.9), fill: '#fdecec', class: 'noan' }));
    axisPct(svg, L, W, T, H, lo, 1, (1 - lo) / 4);
    svg.appendChild(s('line', { x1: L, x2: L + W, y1: Y(0.9), y2: Y(0.9), stroke: C.s4, 'stroke-dasharray': '5 4', 'stroke-width': 1.5 }));
    svg.appendChild(s('text', { x: L + 6, y: T + H - 6, 'font-size': 10.5, fill: C.s8, 'font-weight': 700 }, 'Debajo de meta: atender'));
    svg.appendChild(s('text', { x: L + W / 2, y: z.h - 4, 'text-anchor': 'middle', class: 'ax', 'font-size': 10.5 }, 'Llamadas recibidas (escala log) →'));
    var mxa = Math.max.apply(null, rows.map(function (q) { return q.ab; }).concat([1]));
    rows.sort(function (a, b) { return b.ab - a.ab; }).forEach(function (q) {
      var c = s('circle', { cx: X(q.rec), cy: Y(Math.max(lo, q.ns)), r: 4 + Math.sqrt(q.ab / mxa) * 14, fill: semNS(q.ns), 'fill-opacity': state.sel.serv && state.sel.serv !== q.k ? 0.2 : 0.7, stroke: '#fff', class: 'hit' });
      bindTip(c, q.k + ' · Campaña: ' + q.camp + ' · Recibidas: ' + fInt.format(q.rec) + ' · Nivel de servicio: ' + pc(q.ns) + ' · Abandonadas: ' + fInt.format(q.ab) + ' · Clic: filtrar skill', semNS(q.ns));
      c.addEventListener('click', function () { toggle('serv', q.k); }); svg.appendChild(c);
    });
    rows.filter(function (q) { return q.ns < 0.9; }).sort(function (a, b) { return b.rec - a.rec; }).slice(0, 2).forEach(function (q, j) { svg.appendChild(s('text', { x: Math.min(X(q.rec) + 10, L + W - 130), y: Y(Math.max(lo, q.ns)) + (j ? 16 : -10), 'font-size': 10.5, 'font-weight': 700, fill: '#16203a', 'pointer-events': 'none' }, q.k.replace(/^GABSSA_/, '').slice(0, 22))); });
    body.appendChild(svg);
  }
  function renderServAses() {
    setHead('pServ', campTit(), 'Indicadores de cada asesor · clic en un encabezado ordena · clic en una fila: ficha del asesor');
    var body = bodyOf('pServ', 'asesores'); if (!body) return;
    var m1 = focusMes(), rows = asesCamp(m1); if (!rows.length) { sinAses(body, m1); return; }
    var cols = [['id', 'Asesor'], ['at', 'Atendidas'], ['ns', 'NS'], ['tmo', 'TMO'], ['acwP', 'Poscierre'], ['trP', 'Transf.'], ['fcr', 'FCR'], ['nps', 'NPS']], sk = state.sortA || (state.sortA = { k: 'at', d: -1 });
    rows.sort(function (a, b) { var x = a[sk.k], y = b[sk.k]; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * sk.d; });
    var t = el('table', 'tb'), th = el('thead'), hr = el('tr');
    cols.forEach(function (c) { var h = el('th', null, c[1] + (sk.k === c[0] ? (sk.d < 0 ? ' ▼' : ' ▲') : '')); h.setAttribute('tabindex', '0'); h.setAttribute('role', 'button'); h.addEventListener('click', function () { state.sortA = { k: c[0], d: sk.k === c[0] ? -sk.d : -1 }; renderServAses(); }); h.addEventListener('keydown', function (e) { if (e.key === 'Enter') h.click(); }); hr.appendChild(h); });
    th.appendChild(hr); t.appendChild(th); var tb = el('tbody');
    rows.forEach(function (a) {
      var tr0 = el('tr', state.ases === a.id ? 'on' : ''); tr0.setAttribute('tabindex', '0');
      var c0 = el('td'); var dot = el('span', 'dot'); dot.style.background = semNS(a.ns); c0.appendChild(dot); c0.appendChild(document.createTextNode(a.id)); c0.title = a.id + ' · ' + state.camp; tr0.appendChild(c0);
      [fInt.format(a.at), pc(a.ns), hms(a.tmo), hms(a.acwP), pc(a.trP), pc(a.fcr), a.nps == null ? 's/d' : npsT(a.nps)].forEach(function (v, i) { var td = el('td', 'n', v); if (i === 1) td.style.color = semNS(a.ns); tr0.appendChild(td); });
      tr0.addEventListener('click', function () { verAsesor(a.id); }); tr0.addEventListener('keydown', function (e) { if (e.key === 'Enter') verAsesor(a.id); });
      tb.appendChild(tr0);
    });
    t.appendChild(tb); body.appendChild(t);
  }
  function renderServ() {
    if (state.camp) return renderServAses();
    setHead('pServ');
    var body = bodyOf('pServ', 'llamadas'); if (!body) return;
    var rows = servRows(focusMes()); if (!rows.length) { msg(body, 'Sin llamadas.'); return; }
    var cols = [['k', 'Skill'], ['rec', 'Recibidas'], ['ns', 'NS'], ['ab5', 'Aband. >5 s'], ['asa', 'ASA'], ['tmo', 'TMO'], ['nps', 'NPS']], sk = state.sort;
    rows.sort(function (a, b) { var x = a[sk.k], y = b[sk.k]; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * sk.d; });
    var t = el('table', 'tb'), th = el('thead'), hr = el('tr');
    cols.forEach(function (c) { var h = el('th', null, c[1] + (sk.k === c[0] ? (sk.d < 0 ? ' ▼' : ' ▲') : '')); h.setAttribute('tabindex', '0'); h.setAttribute('role', 'button'); h.addEventListener('click', function () { state.sort = { k: c[0], d: sk.k === c[0] ? -sk.d : -1 }; renderServ(); }); h.addEventListener('keydown', function (e) { if (e.key === 'Enter') h.click(); }); hr.appendChild(h); });
    th.appendChild(hr); t.appendChild(th); var tb = el('tbody');
    rows.forEach(function (q) {
      var tr0 = el('tr' , state.sel.serv === q.k ? 'on' : ''); tr0.setAttribute('tabindex', '0');
      var c0 = el('td'); var dot = el('span', 'dot'); dot.style.background = semNS(q.ns); c0.appendChild(dot); c0.appendChild(document.createTextNode(q.k.replace(/^GABSSA_/, ''))); c0.title = q.k + ' (' + q.camp + ')'; tr0.appendChild(c0);
      [fInt.format(q.rec), pc(q.ns), pc(q.ab5), hms(q.asa), hms(q.tmo), q.nn >= 10 ? npsT(q.nps) : 's/d'].forEach(function (v, i) { var td = el('td', 'n', v); if (i === 1) td.style.color = semNS(q.ns); if (i === 2) { td.style.color = semAB(q.ab5); if (q.ab5 > 0.10) { td.setAttribute('data-rojo', '1'); td.setAttribute('data-fx-num', 'alarma-numero'); alarmaNumero(td); } } tr0.appendChild(td); });
      tr0.addEventListener('click', function () { toggle('serv', q.k); }); tr0.addEventListener('keydown', function (e) { if (e.key === 'Enter') toggle('serv', q.k); });
      tb.appendChild(tr0);
    });
    t.appendChild(tb); body.appendChild(t);
  }
  function renderBandas() {
    var body = bodyOf('pBandas', 'llamadas'); if (!body) return;
    var m1 = focusMes(), at = {}, ab = {}; BANDAS.forEach(function (b) { at[b] = 0; ab[b] = 0; });
    callR({ banda: 1, estado: 1 }).forEach(function (r) { if (r.Mes !== m1 || r.Estado === 'Excluida') return; if (r.Estado === 'Atendida') at[r.Banda] += num(r.Llamadas); else ab[r.Banda] += num(r.Llamadas); });
    body.appendChild(legend([['Atendidas', C.s1], ['Abandonadas', C.s8]]));
    var z = dims(body, 150), L = 50, T = 18, B = 34, W = z.w - L - 8, H = z.h - T - B - 22;
    var svg = s('svg', { width: z.w, height: H + T + B, role: 'img', 'aria-label': 'Atendidas y abandonadas por tiempo de espera' });
    var mx = niceMax(Math.max.apply(null, BANDAS.map(function (b) { return Math.max(at[b], ab[b]); }).concat([1]))); axisNum(svg, L, W, T, H, mx);
    var gw = W / BANDAS.length;
    BANDAS.forEach(function (b, i) {
      [['Atendida', at[b], C.s1], ['Abandonada', ab[b], C.s8]].forEach(function (p, j) {
        var h = p[1] / mx * H, x = L + i * gw + gw * 0.14 + j * gw * 0.36, dim = (state.sel.banda && state.sel.banda !== b) || (state.sel.estado && state.sel.estado !== p[0]);
        var r = s('rect', { x: x, y: T + H - h, width: gw * 0.34, height: h, rx: 3, fill: p[2], opacity: dim ? 0.3 : 1, class: 'hit' });
        bindTip(r, p[0] + 's con espera ' + b + ' · Llamadas: ' + fInt.format(p[1]) + ' · Clic: filtrar espera y estado', p[2]);
        r.addEventListener('click', function () { var same = state.sel.banda === b && state.sel.estado === p[0]; state.sel.banda = same ? '' : b; state.sel.estado = same ? '' : p[0]; render(); }); svg.appendChild(r);
        if (p[1]) svg.appendChild(s('text', { x: x + gw * 0.17, y: T + H - h - 4, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: '#16203a' }, fInt.format(p[1])));
      });
      svg.appendChild(s('text', { x: L + i * gw + gw / 2, y: T + H + 15, 'text-anchor': 'middle', class: 'ax', 'font-size': 11 }, b));
    });
    svg.appendChild(s('line', { x1: L + gw * 2, x2: L + gw * 2, y1: T, y2: T + H + 20, stroke: C.s4, 'stroke-dasharray': '4 3' }));
    svg.appendChild(s('text', { x: L + gw * 2 + 4, y: T + 8, 'font-size': 10.5, fill: '#8a5a00', 'font-weight': 700 }, 'demoradas →'));
    body.appendChild(svg);
  }
  function renderTmoAses() {
    setHead('pTmo', campTit(), 'TMO de cada asesor: pendiente + conversación + espera + poscierre');
    var body = bodyOf('pTmo', 'asesores'); if (!body) return;
    var m1 = focusMes(), rows = asesCamp(m1).filter(function (a) { return a.tmo != null; }); if (!rows.length) { sinAses(body, m1); return; }
    var parts = [['pend', 'Pendiente', C.mute], ['talk', 'Conversación', C.s1], ['hold', 'Espera', C.s4], ['acw', 'Poscierre', C.s7]];
    var lg = legend(parts.map(function (p) { return [p[1], p[2]]; })); body.appendChild(lg);
    var show = rows.slice(0, filasCaben(body, 16)).sort(function (a, b) { return b.tmo - a.tmo; }); notaTop(lg, show.length, rows.length);
    var z = dims(body, 140), hDisp = z.h - lg.offsetHeight - 4, L = 176, Rr = 70, W = z.w - L - Rr, rh = Math.min(28, (hDisp - 6) / show.length);
    var svg = s('svg', { width: z.w, height: rh * show.length + 6, role: 'img', 'aria-label': 'Composición del TMO por asesor de ' + state.camp });
    var mx = Math.max.apply(null, show.map(function (a) { return a.tmo; }));
    show.forEach(function (a, i) {
      var x = L, y = 3 + i * rh;
      svg.appendChild(s('text', { x: L - 6, y: y + rh / 2 + 4, 'text-anchor': 'end', 'font-size': 11.5, fill: '#16203a', 'font-weight': state.ases === a.id ? 700 : 500 }, cut(a.id, 21)));
      parts.forEach(function (p) { var v = a[p[0]] / a.at, w = v / mx * W; if (w <= 0) return; var r = s('rect', { x: x, y: y + 3, width: w, height: Math.max(2, rh - 7), fill: p[2], class: 'hit' }); bindTip(r, a.id + ' · ' + p[1] + ': ' + hms(v) + ' · TMO total: ' + hms(a.tmo) + ' · Atendidas: ' + fInt.format(a.at) + ' · Clic: ver ficha del asesor', p[2]); r.addEventListener('click', function () { verAsesor(a.id); }); svg.appendChild(r); x += w; });
      svg.appendChild(s('text', { x: x + 6, y: y + rh / 2 + 4, 'font-size': 11, 'font-weight': 700, fill: '#16203a' }, hms(a.tmo)));
    });
    body.appendChild(svg);
  }
  function renderTmo() {
    if (state.camp) return renderTmoAses();
    setHead('pTmo');
    var body = bodyOf('pTmo', 'llamadas'); if (!body) return;
    var m1 = focusMes(), by = byKey(callR({ camp: 1 }).filter(function (r) { return r.Mes === m1 && r.Estado === 'Atendida'; }), function (r) { return r.Campana; });
    var ks = Object.keys(by).filter(function (k) { return by[k].at > 0; }).sort(function (a, b) { return kpis(by[b]).tmo - kpis(by[a]).tmo; });
    if (!ks.length) { msg(body, 'Sin llamadas atendidas.'); return; }
    var parts = [['pend', 'Pendiente', C.mute], ['talk', 'Conversación', C.s1], ['hold', 'Espera', C.s4], ['acw', 'Poscierre', C.s7]];
    body.appendChild(legend(parts.map(function (p) { return [p[1], p[2]]; })));
    var z = dims(body, 140), lgT = body.querySelector('.legend'), L = 140, Rr = 70, W = z.w - L - Rr, rh = Math.min(28, (z.h - (lgT ? lgT.offsetHeight + 4 : 0) - 6) / ks.length);
    var svg = s('svg', { width: z.w, height: rh * ks.length + 6, role: 'img', 'aria-label': 'Composición del TMO por campaña' });
    var mx = Math.max.apply(null, ks.map(function (k) { return kpis(by[k]).tmo; }));
    ks.forEach(function (k, i) {
      var q = kpis(by[k]), x = L, y = 3 + i * rh;
      svg.appendChild(s('text', { x: L - 6, y: y + rh / 2 + 4, 'text-anchor': 'end', 'font-size': 11.5, fill: '#16203a', 'font-weight': state.camp === k ? 700 : 500 }, k));
      parts.forEach(function (p) { var w = q[p[0]] / mx * W; if (w <= 0) return; var r = s('rect', { x: x, y: y + 3, width: w, height: rh - 7, fill: p[2], class: 'hit' }); bindTip(r, k + ' · ' + p[1] + ': ' + hms(q[p[0]]) + ' · TMO total: ' + hms(q.tmo) + ' · Atendidas: ' + fInt.format(q.at) + ' · Clic: filtrar campaña', p[2]); r.addEventListener('click', function () { state.camp = state.camp === k ? '' : k; render(); }); svg.appendChild(r); x += w; });
      svg.appendChild(s('text', { x: x + 6, y: y + rh / 2 + 4, 'font-size': 11, 'font-weight': 700, fill: '#16203a' }, hms(q.tmo)));
    });
    body.appendChild(svg);
  }
  function renderAsa() {
    var body = bodyOf('pAsa', 'llamadas'); if (!body) return;
    var m = months(), ms = m.ms; if (ms.length < 2) { msg(body, 'Se necesitan 2 meses.'); return; }
    var asa = ms.map(function (k) { return kpis(m.by[k]).asa || 0; }), ab = ms.map(function (k) { return (kpis(m.by[k]).ab5 || 0) * 100; });
    body.appendChild(legend([['ASA (s)', C.s7], ['% abandono >5 s', C.s8], ['Umbral 20 s / 30 s', C.s4]]));
    var z = dims(body, 150), L = 40, R = 40, T = 14, B = 24, W = z.w - L - R, H = z.h - T - B - 22;
    var svg = s('svg', { width: z.w, height: H + T + B, role: 'img', 'aria-label': 'ASA y abandono por mes' });
    var mx = niceMax(Math.max.apply(null, asa.concat([32]))), mx2 = niceMax(Math.max.apply(null, ab.concat([10])));
    axisNum(svg, L, W, T, H, mx, function (v) { return Math.round(v) + ' s'; });
    for (var i = 0; i <= 4; i++) svg.appendChild(s('text', { x: L + W + 4, y: T + H - H * i / 4 + 3, class: 'mut' }, Math.round(mx2 * i / 4) + '%'));
    var X = function (i) { return L + i * W / (ms.length - 1); };
    [20, 30].forEach(function (v) { svg.appendChild(s('line', { x1: L, x2: L + W, y1: T + H - v / mx * H, y2: T + H - v / mx * H, stroke: C.s4, 'stroke-dasharray': '4 3' })); });
    svg.appendChild(s('path', { d: smooth(ab.map(function (v, i) { return [X(i), T + H - v / mx2 * H]; })), fill: 'none', stroke: C.s8, 'stroke-width': 2, 'stroke-dasharray': '1 0' }));
    svg.appendChild(s('path', { d: smooth(asa.map(function (v, i) { return [X(i), T + H - v / mx * H]; })), fill: 'none', stroke: C.s7, 'stroke-width': 2.6 }));
    ms.forEach(function (k, i) {
      var c = s('circle', { cx: X(i), cy: T + H - asa[i] / mx * H, r: 4.5, fill: semASA(asa[i]), stroke: '#fff', class: 'hit' });
      bindTip(c, mesLabel(k, true) + ' · ASA: ' + hms(asa[i]) + ' · Abandono >5 s: ' + ab[i].toFixed(1) + '% · Clic: filtrar mes', C.s7);
      c.addEventListener('click', function () { state.mes = state.mes === k ? '' : k; render(); }); svg.appendChild(c);
      svg.appendChild(s('text', { x: X(i), y: T + H + 15, 'text-anchor': 'middle', class: 'ax', 'font-size': 10 }, mshort(k, i === 0)));
    });
    body.appendChild(svg);
  }

  // ================= ASESORES =================
  function renderGestView() {
    var list = $('pGList').querySelector('.body'); list.textContent = '';
    if (state.status.asesores !== 'ok') { list.appendChild(el('div', 'msg', state.status.asesores === 'error' ? 'Sin datos de asesores.' : 'Cargando…')); ['kpisG', 'pGScatter', 'pGTrend', 'pGPct', 'pGMix'].forEach(function (id) { var b = $(id).querySelector('.body') || $(id); if (id !== 'kpisG') b.textContent = ''; }); return; }
    var m1 = focusMes(), rows = asesAgg(m1), q = ($('gSearch').value || '').trim().toUpperCase();
    if (!rows.length) { list.appendChild(el('div', 'msg', 'Sin asesores en ' + mesLabel(m1) + '.')); $('kpisG').textContent = ''; $('gHead').textContent = ''; return; }
    if (!state.ases || !rows.some(function (r) { return r.id === state.ases; })) state.ases = rows[0].id;
    var mx = rows[0].at, med = quant(rows.map(function (r) { return r.tmo; }), 0.5);
    var filtradas = rows.filter(function (r) { return !q || r.id.toUpperCase().indexOf(q) >= 0; });
    // Ítem 30 (Hallmark, estados vacíos): buscar sin resultado dice qué está
    // vacío y ofrece la acción (limpiar la búsqueda), no un "0 / 77" escueto.
    if (!filtradas.length) {
      list.appendChild(el('div', 'msg', 'Sin asesores para "' + ($('gSearch').value || '').trim() + '" en ' + mesLabel(m1) + '.'));
      var limpiar = el('button', 'hm-empty-btn', 'Limpiar búsqueda');
      limpiar.addEventListener('click', function () { $('gSearch').value = ''; renderGestView(); });
      list.appendChild(limpiar);
    }
    filtradas.forEach(function (r, i) {
      var it = el('button', 'gi' + (r.id === state.ases ? ' on' : '')), col = r.tmo == null ? C.mute : (r.tmo <= med * 1.1 ? C.s3 : (r.tmo <= med * 1.3 ? C.s4 : C.s8));
      var d = el('span', 'dot'); d.style.background = col; it.appendChild(d);
      it.appendChild(el('span', 'gn', (i + 1) + '. ' + r.id));
      var gval = el('span', 'gval', fInt.format(r.at)); it.appendChild(gval);
      // Ítem 25 (Hallmark number tick, backlog 8): las atendidas de cada fila
      // cuentan desde su valor anterior al filtrar u ordenar, en es-MX.
      hallmarkTick(gval, state.prevAt[r.id], r.at); state.prevAt[r.id] = r.at;
      var bar = el('span', 'gb'), bi = el('i'); bi.style.width = (r.at / mx * 100) + '%'; bar.appendChild(bi); it.appendChild(bar);
      it.title = r.id + ' · ' + r.camp + ' · atendidas ' + fInt.format(r.at) + ' · TMO ' + hms(r.tmo);
      it.addEventListener('click', function () { state.ases = r.id; renderGestView(); }); list.appendChild(it);
    });
    var g = rows.filter(function (r) { return r.id === state.ases; })[0];
    $('gHead').textContent = ''; $('gHead').appendChild(el('h3', null, g.id + ' · ' + g.camp)); $('gHead').appendChild(el('span', 'mut', mesLabel(m1, true) + (/@|\s/.test(g.id) ? '' : ' · nombre no disponible en Agent Activity; se muestra el usuario')));
    var P = function (k, inv) { return pctRank(rows.filter(function (r) { return r.at >= 30; }).map(function (r) { return r[k]; }), g[k], inv); };
    var pAt = P('at'), pT = P('tmo', true), pN = P('nps'), pO = P('occ');
    var pf = function (p) { return p == null ? 'sin comparativo' : 'percentil ' + Math.round(p * 100) + ' del equipo'; };
    var mets = [['Atendidas', pAt], ['TMO', pT], ['NPS', pN], ['Ocupación', pO], ['FCR', P('fcr')], ['Poscierre', P('acwP', true)], ['Espera en llamada', P('holdP', true)], ['Transferencias', P('trP', true)]].filter(function (x) { return x[1] != null; });
    var strong = mets.filter(function (x) { return x[1] >= 0.66; }).map(function (x) { return x[0]; }), weak = mets.filter(function (x) { return x[1] < 0.34; }).map(function (x) { return x[0]; });
    var box = $('kpisG'); box.textContent = '';
    execBlock(box, [
      { l: 'Atendidas', v: fInt.format(g.at), sub: pf(pAt), st: pAt == null ? '' : (pAt >= 0.5 ? 'ok' : 'warn') },
      { l: 'TMO', v: hms(g.tmo), sub: pf(pT) + ' (menor es mejor)', st: pT == null ? '' : (pT >= 0.5 ? 'ok' : pT >= 0.25 ? 'warn' : 'bad') },
      { l: 'NPS', v: g.nps == null ? 's/d' : npsT(g.nps), sub: g.nn + ' encuestas · ' + pf(pN), st: pN == null ? '' : (pN >= 0.5 ? 'ok' : 'warn') },
      { l: 'Ocupación', v: g.occ == null ? 's/d' : pc(g.occ), sub: g.occ == null ? 'sin actividad registrada (la fuente inicia 11 ago 2026)' : 'en llamada ÷ (llamada + disponible)' }
    ], [
      ['Fortalezas', 'n4', strong.length ? strong.join(', ') + ' arriba del promedio del equipo.' : 'Sin métricas destacadas este mes.'],
      ['Áreas de mejora', 'n3', weak.length ? weak.join(', ') + ' en el tercio bajo del equipo.' : 'Sin métricas en el tercio bajo.'],
      ['Plan de acción', 'n2', weak.indexOf('TMO') >= 0 || weak.indexOf('Poscierre') >= 0 ? 'Escuchar 3 llamadas largas y acordar un guion de cierre; medir el TMO la próxima semana.' : (weak.indexOf('NPS') >= 0 ? 'Revisar encuestas detractoras con el asesor y reforzar empatía y resolución.' : 'Mantener el desempeño; considerarlo como referente para el equipo.')],
      ['Contexto', 'n1', 'Comparado contra ' + rows.filter(function (r) { return r.at >= 30; }).length + ' asesores con 30+ atendidas en ' + mesLabel(m1) + '. Mediana de TMO del equipo: ' + hms(med) + '.']
    ]);
    renderGScatter(rows, g); renderGTrend(g.id); renderGPct(rows, g); renderGMix(g, rows);
    // Ítem 33 (Impeccable Delight, descubrimiento): la primera vez que se abre
    // la ficha del asesor n.º 1 (más atendidas), la ficha se destaca una sola
    // vez; la recompensa es la ficha completa, no un adorno.
    if (g.id === rows[0].id && !state.__descubierto) { state.__descubierto = true; box.classList.add('descubre'); }
  }
  function renderGScatter(rows, g) {
    var body = $('pGScatter').querySelector('.body'); body.textContent = '';
    var rs = rows.filter(function (r) { return r.tmo != null; }), z = dims(body, 160), L = 52, R = 12, T = 10, B = 28, W = z.w - L - R, H = z.h - T - B;
    var svg = s('svg', { width: z.w, height: z.h, role: 'img', 'aria-label': 'Asesores: atendidas contra TMO' });
    var mxa = niceMax(Math.max.apply(null, rs.map(function (r) { return r.at; }))), mxt = niceMax(Math.max.apply(null, rs.map(function (r) { return r.tmo; })));
    axisNum(svg, L, W, T, H, mxt, function (v) { return Math.round(v / 60) + ' min'; });
    svg.appendChild(s('text', { x: L + W / 2, y: z.h - 4, 'text-anchor': 'middle', class: 'ax', 'font-size': 10.5 }, 'Llamadas atendidas →'));
    var med = quant(rs.map(function (r) { return r.tmo; }), 0.5); svg.appendChild(s('line', { x1: L, x2: L + W, y1: T + H - med / mxt * H, y2: T + H - med / mxt * H, stroke: C.mute, 'stroke-dasharray': '4 3' }));
    rs.forEach(function (r) {
      var me = r.id === g.id, c = s('circle', { cx: L + r.at / mxa * W, cy: T + H - r.tmo / mxt * H, r: me ? 8 : 4.5, fill: me ? C.s2 : C.s1, 'fill-opacity': me ? 1 : 0.45, stroke: '#fff', class: 'hit' });
      bindTip(c, r.id + ' · Atendidas: ' + fInt.format(r.at) + ' · TMO: ' + hms(r.tmo) + ' · NPS: ' + (r.nps == null ? 's/d' : npsT(r.nps)) + ' · Clic: ver asesor', me ? C.s2 : C.s1);
      c.addEventListener('click', function () { state.ases = r.id; renderGestView(); }); svg.appendChild(c);
    });
    body.appendChild(svg);
  }
  function renderGTrend(id) {
    var body = $('pGTrend').querySelector('.body'); body.textContent = '';
    var mine = {}, team = {};
    asesR().forEach(function (r) { var t = team[r.Mes] || (team[r.Mes] = { at: 0, t: 0 }), tt = num(r.Talk) + num(r.Hold) + num(r.Acw) + num(r.Pend); t.at += num(r.Atendidas); t.t += tt; if (r.Asesor === id) { var o = mine[r.Mes] || (mine[r.Mes] = { at: 0, t: 0 }); o.at += num(r.Atendidas); o.t += tt; } });
    var ms = Object.keys(team).sort().slice(-NPER); if (!ms.length) return;
    body.appendChild(legend([['Atendidas del asesor', '#c9d8ee'], ['TMO asesor', C.s2], ['TMO equipo', C.mute]]));
    var z = dims(body, 150), L = 44, R = 50, T = 12, B = 22, W = z.w - L - R, H = z.h - T - B - 22;
    var svg = s('svg', { width: z.w, height: H + T + B, role: 'img', 'aria-label': 'Evolución mensual del asesor' });
    var mxa = niceMax(Math.max.apply(null, ms.map(function (k) { return mine[k] ? mine[k].at : 0; }).concat([1]))), tv = ms.map(function (k) { return mine[k] && mine[k].at ? mine[k].t / mine[k].at : null; }), te = ms.map(function (k) { return team[k].at ? team[k].t / team[k].at : 0; });
    var mxt = niceMax(Math.max.apply(null, te.concat(tv.filter(function (v) { return v != null; })))); axisNum(svg, L, W, T, H, mxa);
    for (var i = 0; i <= 4; i++) svg.appendChild(s('text', { x: L + W + 4, y: T + H - H * i / 4 + 3, class: 'mut' }, Math.round(mxt * i / 4 / 60) + ' min'));
    var bw = W / ms.length;
    ms.forEach(function (k, i) { var a = mine[k] ? mine[k].at : 0, h = a / mxa * H, r = s('rect', { x: L + i * bw + bw * 0.2, y: T + H - h, width: bw * 0.6, height: h, rx: 3, fill: '#c9d8ee', class: 'hit' }); bindTip(r, mesLabel(k, true) + ' · Atendidas: ' + fInt.format(a) + ' · TMO asesor: ' + hms(tv[i]) + ' · TMO equipo: ' + hms(te[i]), C.s1); svg.appendChild(r); svg.appendChild(s('text', { x: L + i * bw + bw / 2, y: T + H + 15, 'text-anchor': 'middle', class: 'ax', 'font-size': 10 }, mshort(k, i === 0))); });
    svg.appendChild(s('path', { d: smooth(te.map(function (v, i) { return [L + i * bw + bw / 2, T + H - v / mxt * H]; })), fill: 'none', stroke: C.mute, 'stroke-width': 2, 'stroke-dasharray': '5 4' }));
    var pp = []; tv.forEach(function (v, i) { if (v != null) pp.push([L + i * bw + bw / 2, T + H - v / mxt * H]); });
    if (pp.length > 1) svg.appendChild(s('path', { d: smooth(pp), fill: 'none', stroke: C.s2, 'stroke-width': 2.6 }));
    pp.forEach(function (p) { svg.appendChild(s('circle', { cx: p[0], cy: p[1], r: 3.5, fill: C.s2, 'pointer-events': 'none' })); });
    body.appendChild(svg);
  }
  function renderGPct(rows, g) {
    var body = $('pGPct').querySelector('.body'); body.textContent = '';
    var peer = rows.filter(function (r) { return r.at >= 30; });
    var mets = [['Atendidas', 'at', false, fInt.format], ['TMO', 'tmo', true, hms], ['Poscierre', 'acwP', true, hms], ['Espera en llamada', 'holdP', true, hms], ['Transferencias', 'trP', true, pc], ['FCR', 'fcr', false, pc], ['NPS', 'nps', false, npsT], ['Ocupación', 'occ', false, pc]];
    var z = dims(body, 150), L = 118, R = 70, W = z.w - L - R, rh = Math.min(30, (z.h - 4) / mets.length);
    var svg = s('svg', { width: z.w, height: rh * mets.length + 4, role: 'img', 'aria-label': 'Percentiles del asesor contra el equipo' });
    mets.forEach(function (m, i) {
      var vals = peer.map(function (r) { return r[m[1]]; }).filter(function (v) { return v != null; }), y = 2 + i * rh + rh / 2;
      svg.appendChild(s('text', { x: L - 8, y: y + 4, 'text-anchor': 'end', 'font-size': 11.5, fill: '#16203a' }, m[0]));
      svg.appendChild(s('rect', { x: L, y: y - 3, width: W, height: 6, rx: 3, fill: '#eef1f6', class: 'noan' }));
      if (vals.length < 3) { svg.appendChild(s('text', { x: L + 4, y: y + 4, 'font-size': 10.5, class: 'ax' }, 'sin datos suficientes')); return; }
      var p = pctRank(vals, g[m[1]], m[2]);
      svg.appendChild(s('rect', { x: L + 0.25 * W, y: y - 6, width: 0.5 * W, height: 12, rx: 4, fill: '#d6deea' }));
      svg.appendChild(s('line', { x1: L + 0.5 * W, x2: L + 0.5 * W, y1: y - 8, y2: y + 8, stroke: '#5f6b85', 'stroke-width': 2 }));
      if (p == null) { svg.appendChild(s('text', { x: L + W + 6, y: y + 4, 'font-size': 10.5, class: 'ax' }, 's/d')); return; }
      var col = p >= 0.66 ? C.s3 : (p >= 0.34 ? C.s4 : C.s8), c = s('circle', { cx: L + p * W, cy: y, r: 7, fill: col, stroke: '#fff', 'stroke-width': 2, class: 'hit' });
      bindTip(c, m[0] + ' · Asesor: ' + m[3](g[m[1]]) + ' · Mediana del equipo: ' + m[3](quant(vals, 0.5)) + ' · Percentil: ' + Math.round(p * 100) + (m[2] ? ' (menor es mejor)' : ''), col); svg.appendChild(c);
      svg.appendChild(s('text', { x: L + W + 6, y: y + 4, 'font-size': 11, 'font-weight': 700, fill: col }, 'P' + Math.round(p * 100)));
    });
    body.appendChild(svg);
  }
  function renderGMix(g, rows) {
    var body = $('pGMix').querySelector('.body'); body.textContent = '';
    var tm = { talk: 0, hold: 0, acw: 0, pend: 0, at: 0 }; rows.forEach(function (r) { tm.talk += r.talk; tm.hold += r.hold; tm.acw += r.acw; tm.pend += r.pend; tm.at += r.at; });
    var parts = [['talk', 'Conversación', C.s1], ['hold', 'Espera', C.s4], ['acw', 'Poscierre', C.s7], ['pend', 'Pendiente', C.mute]];
    donut(body, parts.map(function (p) { return { k: p[1], v: g[p[0]] / Math.max(1, g.at), lbl: hms(g[p[0]] / Math.max(1, g.at)), col: p[2], tip: p[1] + ' · Asesor: ' + hms(g[p[0]] / Math.max(1, g.at)) + ' · Equipo: ' + hms(tm[p[0]] / Math.max(1, tm.at)) }; }), hms(g.tmo), 'TMO del asesor', 'Composición del TMO del asesor');
  }

  // ================= ANÁLISIS =================
  function closed() { var m = months(), cur = curMonth(); return { by: m.by, ms: m.ms.filter(function (k) { return k < cur; }) }; }
  // Análisis sigue al filtro de mes (Jonathan 5 dic): «Último mes» = el más reciente, aunque esté en curso.
  function mesAna() { var c = months(), m1 = state.mes && c.by[state.mes] ? state.mes : c.ms[c.ms.length - 1], i = c.ms.indexOf(m1); return { by: c.by, ms: c.ms, m1: m1, m0: i > 0 ? c.ms[i - 1] : null, cur: m1 === curMonth() }; }
  function lastClosed() { var c = closed(), m1 = state.mes && c.by[state.mes] ? state.mes : c.ms[c.ms.length - 1], i = c.ms.indexOf(m1); return { by: c.by, ms: c.ms, m1: m1, m0: i > 0 ? c.ms[i - 1] : null }; }
  function renderExec() {
    var body = bodyOf('pExec', 'llamadas'); if (!body) return;
    var lc = mesAna(); if (!lc.m1) { msg(body, 'Sin datos del mes.'); return; }
    var k1 = kpis(lc.by[lc.m1]), k0 = lc.m0 ? kpis(lc.by[lc.m0]) : {}, cl = closed(), clM = cl.ms[cl.ms.length - 1], fc = cl.ms.length >= 4 ? holt(cl.ms.map(function (k) { return cl.by[k].rec; }), 3) : []; // el pronóstico usa solo meses cerrados
    var sp = spcData(), outs = sp.pts.filter(function (p) { return p.out; });
    execBlock(body, [
      { l: 'Nivel de servicio · ' + mesLabel(lc.m1), v: pc(k1.ns), st: stOf(semNS(k1.ns)), celebra: k1.ns != null && k1.ns >= 0.9, d: dTxt(pts(k1.ns, k0.ns), 'pts'), sub: 'Meta 90% · brecha ' + (k1.ns != null ? ((k1.ns - 0.9) * 100).toFixed(1) + ' pts' : 's/d') },
      { l: '% Abandono >5 s', v: pc(k1.ab5), st: stOf(semAB(k1.ab5)), d: dTxt(pts(k1.ab5, k0.ab5), 'pts', true), sub: fInt.format(k1.ab) + ' abandonadas' },
      { l: 'NPS', v: npsT(k1.nps), d: dTxt(pts(k1.nps, k0.nps), 'pts'), sub: fInt.format(k1.nn) + ' encuestas · FCR ' + pc(k1.fcr) },
      { l: 'Pronóstico de llamadas · ' + (fc.length ? mesLabel(addMonth(clM, 1)) : ''), v: fc.length ? fInt.format(fc[0].v) : 's/d', sub: fc.length ? 'Rango 80%: ' + fInt.format(fc[0].lo) + ' – ' + fInt.format(fc[0].hi) + ' (inferido)' : 'Se necesitan 4 meses' }
    ], [
      ['Situación', 'n1', 'En ' + mesLabel(lc.m1, true) + (lc.cur ? ' (mes en curso)' : '') + ' el NS fue ' + pc(k1.ns) + ' con ' + fInt.format(k1.rec) + ' llamadas recibidas; abandono >5 s de ' + pc(k1.ab5) + ' y TMO de ' + hms(k1.tmo) + '.'],
      ['Por qué', 'n2', (function () { if (!lc.m0) return 'Sin mes anterior.'; var b = bridgeData(lc.m1, lc.m0); return 'El NS cambió ' + ((k1.ns - k0.ns) * 100).toFixed(1) + ' pts: mezcla de campañas ' + (b.mix * 100).toFixed(1) + ' pts y desempeño dentro de las campañas ' + (b.des * 100).toFixed(1) + ' pts.'; })()],
      ['Riesgo', 'n3', outs.length ? 'El abandono >5 s salió de control en ' + outs.map(function (p) { return mesLabel(p.m); }).join(', ') + ': no es variación normal.' : 'El abandono >5 s se mantiene dentro de sus límites de control.'],
      ['Qué hacer', 'n4', fc.length ? 'Planear plantilla para ~' + fInt.format(fc[0].v) + ' llamadas en ' + mesLabel(addMonth(clM, 1), true) + ' (inferido) y usar el simulador para medir el efecto de bajar TMO o demoradas.' : 'Acumular más meses para pronosticar.']
    ]);
  }
  function bridgeData(m1, m0) {
    var cc = campContrib(m1, m0), mix = 0, des = 0; cc.forEach(function (c) { mix += c.mix; des += c.des; });
    return { cc: cc, mix: mix, des: des };
  }
  // Misma descomposición que campContrib (mezcla + desempeño), pero por asesor dentro de la cartera elegida.
  // El NS de los extremos sale de las mismas filas de asesores para que el puente cuadre.
  function asesContrib(m1, m0) {
    var b1 = {}, b0 = {}, at1 = 0, at0 = 0, d1 = 0, d0 = 0;
    asesCamp(m1).forEach(function (a) { b1[a.id] = a; at1 += a.at; d1 += a.dem; }); asesCamp(m0).forEach(function (a) { b0[a.id] = a; at0 += a.at; d0 += a.dem; });
    var ns1 = at1 ? 1 - d1 / at1 : null, ns0 = at0 ? 1 - d0 / at0 : null, out = [], mix = 0, des = 0;
    Object.keys(b1).concat(Object.keys(b0)).filter(function (k, i, a) { return a.indexOf(k) === i; }).forEach(function (k) {
      var x1 = b1[k] || { at: 0, dem: 0 }, x0 = b0[k] || { at: 0, dem: 0 }, w1 = at1 ? x1.at / at1 : 0, w0 = at0 ? x0.at / at0 : 0;
      var s1 = x1.at ? 1 - x1.dem / x1.at : 0, s0 = x0.at ? 1 - x0.dem / x0.at : (ns0 == null ? s1 : ns0);
      var c = { k: k, mix: (w1 - w0) * s0, des: w1 * (s1 - s0) }; mix += c.mix; des += c.des; out.push(c);
    });
    return { cc: out, mix: mix, des: des, ns1: ns1, ns0: ns0 };
  }
  function renderBridge() {
    var porAses = !!state.camp;
    if (porAses) setHead('pBridge', campTit(), '¿Por qué cambió el NS de la cartera? Mezcla de asesores + desempeño de cada uno'); else setHead('pBridge');
    var body = bodyOf('pBridge', porAses ? 'asesores' : 'llamadas'); if (!body) return;
    var lc = mesAna(); if (!lc.m0) { msg(body, 'Se necesita el mes anterior para comparar.'); return; }
    var k1, k0, b;
    if (porAses) { b = asesContrib(lc.m1, lc.m0); k1 = { ns: b.ns1 }; k0 = { ns: b.ns0 }; } else { k1 = kpis(lc.by[lc.m1]); k0 = kpis(lc.by[lc.m0]); b = bridgeData(lc.m1, lc.m0); }
    if (k1.ns == null || k0.ns == null) { msg(body, 'Sin llamadas atendidas en ' + mesLabel(lc.m0) + ' o ' + mesLabel(lc.m1) + ' con los filtros elegidos.'); return; }
    var top = b.cc.slice().sort(function (a, b2) { return Math.abs(b2.des) - Math.abs(a.des); }), main = top.slice(0, 4), rest = top.slice(4).reduce(function (a, c) { return a + c.des; }, 0);
    var steps = [{ k: mesLabel(lc.m0), v: k0.ns, base: 1 }, { k: 'Mezcla', v: b.mix }].concat(main.map(function (c) { return { k: porAses ? corto(c.k) : c.k, full: c.k, v: c.des }; })).concat(top.length > 4 ? [{ k: porAses ? 'Otros' : 'Otras', v: rest }] : []).concat([{ k: mesLabel(lc.m1), v: k1.ns, base: 1 }]);
    var z = dims(body, 170), L = 46, T = 18, B = 34, W = z.w - L - 8, H = z.h - T - B;
    var svg = s('svg', { width: z.w, height: z.h, role: 'img', 'aria-label': 'Puente de variación del nivel de servicio' });
    var lvl = [], acc = k0.ns; steps.forEach(function (st) { if (st.base) lvl.push([0, st.v]); else { lvl.push([acc, acc + st.v]); acc += st.v; } });
    var vals = []; lvl.forEach(function (l) { vals.push(l[0] || k0.ns, l[1]); });
    vals = vals.filter(function (v) { return isFinite(v); }); var lo = Math.max(0, Math.min.apply(null, vals.concat([1])) - 0.02), hi = Math.min(1, Math.max.apply(null, vals.concat([0])) + 0.01);
    if (hi - lo < 0.02) { lo = Math.max(0, lo - 0.02); hi = Math.min(1, hi + 0.02); }
    axisPct(svg, L, W, T, H, lo, hi, (hi - lo) / 4);
    var Y = function (v) { return T + H - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * H; }, bw = W / steps.length;
    steps.forEach(function (st, i) {
      var l = lvl[i], y0 = st.base ? Y(lo) : Y(Math.max(l[0], l[1])), y1 = st.base ? Y(st.v) : Y(Math.min(l[0], l[1])), col = st.base ? (i === 0 ? C.mute : C.s1) : (st.v >= 0 ? C.s3 : C.s8);
      var top0 = Math.min(y0, y1), h = Math.max(2, Math.abs(y1 - y0)), r = s('rect', { x: L + i * bw + bw * 0.18, y: top0, width: bw * 0.64, height: h, rx: 3, fill: col, class: 'hit' });
      bindTip(r, (st.full || st.k) + ' · ' + (st.base ? 'Nivel de servicio: ' + pc(st.v) : 'Aporte: ' + (st.v >= 0 ? '+' : '') + (st.v * 100).toFixed(2) + ' pts') + (st.k === 'Mezcla' ? ' · Cambio por el peso de cada ' + (porAses ? 'asesor' : 'campaña') + ' en las atendidas' : '') + (porAses && st.full ? ' · Clic: ver ficha del asesor' : ''), col); svg.appendChild(r);
      if (porAses && st.full) r.addEventListener('click', function () { verAsesor(st.full); });
      svg.appendChild(s('text', { x: L + i * bw + bw / 2, y: top0 - 5, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#16203a' }, st.base ? pc(st.v) : (st.v >= 0 ? '+' : '−') + Math.abs(st.v * 100).toFixed(1)));
      svg.appendChild(s('text', { x: L + i * bw + bw / 2, y: T + H + 15, 'text-anchor': 'middle', class: 'ax', 'font-size': 10 }, st.k.length > Math.max(6, Math.floor(bw / 6.2)) ? st.k.slice(0, Math.max(5, Math.floor(bw / 6.2) - 1)) + '.' : st.k));
    });
    body.appendChild(svg);
  }
  function renderForecast() {
    var body = bodyOf('pFcst', 'llamadas'); if (!body) return;
    var lc = lastClosed(), ms = lc.ms; if (ms.length < 4) { msg(body, 'Se necesitan 4 meses cerrados.'); return; }
    var vals = ms.map(function (k) { return lc.by[k].rec; }), fc = holt(vals, 3), fm = [1, 2, 3].map(function (k) { return addMonth(ms[ms.length - 1], k); });
    body.appendChild(legend([['Recibidas reales', C.s1], ['Pronóstico', C.s7], ['Rango probable 80%', '#e6e1fa']]));
    var z = dims(body, 160), L = 52, T = 12, B = 24, W = z.w - L - 12, H = z.h - T - B - 22, n = ms.length + 3;
    var svg = s('svg', { width: z.w, height: H + T + B, role: 'img', 'aria-label': 'Pronóstico de llamadas' });
    var mx = niceMax(Math.max.apply(null, vals.concat(fc.map(function (f) { return f.hi; })))); axisNum(svg, L, W, T, H, mx);
    var X = function (i) { return L + i * W / (n - 1); }, Y = function (v) { return T + H - v / mx * H; }, li = ms.length - 1;
    var band = [[X(li), Y(vals[li])]].concat(fc.map(function (f, k) { return [X(li + k + 1), Y(f.hi)]; })).concat(fc.slice().reverse().map(function (f, k) { return [X(li + 3 - k), Y(f.lo)]; })).concat([[X(li), Y(vals[li])]]);
    svg.appendChild(s('path', { d: 'M' + band.map(function (p) { return p.join(','); }).join(' L') + ' Z', fill: '#e6e1fa' }));
    svg.appendChild(s('path', { d: smooth(vals.map(function (v, i) { return [X(i), Y(v)]; })), fill: 'none', stroke: C.s1, 'stroke-width': 2.4 }));
    svg.appendChild(s('path', { d: 'M' + X(li) + ',' + Y(vals[li]) + fc.map(function (f, k) { return ' L' + X(li + k + 1) + ',' + Y(f.v); }).join(''), fill: 'none', stroke: C.s7, 'stroke-width': 2.4, 'stroke-dasharray': '6 4' }));
    ms.forEach(function (k, i) { var c = s('circle', { cx: X(i), cy: Y(vals[i]), r: 4, fill: '#fff', stroke: C.s1, 'stroke-width': 2, class: 'hit' }); bindTip(c, mesLabel(k, true) + ' · Recibidas: ' + fInt.format(vals[i]), C.s1); svg.appendChild(c); svg.appendChild(s('text', { x: X(i), y: T + H + 15, 'text-anchor': 'middle', class: 'ax', 'font-size': 10 }, mshort(k, i === 0))); });
    fc.forEach(function (f, k) { var c = s('circle', { cx: X(li + k + 1), cy: Y(f.v), r: 5, fill: C.s7, stroke: '#fff', 'stroke-width': 2, class: 'hit' }); bindTip(c, mesLabel(fm[k], true) + ' (pronóstico) · Estimado: ' + fInt.format(f.v) + ' · Rango 80%: ' + fInt.format(f.lo) + ' – ' + fInt.format(f.hi) + ' · Método: Holt, inferido', C.s7); svg.appendChild(c); svg.appendChild(s('text', { x: X(li + k + 1), y: T + H + 15, 'text-anchor': 'middle', class: 'ax', 'font-size': 10, 'font-weight': 700, fill: '#4a3bb5' }, mshort(fm[k]))); if (k === 0) svg.appendChild(s('text', { x: X(li + 1), y: Y(f.hi) - 6, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700, fill: '#4a3bb5' }, fInt.format(f.v))); });
    body.appendChild(svg);
  }
  var sim = { dem: 30, tmo: 20, ab: 2 };
  function renderSim() {
    var body = bodyOf('pSim', 'llamadas'); if (!body) return;
    var lc = lastClosed(), last3 = lc.ms.slice(-3); if (!last3.length) { msg(body, 'Sin meses cerrados.'); return; }
    var o = zero(); last3.forEach(function (k) { var b = lc.by[k]; Object.keys(o).forEach(function (f) { o[f] += b[f] / last3.length; }); });
    var q = kpis(o), box = el('div', 'sim');
    function slider(lab, key, min, max, unit) {
      var w = el('div', 'srow'), top = el('div', 'stop'); top.appendChild(el('span', null, lab)); var v = el('b', null, sim[key] + unit); top.appendChild(v); w.appendChild(top);
      var inp = document.createElement('input'); inp.type = 'range'; inp.min = min; inp.max = max; inp.value = sim[key]; inp.setAttribute('aria-label', lab);
      inp.addEventListener('input', function () { sim[key] = +inp.value; v.textContent = sim[key] + unit; out(); }); w.appendChild(inp); return w;
    }
    box.appendChild(slider('Reducir llamadas demoradas', 'dem', 0, 100, '%'));
    box.appendChild(slider('Bajar el TMO', 'tmo', 0, 90, ' s'));
    box.appendChild(slider('Bajar el abandono >5 s', 'ab', 0, 10, ' pts'));
    var res = el('div', 'simres'); box.appendChild(res); body.appendChild(box);
    function out() {
      res.textContent = '';
      var ns2 = o.at ? 1 - o.dem * (1 - sim.dem / 100) / o.at : null, hrs = o.at * sim.tmo / 3600, fte = hrs / 160, rec = o.rec * Math.min(sim.ab / 100, q.ab5 || 0);
      [['Nivel de servicio', pc(q.ns) + ' → ' + pc(ns2), semNS(ns2)], ['Horas de asesor liberadas', fInt.format(hrs) + ' h/mes ≈ ' + fte.toFixed(1) + ' FTE', C.s1], ['Llamadas que ya no se pierden', '+' + fInt.format(rec) + ' / mes', C.s3]].forEach(function (r) {
        var d = el('div', 'simr'); var sw = el('span', 'sw'); sw.style.background = r[2]; d.appendChild(sw); d.appendChild(el('span', null, r[0])); d.appendChild(el('b', null, r[1])); res.appendChild(d);
      });
      // Ítem 33 (Impeccable Delight): cruzar el 90% en el simulador es un hito
      // grande y merece una respuesta distintiva — solo mientras el ajuste lo
      // mantiene por encima de la meta (la base está por debajo). Nada de
      // celebraciones por un clic ordinario.
      if (q.ns != null && q.ns < 0.9 && ns2 != null && ns2 >= 0.9) {
        var filaNs = res.querySelector('.simr'); if (filaNs) filaNs.classList.add('sim-meta');
        res.appendChild(el('p', 'sim-meta-txt', '¡Meta del 90% alcanzada con este ajuste! El NS pasaría de ' + pc(q.ns) + ' a ' + pc(ns2) + '.'));
      }
      res.appendChild(el('p', 'mut', 'Base: promedio de ' + last3.map(function (k) { return mesLabel(k); }).join(', ') + '. FTE = 160 h/mes. Estimación lineal (inferido).'));
    }
    out();
  }
  // «¿A tiempo, mes a mes?» (antes: mapa de calor meses × 5 bandas, difícil de leer).
  // Una barra 100% por mes con 3 grupos en lenguaje llano sobre las ATENDIDAS: así «% a tiempo» es
  // exactamente el NS del mes y la punteada del 90% es la meta. Mes más reciente arriba.
  var GRUPOS = [
    { k: 'A tiempo (≤20 s)', b: ['0-5 s', '6-20 s'], col: C.s3 },
    { k: 'Tarde (21-60 s)', b: ['21-30 s', '31-60 s'], col: C.s4 },
    { k: 'Muy tarde (>60 s)', b: ['61+ s'], col: C.s8 }
  ];
  function renderCohort() {
    var body = bodyOf('pCohort', 'llamadas'); if (!body) return;
    var by = {};
    callR({ banda: 1, estado: 1 }).forEach(function (r) {
      if (r.Estado === 'Excluida') return;
      var o = by[r.Mes] || (by[r.Mes] = { n: 0, ab: 0, b: {} });
      if (r.Estado === 'Abandonada') { o.ab += num(r.Llamadas); return; }
      o.b[r.Banda] = (o.b[r.Banda] || 0) + num(r.Llamadas); o.n += num(r.Llamadas);
    });
    var ms = Object.keys(by).filter(function (m) { return by[m].n > 0; }).sort().slice(-NPER).reverse(); if (!ms.length) { msg(body, 'Sin llamadas atendidas.'); return; }
    var lg = legend(GRUPOS.map(function (g) { return [g.k, g.col]; })); body.appendChild(lg);
    var z = dims(body, 160), hDisp = z.h - lg.offsetHeight - 4;
    // Filas de al menos 17 px: si no caben los 12 meses se muestran los más recientes y se avisa.
    var caben = Math.max(3, Math.floor((hDisp - 18) / 17)), totM = ms.length; ms = ms.slice(0, caben);
    if (ms.length < totM) lg.appendChild(el('span', 'dn', 'Últimos ' + ms.length + ' de ' + totM + ' meses'));
    var L = 54, P = 58, Rr = 62, T = 14, W = z.w - L - P - Rr, rh = Math.min(30, (hDisp - T - 4) / ms.length), x0 = L + P, cur = curMonth();
    var svg = s('svg', { width: z.w, height: T + rh * ms.length + 2, role: 'img', 'aria-label': 'Llamadas atendidas a tiempo, tarde y muy tarde por mes' });
    svg.appendChild(s('text', { x: L + P - 8, y: 10, 'text-anchor': 'end', class: 'ax', 'font-size': 10.5, 'font-weight': 600 }, '% a tiempo'));
    svg.appendChild(s('text', { x: z.w - 4, y: 10, 'text-anchor': 'end', class: 'ax', 'font-size': 10.5, 'font-weight': 600 }, 'Atendidas'));
    var fs = Math.max(11, Math.min(16, rh * 0.62));
    ms.forEach(function (m, i) {
      var o = by[m], y = T + i * rh, sel = state.mes === m, x = x0, gs = GRUPOS.map(function (g) { return g.b.reduce(function (a, b) { return a + (o.b[b] || 0); }, 0); }), pOk = gs[0] / o.n;
      svg.appendChild(s('text', { x: L - 6, y: y + rh / 2 + 4, 'text-anchor': 'end', class: 'ax', 'font-size': 11, 'font-weight': sel ? 700 : 500 }, mshort(m, true) + (m === cur ? '*' : '')));
      svg.appendChild(s('text', { x: L + P - 8, y: y + rh / 2 + fs * 0.36, 'text-anchor': 'end', 'font-size': fs, 'font-weight': 800, fill: semNS(pOk) === C.s4 ? '#8a5a00' : semNS(pOk) }, fPct0.format(pOk)));
      var detalle = function () { return mesLabel(m, true) + (m === cur ? ' (mes en curso)' : '') + ' · A tiempo (≤20 s): ' + fPct.format(pOk) + ' · ' + BANDAS.map(function (b) { return b + ': ' + fInt.format(o.b[b] || 0) + ' (' + fPct.format((o.b[b] || 0) / o.n) + ')'; }).join(' · ') + ' · Atendidas: ' + fInt.format(o.n) + ' · Abandonadas: ' + fInt.format(o.ab) + ' · Clic: filtrar el mes'; };
      GRUPOS.forEach(function (g, j) {
        var w = gs[j] / o.n * W; if (w <= 0) return;
        var r = s('rect', { x: x, y: y + 3, width: w, height: Math.max(2, rh - 6), fill: g.col, 'fill-opacity': state.mes && !sel ? 0.45 : 0.9, class: 'hit' });
        bindTip(r, function () { return mesLabel(m, true) + (m === cur ? ' (en curso)' : '') + ' · ' + g.k + ': ' + fPct.format(gs[j] / o.n) + ' (' + fInt.format(gs[j]) + ')' + ' · ' + detalle().split(' · ').slice(2).join(' · '); }, g.col);
        r.addEventListener('click', function () { state.mes = state.mes === m ? '' : m; render(); }); svg.appendChild(r);
        if (j > 0 && w > 34 && rh >= 13) svg.appendChild(s('text', { x: x + w / 2, y: y + rh / 2 + 4, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: j === 1 ? '#16203a' : '#fff', 'pointer-events': 'none' }, fPct0.format(gs[j] / o.n)));
        x += w;
      });
      if (sel) svg.appendChild(s('rect', { x: x0 - 1, y: y + 2, width: W + 2, height: Math.max(2, rh - 4), rx: 3, fill: 'none', stroke: '#16203a', 'stroke-width': 1.5, 'pointer-events': 'none' }));
      svg.appendChild(s('text', { x: z.w - 4, y: y + rh / 2 + 4, 'text-anchor': 'end', 'font-size': 10.5, fill: '#16203a' }, fInt.format(o.n)));
    });
    var xm = x0 + 0.9 * W;
    svg.appendChild(s('line', { x1: xm, x2: xm, y1: T - 2, y2: T + rh * ms.length, stroke: '#16203a', 'stroke-dasharray': '4 3', 'stroke-width': 1.5, 'pointer-events': 'none' }));
    svg.appendChild(s('text', { x: xm, y: 10, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: '#16203a' }, 'meta 90%'));
    body.appendChild(svg);
  }
  function renderParetoAses() {
    setHead('pPareto', campTit(), 'Demoradas >20 s que atendió cada asesor · clase A = 80% · clic: ficha del asesor');
    var body = bodyOf('pPareto', 'asesores'); if (!body) return;
    var lc = mesAna(), m1 = lc.m1 || focusMes(), rows = asesCamp(m1).map(function (a) { a.pain = a.dem; return a; }).filter(function (a) { return a.pain > 0; }).sort(function (a, b) { return b.pain - a.pain; });
    if (!rows.length) { msg(body, 'Sin llamadas demoradas de ' + state.camp + ' en ' + mesLabel(m1) + '.'); return; }
    var tot = rows.reduce(function (a, q) { return a + q.pain; }, 0), acc = 0; rows.forEach(function (q) { acc += q.pain; q.cum = acc / tot; q.cls = q.cum - q.pain / tot < 0.8 ? 'A' : (q.cum - q.pain / tot < 0.95 ? 'B' : 'C'); });
    var nA = rows.filter(function (q) { return q.cls === 'A'; }).length, show = rows.slice(0, 14);
    var hd = el('div', 'pchips'); hd.appendChild(el('span', 'pc a', 'A · ' + nA + ' asesores = 80% de las demoradas')); hd.appendChild(el('span', 'pc', mesLabel(m1, true))); body.appendChild(hd);
    var z = dims(body, 150), L = 40, R = 34, T = 10, B = 30, W = z.w - L - R, H = z.h - T - B - 30;
    var svg = s('svg', { width: z.w, height: H + T + B, role: 'img', 'aria-label': 'Pareto de asesores de ' + state.camp + ' por llamadas demoradas' });
    var mx = niceMax(show[0].pain); axisNum(svg, L, W, T, H, mx); var bw = W / show.length;
    show.forEach(function (q, i) { var h = q.pain / mx * H, col = q.cls === 'A' ? C.s8 : (q.cls === 'B' ? C.s4 : C.mute), r = s('rect', { x: L + i * bw + bw * 0.15, y: T + H - h, width: bw * 0.7, height: h, rx: 3, fill: col, class: 'hit' }); bindTip(r, q.id + ' · Clase: ' + q.cls + ' · Demoradas >20 s: ' + fInt.format(q.dem) + ' · Atendidas: ' + fInt.format(q.at) + ' · NS: ' + pc(q.ns) + ' · Acumulado: ' + fPct.format(q.cum) + ' · Clic: ver ficha del asesor', col); r.addEventListener('click', function () { verAsesor(q.id); }); svg.appendChild(r); svg.appendChild(s('text', { x: L + i * bw + bw / 2, y: T + H + 13, 'text-anchor': 'middle', class: 'ax', 'font-size': 9.5 }, cut(String(q.id).split(/\s+/)[0], Math.max(4, Math.floor(bw / 6))))); });
    svg.appendChild(s('path', { d: smooth(show.map(function (q, i) { return [L + i * bw + bw / 2, T + H - q.cum * H]; })), fill: 'none', stroke: '#16203a', 'stroke-width': 2 }));
    svg.appendChild(s('line', { x1: L, x2: L + W, y1: T + H * 0.2, y2: T + H * 0.2, stroke: C.s8, 'stroke-dasharray': '4 3' })); svg.appendChild(s('text', { x: L + W + 4, y: T + H * 0.2 + 4, 'font-size': 10, fill: C.s8 }, '80%'));
    body.appendChild(svg);
  }
  function renderPareto() {
    if (state.camp) return renderParetoAses();
    setHead('pPareto');
    var body = bodyOf('pPareto', 'llamadas'); if (!body) return;
    var lc = mesAna(), m1 = lc.m1 || focusMes(), rows = servRows(m1).map(function (q) { q.pain = q.dem + q.ab; return q; }).filter(function (q) { return q.pain > 0; }).sort(function (a, b) { return b.pain - a.pain; });
    if (!rows.length) { msg(body, 'Sin demoradas ni abandonadas en ' + mesLabel(m1) + '.'); return; }
    var tot = rows.reduce(function (a, q) { return a + q.pain; }, 0), acc = 0; rows.forEach(function (q) { acc += q.pain; q.cum = acc / tot; q.cls = q.cum - q.pain / tot < 0.8 ? 'A' : (q.cum - q.pain / tot < 0.95 ? 'B' : 'C'); });
    var nA = rows.filter(function (q) { return q.cls === 'A'; }).length, show = rows.slice(0, 14);
    var hd = el('div', 'pchips'); hd.appendChild(el('span', 'pc a', 'A · ' + nA + ' skills = 80% de demoradas + abandonadas')); hd.appendChild(el('span', 'pc', mesLabel(m1, true))); body.appendChild(hd);
    var z = dims(body, 150), L = 40, R = 34, T = 10, B = 30, W = z.w - L - R, H = z.h - T - B - 30;
    var svg = s('svg', { width: z.w, height: H + T + B, role: 'img', 'aria-label': 'Pareto de servicios por llamadas con problema' });
    var mx = niceMax(show[0].pain); axisNum(svg, L, W, T, H, mx); var bw = W / show.length;
    show.forEach(function (q, i) { var h = q.pain / mx * H, col = q.cls === 'A' ? C.s8 : (q.cls === 'B' ? C.s4 : C.mute), r = s('rect', { x: L + i * bw + bw * 0.15, y: T + H - h, width: bw * 0.7, height: h, rx: 3, fill: col, class: 'hit' }); bindTip(r, q.k + ' · Clase: ' + q.cls + ' · Demoradas: ' + fInt.format(q.dem) + ' · Abandonadas: ' + fInt.format(q.ab) + ' · Acumulado: ' + fPct.format(q.cum) + ' · Clic: filtrar skill', col); r.addEventListener('click', function () { toggle('serv', q.k); }); svg.appendChild(r); svg.appendChild(s('text', { x: L + i * bw + bw / 2, y: T + H + 13, 'text-anchor': 'middle', class: 'ax', 'font-size': 9.5 }, q.k.replace(/^GABSSA_/, '').slice(0, Math.max(4, Math.floor(bw / 6))))); });
    svg.appendChild(s('path', { d: smooth(show.map(function (q, i) { return [L + i * bw + bw / 2, T + H - q.cum * H]; })), fill: 'none', stroke: '#16203a', 'stroke-width': 2 }));
    svg.appendChild(s('line', { x1: L, x2: L + W, y1: T + H * 0.2, y2: T + H * 0.2, stroke: C.s8, 'stroke-dasharray': '4 3' })); svg.appendChild(s('text', { x: L + W + 4, y: T + H * 0.2 + 4, 'font-size': 10, fill: C.s8 }, '80%'));
    body.appendChild(svg);
  }
  function spcData() {
    // Carta p' de Laney: con miles de llamadas por mes la carta p clásica marca casi todo fuera; se corrige la sobredispersión.
    var c = closed(), ms = c.ms.filter(function (k) { return c.by[k].rec >= 50; }), n = 0, x = 0;
    ms.forEach(function (k) { n += c.by[k].rec; x += c.by[k].ab5; }); var p = n ? x / n : 0;
    var z = ms.map(function (k) { var o = c.by[k], sd = Math.sqrt(p * (1 - p) / o.rec) || 1; return (o.ab5 / o.rec - p) / sd; }), mr = 0;
    for (var i = 1; i < z.length; i++) mr += Math.abs(z[i] - z[i - 1]); var sz = z.length > 1 ? (mr / (z.length - 1)) / 1.128 : 1; if (!isFinite(sz) || sz <= 0) sz = 1;
    return { p: p, sz: sz, pts: ms.map(function (k) { var o = c.by[k], sd = Math.sqrt(p * (1 - p) / o.rec) * sz, v = o.ab5 / o.rec, ucl = Math.min(1, p + 3 * sd), lcl = Math.max(0, p - 3 * sd); return { m: k, v: v, ucl: ucl, lcl: lcl, out: v > ucl || v < lcl, up: v > ucl }; }) };
  }
  function renderSPC() {
    var body = bodyOf('pSPC', 'llamadas'); if (!body) return;
    var d = spcData(); if (d.pts.length < 3) { msg(body, 'Se necesitan 3 meses cerrados.'); return; }
    body.appendChild(legend([['% abandono >5 s', '#16203a'], ['Promedio', C.s1], ['Banda ±3σ', '#dbe7f7'], ['Fuera de control', C.s8]]));
    var z = dims(body, 150), L = 44, T = 10, B = 24, W = z.w - L - 12, H = z.h - T - B - 22, n = d.pts.length;
    var svg = s('svg', { width: z.w, height: H + T + B, role: 'img', 'aria-label': 'Carta p del abandono' });
    var hi = Math.max.apply(null, d.pts.map(function (p) { return Math.max(p.v, p.ucl); })) * 1.1 || 0.1; axisPct(svg, L, W, T, H, 0, hi, hi / 4);
    var X = function (i) { return L + (n === 1 ? W / 2 : i * W / (n - 1)); }, Y = function (v) { return T + H - v / hi * H; };
    var band = d.pts.map(function (p, i) { return [X(i), Y(p.ucl)]; }).concat(d.pts.slice().reverse().map(function (p, i) { return [X(n - 1 - i), Y(p.lcl)]; }));
    svg.appendChild(s('path', { d: 'M' + band.map(function (p) { return p.join(','); }).join(' L') + ' Z', fill: '#dbe7f7' }));
    svg.appendChild(s('line', { x1: L, x2: L + W, y1: Y(d.p), y2: Y(d.p), stroke: C.s1, 'stroke-dasharray': '5 4', 'stroke-width': 1.5 }));
    svg.appendChild(s('path', { d: 'M' + d.pts.map(function (p, i) { return X(i) + ',' + Y(p.v); }).join(' L'), fill: 'none', stroke: '#16203a', 'stroke-width': 2 }));
    d.pts.forEach(function (p, i) { var c = s('circle', { cx: X(i), cy: Y(p.v), r: p.out ? 6 : 4, fill: p.out ? C.s8 : '#16203a', stroke: '#fff', 'stroke-width': 1.5, class: 'hit' }); bindTip(c, mesLabel(p.m, true) + ' · Abandono >5 s: ' + fPct.format(p.v) + ' · Promedio: ' + fPct.format(d.p) + ' · Límites: ' + fPct.format(p.lcl) + ' – ' + fPct.format(p.ucl) + (p.out ? ' · FUERA DE CONTROL' : ''), p.out ? C.s8 : '#16203a'); svg.appendChild(c); svg.appendChild(s('text', { x: X(i), y: T + H + 15, 'text-anchor': 'middle', class: 'ax', 'font-size': 10 }, mshort(p.m, i === 0))); });
    body.appendChild(svg);
  }

  // ================= Guía =================
  var GUIDE = {
    filtros: { t: 'Filtros', q: 'Arriba eliges mes, campaña (ATC o BRADES Retención, una a la vez) y cartera. Con una cartera elegida, las gráficas por cartera muestran su detalle por asesor.', l: 'Cada clic agrega un filtro a la barra "Filtros activos".', h: 'Toca la × para quitar uno o "Limpiar todo".', sel: '.filters' },
    pXDir: { t: 'Resumen de dirección', q: 'El mes en 4 indicadores y 4 frases calculadas.', l: 'Verde ≥95%, amarillo ≥90%, rojo <90% de nivel de servicio (glosario).', h: 'Lee Situación → Por qué → Riesgo → Decisión.', sel: '#pXDir' },
    pTrend: { t: 'Nivel de servicio por mes', q: 'Barras = llamadas recibidas; línea = % atendidas a tiempo.', l: 'Punteada amarilla = meta 90%, verde = 95%.', h: 'Clic en un mes para filtrar todo el tablero.', sel: '#pTrend' },
    pCamp: { t: 'NS por cartera', q: 'Qué cartera contesta a tiempo y cuál no. Con una cartera elegida, muestra el NS de cada uno de sus asesores.', l: 'Barra más larga = mejor NS; color = semáforo; punteada = meta 90%.', h: 'Clic en una cartera para ver su detalle por asesor; clic en un asesor abre su ficha.', sel: '#pCamp' },
    pEspera: { t: 'Tiempo de espera', q: 'Cuánto esperaron las llamadas antes de ser atendidas o colgar.', l: 'Verde = rápido; rojo = más de 1 minuto.', h: 'Clic en un tramo para filtrar.', sel: '#pEspera' },
    pEnc: { t: 'Encuestas', q: 'NPS y FCR por cartera; con una cartera elegida, por asesor (5+ encuestas).', l: 'NPS = % promotores − % detractores, con la escala de cada campaña.', h: 'Atiende primero lo que está en rojo; clic en un asesor abre su ficha.', sel: '#pEnc' },
    pMapa: { t: 'Mapa de skills', q: 'Cada bloque es un skill; tamaño = llamadas. Con una cartera elegida, cada bloque es un asesor; tamaño = atendidas.', l: 'Color = semáforo de nivel de servicio.', h: 'Bloques grandes en rojo = prioridad.', sel: '#pMapa' },
    pXOp: { t: 'Prioridades de operación', q: 'Qué corregir hoy, ordenado por impacto.', l: 'Prioridad 1 es la más urgente.', h: 'Repártelas en la junta del día.', sel: '#pXOp' },
    pMatrix: { t: 'Matriz de skills', q: 'Volumen contra nivel de servicio. Con una cartera elegida, cada burbuja es un asesor.', l: 'Zona roja = debajo de meta; burbuja grande = muchas abandonadas (por asesor: muchas demoradas).', h: 'Empieza por las burbujas grandes en la zona roja.', sel: '#pMatrix' },
    pServ: { t: 'Tabla de skills', q: 'Indicadores por skill; con una cartera elegida, por asesor de esa cartera.', l: 'Clic en un título ordena; clic en una fila filtra (o abre la ficha del asesor).', h: 'Ordena por NS o TMO para ver los casos a atender.', sel: '#pServ' },
    pBandas: { t: 'Atendidas y abandonadas por espera', q: 'A partir de cuántos segundos cuelga la gente.', l: 'A la derecha de la línea = demoradas (>20 s).', h: 'Si el rojo crece después de 20 s, falta gente en cola.', sel: '#pBandas' },
    pTmo: { t: 'Composición del TMO', q: 'De qué se compone la duración de la llamada, por cartera; con una cartera elegida, por asesor.', l: 'Azul conversación, amarillo espera, morado poscierre.', h: 'Mucho morado = poscierre largo: revisar captura.', sel: '#pTmo' },
    pAsa: { t: 'ASA y abandono', q: 'Espera promedio y % abandono mes a mes.', l: 'Líneas punteadas = 20 s y 30 s.', h: 'Si suben juntas, revisar plantilla.', sel: '#pAsa' },
    pGList: { t: 'Lista de asesores', q: 'Asesores por nombre, ordenados por atendidas.', l: 'Punto = TMO contra la mediana del equipo.', h: 'Clic para ver su ficha.', sel: '#pGList' },
    kpisG: { t: 'Ficha del asesor', q: 'Resumen para coaching.', l: 'Percentil contra asesores con 30+ atendidas.', h: 'Usa el plan de acción como agenda.', sel: '#kpisG' },
    pGScatter: { t: 'El equipo de un vistazo', q: 'Cada punto es un asesor.', l: 'Derecha = más atendidas; arriba = TMO más largo.', h: 'Puntos arriba a la izquierda necesitan apoyo.', sel: '#pGScatter' },
    pGTrend: { t: 'Evolución del asesor', q: 'Atendidas y TMO por mes.', l: 'Naranja = asesor; gris punteado = equipo.', h: 'Si el naranja sube, revisar sus llamadas.', sel: '#pGTrend' },
    pGPct: { t: 'Percentiles', q: '8 métricas contra el equipo.', l: 'Franja = 50% central; raya = mediana.', h: 'Rojo = área de mejora.', sel: '#pGPct' },
    pGMix: { t: 'Composición de su TMO', q: 'En qué se le va el tiempo por llamada.', l: 'Compara contra el equipo en el tooltip.', h: 'Ataca la parte más grande.', sel: '#pGMix' },
    pExec: { t: 'Resumen ejecutivo', q: 'Mes del filtro contra meta.', l: 'Texto calculado con los datos.', h: 'Léelo en 30 segundos.', sel: '#pExec' },
    pBridge: { t: 'Puente del nivel de servicio', q: 'Por qué cambió el NS contra el mes anterior.', l: 'Mezcla = cambió el peso de las campañas (o de los asesores, con una cartera elegida); cada barra = desempeño de una campaña o asesor.', h: 'Ataca la barra roja más grande.', sel: '#pBridge' },
    pFcst: { t: 'Pronóstico de llamadas', q: 'Cuántas llamadas se esperan en 3 meses.', l: 'Punteado = estimado; banda = rango 80%.', h: 'Úsalo para planear plantilla; es estimación.', sel: '#pFcst' },
    pSim: { t: 'Simulador', q: '¿Cuánto vale mejorar?', l: 'Mueve los controles.', h: 'Úsalo para justificar acciones.', sel: '#pSim' },
    pCohort: { t: '¿A tiempo, mes a mes?', q: 'Una barra por mes con las llamadas atendidas: verde a tiempo (≤20 s), amarillo tarde (21-60 s), rojo muy tarde (>60 s).', l: 'El número grande es el % a tiempo (= nivel de servicio): verde ≥95%, amarillo ≥90%, rojo <90%. La punteada es la meta de 90%: el verde debe llegar hasta ella. Mes más reciente arriba; * = mes en curso.', h: 'Busca meses donde el verde no alcanza la punteada; pasa el mouse para ver las 5 bandas de espera y clic para filtrar el mes.', sel: '#pCohort' },
    pPareto: { t: 'Pareto de skills', q: 'Dónde se concentran demoradas y abandonadas. Con una cartera elegida, las demoradas por asesor.', l: 'A = los que suman el 80%.', h: 'Enfoca la plantilla en los A.', sel: '#pPareto' },
    pSPC: { t: 'Gráfico de control', q: 'Si el abandono de un mes fue normal o no.', l: 'Punto rojo fuera de la banda = alerta.', h: 'Investiga solo los puntos rojos.', sel: '#pSPC' }
  };
  var TOURS = { dir: ['filtros', 'pXDir', 'pTrend', 'pCamp', 'pEspera', 'pEnc', 'pMapa'], op: ['filtros', 'pXOp', 'pMatrix', 'pServ', 'pBandas', 'pTmo', 'pAsa'], gest: ['pGList', 'kpisG', 'pGScatter', 'pGTrend', 'pGPct', 'pGMix'], ana: ['pExec', 'pBridge', 'pFcst', 'pSim', 'pCohort', 'pPareto', 'pSPC'] };

  function boot() {
    // Ítem 32 (Impeccable Animate, continuidad): el cambio de pestaña va con
    // View Transitions cuando el navegador las tiene; si no, render directo.
    viewTabs().forEach(function (b) { b.addEventListener('click', function () { state.view = b.getAttribute('data-v'); if (document.startViewTransition) { try { document.startViewTransition(function () { render(); }); return; } catch (e) { /* sin transiciones: render directo */ } } render(); }); });
    $('btnGuide').addEventListener('click', function () { openGuide(); });
    addHelpButtons();
    $('gSearch').addEventListener('input', function () { renderGestView(); });
    $('fMes').addEventListener('change', function (e) { state.mes = e.target.value; render(); });
    $('fCamp').addEventListener('change', function (e) { state.camp = e.target.value; render(); });
    $('fLinea').addEventListener('change', function (e) { state.linea = e.target.value || LINEA0; state.camp = ''; state.sel.serv = ''; render(); });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { document.body.classList.add('noanim'); render(); setTimeout(function () { document.body.classList.remove('noanim'); }, 50); }, 120); });
    // La barra de primer uso de Hallmark (.hm-hint) se inyecta fuera del flujo
    // de render (al DOMContentLoaded) y puede aparecer DESPUÉS del primer
    // render: la vista se encoge ~58 px y las gráficas ya medidas quedan
    // 13–29 px más altas que su cuerpo (etiquetas de abajo recortadas). Lo
    // mismo al descartarla: la vista crece y las gráficas quedan chicas.
    // render() ya vuelve a dibujar banner/fbar antes de medir, pero el hint
    // no pasa por ahí: observar los hijos de #app y volver a renderizar
    // cuando uno aparece o desaparece. render() no inserta ni quita hijos
    // de #app (solo cambia `hidden`), así que no hay bucle.
    var mo, moT; if (window.MutationObserver) { mo = new MutationObserver(function () { clearTimeout(moT); moT = setTimeout(function () { document.body.classList.add('noanim'); render(); setTimeout(function () { document.body.classList.remove('noanim'); }, 50); }, 60); }); mo.observe($('app'), { childList: true }); }
    if (!window.tableau || !tableau.extensions) { $('sub').textContent = 'No se cargó la API de extensiones de Tableau.'; return; }
    tableau.extensions.initializeAsync().then(function () {
      try { var wn = tableau.extensions.worksheetContent.worksheet.name || ''; if (/operaci/i.test(wn)) state.view = 'op'; else if (/asesor|gestor/i.test(wn)) state.view = 'gest'; else if (/an[aá]lisis/i.test(wn)) state.view = 'ana'; } catch (e) { /* Dirección */ }
      // Piso en vivo y tableros Portada / Piso 3D (src/piso-vivo.js): expone la lista
      // de fuentes y avisa que la API ya está lista.
      window.__daDS = getDataSources; window.__daState = state;
      try { window.dispatchEvent(new Event('da-listo')); } catch (e) { /* sin piso-vivo */ }
      return Promise.all(ORDER.map(load));
    }).catch(function (err) { $('sub').textContent = 'No se pudo iniciar la extensión: ' + ((err && err.message) || err); });
  }
  boot();
})();
