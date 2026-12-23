// Revisa el repo y prueba la galería en un navegador. Correr antes de subir cambios:
//   node pruebas/probar.mjs        (requiere Playwright)
import { createRequire } from 'module';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright');

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIPOS = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.mp4': 'video/mp4' };
let fallas = 0;
const revisar = (que, ok, detalle = '') => { if (!ok) fallas++; console.log(`${ok ? 'OK   ' : 'FALLA'} ${que}${ok || !detalle ? '' : ': ' + detalle}`); };
const archivos = (dir) => fs.readdirSync(path.join(RAIZ, dir)).map((f) => `${dir}/${f}`);

// Los MP4 tardan 1 s en responder, para poder cerrar el reproductor antes de que carguen.
const servidor = http.createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const archivo = path.join(RAIZ, ruta === '/' ? 'index.html' : ruta);
  const tipo = TIPOS[path.extname(archivo)];
  if (!tipo || !fs.existsSync(archivo)) { res.writeHead(404); return res.end(); }
  setTimeout(() => { res.writeHead(200, { 'content-type': tipo }); fs.createReadStream(archivo).pipe(res); }, tipo === 'video/mp4' ? 1000 : 0);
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

await navegador.close();
servidor.close();
servidor.closeAllConnections();
console.log(fallas ? `\n${fallas} falla(s)` : '\nTodo en orden');
process.exitCode = fallas ? 1 : 0;
