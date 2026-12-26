// Arnés de estrés: ataca la galería, los videos y los scripts con entradas hostiles y uso caótico.
//   node pruebas/estres.mjs                 (requiere Playwright, ffmpeg y python3)
//   SEMILLA=123 node pruebas/estres.mjs     repite la misma secuencia de acciones al azar
//   PWSH=/ruta/pwsh node pruebas/estres.mjs además prueba subir-videos.ps1 contra un repo simulado (o con pwsh en el PATH)
//   REPO=/otra/copia                        prueba otra copia del repo
// No publica nada y no escribe en el repo: los scripts corren en una carpeta temporal.
import { createRequire } from 'module';
import { execFile, execFileSync } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright');

const RAIZ = path.resolve(process.env.REPO || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const TEMPORAL = fs.mkdtempSync(path.join(os.tmpdir(), 'estres-'));
const TIPOS = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.vtt': 'text/vtt', '.png': 'image/png' };
const correrArchivo = promisify(execFile);
let fallas = 0, total = 0;
const revisar = (que, ok, detalle = '') => { total++; if (!ok) fallas++; console.log(`${ok ? 'OK   ' : 'FALLA'} ${que}${ok || detalle === '' ? '' : ': ' + (typeof detalle === 'string' ? detalle : JSON.stringify(detalle)).slice(0, 400)}`); };
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const datos = new Function(leer('sitio/datos.js') + ';return DATOS')();
const lista = new Function(/const MANUALES = \[[\s\S]*?\n {2}\];/.exec(leer('index.html'))[0] + ';return MANUALES')();
const clave = (m) => m.id.replace(/^manual-/, '');

// ---------- 1. Galería ----------
// El Chromium de las pruebas no reproduce H.264: cada MP4 se cambia por un WebM mínimo de la misma duración.
const sustitutos = {};
await Promise.all(lista.map(async (m) => {
  const salida = path.join(TEMPORAL, clave(m) + '.webm');
  await correrArchivo('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=s=160x90:r=2:d=${datos[clave(m)]?.duracion ?? 21}`, '-c:v', 'libvpx', '-g', '2', '-b:v', '20k', salida]);
  sustitutos['/' + m.video] = fs.readFileSync(salida);
}));
const servidor = http.createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const video = sustitutos[ruta];
  if (video) {
    const [, ini, fin] = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '') || [];
    const a = Number(ini || 0), b = fin ? Number(fin) : video.length - 1;
    res.writeHead(ini ? 206 : 200, { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-length': b - a + 1, ...(ini && { 'content-range': `bytes ${a}-${b}/${video.length}` }) });
    return res.end(video.subarray(a, b + 1));
  }
  const archivo = path.join(RAIZ, ruta === '/' ? 'index.html' : ruta), tipo = TIPOS[path.extname(archivo)];
  if (!tipo || !fs.existsSync(archivo)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': tipo });
  res.end(fs.readFileSync(archivo));
}).listen(0);
const base = `http://localhost:${servidor.address().port}/`;
const navegador = await chromium.launch();

// Cada caso usa su propio navegador limpio y falla solo: si una página lanza un error de JavaScript, el caso no pasa.
const casos = [];
const caso = (nombre, prueba, opciones = {}) => casos.push(async () => {
  const contexto = await navegador.newContext(opciones);
  const p = await contexto.newPage();
  p.setDefaultTimeout(6000);
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('dialog', (d) => { if (d.type() === 'alert') errores.push('se ejecutó código inyectado'); d.dismiss().catch(() => {}); });
  let detalle;
  try { detalle = await prueba(p); } catch (e) { detalle = e.message.split('\n')[0]; }
  if (errores.length) detalle = errores.join(' | ');
  revisar(nombre, detalle === true, detalle);
  await contexto.close();
});
const estado = (p) => p.evaluate(() => {
  const $ = (id) => document.getElementById(id), v = $('reproductor');
  return { t: v.currentTime, pausado: v.paused, abierto: $('modal').open, src: v.getAttribute('src'), pistas: v.querySelectorAll('track').length,
    seguir: !$('seguir').hidden, examen: !!document.querySelector('.examen'), aviso: !$('error-video').hidden, panel: $('panel').childElementCount };
});
const listo = (p) => p.waitForFunction(() => document.getElementById('reproductor').readyState >= 2);
const pestana = (p, nombre) => p.getByRole('button', { name: nombre, exact: true }).click();
const conv = (x, ok) => ok || x;   // true, o el estado para explicar la falla

for (const t of ['Infinity', '1e999', '-Infinity', 'NaN', '99999', '1e308', '-5', 'abc', '90s', '1:30', '%00']) {
  caso(`enlace con t=${t} abre desde el principio`, async (p) => {
    await p.goto(`${base}?v=gmf&t=${t}`); await listo(p); await p.waitForTimeout(500);
    const e = await estado(p);
    return conv(e, e.abierto && e.t < 3 && !e.pausado && !e.examen);
  });
}
for (const fin of ['Infinity', '1e999', '5', '-1', 'x']) {
  caso(`enlace con fin=${fin} no detiene el video`, async (p) => {
    await p.goto(`${base}?v=gmf&t=30&fin=${fin}`); await listo(p); await p.waitForTimeout(500);
    const e = await estado(p);
    return conv(e, e.t >= 30 && e.t < 33 && !e.pausado && !e.seguir);
  });
}
for (const v of ['<img src=x onerror=alert(1)>', '"><script>alert(1)</script>', 'javascript:alert(1)', '__proto__', 'constructor', '../../x', '%00', 'gmf%2F..%2Ftiktok', 'x'.repeat(5000)]) {
  caso(`enlace hostil ${v.slice(0, 30)} solo muestra la galería`, async (p) => {
    await p.goto(`${base}?v=${v.includes('%') ? v : encodeURIComponent(v)}`);
    const e = await estado(p);
    if (e.abierto || (await p.locator('.card').count()) !== lista.length) return e;
    await p.goto('about:blank'); await p.goto(`${base}#${v}`);
    return conv(e, !(await estado(p)).abierto);
  });
}
caso('#id con la página abierta cambia de video', async (p) => {
  await p.goto(base);
  for (const id of ['gmf', 'tiktok', 'no-existe', 'inter']) { await p.evaluate((h) => { location.hash = h; }, id); await p.waitForTimeout(250); }
  const e = await estado(p);
  return conv(e, e.abierto && /INTER/.test(e.src) && e.pistas === 1);
});
for (const velocidad of [1, 4, 16]) {
  caso(`un tramo se detiene en su final a velocidad ${velocidad}x`, async (p) => {
    const fin = 30 + velocidad * 2;
    await p.goto(`${base}?v=gmf&t=30&fin=${fin}`); await listo(p);
    await p.evaluate((x) => { document.getElementById('reproductor').playbackRate = x; }, velocidad);
    await p.locator('#seguir').waitFor();
    const e = await estado(p);
    return conv(e, e.pausado && e.t >= fin);
  });
}
caso('un tramo se detiene aunque la página se trabe', async (p) => {
  await p.goto(`${base}?v=gmf&t=30&fin=33`); await listo(p);
  await p.evaluate(() => { document.getElementById('reproductor').playbackRate = 2; const a = performance.now(); while (performance.now() - a < 3500); });
  await p.locator('#seguir').waitFor();
  return true;
});
caso('salirse del tramo a mano lo cancela', async (p) => {
  await p.goto(`${base}?v=gmf&t=30&fin=33`); await listo(p);
  await p.evaluate(() => { document.getElementById('reproductor').currentTime = 100; });
  await p.waitForTimeout(1500);
  const e = await estado(p);
  return conv(e, !e.pausado && !e.seguir && e.t > 100);
});
caso('tras fallar la carga, tocar un capítulo lo intenta otra vez', async (p) => {
  let caido = true;
  await p.route('**/*.mp4', (r) => (caido ? r.abort() : r.continue()));
  await p.goto(`${base}?v=gmf`);
  await p.locator('#error-video').waitFor();
  caido = false;
  await p.locator('#panel .saltar').nth(1).click();
  await listo(p); await p.waitForTimeout(400);
  const e = await estado(p);
  return conv(e, !e.aviso && !e.pausado && e.t > 20);
});

caso('cerrar y abrir otro al instante no deja el video vacío', async (p) => {
  await p.goto(`${base}?v=gmf`); await listo(p);
  await p.evaluate(() => { document.getElementById('cerrar').click(); document.querySelectorAll('.card')[1].click(); });
  await p.waitForTimeout(400);
  const e = await estado(p);
  return conv(e, e.abierto && e.src === lista[1].video && e.pistas === 1 && e.panel === 1);
});

// Copiar
const permisos = { permissions: ['clipboard-read', 'clipboard-write'] };
caso('«Copiar enlace» con toques repetidos recupera su texto y copia un enlace que funciona', async (p) => {
  await p.goto(`${base}?v=gmf`);
  const boton = p.locator('#panel .copiar').nth(1);
  for (let i = 0; i < 5; i++) await boton.click();
  await p.waitForTimeout(1900);
  const texto = await boton.textContent(), enlace = await p.evaluate(() => navigator.clipboard.readText());
  await p.goto(enlace); await listo(p);
  const e = await estado(p);
  return conv({ texto, enlace, e }, texto === 'Copiar enlace' && enlace.startsWith(base) && e.t >= 22 && e.t < 26);
}, permisos);

// Examen y lo guardado en el dispositivo
const guardadoDanado = { numero: '5', vacio: '{}', lista: '[]', texto: '"x"', roto: '{', nulo: 'null', 'aciertos imposibles': '{"nombre":"A","aciertos":99,"total":6,"fecha":"x"}', 'nombre que no es texto': '{"nombre":{"a":1},"aciertos":6,"total":6,"fecha":"x"}' };
for (const [nombre, valor] of Object.entries(guardadoDanado)) {
  caso(`examen guardado dañado (${nombre}): se ignora`, async (p) => {
    await p.addInitScript((v) => localStorage.setItem('examen:gmf', v), valor);
    await p.goto(`${base}?v=gmf`); await pestana(p, 'Examen');
    const n = await p.locator('.constancia').count();
    return conv(`${n} constancia(s)`, n === 0 && (await p.locator('.examen fieldset').count()) === datos.gmf.examen.length);
  });
}
caso('nombre con HTML y medio emoji: la constancia sale como texto', async (p) => {
  await p.addInitScript(() => localStorage.setItem('examen:gmf', '{"nombre":"<img src=x onerror=alert(1)>\\ud83d","aciertos":6,"total":6,"fecha":"x"}'));
  await p.goto(`${base}?v=gmf`); await pestana(p, 'Examen');
  const texto = await p.locator('.constancia pre').textContent();
  return conv(texto, texto.includes('<img src=x') && (await p.locator('.constancia img').count()) === 0);
});
const aMedias = async (p) => {
  await p.goto(`${base}?v=gmf`); await pestana(p, 'Examen');
  await p.locator('.nombre input').fill('Persona de ejemplo');
  for (const i of [0, 1, 2]) await p.locator(`input[name=p${i}]`).first().check();
};
const sigueAMedias = async (p) => {
  const x = await p.evaluate(() => [document.getElementById('modal').open, document.querySelector('.nombre input')?.value, document.querySelectorAll('.examen input:checked').length]);
  return conv(x, x[0] && x[1] === 'Persona de ejemplo' && x[2] === 3);
};
caso('cambiar de pestaña no borra el examen', async (p) => { await aMedias(p); for (const n of ['Capítulos', 'Preguntas', 'Examen', 'Examen']) await pestana(p, n); return sigueAMedias(p); });
caso('que termine el video no borra el examen', async (p) => {
  await aMedias(p); await pestana(p, 'Capítulos'); await listo(p);
  await p.evaluate(() => { const v = document.getElementById('reproductor'); v.currentTime = v.duration - 0.5; return v.play(); });
  await p.locator('.examen').waitFor();
  return sigueAMedias(p);
});
caso('seleccionar el nombre y soltar fuera no cierra ni borra el examen', async (p) => {
  await aMedias(p);
  const c = await p.locator('.nombre input').boundingBox();
  await p.mouse.move(c.x + 20, c.y + 8); await p.mouse.down(); await p.mouse.move(3, c.y + 8, { steps: 5 }); await p.mouse.up();
  return sigueAMedias(p);
}, { viewport: { width: 1280, height: 800 } });
caso('el examen de un video no aparece en otro', async (p) => {
  await aMedias(p); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  await p.evaluate(() => { location.hash = 'tiktok'; }); await p.waitForTimeout(200); await pestana(p, 'Examen');
  const leyenda = await p.locator('.examen legend').first().textContent();
  return conv(leyenda, leyenda.includes(datos.tiktok.examen[0][0]) && (await p.locator('.examen input:checked').count()) === 0);
});

// Buscador
for (const m of lista) {
  caso(`buscar el nombre de ${m.id} lo encuentra`, async (p) => {
    await p.goto(base); await p.fill('#buscar', m.nombre.toUpperCase());
    await p.locator('#resultados button').first().click();
    const e = await estado(p);
    return conv(e, e.src === m.video);
  });
}
caso('textos hostiles en el buscador', async (p) => {
  await p.goto(base);
  for (const q of ['.*', '(((', '\\', '<img src=x onerror=alert(1)>', '   ', '💥💥💥', '__proto__', 'a '.repeat(50000), 'x'.repeat(200000)]) {
    const inicio = Date.now();
    await p.fill('#buscar', q);
    await p.keyboard.press('Enter');
    if (Date.now() - inicio > 3000) return `tardó ${Date.now() - inicio} ms con ${q.slice(0, 20)}`;
    if ((await p.locator('#resultados img').count()) || (await p.locator('#resultados li').count()) > 30) return q.slice(0, 20);
  }
  return conv(p.url(), p.url() === base);
});

// Archivos caídos, almacenamiento bloqueado y pantallas
for (const f of ['datos.js', 'fuente.js', 'estilo.css']) {
  caso(`sin sitio/${f} los videos abren`, async (p) => {
    await p.route('**/sitio/' + f, (r) => r.abort());
    await p.goto(`${base}?v=gmf`); await listo(p);
    const e = await estado(p);
    return conv(e, e.abierto && (await p.locator('.card').count()) === lista.length);
  });
}
caso('con el almacenamiento bloqueado el examen funciona', async (p) => {
  await p.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqueado'); } }));
  await p.goto(`${base}?v=gmf`); await pestana(p, 'Examen');
  for (const [i, [, , bien]] of datos.gmf.examen.entries()) await p.locator(`input[name=p${i}]`).nth(bien).check();
  await p.getByRole('button', { name: 'Calificar' }).click();
  return (await p.locator('.constancia').count()) === 1;
});
caso('los elementos ocultos no se ven, aunque su estilo diga display', async (p) => {
  await p.goto(base);
  const visibles = await p.evaluate(() => [...document.querySelectorAll('[id]')].filter((e) => { const antes = e.hidden; e.hidden = true; const visto = getComputedStyle(e).display !== 'none'; e.hidden = antes; return visto; }).map((e) => e.id));
  return conv(visibles, !visibles.length);
});
for (const [width, height] of [[320, 568], [568, 320], [844, 390], [1920, 1080]]) {
  caso(`a ${width}x${height} nada se desborda`, async (p) => {
    for (const m of lista.filter((x) => datos[clave(x)])) {
      await p.goto(`${base}?v=${clave(m)}`);
      for (const n of await p.locator('#pestanas button').allTextContents()) {
        await pestana(p, n);
        const x = await p.evaluate(() => [document.documentElement, document.getElementById('caja'), document.getElementById('panel')].map((e) => e.scrollWidth - e.clientWidth));
        if (x.some((d) => d > 1)) return `${m.id} ${n} ${x}`;
      }
    }
    return true;
  }, { viewport: { width, height } });
}

// Uso caótico: acciones al azar (repetibles con SEMILLA) y, después de cada una, reglas que siempre deben cumplirse
const semilla = Number(process.env.SEMILLA) || Math.floor(Math.random() * 1e9);
const azar = (s) => () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
for (let k = 0; k < 6; k++) {
  caso(`uso caótico ${k + 1} (SEMILLA=${semilla})`, async (p) => {
    const r = azar(semilla + k), pasos = [];
    if (k % 2) await p.route('**/*.mp4', (x) => (r() < 0.3 ? x.abort() : x.continue()));   // red inestable
    await p.goto(base);
    for (let i = 0; i < 120; i++) {
      const d = [r(), r(), r()];
      const accion = await p.evaluate(([a, b, c]) => {
        const $ = (id) => document.getElementById(id), v = $('reproductor'), uno = (l) => l[Math.floor(b * l.length)];
        const abierto = $('modal').open;
        const opciones = abierto
          ? { cerrar: () => $('cerrar').click(), pestana: () => uno([...$('pestanas').children])?.click(), panel: () => uno([...$('panel').querySelectorAll('button,input,a')].filter((e) => e.tagName !== 'A'))?.click(),
            saltar: () => { v.currentTime = c * (v.duration || 100); }, final: () => { if (v.duration) v.currentTime = v.duration - 0.1; }, pausa: () => (v.paused ? v.play().catch(() => {}) : v.pause()),
            seguir: () => { if (!$('seguir').hidden) $('seguir').click(); }, velocidad: () => { v.playbackRate = [0.5, 1, 2, 16][Math.floor(c * 4)]; }, hash: () => { location.hash = uno(MANUALES).id; } }
          : { tarjeta: () => uno(document.querySelectorAll('.card')).click(), hash: () => { location.hash = uno(MANUALES).id; }, buscar: () => { $('buscar').value = uno(['cobranza', 'nivel', 'zz', 'filtro campaña', '']); $('buscar').dispatchEvent(new Event('input')); },
            resultado: () => uno([...document.querySelectorAll('#resultados button')])?.click() };
        const nombre = Object.keys(opciones)[Math.floor(a * Object.keys(opciones).length)];
        opciones[nombre]();
        return nombre;
      }, d);
      pasos.push(accion);
      await p.waitForTimeout(d[2] < 0.7 ? 5 : 60);
      // Las reglas deben cumplirse en menos de 1 s (los avisos del navegador llegan con retraso) y no volver a romperse sin otra acción.
      const revisarReglas = () => p.evaluate(() => {
        const $ = (id) => document.getElementById(id), v = $('reproductor'), m = MANUALES.find((x) => x.video === v.getAttribute('src'));
        if (!$('modal').open) { const x = [v.hasAttribute('src') && 'src', !v.paused && 'sonando', v.querySelector('track') && 'subtítulos', $('panel').childElementCount && 'panel'].filter(Boolean); return x.length ? 'cerrado, pero sigue: ' + x : ''; }
        if (!m) return 'abierto sin video';
        if (!$('titulo-video').textContent.includes(m.nombre)) return 'el título es de otro video';
        if (v.querySelectorAll('track').length > 1) return 'subtítulos repetidos';
        if ([...document.querySelectorAll('#pestanas [aria-pressed=true]')].length !== ($('extras').hidden ? 0 : 1)) return 'pestañas incoherentes';
        return '';
      });
      let mal = await revisarReglas();
      for (const fin = Date.now() + 1000; mal && Date.now() < fin; mal = await revisarReglas()) await p.waitForTimeout(20);
      if (mal) return `${mal} tras ${pasos.slice(-8).join(' > ')}`;
    }
    return true;
  });
}

// ---------- 2. Archivos: videos, portadas y subtítulos ----------
const cajas = (f) => {   // partes del MP4, en orden: «moov» antes de «mdat» deja empezar sin bajar todo
  const fd = fs.openSync(f, 'r'), largo = fs.fstatSync(fd).size, b = Buffer.alloc(16), partes = [];
  let p = 0;
  while (p + 8 <= largo && partes.length < 50) {
    fs.readSync(fd, b, 0, 16, p);
    const n = b.readUInt32BE(0) === 1 ? Number(b.readBigUInt64BE(8)) : b.readUInt32BE(0) || largo - p;
    partes.push(b.toString('latin1', 4, 8));
    if (n < 8) break;
    p += n;
  }
  fs.closeSync(fd);
  return { partes, completo: p === largo };
};
async function probarArchivos() {
  await Promise.all(lista.map(async (m) => {
    const f = path.join(RAIZ, m.video), { partes, completo } = cajas(f);
    const { stdout } = await correrArchivo('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', f]);
    const info = JSON.parse(stdout), [v, a] = ['video', 'audio'].map((t) => info.streams.find((s) => s.codec_type === t));
    revisar(`${path.basename(f)}: completo, empieza sin bajar todo y sirve en cualquier navegador`,
      completo && partes[0] === 'ftyp' && partes.indexOf('moov') < partes.indexOf('mdat') && v?.codec_name === 'h264' && v.pix_fmt === 'yuv420p' && a?.codec_name === 'aac', { partes, completo, v: v?.codec_name, a: a?.codec_name });
    const d = datos[clave(m)];
    if (d) revisar(`${m.id}: la duración medida es la del video`, Math.abs(Number(info.format.duration) - d.duracion) < 0.1, info.format.duration);
    const privados = Object.keys({ ...info.format.tags, ...v?.tags }).filter((t) => /location|gps|author|artist|comment|make|model|creation/i.test(t));
    revisar(`${path.basename(f)}: sin ubicación, autor ni otros datos en el archivo`, !privados.length, privados);
  }));
  const tiempo = (s) => { const [h, m, x] = s.split(':').map(Number); return h * 3600 + m * 60 + x; };
  for (const [id, d] of Object.entries(datos)) {
    const cues = [...leer(`subtitulos/${id}.vtt`).matchAll(/^(\d\d:[0-5]\d:[0-5]\d\.\d{3}) --> (\d\d:[0-5]\d:[0-5]\d\.\d{3})\n(.+)$/gm)];
    revisar(`subtitulos/${id}.vtt: tiempos válidos y sin código`, cues.length === d.texto.length && cues.every(([, a, b, t]) => tiempo(a) < tiempo(b) && tiempo(b) <= d.duracion + 0.1 && !/<|-->/.test(t)), `${cues.length} de ${d.texto.length}`);
  }
  // El repo es público: ni llaves ni correos personales en los archivos de texto
  const secretos = /gh[pousr]_\w{20,}|github_pat_\w+|AKIA[0-9A-Z]{16}|\bsk-[\w-]{20,}|xox[baprs]-\w+|AIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY|[\w.+-]+@(?!github\.com|users\.noreply)[\w-]+\.(?!test\b)[a-z]{2,}/;   // .test: direcciones de ejemplo
  const textos = fs.readdirSync(RAIZ, { recursive: true }).filter((f) => !f.startsWith('.git') && !f.startsWith('node_modules') && /\.(html|js|mjs|css|py|ps1|md|txt|vtt)$/.test(f));
  const conSecretos = textos.filter((f) => secretos.test(leer(f).replaceAll('Vuneit450@users.noreply.github.com', '')));
  revisar(`${textos.length} archivos de texto sin llaves ni correos`, !conSecretos.length, conSecretos);
}

// ---------- 3. Scripts de Python ----------
const mp4 = (n = 3000) => Buffer.concat([Buffer.from('\0\0\0\x18ftypisom', 'latin1'), Buffer.alloc(n, 7)]);
const correr = (programa, args, opciones = {}) => correrArchivo(programa, args, { timeout: 60000, ...opciones }).then((r) => ({ codigo: 0, texto: r.stdout + r.stderr }), (e) => ({ codigo: e.code ?? 1, texto: (e.stdout || '') + (e.stderr || '') }));
const copia = (nombre) => {
  const d = path.join(TEMPORAL, nombre);
  for (const f of ['datos', 'sitio', 'docs', 'subtitulos', 'herramientas']) fs.cpSync(path.join(RAIZ, f), path.join(d, f), { recursive: true });
  return d;
};
async function probarPython() {
  const generados = ['sitio/datos.js', 'docs/enlaces-tableau.md', ...Object.keys(datos).map((i) => `subtitulos/${i}.vtt`)];
  const foto = (d) => generados.map((f) => fs.readFileSync(path.join(d, f), 'utf8')).join('\0');
  const igual = copia('igual');
  await correr('python3', [path.join(igual, 'datos/generar.py')]);
  revisar('generar.py da justo los archivos publicados', foto(igual) === foto(RAIZ));
  const malas = { 'sin tiempos': 'solo texto', 'fin antes del inicio': '21.8 14.4 Al revés', 'fuera del video': '14.4 99999 Largo', 'tiempo imposible': 'nan inf Texto', 'fuera de orden': '0.1 0.2 Antes' };
  await Promise.all(Object.entries(malas).map(async ([nombre, linea], i) => {
    const d = copia('mala' + i), f = path.join(d, 'datos/gmf.txt'), antes = foto(d);
    const lineas = fs.readFileSync(f, 'utf8').split('\n'); lineas[2] = linea; fs.writeFileSync(f, lineas.join('\n'));
    const r = await correr('python3', [path.join(d, 'datos/generar.py')]);
    revisar(`generar.py, línea ${nombre}: dice cuál es y no escribe nada`, r.codigo !== 0 && r.texto.includes('línea 3') && !r.texto.includes('Traceback') && foto(d) === antes, r.texto.trim().split('\n').pop() || 'la aceptó');
  }));
  const rara = copia('rara'), f = path.join(rara, 'datos/gmf.txt'), lineas = fs.readFileSync(f, 'utf8').split('\n');
  lineas[2] = '14.4 59.9996 Mira --> aquí <b>x</b> & ya'; lineas.splice(3, 0, ''); lineas[0] = '\ufeff' + lineas[0];
  fs.writeFileSync(f, lineas.join('\r\n'));
  const r = await correr('python3', [path.join(rara, 'datos/generar.py')]);
  const vtt = r.codigo ? '' : fs.readFileSync(path.join(rara, 'subtitulos/gmf.vtt'), 'utf8');
  revisar('generar.py acepta BOM, CRLF, líneas vacías y símbolos, y el .vtt queda válido', vtt.includes('--> 00:01:00.000\nMira --&gt; aquí &lt;b&gt;x&lt;/b&gt; &amp; ya'), r.texto.trim().split('\n').pop() || vtt.slice(0, 300));

  const d = copia('r2'), guion = path.join(d, 'herramientas/videos_a_r2.py'), video = path.join(d, 'MANUALES-DE-USO/MANUAL-X.mp4');
  fs.mkdirSync(path.dirname(video)); fs.writeFileSync(video, mp4());
  const env = { ...process.env, WRANGLER: 'true' }, fuente = () => fs.readFileSync(path.join(d, 'sitio/fuente.js'), 'utf8'), original = fuente();
  const r2 = (bucket, dir, ...mas) => correr('python3', [guion, '--bucket=' + bucket, '--base=' + dir, ...mas], { env });
  revisar('videos_a_r2.py acepta datos buenos', (await r2('videos-publicos', 'https://videos.ejemplo.test/carpeta/')).codigo === 0);
  for (const [b, u] of [['videos', 'https://'], ['videos', 'http://x.test'], ['videos', 'https://x.test/a b'], ['videos', 'https://x.test?c=1'], ['videos', 'https://u:p@x.test'], ['videos', 'https://x.test"};alert(1)//'], ['videos', 'https://x.test\n'], ['../otro', 'https://x.test'], ['--config', 'https://x.test'], ['', 'https://x.test']]) {
    const x = await r2(b, u);
    revisar(`videos_a_r2.py rechaza bucket=${JSON.stringify(b)} base=${JSON.stringify(u)}`, x.codigo !== 0 && !x.texto.includes('Traceback'), 'lo aceptó');
  }
  const x = await r2('videos', 'https://no-existe.invalid', '--subir');
  revisar('videos_a_r2.py: si la dirección no responde, no cambia la fuente', x.codigo !== 0 && fuente() === original && !x.texto.includes('Traceback'), x.texto);
  fs.writeFileSync(video, '');
  revisar('videos_a_r2.py no sube un video vacío', (await r2('videos', 'https://x.test')).codigo !== 0);
}

// ---------- 4. subir-videos.ps1 contra un repo simulado ----------
async function probarSubida() {
  const pwsh = process.env.PWSH || 'pwsh';
  if ((await correr(pwsh, ['-NoProfile', '-c', 'exit 0'])).codigo) { console.log('AVISO sin PowerShell: no se probó subir-videos.ps1 (PWSH=/ruta/pwsh)'); return; }
  // Sin red ni esperas: contesta «s» y simula que Pages todavía no publica.
  const envoltura = path.join(TEMPORAL, 'correr.ps1');
  fs.writeFileSync(envoltura, 'param($Guion, $Lista)\nfunction Start-Sleep {}\nfunction Read-Host { "s" }\nfunction Invoke-WebRequest { throw "404" }\n$l = @(Get-Content -LiteralPath $Lista -Encoding UTF8)\n& $Guion @l\n');
  const intento = async (nombre, videos) => {
    const d = fs.mkdtempSync(path.join(TEMPORAL, 'ps-')), desc = path.join(d, 'perfil/Downloads'), pub = path.join(d, 'origen/MANUALES-DE-USO'), remoto = path.join(d, 'remoto.git');
    for (const c of [desc, pub, path.join(d, 'tmp')]) fs.mkdirSync(c, { recursive: true });
    fs.copyFileSync(path.join(RAIZ, 'index.html'), path.join(d, 'origen/index.html'));
    for (const v of ['MANUAL-GMF', 'BINATSA']) fs.writeFileSync(path.join(pub, v + '.mp4'), mp4(100));
    fs.writeFileSync(path.join(desc, 'bueno.mp4'), mp4()); fs.writeFileSync(path.join(desc, 'raro [1] ñ.mp4'), mp4());
    fs.writeFileSync(path.join(desc, 'vacio.mp4'), ''); fs.writeFileSync(path.join(desc, 'corto.mp4'), 'abc'); fs.writeFileSync(path.join(desc, 'falso.mp4'), '<html>no es un video</html>');
    fs.mkdirSync(path.join(desc, 'carpeta.mp4'));
    fs.writeFileSync(path.join(d, 'gitconfig'), `[url "file://${remoto}"]\n insteadOf = https://Vuneit450@github.com/Vuneit450/VIDEOS-TABLEAU.git\n[user]\n name = prueba\n email = prueba@localhost\n`);
    fs.writeFileSync(path.join(d, 'lista.txt'), videos.join('\n'));
    const env = { ...process.env, TEMP: path.join(d, 'tmp'), USERPROFILE: path.join(d, 'perfil'), GIT_CONFIG_GLOBAL: path.join(d, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
    const git = (...a) => execFileSync('git', a, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const origen = path.join(d, 'origen');
    git('-C', origen, 'init', '-q', '-b', 'main'); git('-C', origen, 'add', '-A'); git('-C', origen, 'commit', '-qm', 'inicio'); git('clone', '-q', '--bare', origen, remoto);
    git('-C', remoto, 'config', 'uploadpack.allowFilter', 'true'); git('-C', remoto, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
    const r = await correr(pwsh, ['-NoProfile', '-File', envoltura, path.join(RAIZ, 'subir-videos.ps1'), path.join(d, 'lista.txt')], { env });
    return { texto: r.texto.trim(), commits: Number(git('-C', remoto, 'rev-list', '--count', 'main')), archivos: git('-C', remoto, 'ls-tree', '-r', '--name-only', 'main', 'MANUALES-DE-USO/'), index: git('-C', remoto, 'show', 'main:index.html'), sobras: fs.readdirSync(path.join(d, 'tmp')).length };
  };
  const buenos = [['MANUAL-NUEVO.mp4 <= bueno.mp4', 'MANUAL-NUEVO', true], ['MANUAL-GMF.mp4 <= bueno.mp4', 'MANUAL-GMF', false], ['manual-a_b.MP4 <= raro [1] ñ.mp4', 'MANUAL-A-B', true], ['BINATSA-TEMA.mp4 <= bueno.mp4', 'BINATSA-TEMA', true]];
  const malos = ['MANUAL-GMF.mp4 <= vacio.mp4', 'MANUAL-GMF.mp4 <= corto.mp4', 'MANUAL-GMF.mp4 <= falso.mp4', 'MANUAL-GMF.mp4 <= carpeta.mp4', 'MANUAL-GMF.mp4 <= no-existe.mp4', 'MANUAL-BINATSA.mp4 <= bueno.mp4', 'MANUAL-MANUAL-X.mp4 <= bueno.mp4', 'MANUAL--.mp4 <= bueno.mp4', 'TIKTOK.mp4 <= bueno.mp4', '../../MANUAL-X.mp4 <= bueno.mp4', 'MANUAL-X$(exit).mp4 <= bueno.mp4', "MANUAL-X', video: '.mp4 <= bueno.mp4"];
  const tareas = [
    ...buenos.map(([linea, nombre, nuevo]) => async () => {
      const r = await intento(nombre, [linea]);
      revisar(`subir-videos.ps1 publica «${linea}»`, r.commits === 2 && r.archivos.includes(`/${nombre}.mp4`) && r.index.includes(`'MANUALES-DE-USO/${nombre}.mp4'`) === true && (r.index.split('\n').length === leer('index.html').split('\n').length + (nuevo ? 1 : 0)) && !r.sobras, r.texto);
    }),
    ...malos.map((linea) => async () => {
      const r = await intento('malo', [linea]);
      revisar(`subir-videos.ps1 rechaza «${linea}» sin publicar`, r.commits === 1 && r.texto.length > 0 && !r.sobras, r.texto);
    }),
  ];
  await Promise.all([0, 1].map(async () => { while (tareas.length) await tareas.shift()(); }));
}

// Todo a la vez, con pocos navegadores abiertos al mismo tiempo para no falsear los tiempos
await Promise.all([
  ...Array.from({ length: 6 }, async () => { while (casos.length) await casos.shift()(); }),
  probarArchivos(), probarPython(), probarSubida(),
]);
await navegador.close();
servidor.close();
servidor.closeAllConnections();
fs.rmSync(TEMPORAL, { recursive: true, force: true });
console.log(fallas ? `\n${fallas} falla(s) de ${total}` : `\nTodo en orden (${total} pruebas)`);
process.exitCode = fallas ? 1 : 0;
