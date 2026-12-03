(function () {
  'use strict';
  // ===== Ítem 32 · Impeccable Animate — tesis de movimiento de la consola =====
  // Momento focal: el NS llegando a la meta 90 % — la aguja del medidor barre
  // hacia el valor al entrar (ítem 21) y la tarjeta NS suelta destellos cuando
  // el NS cruza el 90 % (ítem 26). Nada más merece autoría en esta consola.
  // Continuidad: cambio de pestaña con View Transitions (app.js, boot) y la
  // cascada de entrada del global transicion-vista; el piso no "salta".
  // Feedback: el cambio más pequeño que haga inconfundible causa y resultado —
  // press de 1 px en botones y filas, indicador de pestaña por transform.
  // Presupuesto: el movimiento es CSS/transform o LifeFX de costo muy bajo o
  // bajo; sin partículas nuevas. La medición en el teléfono queda pendiente de
  // verificación en navegador real (no se puede medir desde aquí).
  // Accesibilidad: con prefers-reduced-motion todo colapsa a un crossfade de
  // 150 ms (ítem 30, clase hm-rm); el feedback que confirma una acción no se
  // borra, solo se acorta.
  //
  // ===== Ítem 30 · Hallmark Microinteractions + Interaction and States =====
  // Carácter brisk (técnico, panel de instrumentos). Máximo tres primitivas
  // por página: press 1 px, indicador por transform, crossfade 150 ms.
  // Toast: solo fallos — la consola ya solo muestra el banner de error de
  // carga (app.js renderBanner); no hay toasts de éxito que quitar.
  // Number tick: en app.js (hallmarkTick, ítem 25). Tooltip con retardo: en
  // app.js (showTipAt, 800 ms hover / 0 ms foco). Esto de aquí es solo el
  // indicador de pestaña, el primer uso y el crossfade de reduced motion.
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Indicador de pestaña por transform (nunca por width) ----------
  function indicadorTabs() {
    var tabs = $('tabs'); if (!tabs) return;
    var ind = document.createElement('span');
    ind.className = 'hm-ind'; ind.setAttribute('aria-hidden', 'true');
    tabs.appendChild(ind);
    var colocar = function () {
      var on = tabs.querySelector('button.on'); if (!on) return;
      var r = on.getBoundingClientRect(), pr = tabs.getBoundingClientRect();
      ind.style.transform = 'translateX(' + (r.left - pr.left + (r.width - 34) / 2).toFixed(1) + 'px)';
    };
    new MutationObserver(colocar).observe(tabs, { attributes: true, subtree: true, attributeFilter: ['class'] });
    window.addEventListener('resize', colocar);
    tabs.addEventListener('click', function () { setTimeout(colocar, 0); });
    setTimeout(colocar, 0); setTimeout(colocar, 400);
  }

  // ---------- Ítem 33 · Primer uso: orientar antes que adornar ----------
  // La primera vez se muestra qué pestaña mirar primero; al descartarla (o al
  // abrir la guía) no vuelve a aparecer. Sin sonido, sin bloqueo.
  function primerUso() {
    var visto = null;
    try { visto = window.localStorage && window.localStorage.getItem('interAtcVisto'); } catch (e) { visto = '1'; }
    if (visto) return;
    var head = document.querySelector('header.top'); if (!head) return;
    var hint = document.createElement('div');
    hint.className = 'hm-hint'; hint.setAttribute('role', 'status');
    hint.textContent = 'Empieza por Dirección: el NS, el ranking por cartera y la narrativa de 3 frases.';
    var guia = document.createElement('button'); guia.type = 'button'; guia.className = 'hm-hint-btn'; guia.textContent = 'Ver guía';
    var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'hm-hint-btn'; ok.textContent = 'Entendido';
    var cerrar = function () { try { if (window.localStorage) window.localStorage.setItem('interAtcVisto', '1'); } catch (e) { /* sin almacenamiento */ } if (hint.parentNode) hint.parentNode.removeChild(hint); };
    guia.addEventListener('click', function () { var b = $('btnGuide'); if (b) b.click(); cerrar(); });
    ok.addEventListener('click', cerrar);
    hint.appendChild(guia); hint.appendChild(ok);
    head.parentNode.insertBefore(hint, head.nextSibling);
  }

  // ---------- Reduced motion como estado: crossfade de 150 ms ----------
  function syncRM() {
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (!mq) return;
    var aplicar = function () { document.body.classList.toggle('hm-rm', !!mq.matches); };
    aplicar();
    if (mq.addEventListener) mq.addEventListener('change', aplicar);
    else if (mq.addListener) mq.addListener(aplicar);
  }

  function boot() {
    indicadorTabs();
    primerUso();
    syncRM();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
