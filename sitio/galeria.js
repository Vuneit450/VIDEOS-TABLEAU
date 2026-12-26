// Galería de videos: pinta las tarjetas de la lista MANUALES (index.html) y abre el reproductor.
(() => {
  const $ = (id) => document.getElementById(id);
  const modal = $('modal'), reproductor = $('reproductor'), avisoError = $('error-video'), botonSonido = $('sonido');

  const esDeMarca = (m) => /\/BINATSA[^/]*$/i.test(m.video);
  // Los scripts que publican nombran los videos de marca "BINATSA TEMA": ahí no se repite BINATSA.
  const titulo = (m) => !esDeMarca(m) ? 'Manual ' + m.nombre : /^BINATSA\b/i.test(m.nombre) ? m.nombre : 'BINATSA · ' + m.nombre;
  // Los videos nuevos entran con id "manual-<cliente>": así abren con ?v=<cliente> y con ?v=manual-<cliente>.
  const clave = (id) => id.toLowerCase().replace(/^manual-/, '');

  function tarjeta(m) {
    const boton = document.createElement('button');
    boton.className = 'card';
    boton.type = 'button';
    boton.setAttribute('aria-label', (esDeMarca(m) ? 'Ver video ' : 'Ver manual ') + m.nombre);
    boton.onclick = () => abrir(m);

    const portada = document.createElement('span');
    portada.className = 'thumb';
    if (m.portada) {
      portada.style.backgroundImage = `url("${encodeURI(m.portada)}")`;
      portada.classList.add('con-portada');
    }
    const play = document.createElement('span');
    play.setAttribute('aria-hidden', 'true');
    portada.append(play);

    const nombre = document.createElement('span');
    nombre.className = 'name';
    nombre.textContent = m.nombre;

    boton.append(portada, nombre);
    const li = document.createElement('li');
    li.append(boton);
    return li;
  }

  const extras = $('extras'), pestanas = $('pestanas'), panel = $('panel'), botonSeguir = $('seguir');
  // Capítulos, subtítulos y lo demás salen de sitio/datos.js. Un video sin datos se ve como siempre.
  const todos = typeof DATOS === 'undefined' ? {} : DATOS;
  const datosDe = (m) => Object.hasOwn(todos, clave(m.id)) ? todos[clave(m.id)] : null;
  let video = null, datos = null, desde = 0, hasta = null, pintados = {};

  const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const el = (etiqueta, propiedades = {}, ...hijos) => {
    const e = Object.assign(document.createElement(etiqueta), propiedades);
    e.append(...hijos);
    return e;
  };
  const enlace = (m, t, fin) => `${location.origin}${location.pathname}?v=${clave(m.id)}&t=${Math.floor(t)}${fin ? `&fin=${Math.ceil(fin)}` : ''}`;

  async function copiar(texto, boton) {
    // El texto original se guarda una vez: con dos toques seguidos, el botón se quedaba en «Copiado».
    boton.dataset.antes ??= boton.textContent;
    try {
      await navigator.clipboard.writeText(texto);
      boton.textContent = 'Copiado';
    } catch {
      prompt('Copia este texto:', texto);
    }
    setTimeout(() => { boton.textContent = boton.dataset.antes; }, 1500);
  }

  // Va al segundo "t"; con "fin" reproduce solo hasta ahí.
  function ir(t, fin = null) {
    desde = t;
    hasta = fin > t ? fin : null;
    botonSeguir.hidden = true;
    if (reproductor.error) { avisoError.hidden = true; reproductor.load(); }   // falló la carga: se intenta otra vez
    reproductor.currentTime = t;
    reproducir();
  }

  // Una fila: el minuto (salta ahí) y un botón para copiar el enlace.
  function fila(texto, t, fin) {
    const saltar = el('button', { type: 'button', className: 'saltar' }, el('span', { className: 'minuto', textContent: reloj(t) }), el('span', { textContent: texto }));
    saltar.onclick = () => { ir(t, fin); reproductor.scrollIntoView({ block: 'nearest' }); };
    const boton = el('button', { type: 'button', className: 'copiar', textContent: 'Copiar enlace' });
    boton.setAttribute('aria-label', 'Copiar enlace: ' + texto);
    boton.onclick = () => copiar(enlace(video, t, fin), boton);
    return el('li', {}, saltar, boton);
  }

  // Examen: el resultado se guarda solo en este dispositivo. La página es pública y sin servidor:
  // no puede registrar quién vio el video ni comprobar quién contestó.
  // Lo guardado puede estar dañado o ser de otra versión: si no tiene la forma esperada, es como si no hubiera nada.
  const guardado = (id) => {
    try {
      const r = JSON.parse(localStorage.getItem('examen:' + id));
      const valido = typeof r?.nombre === 'string' && typeof r.fecha === 'string' && Number.isInteger(r.total)
        && Number.isInteger(r.aciertos) && r.aciertos >= 0 && r.aciertos <= r.total;
      return valido ? r : null;
    } catch { return null; }
  };
  const guardar = (id, r) => { try { localStorage.setItem('examen:' + id, JSON.stringify(r)); } catch { /* sin almacenamiento */ } };

  function constancia(m, r) {
    return ['CONSTANCIA DE EXAMEN · BINATSA', `Video: ${titulo(m)}`, `Nombre (escrito por quien contestó): ${r.nombre || 'sin nombre'}`,
      `Aciertos: ${r.aciertos} de ${r.total}`, `Fecha: ${r.fecha}`, '',
      'Generada en este dispositivo. No está verificada ni se registra en ningún servidor.'].join('\n')
      .replace(/[\ud800-\udfff]/gu, '\ufffd');   // medio emoji suelto: encodeURIComponent fallaría
  }

  function cajaConstancia(m, r) {
    const texto = constancia(m, r);
    const copiarla = el('button', { type: 'button', className: 'copiar', textContent: 'Copiar constancia' });
    copiarla.onclick = () => copiar(texto, copiarla);
    const bajar = el('a', { className: 'copiar', textContent: 'Descargar constancia', download: `constancia-${clave(m.id)}.txt`,
      href: 'data:text/plain;charset=utf-8,' + encodeURIComponent('\ufeff' + texto) });
    return el('div', { className: 'constancia' }, el('pre', { textContent: texto }), el('div', { className: 'acciones' }, copiarla, bajar));
  }

  function examen() {
    const m = video, id = clave(m.id), preguntas = datos.examen, previo = guardado(id);
    const nombre = el('input', { type: 'text', maxLength: 60, value: previo?.nombre || '' });
    const resultado = el('div', { className: 'resultado' });
    resultado.setAttribute('role', 'status');
    const bloques = preguntas.map(([pregunta, opciones], i) => el('fieldset', {},
      el('legend', { textContent: `${i + 1}. ${pregunta}` }),
      ...opciones.map((o, j) => el('label', {}, el('input', { type: 'radio', name: 'p' + i, value: j, required: true }), el('span', { textContent: o }))),
      el('p', { className: 'explica', hidden: true })));
    const forma = el('form', { className: 'examen' },
      el('p', { textContent: 'El resultado se guarda solo en este dispositivo: nadie más lo ve y no queda registro de quién vio el video.' }),
      el('label', { className: 'nombre' }, el('span', { textContent: 'Tu nombre (para la constancia)' }), nombre),
      ...bloques, el('button', { type: 'submit', className: 'calificar', textContent: 'Calificar' }), resultado);
    forma.onsubmit = (e) => {
      e.preventDefault();
      let aciertos = 0;
      preguntas.forEach(([, , correcta, explicacion, t], i) => {
        const bien = Number(forma.elements['p' + i].value) === correcta;
        if (bien) aciertos++;
        const nota = bloques[i].querySelector('.explica');
        const ver = el('button', { type: 'button', className: 'copiar', textContent: `Ver en el video (${reloj(t)})` });
        ver.onclick = () => { ir(t); reproductor.scrollIntoView({ block: 'nearest' }); };
        nota.replaceChildren((bien ? 'Correcto. ' : 'No. ') + explicacion + ' ', ver);
        nota.classList.toggle('mal', !bien);
        nota.hidden = false;
      });
      const r = { nombre: nombre.value.trim(), aciertos, total: preguntas.length, fecha: new Date().toLocaleDateString('es-MX') };
      const aprobado = aciertos >= Math.ceil(preguntas.length * 0.8);
      resultado.replaceChildren(el('p', {}, el('strong', { textContent: `${aciertos} de ${preguntas.length}. ${aprobado ? 'Aprobado.' : 'Revisa las respuestas e inténtalo otra vez.'}` })));
      if (aprobado) { guardar(id, r); resultado.append(cajaConstancia(m, r)); }
      resultado.scrollIntoView({ block: 'nearest' });
    };
    if (previo) resultado.append(el('p', { textContent: 'Ya lo aprobaste en este dispositivo.' }), cajaConstancia(m, previo));
    return forma;
  }

  const PANELES = [
    ['Capítulos', () => datos.capitulos.length, () => el('ol', { className: 'lista' }, ...datos.capitulos.map(([t, nombre]) => fila(nombre, t)))],
    // Preguntas frecuentes: cada una reproduce solo su tramo (no hay archivos aparte).
    ['Preguntas', () => datos.preguntas.length, () => el('ul', { className: 'lista' }, ...datos.preguntas.map(([pregunta, t, fin]) => fila(`${pregunta} (${Math.round(fin - t)} s)`, t, fin)))],
    ['Examen', () => datos.examen.length, examen],
  ];

  function mostrar(nombre) {
    const [, , pintar] = PANELES.find((p) => p[0] === nombre);
    // Cada pestaña se pinta una vez por video: al ir y volver no se borran las respuestas del examen.
    panel.replaceChildren(pintados[nombre] ??= pintar());
    for (const b of pestanas.children) b.setAttribute('aria-pressed', b.textContent === nombre);
  }

  function pintarExtras() {
    const visibles = datos ? PANELES.filter((p) => p[1]()) : [];
    extras.hidden = !visibles.length;
    pestanas.replaceChildren(...visibles.map(([nombre]) => el('button', { type: 'button', textContent: nombre, onclick: () => mostrar(nombre) })));
    panel.replaceChildren();
    pintados = {};
    if (visibles.length) mostrar(visibles[0][0]);
  }

  // Videos fuera del repositorio (sitio/fuente.js). GitHub queda de respaldo: si la copia de aquí
  // cambió de tamaño (video reemplazado) o la otra falla, se usa la de aquí.
  const externas = new Map();
  for (const [ruta, { url, bytes }] of Object.entries(typeof FUENTE_VIDEOS === 'undefined' ? {} : FUENTE_VIDEOS)) {
    externas.set(ruta, url);
    fetch(encodeURI(ruta), { method: 'HEAD' })
      .then((r) => { const largo = r.headers.get('content-length'); if (r.ok && largo && Number(largo) !== bytes) externas.delete(ruta); })
      .catch(() => {});
  }

  function quitarSubtitulos() {
    for (const pista of reproductor.querySelectorAll('track')) pista.remove();
  }

  function reproducir() {
    // Solo si el navegador bloquea el audio al reproducir solo, arranca en silencio y ofrece activarlo.
    // Cerrar antes de que cargue también rechaza play(), pero con AbortError: ahí no se silencia nada.
    reproductor.play().catch((e) => {
      if (e.name !== 'NotAllowedError' || !modal.open) return;
      reproductor.muted = true;
      botonSonido.hidden = false;
      reproductor.play().catch(() => {});
    });
  }

  function abrir(m, t = 0, fin = null) {
    video = m;
    datos = datosDe(m);
    desde = t;
    hasta = fin > t ? fin : null;
    $('titulo-video').textContent = titulo(m);
    avisoError.hidden = botonSonido.hidden = botonSeguir.hidden = true;
    reproductor.muted = false;
    reproductor.src = externas.get(m.video) || encodeURI(m.video);
    quitarSubtitulos();
    if (datos) {
      // Apagados de origen: el video ya trae el texto en la imagen. Se activan en los controles.
      reproductor.append(el('track', { kind: 'subtitles', srclang: 'es', label: 'Español', src: `subtitulos/${clave(m.id)}.vtt` }));
    }
    pintarExtras();
    if (!modal.open) modal.showModal();
    modal.scrollTop = $('caja').scrollTop = 0;
    if (t) reproductor.currentTime = t;
    reproducir();
  }

  // <dialog> cierra con Esc, atrapa el foco y lo devuelve a la tarjeta por su cuenta.
  modal.addEventListener('close', () => {
    if (modal.open) return;   // el aviso llega con retraso: si ya se abrió otro video, no se le quita
    reproductor.pause();
    quitarSubtitulos();
    panel.replaceChildren();
    pintados = {};
    hasta = null;
    reproductor.removeAttribute('src');
    reproductor.load();
  });
  reproductor.addEventListener('error', () => {
    if (!reproductor.hasAttribute('src')) return;
    if (externas.get(video.video) !== reproductor.getAttribute('src')) { avisoError.hidden = false; return; }
    externas.delete(video.video);
    const t = reproductor.currentTime || desde;
    reproductor.src = encodeURI(video.video);
    if (t) reproductor.currentTime = t;
    reproducir();
  });
  // Si el video se reemplazó, sus tiempos ya no sirven: se esconden capítulos, subtítulos y lo demás.
  reproductor.addEventListener('loadedmetadata', () => {
    // Un enlace que apunta más allá del final empieza desde el principio (si no, saltaba al final y abría el examen).
    if (desde >= reproductor.duration) { desde = 0; hasta = null; reproductor.currentTime = 0; }
    if (!datos || Math.abs(reproductor.duration - datos.duracion) < 1.5) return;
    datos = null;
    hasta = null;
    quitarSubtitulos();
    pintarExtras();
  });
  // Si la persona se salió del tramo por su cuenta, ya no se le detiene.
  reproductor.addEventListener('seeking', () => {
    if (hasta !== null && (reproductor.currentTime < desde - 2 || reproductor.currentTime > hasta + 2)) hasta = null;
  });
  reproductor.addEventListener('timeupdate', () => {
    if (hasta === null || reproductor.seeking || reproductor.currentTime < hasta) return;
    hasta = null;
    reproductor.pause();
    botonSeguir.hidden = false;
  });
  // Al terminar el video se abre el examen (sin mover el foco ni borrar lo ya contestado).
  reproductor.addEventListener('ended', () => {
    if (datos?.examen.length && !panel.querySelector('.examen')) mostrar('Examen');
  });
  reproductor.addEventListener('play', () => { botonSeguir.hidden = true; });
  botonSeguir.onclick = () => { botonSeguir.hidden = true; reproducir(); reproductor.focus(); };
  botonSonido.onclick = () => { reproductor.muted = false; reproductor.focus(); };
  // También se quita si el sonido se activa con los controles del video.
  reproductor.addEventListener('volumechange', () => { if (!reproductor.muted) botonSonido.hidden = true; });
  $('cerrar').onclick = () => modal.close();
  // Cierra al tocar fuera, pero no al arrastrar desde adentro (p. ej. al seleccionar el nombre en el examen).
  let empezoFuera = false;
  modal.addEventListener('pointerdown', (e) => { empezoFuera = e.target === modal; });
  modal.onclick = (e) => { if (e.target === modal && empezoFuera) modal.close(); };

  for (const m of MANUALES) $(esDeMarca(m) ? 'lista-binatsa' : 'lista-manuales').append(tarjeta(m));

  // Buscador: en el nombre de cada video, sus capítulos y lo que se dice, sin importar acentos.
  const simple = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const entrada = (m) => ([t, texto]) => ({ m, t, texto, buscable: simple(texto) });
  const indice = [...MANUALES.map((m) => entrada(m)([0, titulo(m)])), ...MANUALES.flatMap((m) => {
    const d = datosDe(m);
    return d ? [...d.capitulos, ...d.texto].map(entrada(m)) : [];
  })];
  function buscar() {
    const palabras = simple($('buscar').value).split(/\s+/).filter(Boolean);
    const hallados = palabras.join('').length < 3 ? null : indice.filter((r) => palabras.every((p) => r.buscable.includes(p)));
    $('resultados').hidden = !hallados?.length;
    $('cuenta-resultados').textContent = !hallados ? '' : !hallados.length ? 'Sin resultados.' : hallados.length > 30 ? `30 de ${hallados.length} resultados; escribe más para afinar.` : `${hallados.length} resultado${hallados.length > 1 ? 's' : ''}.`;
    $('resultados').replaceChildren(...(hallados || []).slice(0, 30).map((r) => {
      const b = el('button', { type: 'button', className: 'saltar', onclick: () => abrir(r.m, r.t) },
        el('span', { className: 'minuto', textContent: reloj(r.t) }), el('span', {}, el('strong', { textContent: r.m.nombre + ': ' }), r.texto));
      return el('li', {}, b);
    }));
  }
  $('buscador').hidden = !indice.length;
  $('buscar').addEventListener('input', buscar);
  $('buscador').onsubmit = (e) => { e.preventDefault(); $('resultados').querySelector('button')?.focus(); };

  // Enlace directo: ?v=tiktok (o #tiktok) abre ese video al cargar, y #tiktok también con la página ya abierta.
  // Con &t=90 empieza en ese segundo y con &fin=120 reproduce solo ese tramo.
  const parametros = new URLSearchParams(location.search);
  const buscarVideo = (id) => MANUALES.find((m) => clave(m.id) === clave(id.trim()));
  const inicial = buscarVideo(parametros.get('v') || location.hash.slice(1));
  // Number() acepta «Infinity» y «1e999», y currentTime no: cuentan como tiempo mal escrito.
  const segundo = (nombre) => { const s = Number(parametros.get(nombre)); return Number.isFinite(s) && s > 0 ? s : 0; };
  if (inicial) abrir(inicial, segundo('t'), segundo('fin') || null);
  window.addEventListener('hashchange', () => {
    const m = buscarVideo(location.hash.slice(1));
    if (m) abrir(m);
  });
})();
