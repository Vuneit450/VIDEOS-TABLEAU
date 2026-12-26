#!/usr/bin/env python3
"""Genera los capítulos, subtítulos, preguntas, exámenes y enlaces para Tableau.

    python3 datos/generar.py

Lee datos/<id>.txt (una línea por subtítulo: inicio fin texto, en segundos) y el contenido de abajo.
Escribe subtitulos/<id>.vtt, sitio/datos.js y docs/enlaces-tableau.md.
El repositorio es público: en los textos se quitan las cifras de clientes que el video menciona.
Los tiempos se midieron sobre los videos publicados (subtítulos grabados en la imagen).
Si se reemplaza un video hay que volver a medirlos: la página compara la duración y, si cambió,
esconde capítulos, subtítulos, preguntas y examen de ese video.
"""
import json
import math
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BASE = 'https://vuneit450.github.io/VIDEOS-TABLEAU/'

# id: (archivo, duración en segundos, bytes, título)
VIDEOS = {
    'gmf': ('MANUAL-GMF', 238.92, 95440610, 'GMF'),
    'inter': ('MANUAL-INTER', 308.45, 93405250, 'Inter'),
    'tiktok': ('MANUAL-TIKTOK', 263.32, 98741982, 'TikTok'),
    'cobranza': ('MANUAL-COBRANZA', 323.37, 95748006, 'Cobranza unificado'),
    'total-play': ('MANUAL-TOTAL-PLAY', 235.17, 64137982, 'Total Play'),
    'binatsa-conoce-al-equipo': ('BINATSA-CONOCE-AL-EQUIPO', 81.0, 48360466, 'Conoce al equipo'),
}

# Capítulos: (segundo, título). Se toman del cambio de vista en el video.
CAPITULOS = {
    'gmf': [(0, 'Bienvenida'), (22.6, 'Dirección'), (106, 'Operación'), (166, 'Daily'), (186, 'Gestiones'), (199.5, 'Glosario')],
    'inter': [(0, 'Bienvenida'), (20, 'Supervisión ejecutiva'), (111, 'Nivel de servicio'), (137, 'Encuestas'), (166, 'Corte ATC'),
              (187, 'Asesores ATC'), (205, 'Corte general'), (227, 'Glosario'), (242, 'BRADES'), (267, 'BRADES (Excel)'), (281, 'Asesores BRADES')],
    'tiktok': [(0, 'Bienvenida'), (27.5, 'Dirección'), (108, 'Operación'), (181, 'Seguimiento'), (221.5, 'Guía de uso')],
    'cobranza': [(0, 'Bienvenida'), (58, 'Resumen ejecutivo'), (144.5, 'Corte general'), (199.5, 'Comparativo de campañas'),
                 (245, 'Asesores y mora'), (283.5, 'Guía y glosario')],
    'total-play': [(0, 'Bienvenida'), (13.5, 'Dirección'), (63.6, 'Operación'), (113, 'Gestores'), (157.6, 'Análisis'), (211.6, 'Prioridad de hoy')],
    'binatsa-conoce-al-equipo': [(0, 'Inicio'), (4, 'Don Billetón · Cobranza'), (22, 'Lina · Atención a clientes'),
                                 (40, 'Don Pesos · Ventas'), (58, 'Sofi · Retenciones')],
}

# Preguntas frecuentes: (pregunta, inicio, fin). Cada una es un tramo corto del mismo video.
PREGUNTAS = {
    'gmf': [
        ('¿Cómo filtro por bucket y por fechas?', 29, 68.8),
        ('¿Qué significan las tarjetas y las flechas?', 43, 56.4),
        ('¿Dónde se pierde la cuenta?', 77.6, 97),
        ('¿Qué reviso en Operación para corregir hoy?', 107, 131.6),
        ('¿A qué hora conviene marcar?', 132.2, 159.4),
        ('¿Qué trae el reporte Daily?', 167.2, 184.8),
        ('¿Qué significan los buckets A, B y C?', 200.8, 218.4),
    ],
    'inter': [
        ('¿Cómo filtro campaña, periodo y KPI?', 29.8, 41.4),
        ('¿Qué es el nivel de servicio?', 51.8, 71),
        ('¿Cómo leo el mapa de calor?', 80, 93),
        ('¿A qué hora falta gente?', 105, 136.2),
        ('¿Dónde veo las encuestas y el NPS?', 139, 165.6),
        ('¿Cómo doy seguimiento a un detractor?', 188.8, 204.4),
        ('¿Cómo leo la retención de BRADES?', 247.4, 266.4),
    ],
    'tiktok': [
        ('¿Cómo uso los filtros y botones?', 34.6, 63.4),
        ('¿Cómo leo el mapa de calor y cambio lo que mide?', 70.4, 84.4),
        ('¿Dónde se pierde la cartera?', 86, 106),
        ('¿En qué horas contestan los titulares?', 123.6, 146.2),
        ('¿Quién cumple la meta?', 182.6, 208.6),
        ('¿Cómo filtro por un asesor?', 209, 219.2),
    ],
    'cobranza': [
        ('¿Cómo cambio el periodo y leo las flechas?', 67.4, 87.2),
        ('¿El problema es de localización o de negociación?', 88.8, 114.4),
        ('¿Cómo leo el índice de eficiencia?', 110.8, 132.2),
        ('¿Dónde se pierde el dinero?', 162.2, 181),
        ('¿Cómo comparo campañas?', 200.4, 224.8),
        ('¿Qué pasa con la mora?', 262.8, 282.6),
    ],
    'total-play': [
        ('¿Qué se atiende primero?', 14.8, 44.2),
        ('¿Cómo priorizo asesores?', 73, 92.8),
        ('¿Cuándo doy seguimiento a una promesa?', 92.8, 113),
        ('¿Cómo reviso a un gestor?', 113, 140.4),
        ('¿Por qué cambió lo cobrado?', 157.6, 187.4),
        ('¿Cuáles son las prioridades de hoy?', 203.6, 230.4),
    ],
}

# Examen: (pregunta, [opciones], índice de la correcta, explicación, segundo del video donde se dice)
EXAMENES = {
    'gmf': [
        ('¿Qué afectan los filtros de bucket y fechas de arriba?', ['Solo las tarjetas', 'Todo el tablero', 'Solo el mapa de calor'], 1, 'Afectan todo el tablero.', 29),
        ('En las tarjetas, ¿qué indica una flecha roja?', ['Alerta', 'Mejora', 'Que no hay datos'], 0, 'Verde mejora; roja, alerta.', 43),
        ('¿Cómo quitas el filtro que pusiste al hacer clic en una celda?', ['Cerrando el tablero', 'Con otro clic', 'No se puede'], 1, 'Otro clic quita el filtro.', 57),
        ('¿Qué muestra «Dónde se pierde»?', ['El camino de la cuenta hasta el pago', 'Las horas de más llamadas', 'El glosario'], 0, 'Cuántas cuentas se quedan sin gestión, sin contacto, sin promesa o sin pago.', 77.6),
        ('Muchos «no contesta», ¿a qué apuntan?', ['A un problema de base o de horario', 'A que el equipo cumplió', 'A un error del video'], 0, 'Apunta a problema de base o de horario.', 142.6),
        ('¿Qué días de atraso son el bucket B?', ['De 6 a 30', 'De 31 a 60', 'De 61 a 90'], 1, 'A: 6 a 30, B: 31 a 60, C: 61 a 90.', 207.6),
    ],
    'inter': [
        ('¿Qué es el nivel de servicio?', ['Las llamadas atendidas en 20 segundos o menos, en porcentaje', 'El total de llamadas', 'La duración de cada llamada'], 0, 'Porcentaje de llamadas atendidas en veinte segundos o menos.', 51.8),
        ('En los indicadores de apoyo, ¿qué significa una flecha verde?', ['Alerta', 'Mejora', 'Sin cambio'], 1, 'Verde mejora, roja alerta.', 63.2),
        ('En el mapa de calor, una celda más oscura significa…', ['Menos llamadas siempre', 'Un KPI elegido más alto', 'Un error'], 1, 'Entre más oscura, más alto el KPI elegido.', 80),
        ('¿Para qué sirve «Intervalo NS»?', ['Para ver a qué hora se cayó el servicio', 'Para cambiar de campaña', 'Para ver el glosario'], 0, 'Muestra el día elegido franja por franja.', 130.8),
        ('¿Dónde consultas cada detractor para darle seguimiento?', ['En Asesores ATC', 'En Corte general', 'En Glosario'], 0, 'En Asesores ATC, abajo.', 199.2),
        ('En BRADES, ¿qué mide la retención?', ['Cuántos clientes que querían cancelar se quedaron', 'Cuánto duró la llamada', 'Cuántos asesores hay'], 0, 'De los que querían cancelar, cuántos se quedaron.', 247.4),
    ],
    'tiktok': [
        ('¿Qué cambia lo que elijas en los filtros de arriba?', ['Todo el tablero', 'Solo una tarjeta', 'Nada hasta guardar'], 0, 'Cambia todo el tablero.', 34.6),
        ('Debajo de cada número, ¿qué significa el color rojo?', ['Mejora', 'Empeora', 'Meta cumplida'], 1, 'Verde mejora, rojo empeora.', 56.4),
        ('¿Con qué cambias lo que mide el mapa de calor de Dirección?', ['Con el selector KPI', 'Con el botón Glosario', 'No se puede cambiar'], 0, 'Con el selector KPI.', 78.8),
        ('En «¿Esfuerzo o resultado?», ¿qué hay abajo a la derecha?', ['Poco esfuerzo y mucho resultado', 'Mucho esfuerzo y poco resultado', 'Asesores sin llamadas'], 1, 'Mucho esfuerzo con poco resultado.', 170.2),
        ('En «¿Quién cumple la meta cada día?», ¿qué es azul oscuro?', ['Que cumple', 'Que está bajo la meta', 'Que no trabajó'], 0, 'Azul claro está bajo la meta y azul oscuro cumple.', 201.8),
        ('¿Cómo quitas el filtro de un asesor?', ['Con otro clic en el mismo lugar', 'Recargando la computadora', 'Con el selector Métrica'], 0, 'Otro clic en el mismo lugar quita el filtro.', 213.2),
    ],
    'cobranza': [
        ('¿Para qué cambiar el periodo a siete días?', ['Para saber si es tendencia o un mal momento', 'Para borrar datos', 'Para cambiar de campaña'], 0, 'Así ves si es una tendencia o un mal momento.', 68.8),
        ('El contacto con el titular es bajo. ¿De qué es el problema?', ['De negociación', 'De localización', 'De pagos'], 1, 'Es de localización.', 88.8),
        ('Contactas pero no prometen. ¿De qué es el problema?', ['De negociación', 'De localización', 'Del tablero'], 0, 'Es de negociación.', 92.6),
        ('En el embudo, ¿dónde pierdes más?', ['En la barra más larga', 'En la barra más corta', 'En la primera siempre'], 1, 'La barra más corta es donde pierdes más.', 167.4),
        ('En el mapa de calor por día, ¿qué es mejor?', ['Más oscuro', 'Más claro', 'Sin color'], 0, 'Entre más oscuro, mejor.', 176),
        ('Si algo no cuadra, ¿qué haces?', ['Avisar al equipo de Business Intelligence', 'Cambiar el número a mano', 'Ignorarlo'], 0, 'Avisa al equipo de Business Intelligence.', 304.4),
    ],
    'total-play': [
        ('¿Qué se atiende primero según Operación?', ['Rescatar las promesas rotas', 'Generar promesas nuevas', 'Cambiar de cartera'], 0, 'Primero rescatar rotas, después asegurar vigentes.', 63.6),
        ('En la matriz de priorización, ¿a quién atiendes ya?', ['A quien debe mucho y cumple poco', 'A quien cumple todo', 'A quien no tiene cuentas'], 0, 'Monto vencido alto y cumplimiento bajo.', 73),
        ('¿Cuándo conviene el seguimiento de una promesa?', ['En los días en que suelen pagar', 'Después de un mes', 'Nunca'], 0, 'Prográmalo en ese plazo; después, la promesa se enfría.', 103.2),
        ('Si lo cobrado de un asesor cae dos meses seguidos…', ['Revisa su cartera y acompáñalo', 'Espera al siguiente año', 'Quita sus promesas'], 0, 'Acompáñalo antes del tercer mes.', 131.2),
        ('Si pocos asesores concentran el vencido…', ['Redistribuye cartera y rescata esas cuentas', 'No hagas nada', 'Cambia la meta'], 0, 'Redistribuye cartera y rescata esas cuentas primero.', 178.4),
    ],
}


def reloj(s, decimales=False):
    if decimales:
        ms = round(s * 1000)   # en enteros: 59.9996 es 01:00.000, no 00:60.000
        return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}'
    return f'{int(s // 60)}:{int(s % 60):02d}'


def subtitulos(ident, dur):
    """Lee datos/<id>.txt. Si una línea está mal, dice cuál y no se escribe ningún archivo."""
    filas = []
    for n, linea in enumerate((RAIZ / 'datos' / f'{ident}.txt').read_text(encoding='utf-8-sig').splitlines(), 1):
        if not linea.strip():
            continue
        try:
            ini, fin, texto = linea.split(None, 2)
            ini, fin = float(ini), float(fin)
        except ValueError:
            sys.exit(f'datos/{ident}.txt, línea {n}: debe ser «inicio fin texto», con los tiempos en segundos.')
        if not (math.isfinite(ini) and math.isfinite(fin) and 0 <= ini < fin <= dur + 0.1):   # 0.1: los tiempos están redondeados
            sys.exit(f'datos/{ident}.txt, línea {n}: el inicio debe ir antes del fin, y los dos dentro del video ({dur} s).')
        if filas and ini <= filas[-1][0]:
            sys.exit(f'datos/{ident}.txt, línea {n}: empieza antes que la línea anterior.')
        filas.append([ini, fin, texto])
    return filas


def texto_vtt(t):
    """En un .vtt, «<», «&» y «-->» son código: sin esto, el subtítulo se corta."""
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def main():
    datos = {}
    todos = {ident: subtitulos(ident, dur) for ident, (_, dur, _, _) in VIDEOS.items()}   # revisa todo antes de escribir
    (RAIZ / 'subtitulos').mkdir(exist_ok=True)
    for ident, (archivo, dur, peso, nombre) in VIDEOS.items():
        cues = todos[ident]
        cuerpo = ''.join(f'{reloj(a, True)} --> {reloj(b, True)}\n{texto_vtt(t)}\n\n' for a, b, t in cues)
        (RAIZ / 'subtitulos' / f'{ident}.vtt').write_text('WEBVTT\n\n' + cuerpo, encoding='utf-8')
        datos[ident] = {
            'duracion': dur, 'bytes': peso,
            'capitulos': CAPITULOS[ident],
            'preguntas': PREGUNTAS.get(ident, []),
            'examen': EXAMENES.get(ident, []),
            'texto': [[a, t] for a, _, t in cues],
        }
    js = '// Archivo generado por datos/generar.py: no editar a mano.\nconst DATOS = ' + json.dumps(datos, ensure_ascii=False, separators=(',', ':')) + ';\n'
    (RAIZ / 'sitio' / 'datos.js').write_text(js, encoding='utf-8')
    tabla()


def tabla():
    md = ['# «¿Cómo se lee esto?»: enlaces para pegar en Tableau', '',
          'Cada enlace abre el manual en el minuto de esa vista, reproduce solo ese tramo y deja seguir viendo.',
          'Archivo generado por `datos/generar.py`.', '',
          '## Cómo ponerlo en un tablero',
          '1. En el tablero, arrastra un objeto **Imagen** con el dibujo del botón (`▶ ¿Cómo se lee esto?`).',
          '2. En sus opciones, pega el enlace de la vista (tabla de abajo) como URL que se abre al hacer clic.',
          '3. Pruébalo en el tablero publicado.', '',
          'Si editas en la web (Tableau Cloud o Server), también sirve un objeto **Texto** con hipervínculo.',
          'El **Botón de navegación** no sirve: solo lleva a otras hojas o tableros, no a una dirección web.', '',
          'Para una página web o una app:', '',
          '```html',
          f'<a href="{BASE}?v=gmf&t=22&fin=106" target="_blank" rel="noopener">▶ ¿Cómo se lee esto?</a>',
          '```', '']
    for ident, (_, dur, _, nombre) in VIDEOS.items():
        if ident.startswith('binatsa'):
            continue
        caps = CAPITULOS[ident]
        md += [f'## {nombre}', '', '| Vista | Minuto | Enlace |', '|---|---|---|']
        for i, (t, titulo) in enumerate(caps[1:], 1):
            fin = caps[i + 1][0] if i + 1 < len(caps) else dur
            md.append(f'| {titulo} | {reloj(t)} | {BASE}?v={ident}&t={int(t)}&fin={int(fin)} |')
        md.append('')
    (RAIZ / 'docs' / 'enlaces-tableau.md').write_text('\n'.join(md), encoding='utf-8')


if __name__ == '__main__':
    main()
