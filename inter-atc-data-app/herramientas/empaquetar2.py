# Mete el Piso 3D (con corte de datos) dentro del data app existente, SIN tocar el .twb (Tableau rechaza hojas nuevas).
# Uso: python3 empaquetar2.py <libro.twbx original> <carpeta piso-3d> <salida.twbx>
import sys, os, re, zipfile, urllib.request, json, datetime
src, piso, out = sys.argv[1:4]
B = 'Packages/com.binatsa.inter-atc/content/'
C = B + 'piso/'
add = {}
def baja(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (piso-3d empaquetador)'})) as r: return r.read()
for d in ['datos', 'personajes', 'catalogo', 'catalogo2', 'desbloqueables', 'herramientas', 'economia']:
    for r, ds, fs in os.walk(os.path.join(piso, d)):
        ds[:] = [x for x in ds if x not in ('anterior', '__pycache__')]
        for f in fs:
            if f.endswith('.md') or (d == 'herramientas' and not f.endswith('.js')): continue
            p = os.path.join(r, f); add[C + os.path.relpath(p, piso)] = open(p, 'rb').read()
add[C + 'src/three.min.js'] = baja('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js')
add[C + 'src/qrcode.min.js'] = baja('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js')
add[C + 'datos/inter-atc.json'] = baja('https://biblioteca.jesusjonathan171.workers.dev/api/inter-atc.json')
h = open(os.path.join(piso, 'index.html'), encoding='utf-8').read()
for a, b in [("var URL='https://biblioteca.jesusjonathan171.workers.dev/api/inter-atc.json';", "var URL='datos/inter-atc.json';"),
             ('<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>', '<script src="src/three.min.js"></script>'),
             ('<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>', '<script src="src/qrcode.min.js"></script>')]:
    assert a in h, a[:60]; h = h.replace(a, b)
h = re.sub(r'<link rel="preconnect"[^>]*>\s*', '', h)
h = re.sub(r'<link href="https://fonts.googleapis.com[^>]*>', '', h)
# fuentes locales (Google Fonts está bloqueado en algunas redes): se bajan los .woff2 y se declaran con @font-face
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
def baja_ua(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA})) as r: return r.read()
fcss = baja_ua('https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Nunito:wght@500;600;700;800&display=swap').decode()
bloques = re.findall(r'/\* ([^*]+) \*/\s*(@font-face\s*{[^}]*})', fcss)
FONTCSS = ''
for sub, blk in bloques:
    if sub.strip() not in ('latin', 'latin-ext'): continue
    u = re.search(r'url\((https://[^)]+)\)', blk).group(1); n = 'f' + str(len(add)) + '.woff2'
    add[C + 'fonts/' + n] = baja_ua(u); FONTCSS += blk.replace(u, '../fonts/' + n) + '\n'
assert FONTCSS.count('@font-face') >= 4, 'sin fuentes' 
m = re.search(r'<style>(.*?)</style>', h, re.S); add[C + 'src/piso.css'] = (FONTCSS + m.group(1)).encode()
h = h[:m.start()] + '<link rel="stylesheet" href="src/piso.css">' + h[m.end():]
n = [0]
def js(mm):
    n[0] += 1; f = 'src/piso%d.js' % n[0]; add[C + f] = mm.group(1).encode(); return '<script src="%s"></script>' % f
h = re.sub(r'<script>(.*?)</script>', js, h, flags=re.S)
add[C + 'src/diag.js'] = ("""(function(){function av(t,m){try{parent.postMessage({piso:t,msg:String(m||'')},'*')}catch(e){}}
window.addEventListener('error',function(e){av('error',(e.message||'error')+' '+(e.filename||'').split('/').pop()+':'+(e.lineno||''))});
try{var c=document.createElement('canvas');if(!(c.getContext('webgl')||c.getContext('experimental-webgl')))av('error','Este equipo no tiene WebGL (gráficos 3D) activo')}catch(e){av('error','WebGL: '+e.message)}
var avisos=[];function caja(t){avisos.push(t);if(avisos.length>4)return;function pon(){var d=document.getElementById('pisoDiag');if(!d){d=document.createElement('div');d.id='pisoDiag';d.style.cssText='position:fixed;left:8px;bottom:8px;z-index:99999;max-width:60%;background:#fff3f0;color:#8a1c0c;border:1px solid #e3a598;border-radius:6px;padding:6px 10px;font:12px system-ui';document.body.appendChild(d)}d.textContent='Diagnóstico: '+avisos.slice(0,4).join(' | ')}if(document.body)pon();else addEventListener('DOMContentLoaded',pon)}
var _av=av;av=function(t,m){_av(t,m);if(t==='error')caja(m)};
document.addEventListener('securitypolicyviolation',function(e){if(/workers\\.dev|cdnjs|googleapis/.test(e.blockedURI||''))return;caja('bloqueado '+e.violatedDirective+' '+(e.blockedURI||'').split('/').pop())});
av('inicio');var n=0,t=setInterval(function(){n++;if(window.__t&&__t.agentes&&__t.agentes.length){clearInterval(t);av('listo',__t.agentes.length)}else if(n>60){clearInterval(t);av('error','El piso no terminó de cargar')}},500);
if(!/[?&]enTableau=1/.test(location.search)&&window.parent===window){addEventListener('DOMContentLoaded',function(){var a=document.createElement('a');a.href='../index.html';a.textContent='← Volver al tablero';a.style.cssText='position:fixed;bottom:8px;right:8px;z-index:50;background:#1f63b8;color:#fff;padding:6px 12px;border-radius:6px;font:600 13px system-ui;text-decoration:none';document.body.appendChild(a)})}})();
""").encode()
# Vista del asesor (personaje, mascota, tienda) también dentro del paquete: «Ver como» abre aquí, sin github.io.
VP = os.path.join(piso, 'vista-personaje.html')
if os.path.exists(VP):
    vh = open(VP, encoding='utf-8').read()
    GH = 'https://vuneit450.github.io/portafolio/piso-3d/'
    vh = vh.replace("var PISO_URL='" + GH + "';", "var PISO_URL='index.html?solo=1&enTableau=1';")
    vh = vh.replace("var API_JSON='https://biblioteca.jesusjonathan171.workers.dev/api/inter-atc.json';", "var API_JSON='datos/inter-atc.json';")
    vh = vh.replace(GH, '')
    vh = vh.replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>', '<script src="src/three.min.js"></script>')
    vh = vh.replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>', '<script src="src/qrcode.min.js"></script>')
    vh = re.sub(r'<link rel="preconnect"[^>]*>\s*', '', vh); vh = re.sub(r'<link href="https://fonts.googleapis.com[^>]*>', '', vh)
    add[C + 'src/fuentes.css'] = FONTCSS.encode()
    mv = re.search(r'<style>(.*?)</style>', vh, re.S)
    if mv: add[C + 'src/vp.css'] = mv.group(1).encode(); vh = vh[:mv.start()] + '<link rel="stylesheet" href="src/fuentes.css"><link rel="stylesheet" href="src/vp.css">' + vh[mv.end():]
    nv = [0]
    def vjs(mm):
        nv[0] += 1; f = 'src/vp%d.js' % nv[0]; add[C + f] = mm.group(1).encode(); return '<script src="%s"></script>' % f
    vh = re.sub(r'<script>(.*?)</script>', vjs, vh, flags=re.S)
    vh = vh.replace('<head>', '<head>\n<script src="src/datos-pack.js"></script><script src="src/fetch-shim.js"></script>', 1)
    assert 'github.io' not in vh and '<script>' not in vh, 'vista-personaje'
    VPH = vh
pk = {k[len(C):]: v.decode('utf-8') for k, v in add.items() if k.endswith('.json')}
add[C + 'src/datos-pack.js'] = ('window.__PK=' + json.dumps(pk, ensure_ascii=False) + ';').encode('utf-8')
add[C + 'src/fetch-shim.js'] = b"""(function(){var of=window.fetch;window.fetch=function(u,o){var s=typeof u==='string'?u:(u&&u.url)||'';
if(s.indexOf(location.origin)===0)s=s.slice(location.origin.length).replace(/^.*?\/piso\//,'');
if(!/^[a-z]+:/i.test(s)){var k=s.split('?')[0].replace(/^\.\//,'');var t=window.__PK&&window.__PK[k];
return Promise.resolve(t!=null?new Response(t,{status:200,headers:{'content-type':'application/json'}}):new Response('',{status:404}))}
return of?of.apply(this,arguments):Promise.reject(new Error('sin red'))}})();\n"""
h = h.replace('<head>', '<head>\n<script src="src/diag.js"></script><script src="src/datos-pack.js"></script><script src="src/fetch-shim.js"></script>', 1); assert 'diag.js' in h
V = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d%H%M')
h = re.sub(r'(src|href)="(src/[^"?]+)"', lambda m: '%s="%s?v=%s"' % (m.group(1), m.group(2), V), h)
add[C + 'index.html'] = h.encode()
if os.path.exists(VP): add[C + 'vista-personaje.html'] = re.sub(r'(src|href)="(src/[^"?]+)"', lambda m: '%s="%s?v=%s"' % (m.group(1), m.group(2), V), VPH).encode()
corte = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=6)
# El clic de #btnPiso lo atiende src/piso-vivo.js (iframe con datos vivos); esto queda de respaldo.
PORT = os.environ.get('PORTADA', '/home/user/portafolio/inter-atc-portada/index.html')
ph = open(PORT, encoding='utf-8').read()
SHIM = r"""<script>(function(){var of=window.fetch;window.fetch=function(u,o){var s=typeof u==='string'?u:(u&&u.url)||'';
if(/inter-atc\.json/.test(s))return of.apply(this,arguments).then(function(r){if(!r.ok)throw 0;return r}).catch(function(){return of('../piso/datos/inter-atc.json')});
return of.apply(this,arguments)}})();</script>"""
ph = ph.replace('<head>', '<head>\n' + SHIM, 1); assert SHIM in ph
# Recursos de la portada que vivían en el worker (estilos, scripts y personajes de Bino) van dentro del paquete.
WK = 'https://biblioteca.jesusjonathan171.workers.dev/'
ph = re.sub(re.escape(WK) + r'js/bino/personajes/([a-z_]+\.webp)', r'../piso/personajes/\1', ph)
for f in os.listdir(os.path.join(piso, 'personajes')):  # bino.js arma la ruta de sus personajes junto a su script
    if f.endswith('.webp'): add[B + 'portada/bino/personajes/' + f] = open(os.path.join(piso, 'personajes', f), 'rb').read()
for rec in ['css/bino.css', 'js/bino/bino-acciones.js', 'js/bino/bino-relleno.js', 'js/bino/bino.js']:
    if WK + rec in ph:
        add[B + 'portada/bino/' + rec.split('/')[-1]] = baja(WK + rec).replace((WK + 'js/bino/personajes/').encode(), b'../piso/personajes/'); ph = ph.replace(WK + rec, 'bino/' + rec.split('/')[-1])
# La extensión corre con CSP (sin scripts en línea): scripts y estilos a archivos, sin onerror= en línea.
npt = [0]
def pjs(mm):
    npt[0] += 1; f = 'portada%d.js' % npt[0]; add[B + 'portada/' + f] = mm.group(1).encode('utf-8'); return '<script src="%s?v=%s"></script>' % (f, V)
ph = re.sub(r'<script>(.*?)</script>', pjs, ph, flags=re.S)
nps = [0]
def pcss(mm):
    nps[0] += 1; f = 'portada%d.css' % nps[0]; add[B + 'portada/' + f] = mm.group(1).encode('utf-8'); return '<link rel="stylesheet" href="%s?v=%s">' % (f, V)
ph = re.sub(r'<style>(.*?)</style>', pcss, ph, flags=re.S)
ph = re.sub(r'\s+on(error|load|click)="[^"]*"', '', ph)
assert '<script>' not in ph and npt[0] >= 2
add[B + 'portada/index.html'] = ph.encode('utf-8')
add[B + 'src/piso-tab.js'] = b"""(function(){var b=document.getElementById('btnPiso');if(b)b.addEventListener('click',function(){if(window.__pisoVivo){window.__pisoVivo.abrir(false);return}b.textContent='Abriendo Piso 3D...';location.href='piso/index.html?solo=1&v=""" + V.encode() + b"""'});})();\n"""
DA = os.environ.get('DATAAPP')  # carpeta con manifest.json, content/, extensions/ (fuente del data app)
PK = B[:-len('content/')]
dafiles = {}
if DA:
    for r, _, fs in os.walk(DA):
        for f in fs:
            full = os.path.join(r, f); dafiles[PK + os.path.relpath(full, DA).replace(os.sep, '/')] = open(full, 'rb').read()
with zipfile.ZipFile(src) as zi, zipfile.ZipFile(out, 'w') as zo:
    nombres = set(zi.namelist())
    for k, v in dafiles.items():
        if k not in nombres: add[k] = v
    for it in zi.infolist():
        d = dafiles.get(it.filename, zi.read(it.filename))
        if it.filename == B + 'index.html':
            s = d.decode('utf-8')
            if 'btnPiso' not in s:
                s = s.replace('</nav>', '</nav>\n    <button id="btnPiso" class="guide" title="Abrir el Piso 3D con el último corte de datos">🏢 Piso 3D</button>', 1)
            if 'piso-tab.js' not in s:
                s = s.replace('</body>', '<script src="src/piso-tab.js"></script>\n</body>', 1)
            s = re.sub(r'(src|href)="(src/[^"?]+)(\?v=[^"]*)?"', lambda m: '%s="%s?v=%s"' % (m.group(1), m.group(2), V), s)
            assert 'btnPiso' in s and 'piso-tab.js' in s; d = s.encode('utf-8')
        if it.filename.endswith('.twb') and os.environ.get('TABLEROS', '1') == '1':
            # Tableros Portada y Piso 3D: el web object (github.io) pasa a ser la hoja con la extensión
            # del paquete; src/piso-vivo.js detecta el tablero y muestra la portada o el piso.
            t = d.decode('utf-8')
            for url, hoja in [('https://vuneit450.github.io/portafolio/piso-3d/', 'Operación'), ('https://vuneit450.github.io/portafolio/inter-atc-portada/', 'Dirección')]:
                t2 = re.sub(r"<zone ([^>]*?)forceUpdate='true' ([^>]*?)param='" + re.escape(url) + r"' type-v2='web' ", lambda m: "<zone " + m.group(1) + m.group(2) + "name='" + hoja + "' ", t)
                assert t2 != t, url; t = t2
            assert 'github.io' not in t; d = t.encode('utf-8')
        if it.filename.endswith('.twb'):  # antes de la hoja .twb, los archivos nuevos del paquete
            for k, v in add.items(): zo.writestr(zipfile.ZipInfo(k, it.date_time), v, compress_type=zipfile.ZIP_DEFLATED)
            add = {}
        zo.writestr(it, d, compress_type=it.compress_type)
    for k, v in add.items(): zo.writestr(k, v, compress_type=zipfile.ZIP_DEFLATED)
print('ok', out, os.path.getsize(out), 'scripts', n[0])
