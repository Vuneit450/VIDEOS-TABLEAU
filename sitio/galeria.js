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

  function abrir(m) {
    $('titulo-video').textContent = titulo(m);
    avisoError.hidden = botonSonido.hidden = true;
    reproductor.muted = false;
    reproductor.src = encodeURI(m.video);
    modal.showModal();
    // Solo si el navegador bloquea el audio al reproducir solo, arranca en silencio y ofrece activarlo.
    // Cerrar antes de que cargue también rechaza play(), pero con AbortError: ahí no se silencia nada.
    reproductor.play().catch((e) => {
      if (e.name !== 'NotAllowedError' || !modal.open) return;
      reproductor.muted = true;
      botonSonido.hidden = false;
      reproductor.play().catch(() => {});
    });
  }

  // <dialog> cierra con Esc, atrapa el foco y lo devuelve a la tarjeta por su cuenta.
  modal.addEventListener('close', () => {
    reproductor.pause();
    reproductor.removeAttribute('src');
    reproductor.load();
  });
  reproductor.addEventListener('error', () => { if (reproductor.hasAttribute('src')) avisoError.hidden = false; });
  botonSonido.onclick = () => { reproductor.muted = false; reproductor.focus(); };
  // También se quita si el sonido se activa con los controles del video.
  reproductor.addEventListener('volumechange', () => { if (!reproductor.muted) botonSonido.hidden = true; });
  $('cerrar').onclick = () => modal.close();
  modal.onclick = (e) => { if (e.target === modal) modal.close(); };

  for (const m of MANUALES) $(esDeMarca(m) ? 'lista-binatsa' : 'lista-manuales').append(tarjeta(m));

  // Enlace directo: ?v=tiktok (o #tiktok) abre ese video al cargar.
  const pedido = clave(new URLSearchParams(location.search).get('v') || location.hash.slice(1));
  const inicial = pedido && MANUALES.find((m) => clave(m.id) === pedido);
  if (inicial) abrir(inicial);
})();
