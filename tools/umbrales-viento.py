#!/usr/bin/env python3
"""Qué racha PREVISTA usar como umbral para cada racha MEDIDA en lo alto de las estaciones.

Uso:
    python3 -I tools/umbrales-viento.py [--datos DIR]

Los modelos exageran las rachas en la cima (+7 km/h de media con best_match, ver
tools/comparar-modelos.py). Para cada nivel de racha medida (40 molesta, 60 fuerte, 80 con
riesgo de cierre de remontes) busca el umbral de racha prevista que mejor la acierta (CSI) y
enseña cuánto detecta y cuántas falsas alarmas da, a 1 y 3 días vista.

Datos: máxima de 9 a 17 h (Madrid) de cada día, best_match, en la Tosa d'Alp (ZD, 2478 m, cima de
La Molina y Masella) y Salòria (ZB, 2451 m), temporadas 2024-25 y 2025-26 (1 dic - 15 abr).
Reutiliza las descargas de comparar-modelos.py (mismo --datos).

Resultado (medido el 2026-12-09, 539 días, a 1 día vista). Umbral previsto -> detecta / falsas / CSI:
  medida >= 40:  40 -> 81 % / 36 % / 0,56    45 -> 75 % / 29 % / 0,57 (mejor CSI)
  medida >= 60:  60 -> 80 % / 33 % / 0,57    70 -> 66 % / 12 % / 0,60 (mejor CSI)
  medida >= 80:  80 -> 72 % / 28 % / 0,56    85 -> 69 % / 23 % / 0,57 (mejor CSI)
A 3 días los mejores son 50 / 65 / 80, con CSI algo menor. El CSI cambia poco cerca del óptimo:
la elección es avisar de más (umbrales bajos) o dar menos falsas alarmas (altos).
"""
import argparse
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location('comparar', Path(__file__).with_name('comparar-modelos.py'))
cm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cm)

TEMPORADAS = [('2024-12-01', '2025-04-15'), ('2025-12-01', '2026-04-15')]
ESTACIONES = ['ZD', 'ZB']
NIVELES = [40, 60, 80]
MODELO = 'best_match'


def dias(codi, desde, hasta, datos, n):
    h = cm.prevision(codi, desde, hasta, datos)
    obs = cm.socrata('nzvn-apee', f"codi_variable='50' AND codi_estacio='{codi}' AND data_lectura between '{desde}T00:00:00' and '{hasta}T23:59:59'",
                     'data_lectura,valor_lectura', datos / f'obs50_{codi}_{desde}_{hasta}.json')

    def max_dia(pares):
        r = {}
        for t, v in pares:
            lt = cm.madrid(t[:16])
            if 9 <= lt.hour < 17 and v is not None:
                k = lt.date().isoformat()
                r[k] = v if k not in r else max(r[k], v)
        return r

    med = max_dia((o['data_lectura'], float(o['valor_lectura']) * 3.6) for o in obs if 'valor_lectura' in o)
    prev = max_dia(zip(h['time'], h.get(f'wind_gusts_10m_previous_day{n}_{MODELO}') or []))
    return [(med[d], prev[d]) for d in med if d in prev]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--datos', default='/tmp/esqui-comparar')
    a = ap.parse_args()
    datos = Path(a.datos)
    datos.mkdir(parents=True, exist_ok=True)

    for n in cm.VISTA:
        pares = []
        for codi in ESTACIONES:
            for desde, hasta in TEMPORADAS:
                pares += dias(codi, desde, hasta, datos, n)
        print(f'\n{n} día(s) vista — {len(pares)} días (Tosa d\'Alp + Salòria, 2 temporadas)')
        for nivel in NIVELES:
            medido = [m >= nivel for m, _ in pares]
            print(f'  Medida >= {nivel} km/h: {sum(medido)} días')
            mejor = None
            for umbral in range(nivel - 10, nivel + 31, 5):
                det, fal, c, _ = cm.csi(medido, [p >= umbral for _, p in pares])
                if mejor is None or c > mejor[1]:
                    mejor = (umbral, c)
                print(f'    prevista >= {umbral:3}: detecta {det:4.0%}  falsas {fal:4.0%}  CSI {c:.2f}')
            print(f'    -> mejor CSI con prevista >= {mejor[0]} km/h')


if __name__ == '__main__':
    main()
