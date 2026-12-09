#!/usr/bin/env python3
"""Compara la previsión de nieve, rachas y temperatura de varios modelos de Open-Meteo con lo
medido en estaciones de alta montaña de Meteocat, a 1 y 3 días vista.

Uso:
    python3 -I tools/comparar-modelos.py [--desde 2025-12-01] [--hasta 2026-04-15] [--datos DIR]

Solo usa la biblioteca estándar. Descarga los datos la primera vez y los guarda en --datos
(por defecto /tmp/esqui-comparar); bórralos para volver a descargar.

Fuentes:
- Previsión: Previous Runs API de Open-Meteo (`<variable>_previous_dayN` = lo que decía la pasada
  de hace N días para esa hora). Se pide en el punto y la altitud de cada estación de Meteocat
  (`elevation`: Open-Meteo corrige la temperatura con la altura).
- Observación: XEMA de Meteocat (datos abiertos, sin clave).
  · Nieve nueva diaria (variable 1602, día UTC). Es el CAMBIO del espesor en el día: negativo
    cuando la nieve se asienta o se funde. Como nieve nueva se toman solo las subidas (>= 0): Bonaigua Z1 (2262 m, junto a Baqueira-Beret),
    Malniu Z3 (2229 m, Cerdanya) y Salòria ZB (2451 m, al sur de Andorra).
  · Rachas a 10 m (50, m/s, semihorarias) y temperatura (32): la Tosa d'Alp ZD (2478 m, cima de
    La Molina y Masella) y Salòria ZB.
  Los sensores de nieve miden el espesor: la «nieve nueva» de Meteocat es un cálculo y el viento
  la mueve. Sirve para comparar modelos entre sí, no como verdad al centímetro.

Métricas:
- Nieve en 72 h (como la nota de la web): sumas de 3 días seguidos. «Nevada» = 15 cm o más.
  detecta (de las nevadas medidas, cuántas avisó el modelo), falsas (de las avisadas, cuántas no
  hubo), CSI (aciertos / (aciertos + fallos + falsas); 1 es perfecto) y sesgo (total previsto /
  total medido). El sensor mide espesor, que se asienta mientras nieva: los modelos (cm de nieve
  con densidad fija) siempre dan más. Sirve para comparar modelos, no como corrección.
- Rachas: máxima de 9 a 17 h (hora de Madrid) de cada día. CSI para días de 60 km/h o más,
  error medio (MAE) y sesgo medio (previsto - medido).
- Temperatura: máxima de 9 a 17 h. MAE y sesgo medio.

Resultado de 2025-12-01 a 2026-04-15 (medido el 2026-12-09), con el que se eligió best_match:
  Nieve 72 h, CSI a 1 día:   best_match 0,65 / 0,60 / 0,43 (Bonaigua / Malniu / Salòria), ICON 0,44 / 0,45 / 0,33
  Nieve 72 h, CSI a 3 días:  best_match 0,26 / 0,38 / 0,07, ICON 0,40 / 0,35 / 0,09. A 3 días todos
                             fallan mucho y se quedan cortos (sesgo 0,7-0,8): la nota de los días
                             lejanos es orientativa.
  Rachas, CSI >= 60 km/h:    best_match 0,62 / 0,43 (Salòria / Tosa d'Alp), ICON 0,32 / 0,46; los dos
                             exageran (+7 a +18 km/h de media).
  Temperatura, MAE a 1 día:  best_match 1,0 / 0,7 °C, ICON 1,4 / 2,9 °C.
En el Pirineo, la nieve de best_match es la de Météo-France (salen idénticas).
"""
import argparse
import json
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

# En la Previous Runs API, ECMWF IFS y AROME HD no guardan nieve ni rachas, y meteofrance_seamless
# no guarda rachas: quedan best_match (en el Pirineo, su nieve es la de Météo-France), Météo-France e ICON
MODELOS = ['best_match', 'meteofrance_seamless', 'icon_seamless']
VISTA = [1, 3]
# codi: (nombre, lat, lon, altitud, mide nieve, mide rachas y temperatura)
ESTACIONES = {
    'Z1': ('Bonaigua', 42.64691, 0.98486, 2262, True, False),
    'Z3': ('Malniu', 42.46605, 1.7785, 2229, True, False),
    'ZB': ('Salòria', 42.51939, 1.36597, 2451, True, True),
    'ZD': ("Tosa d'Alp", 42.32213, 1.89716, 2478, False, True),
}
NEVADA_CM = 15
# Prueba descartada (2026-12-09): con la temperatura corregida a la altitud, pasar la «lluvia» del
# modelo con frío a nieve (0,7 cm/mm) y quitar la nieve por encima de 1 °C. CSI a 1 día con
# best_match: Bonaigua 0,65 -> 0,57, Malniu 0,60 -> 0,68, Salòria 0,43 -> 0,30. La web usa la
# nieve del modelo tal cual.
CONVERTIR_LLUVIA_FRIA = False
RACHA_KMH = 60
MADRID = ZoneInfo('Europe/Madrid')


def get_json(url: str, path: Path):
    if not path.exists():
        print(f'Descargando {path.name}…', flush=True)
        for intento in range(5):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'esqui-comparar'})
                with urllib.request.urlopen(req, timeout=300) as res:
                    path.write_bytes(res.read())
                break
            except urllib.error.HTTPError as e:
                if e.code != 429 or intento == 4:
                    raise
                time.sleep(60)
        time.sleep(2)
    return json.loads(path.read_text())


def socrata(dataset: str, where: str, select: str, path: Path):
    q = urllib.parse.urlencode({'$where': where, '$select': select, '$order': 'data_lectura', '$limit': '100000'})
    return get_json(f'https://analisi.transparenciacatalunya.cat/resource/{dataset}.json?{q}', path)


def prevision(codi: str, desde: str, hasta: str, datos: Path):
    _, lat, lon, alt, *_ = ESTACIONES[codi]
    variables = [f'{v}_previous_day{n}' for v in ('snowfall', 'rain', 'wind_gusts_10m', 'temperature_2m') for n in VISTA]
    q = urllib.parse.urlencode({
        'latitude': lat, 'longitude': lon, 'elevation': alt, 'start_date': desde, 'end_date': hasta,
        'hourly': ','.join(variables), 'models': ','.join(MODELOS), 'timezone': 'GMT',
    })
    r = get_json(f'https://previous-runs-api.open-meteo.com/v1/forecast?{q}', datos / f'prev2_{codi}_{desde}_{hasta}.json')
    if 'hourly' not in r:
        raise SystemExit(f'Open-Meteo: {r}')
    return r['hourly']


def dia_utc(t: str) -> str:
    return t[:10]


def madrid(t: str) -> datetime:
    return datetime.fromisoformat(t).replace(tzinfo=timezone.utc).astimezone(MADRID)


def csi(medido: list[bool], previsto: list[bool]):
    a = sum(m and p for m, p in zip(medido, previsto))
    f = sum(m and not p for m, p in zip(medido, previsto))
    fa = sum(p and not m for m, p in zip(medido, previsto))
    det = a / (a + f) if a + f else float('nan')
    fal = fa / (a + fa) if a + fa else float('nan')
    c = a / (a + f + fa) if a + f + fa else float('nan')
    return det, fal, c, a + f


def nieve(codi, h, desde, hasta, datos):
    obs = socrata('7bvh-jvq2', f"codi_variable='1602' AND codi_estacio='{codi}' AND data_lectura between '{desde}T00:00:00' and '{hasta}T23:59:59'",
                  'data_lectura,valor', datos / f'nieve_{codi}_{desde}_{hasta}.json')
    medido = {o['data_lectura'][:10]: max(0.0, float(o['valor'])) for o in obs if o.get('valor') is not None}
    filas = []
    for m in MODELOS:
        for n in VISTA:
            serie = h.get(f'snowfall_previous_day{n}_{m}')
            lluvia = h.get(f'rain_previous_day{n}_{m}')
            temp = h.get(f'temperature_2m_previous_day{n}_{m}')
            if not serie or not lluvia or not temp:
                continue
            if CONVERTIR_LLUVIA_FRIA:
                serie = [None if s is None else (0 if (t or 0) > 1 else s + (r or 0) * 0.7) for s, r, t in zip(serie, lluvia, temp)]
            por_dia = defaultdict(float)
            vistos = defaultdict(int)
            for t, v in zip(h['time'], serie):
                if v is not None:
                    por_dia[dia_utc(t)] += v
                    vistos[dia_utc(t)] += 1
            # Sumas de 72 h donde hay los 3 días medidos y previstos completos
            dias = sorted(medido)
            med3, prev3 = [], []
            for d in dias:
                tres = [(date.fromisoformat(d) - timedelta(days=k)).isoformat() for k in range(3)]
                if all(x in medido and vistos[x] == 24 for x in tres):
                    med3.append(sum(medido[x] for x in tres))
                    prev3.append(sum(por_dia[x] for x in tres))
            if not med3:
                continue
            det, fal, c, nev = csi([x >= NEVADA_CM for x in med3], [x >= NEVADA_CM for x in prev3])
            sesgo = sum(prev3) / sum(med3) if sum(med3) else float('nan')
            filas.append((m, n, det, fal, c, sesgo, nev, len(med3)))
    return filas


def viento_temp(codi, h, desde, hasta, datos):
    obs = {}
    for var in ('50', '32'):
        obs[var] = socrata('nzvn-apee', f"codi_variable='{var}' AND codi_estacio='{codi}' AND data_lectura between '{desde}T00:00:00' and '{hasta}T23:59:59'",
                           'data_lectura,valor_lectura', datos / f'obs{var}_{codi}_{desde}_{hasta}.json')
    # Máximo de 9 a 17 h (Madrid) por día; Meteocat en UTC
    def max_dia(pares):
        r = defaultdict(lambda: None)
        for t, v in pares:
            lt = madrid(t[:16])
            if 9 <= lt.hour < 17 and v is not None:
                k = lt.date().isoformat()
                r[k] = v if r[k] is None else max(r[k], v)
        return r
    racha_med = max_dia((o['data_lectura'], float(o['valor_lectura']) * 3.6) for o in obs['50'] if 'valor_lectura' in o)
    temp_med = max_dia((o['data_lectura'], float(o['valor_lectura'])) for o in obs['32'] if 'valor_lectura' in o)
    filas = []
    for m in MODELOS:
        for n in VISTA:
            g = h.get(f'wind_gusts_10m_previous_day{n}_{m}')
            tt = h.get(f'temperature_2m_previous_day{n}_{m}')
            if not g or not tt:
                continue
            racha_prev = max_dia(zip(h['time'], g))
            temp_prev = max_dia(zip(h['time'], tt))
            dias_r = [d for d in racha_med if racha_prev[d] is not None]
            dias_t = [d for d in temp_med if temp_prev[d] is not None]
            if not dias_r or not dias_t:
                continue
            _, _, c, ventosos = csi([racha_med[d] >= RACHA_KMH for d in dias_r], [racha_prev[d] >= RACHA_KMH for d in dias_r])
            mae_r = sum(abs(racha_prev[d] - racha_med[d]) for d in dias_r) / len(dias_r)
            ses_r = sum(racha_prev[d] - racha_med[d] for d in dias_r) / len(dias_r)
            mae_t = sum(abs(temp_prev[d] - temp_med[d]) for d in dias_t) / len(dias_t)
            ses_t = sum(temp_prev[d] - temp_med[d] for d in dias_t) / len(dias_t)
            filas.append((m, n, c, mae_r, ses_r, mae_t, ses_t, ventosos, len(dias_r)))
    return filas


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--desde', default='2025-12-01')
    ap.add_argument('--hasta', default='2026-04-15')
    ap.add_argument('--datos', default='/tmp/esqui-comparar')
    a = ap.parse_args()
    datos = Path(a.datos)
    datos.mkdir(parents=True, exist_ok=True)

    for codi, (nombre, *_, mide_nieve, mide_viento) in ESTACIONES.items():
        h = prevision(codi, a.desde, a.hasta, datos)
        if mide_nieve:
            print(f'\nNieve en 72 h — {nombre} ({codi})')
            print(f'{"modelo":30} vista  detecta  falsas   CSI  sesgo  (nevadas/sumas)')
            for m, n, det, fal, c, ses, nev, tot in nieve(codi, h, a.desde, a.hasta, datos):
                print(f'{m:30} {n} d   {det:6.0%}  {fal:6.0%}  {c:4.2f}  {ses:5.2f}  ({nev}/{tot})')
        if mide_viento:
            print(f'\nRachas y temperatura de 9 a 17 h — {nombre} ({codi})')
            print(f'{"modelo":30} vista  CSI≥{RACHA_KMH}  MAE racha  sesgo racha  MAE temp  sesgo temp  (ventosos/días)')
            for m, n, c, mr, sr, mt, st, ven, tot in viento_temp(codi, h, a.desde, a.hasta, datos):
                print(f'{m:30} {n} d   {c:5.2f}   {mr:5.1f} km/h  {sr:+6.1f} km/h   {mt:4.1f} °C   {st:+5.1f} °C   ({ven}/{tot})')


if __name__ == '__main__':
    main()
