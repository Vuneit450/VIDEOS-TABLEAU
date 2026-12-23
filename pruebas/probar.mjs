// Revisa el repo y prueba la galería en un navegador. Correr antes de subir cambios:
//   node pruebas/probar.mjs        (requiere Playwright y ffmpeg)
//   CAPTURAS=carpeta node pruebas/probar.mjs   además guarda capturas a 390 y 1280 px
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright');

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIPOS = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.vtt': 'text/vtt', '.png': 'image/png', '.mp4': 'video/mp4' };
let fallas = 0;
const revisar = (que, ok, detalle = '') => { if (!ok) fallas++; console.log(`${ok ? 'OK   ' : 'FALLA'} ${que}${ok || !detalle ? '' : ': ' + detalle}`); };
const archivos = (dir) => fs.readdirSync(path.join(RAIZ, dir)).map((f) => `${dir}/${f}`);

// Los MP4 tardan 1 s en responder, para poder cerrar el reproductor antes de que carguen.
const servidor = http.createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const archivo = path.join(RAIZ, ruta === '/' ? 'index.html' : ruta);
  const tipo = TIPOS[path.extname(archivo)];
  if (!tipo || !fs.existsSync(archivo)) { res.writeHead(404); return res.end(); }
  setTimeout(() => { res.writeHead(200, { 'content-type': tipo, 'content-length': fs.statSync(archivo).size }); if (req.method === 'HEAD') return res.end(); fs.createReadStream(archivo).pipe(res); }, tipo === 'video/mp4' ? 1000 : 0);
}).listen(0);
const base = `http://localhost:${servidor.address().port}/`;
const navegador = await chromium.launch();
const pagina = await navegador.newPage();
const errores = [];
pagina.on('pageerror', (e) => errores.push(e.message));
await pagina.goto(base);

// 1. La lista de index.html y los archivos coinciden
const lista = await pagina.evaluate(() => MANUALES);
const videos = archivos('MANUALES-DE-USO'), portadas = archivos('portadas');
const enLista = lista.map((m) => m.video);
revisar('cada video de la lista existe', enLista.every((v) => videos.includes(v)), enLista.filter((v) => !videos.includes(v)).join(', '));
revisar('cada video del repo está en la lista', videos.every((v) => enLista.includes(v)), videos.filter((v) => !enLista.includes(v)).join(', '));
revisar('cada portada de la lista existe', lista.every((m) => portadas.includes(m.portada)), lista.filter((m) => !portadas.includes(m.portada)).map((m) => m.portada).join(', '));
const sobran = portadas.filter((p) => !lista.some((m) => m.portada === p));
revisar('no hay portadas sin usar', !sobran.length, sobran.join(', '));
const ids = lista.map((m) => m.id.replace(/^manual-/, ''));
revisar('los ids no se repiten', new Set(ids).size === ids.length, ids.join(', '));
const malNombre = videos.filter((v) => !/^MANUALES-DE-USO\/(MANUAL-[A-Z0-9-]+|BINATSA(-[A-Z0-9-]+)?)\.mp4$/.test(v));
revisar('nombres MANUAL-<CLIENTE>.mp4 o BINATSA-<TEMA>.mp4', !malNombre.length, malNombre.join(', '));

// 2. Límites de GitHub: 100 MB por archivo y 1 GB por sitio de Pages
const MB = 1048576, pesos = videos.map((v) => fs.statSync(path.join(RAIZ, v)).size / MB), total = pesos.reduce((a, b) => a + b, 0);
revisar('cada video pesa menos de 100 MB', pesos.every((p) => p < 100));
revisar(`el sitio pesa menos de 900 MB (van ${Math.round(total)})`, total < 900);

// 3. La galería funciona
const abierto = (p = pagina) => p.evaluate(() => document.getElementById('modal').open);
const tarjetas = pagina.locator('.card');
revisar('una tarjeta por video', (await tarjetas.count()) === lista.length);
revisar('los videos BINATSA van en su sección', (await pagina.locator('#lista-binatsa .card').count()) === videos.filter((v) => v.includes('/BINATSA')).length);
await tarjetas.nth(0).click();
revisar('la tarjeta abre el reproductor', await abierto());
let fuera = 0;
for (let i = 0; i < 15; i++) {
  await pagina.keyboard.press('Tab');
  if (await pagina.evaluate(() => document.activeElement.classList.contains('card'))) fuera++;
}
revisar('con el video abierto, Tab no llega a las tarjetas de atrás', !fuera);
await pagina.keyboard.press('Escape');
revisar('Esc cierra', !(await abierto()));
revisar('al cerrar, el foco vuelve a la tarjeta', await tarjetas.nth(0).evaluate((e) => e === document.activeElement));
await tarjetas.nth(0).click();
await pagina.keyboard.press('Escape');
await pagina.waitForTimeout(200);
await tarjetas.nth(1).click();
await pagina.waitForTimeout(200);
revisar('cerrar antes de que cargue no deja mudo el siguiente video', !(await pagina.evaluate(() => document.getElementById('reproductor').muted)));
await pagina.mouse.click(5, 5);
revisar('tocar fuera del video cierra', !(await abierto()));

// Cada video abre con sus 4 formas de enlace (una pestaña por video, a la vez) y con su propio archivo
const rotos = [], titulos = [];
await Promise.all(lista.map(async (m) => {
  const p = await navegador.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  const corto = m.id.replace(/^manual-/, '');
  for (const enlace of [`?v=${corto}`, `?v=manual-${corto}`, `#${corto}`, `?v=${corto.toUpperCase()}`]) {
    await p.goto('about:blank');
    await p.goto(base + enlace);
    if (!(await abierto(p)) || (await p.locator('#reproductor').getAttribute('src')) !== m.video) rotos.push(enlace);
  }
  titulos.push(await p.locator('#titulo-video').textContent());
  await p.close();
}));
revisar(`los ${lista.length * 4} enlaces directos abren su video`, !rotos.length, rotos.join(', '));
revisar('cada título dice qué video es, sin repetir BINATSA', new Set(titulos).size === lista.length && titulos.every((t) => /^(Manual |BINATSA)/.test(t) && !/BINATSA.*BINATSA/i.test(t)), titulos.join(', '));
// Enlace directo: el navegador bloquea el sonido y la página ofrece activarlo (el MP4 se deja en espera)
const directa = await navegador.newPage();
await directa.route('**/*.mp4', () => {});
await directa.goto(base + '?v=' + ids[0]);
const sonido = directa.locator('#sonido'), mudo = () => directa.evaluate(() => document.getElementById('reproductor').muted);
revisar('un enlace directo sin sonido ofrece activarlo', await sonido.waitFor({ timeout: 5000 }).then(mudo, () => false));
await sonido.click({ timeout: 5000 }).catch(() => {});
revisar('«Activar sonido» lo activa y se quita', !(await mudo()) && await sonido.waitFor({ state: 'hidden', timeout: 5000 }).then(() => true, () => false));
await directa.keyboard.press('Escape');
await directa.locator('.card').nth(1).click();
revisar('desde una tarjeta abre con sonido y sin ese botón', !(await mudo()) && !(await sonido.isVisible()));
await directa.close();
await pagina.goto(base + '?v=no-existe');
revisar('un enlace desconocido muestra la galería', !(await abierto()) && (await tarjetas.count()) === lista.length);

await pagina.route('**/*.mp4', (r) => r.fulfill({ status: 404 }));
await tarjetas.nth(0).click();
revisar('si el video no carga, avisa', await pagina.locator('#error-video').waitFor({ timeout: 5000 }).then(() => true, () => false));
revisar('sin errores de JavaScript', !errores.length, errores.join(' | '));

// 4. Capítulos, subtítulos, preguntas, examen y enlaces
const contexto = await navegador.newContext({ viewport: { width: 390, height: 780 } });
const p4 = await contexto.newPage();
p4.on('pageerror', (e) => errores.push(e.message));
await p4.goto(base);
const datos = await p4.evaluate(() => DATOS);
const malDatos = [];
for (const [id, d] of Object.entries(datos)) {
  const m = lista.find((x) => x.id.replace(/^manual-/, '') === id);
  if (!m) { malDatos.push(id + ' no está en la lista'); continue; }
  if (fs.statSync(path.join(RAIZ, m.video)).size !== d.bytes) malDatos.push(id + ': el video cambió; vuelve a medir sus tiempos (datos/generar.py)');
  const vtt = fs.readFileSync(path.join(RAIZ, `subtitulos/${id}.vtt`), 'utf8');
  if (!vtt.startsWith('WEBVTT') || vtt.split('-->').length - 1 !== d.texto.length) malDatos.push(id + ': vtt');
  const enOrden = (l) => l.every((x, i) => x >= 0 && x < d.duracion && (!i || x > l[i - 1]));
  if (!enOrden(d.capitulos.map((c) => c[0])) || !enOrden(d.texto.map((c) => c[0]))) malDatos.push(id + ': tiempos fuera de orden');
  for (const [q, ini, fin] of d.preguntas) if (!(ini < fin && fin <= d.duracion && fin - ini <= 45)) malDatos.push(`${id}: tramo «${q}»`);
  for (const [q, opciones, correcta, , t] of d.examen) if (!(opciones[correcta] && t < d.duracion)) malDatos.push(`${id}: examen «${q}»`);
}
revisar('tiempos, subtítulos y exámenes coherentes con cada video', !malDatos.length, malDatos.join(' | '));
const manuales = lista.filter((m) => m.video.includes('/MANUAL-'));
const sinDatos = manuales.filter((m) => !datos[m.id.replace(/^manual-/, '')]).map((m) => m.id);
if (sinDatos.length) console.log('AVISO manuales sin capítulos ni subtítulos: ' + sinDatos.join(', '));
const tabla = fs.readFileSync(path.join(RAIZ, 'docs/enlaces-tableau.md'), 'utf8');
const enlaces = [...tabla.matchAll(/\| https:\S+\?v=([a-z0-9-]+)&t=(\d+)&fin=(\d+) \|/g)];
revisar(`los ${enlaces.length} enlaces para Tableau apuntan a un capítulo`, enlaces.length > 0 && enlaces.every(([, v, t, fin]) => datos[v]?.capitulos.some((c) => Math.floor(c[0]) === Number(t)) && Number(fin) > Number(t)));

// El Chromium de las pruebas no reproduce H.264: se sustituye cada MP4 por un WebM mínimo de la misma duración.
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'videos-'));
const sustituto = (nombre, segundos) => {
  const salida = path.join(temporal, `${nombre}-${segundos}.webm`);
  if (!fs.existsSync(salida)) execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=s=160x90:r=2:d=${segundos}`, '-c:v', 'libvpx', '-g', '2', '-b:v', '20k', salida]);
  return fs.readFileSync(salida);
};
let duracionFalsa = null;
await contexto.route('**/*.mp4', (ruta) => {
  const nombre = decodeURIComponent(new URL(ruta.request().url()).pathname).split('/').pop();
  const d = Object.values(datos).find((x) => x.bytes === fs.statSync(path.join(RAIZ, 'MANUALES-DE-USO', nombre)).size);
  const cuerpo = sustituto(nombre, duracionFalsa ?? d?.duracion ?? 20);
  const [, ini, fin] = /bytes=(\d+)-(\d*)/.exec(ruta.request().headers().range || '') || [];
  if (ini === undefined) return ruta.fulfill({ body: cuerpo, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes' } });
  const ultimo = fin ? Number(fin) : cuerpo.length - 1;
  return ruta.fulfill({ status: 206, body: cuerpo.subarray(Number(ini), ultimo + 1), contentType: 'video/webm', headers: { 'content-range': `bytes ${ini}-${ultimo}/${cuerpo.length}`, 'accept-ranges': 'bytes' } });
});
const tiempo = () => p4.evaluate(() => document.getElementById('reproductor').currentTime);
const listo = () => p4.waitForFunction(() => document.getElementById('reproductor').readyState >= 2);
const cerca = (a, b) => Math.abs(a - b) < 4;
const desborda = () => p4.evaluate(() => [document.documentElement, document.getElementById('caja')].some((e) => e.scrollWidth > e.clientWidth + 1));
const foto = async (nombre) => { if (process.env.CAPTURAS) await p4.screenshot({ path: path.join(process.env.CAPTURAS, nombre + '.png') }); };

await p4.fill('#buscar', 'Nivel de SERVICIÓ');
const primero = p4.locator('#resultados button').first();
revisar('el buscador encuentra sin importar acentos ni mayúsculas', await primero.isVisible());
await foto('buscador-390');
const [min, seg] = (await primero.locator('.minuto').textContent()).split(':').map(Number);
await primero.click();
await listo();
revisar('un resultado abre el video en ese segundo', cerca(await tiempo(), min * 60 + seg), String(await tiempo()));
revisar('el video lleva subtítulos .vtt, apagados de origen', await p4.evaluate(async () => {
  const pista = document.querySelector('#reproductor track');
  const respuesta = pista && await fetch(pista.src);
  return !!respuesta?.ok && pista.track.mode === 'disabled';
}));
await p4.getByRole('button', { name: /Glosario/ }).first().click();
const capitulo = datos.inter.capitulos.find((c) => c[1] === 'Glosario')[0];
revisar('un capítulo salta a su minuto', cerca(await tiempo(), capitulo), String(await tiempo()));
revisar('a 390 px no se desborda', !(await desborda()));
await foto('capitulos-390');
await p4.getByRole('button', { name: 'Preguntas', exact: true }).click();
revisar('cada video tiene su lista de preguntas', (await p4.locator('#panel li').count()) === datos.inter.preguntas.length);
await foto('preguntas-390');
await p4.keyboard.press('Escape');
revisar('al cerrar se quitan los subtítulos', await p4.waitForFunction(() => !document.querySelector('#reproductor track'), null, { timeout: 3000 }).then(() => true, () => false));

await p4.goto(base + '?v=gmf&t=30&fin=33');
await listo();
revisar('?t= empieza en ese segundo', cerca(await tiempo(), 30), String(await tiempo()));
const seguir = p4.locator('#seguir');
revisar('?fin= detiene el video al acabar el tramo', await seguir.waitFor({ timeout: 10000 }).then(() => p4.evaluate(() => document.getElementById('reproductor').paused), () => false) && cerca(await tiempo(), 33));
await seguir.click();
await p4.waitForTimeout(1500);
revisar('«Seguir viendo» continúa después del tramo', (await tiempo()) > 33 && !(await seguir.isVisible()));
await p4.goto(base + '?v=gmf&t=abc&fin=-5');
await listo();
revisar('un tiempo mal escrito abre desde el principio', (await tiempo()) < 5);

await p4.evaluate(() => { const v = document.getElementById('reproductor'); v.currentTime = v.duration - 0.6; return v.play(); });
revisar('al terminar el video se abre el examen', await p4.locator('.examen').waitFor({ timeout: 10000 }).then(() => true, () => false));
revisar('el examen dice que solo se guarda en este dispositivo', /solo en este dispositivo/.test(await p4.locator('.examen > p').textContent()));
const contestar = async (bien) => {
  for (const [i, [, opciones, correcta]] of datos.gmf.examen.entries()) await p4.locator(`input[name=p${i}]`).nth(bien ? correcta : (correcta + 1) % opciones.length).check();
  await p4.getByRole('button', { name: 'Calificar' }).click();
};
await contestar(false);
revisar('sin aprobar no hay constancia, y explica cada respuesta', (await p4.locator('.constancia').count()) === 0 && (await p4.locator('.explica.mal').count()) === datos.gmf.examen.length);
await p4.locator('.examen .nombre input').fill('Persona de ejemplo');
await contestar(true);
const constancia = await p4.locator('.constancia pre').textContent();
revisar('al aprobar sale la constancia para copiar o descargar', constancia.includes('Persona de ejemplo') && constancia.includes('No está verificada') && (await p4.getByRole('link', { name: 'Descargar constancia' }).getAttribute('download')) === 'constancia-gmf.txt');
revisar('el examen a 390 px no se desborda', !(await desborda()));
await foto('examen-390');
await p4.goto(base + '?v=gmf');
await p4.getByRole('button', { name: 'Examen', exact: true }).click();
revisar('la constancia se conserva en el dispositivo', (await p4.locator('.constancia').count()) === 1);

await p4.setViewportSize({ width: 1280, height: 800 });
await p4.getByRole('button', { name: 'Capítulos' }).click();
await listo();
await foto('capitulos-1280');
revisar('a 1280 px no se desborda', !(await desborda()));
await p4.goto(base);
await foto('galeria-1280');

duracionFalsa = 60;
await p4.goto(base + '?v=inter');
revisar('si el video se reemplazó, esconde capítulos y subtítulos viejos', await p4.locator('#extras').waitFor({ state: 'hidden', timeout: 8000 }).then(async () => (await p4.locator('#reproductor track').count()) === 0, () => false));
await p4.goto(base + '?v=binatsa');
revisar('un video sin datos se ve como siempre', !(await p4.locator('#extras').isVisible()) && (await p4.locator('#reproductor track').count()) === 0);
revisar('sin errores de JavaScript en lo nuevo', !errores.length, errores.join(' | '));
fs.rmSync(temporal, { recursive: true, force: true });

// 5. Videos en R2 (preparado, apagado): el script en seco y el respaldo de GitHub
const guion = path.join(RAIZ, 'herramientas/videos_a_r2.py');
const fuenteActual = fs.readFileSync(path.join(RAIZ, 'sitio/fuente.js'), 'utf8');
const seco = execFileSync('python3', [guion, '--bucket', 'ejemplo', '--base', 'https://videos.ejemplo.test'], { encoding: 'utf8' });
revisar('videos_a_r2.py en seco lista todos los videos y no cambia nada', videos.every((v) => seco.includes(v.split('/')[1])) && seco.includes('No se subió') && fs.readFileSync(path.join(RAIZ, 'sitio/fuente.js'), 'utf8') === fuenteActual);
const probarFuente = async (bytesBien, r2Responde) => {
  const c = await navegador.newContext();
  const p = await c.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  const m = lista[0], url = 'https://videos.ejemplo.test/' + path.basename(m.video);
  const bytes = fs.statSync(path.join(RAIZ, m.video)).size + (bytesBien ? 0 : 1);
  await c.route('**/sitio/fuente.js', (r) => r.fulfill({ contentType: 'text/javascript', body: `const FUENTE_VIDEOS=${JSON.stringify({ [m.video]: { url, bytes } })};` }));
  const pedidos = [];
  await c.route('**/*.mp4', (r) => {
    if (r.request().method() === 'HEAD') return r.continue();
    pedidos.push(r.request().url());
    if (r.request().url() === url && !r2Responde) return r.fulfill({ status: 404 });
    return new Promise(() => {});
  });
  const comprobado = p.waitForResponse((r) => r.request().method() === 'HEAD');
  await p.goto(base);
  await comprobado;
  await p.waitForTimeout(200);
  await p.locator('.card').nth(0).click();
  await p.waitForTimeout(800);
  const resultado = { src: await p.locator('#reproductor').getAttribute('src'), url, local: m.video, aviso: await p.locator('#error-video').isVisible() };
  await c.close();
  return resultado;
};
let r = await probarFuente(true, true);
revisar('con fuente externa, toma el video de ahí', r.src === r.url, r.src);
r = await probarFuente(true, false);
revisar('si la fuente externa falla, sigue con GitHub sin avisar error', r.src === r.local && !r.aviso, r.src);
r = await probarFuente(false, true);
revisar('si el video de GitHub cambió, no usa la copia vieja', r.src === r.local, r.src);
revisar('sin errores de JavaScript con fuente externa', !errores.length, errores.join(' | '));

await navegador.close();
servidor.close();
servidor.closeAllConnections();
console.log(fallas ? `\n${fallas} falla(s)` : '\nTodo en orden');
process.exitCode = fallas ? 1 : 0;
