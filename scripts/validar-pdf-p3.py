#!/usr/bin/env python3
"""Valida los PDF de evidencia P3 con pypdf (hallazgos H-02/H-03).

Comprueba, para cada ``ejemplo*.pdf`` de la carpeta indicada (por defecto
``.tmp/evidencias-p3``):

- el PDF tiene al menos 2 páginas (página 1 = BFD; siguientes = tabla R-3);
- la página 1 incluye el BFD y el pie «Caudales en m³/d» **una sola vez** y el
  control documental **una sola vez** (H-03: sin duplicar control/pie);
- cada página repite el control documental y la numeración «Página X de Y»;
- las páginas de tabla incluyen los encabezados «Delta m³/d» y «|Delta %|»
  (H-02: sin caracteres corruptos Δ);
- la última página incluye la nota de alcance de la exhaustividad declarativa.

Uso:
    python scripts/validar-pdf-p3.py [carpeta]

Sale con código 0 solo si todos los PDF pasan; 1 si hay fallos; 2 si falta
pypdf (``python -m pip install pypdf``).
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

try:
    from pypdf import PdfReader
except ImportError:  # pragma: no cover - depende del entorno
    print("ERROR: falta pypdf. Instálalo con: python -m pip install pypdf")
    sys.exit(2)


def normalizar(texto: str) -> str:
    return re.sub(r"\s+", " ", texto or "").strip()


def contar(texto: str, aguja: str) -> int:
    return normalizar(texto).count(aguja)


def validar_pdf(ruta: Path) -> list[str]:
    errores: list[str] = []
    lector = PdfReader(str(ruta))
    paginas = [pagina.extract_text() or "" for pagina in lector.pages]

    if len(paginas) < 2:
        errores.append(f"tiene {len(paginas)} página(s); se esperaban al menos 2")
        return errores

    p1 = normalizar(paginas[0])
    if "Diagrama de Bloques de Agua (BFD)" not in p1:
        errores.append("página 1 sin el rótulo «Diagrama de Bloques de Agua (BFD)»")
    if contar(paginas[0], "Caudales en m³/d") != 1:
        errores.append(
            f"página 1 con {contar(paginas[0], 'Caudales en m³/d')} pies «Caudales en m³/d» (esperado 1)"
        )
    if contar(paginas[0], "Control documental") != 1:
        errores.append(
            f"página 1 con {contar(paginas[0], 'Control documental')} controles documentales (esperado 1, H-03)"
        )
    if "Tabla de entradas y salidas por bloque" in p1:
        errores.append("la tabla R-3 no debe empezar en la página 1 (H-03)")

    for indice, texto in enumerate(paginas, start=1):
        plano = normalizar(texto)
        if "Control documental" not in plano:
            errores.append(f"página {indice} sin control documental")
        if not re.search(rf"Página {indice} de {len(paginas)}", plano):
            errores.append(f"página {indice} sin numeración «Página {indice} de {len(paginas)}»")

    for indice, texto in enumerate(paginas[1:], start=2):
        plano = normalizar(texto)
        # P3 usaba "Delta" ASCII; P4/H-08 incrusta DejaVu y usa Δ real.
        if not re.search(r"(?:Delta|Δ)\s*m³\s*/\s*d", plano):
            errores.append(f"página {indice} sin encabezado «Delta/Δ m³/d» (H-02/H-08)")
        if not re.search(r"\|\s*(?:Delta|Δ)\s*%\s*\|", plano):
            errores.append(f"página {indice} sin encabezado «|Delta/Δ %|» (H-02/H-08)")

    ultima = normalizar(paginas[-1])
    if "exhaustividad del checklist es declarativa" not in ultima:
        errores.append("última página sin la nota de exhaustividad declarativa")
    return errores


def principal() -> int:
    carpeta = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".tmp/evidencias-p3")
    if not carpeta.is_dir():
        print(f"ERROR: no existe la carpeta {carpeta}")
        return 1

    pdfs = sorted(carpeta.glob("ejemplo*.pdf"))
    if not pdfs:
        print(f"ERROR: no hay ejemplo*.pdf en {carpeta}")
        return 1

    fallos = 0
    for pdf in pdfs:
        errores = validar_pdf(pdf)
        if errores:
            fallos += 1
            print(f"FALLA {pdf.name}")
            for error in errores:
                print(f"  - {error}")
        else:
            lector = PdfReader(str(pdf))
            print(f"OK    {pdf.name}: {len(lector.pages)} páginas, control/pie y encabezados correctos")

    if fallos:
        print(f"RESULTADO: {fallos} PDF con fallos")
        return 1
    print(f"RESULTADO: {len(pdfs)} PDF válidos (pypdf)")
    return 0


if __name__ == "__main__":
    sys.exit(principal())
