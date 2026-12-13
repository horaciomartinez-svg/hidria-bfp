#!/usr/bin/env python3
"""Valida los PDF de evidencia P4 con pypdf (H-08, Unicode real y DejaVu).

Comprueba para cada ``ejemplo*.pdf`` de la carpeta indicada (por defecto
``.tmp/evidencias-p4``):

- DejaVu Sans incrustada (``/FontFile2`` y nombre ``DejaVuSans`` en el PDF);
- tamaño ≤ 3 MB (fuente incrustada sin penalizar la entrega);
- página 1 con el BFD, **un** control documental y **un** pie «Caudales en m³/d»
  (sin duplicar encabezado/pie, heredado de H-03);
- Unicode real en el texto extraído: ``Δ``, ``m³/d``, ``|Δ%|`` y acentos
  (``Página``/``Emisión``/``Período``), sin etiquetas ASCII «Delta» como única
  salida (fallback solo si faltara la fuente, que aquí no debe ocurrir);
- **etiquetas del control documental y de la tabla completamente en español**
  (H-08 residual): «Título», «Año base», «Período», «Versión», «Emisión»,
  «Código · nombre», «exportación.» y sin las variantes ASCII
  «Titulo/Anio base/Version/Emision/Codigo/exportacion»;
- al menos 2 páginas con control documental + numeración «Página X de Y» y la
  tabla de entradas/salidas por bloque en las páginas de tabla.

Uso:
    python scripts/validar-pdf-p4.py [carpeta]

Sale 0 solo si todos los PDF pasan; 1 con fallos; 2 si falta pypdf.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

# Consola Windows (cp1252) no puede imprimir Δ/³ en los mensajes.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

try:
    from pypdf import PdfReader
except ImportError:  # pragma: no cover - depende del entorno
    print("ERROR: falta pypdf. Instálalo con: python -m pip install pypdf")
    sys.exit(2)

MAX_BYTES = 3 * 1024 * 1024


def normalizar(texto: str) -> str:
    return re.sub(r"\s+", " ", texto or "").strip()


def contar(texto: str, aguja: str) -> int:
    return normalizar(texto).count(aguja)


def validar_pdf(ruta: Path) -> list[str]:
    errores: list[str] = []
    crudo = ruta.read_bytes()
    if len(crudo) > MAX_BYTES:
        errores.append(f"tamaño {len(crudo)} bytes > 3 MB")
    texto_crudo = crudo.decode("latin1", errors="ignore")
    if "DejaVuSans" not in texto_crudo:
        errores.append("no referencia la fuente DejaVuSans (H-08)")
    if "/FontFile2" not in texto_crudo and "/FontFile" not in texto_crudo:
        errores.append("no incrusta el archivo de fuente (/FontFile2)")

    lector = PdfReader(str(ruta))
    paginas = [normalizar(pagina.extract_text() or "") for pagina in lector.pages]
    if len(paginas) < 2:
        return errores + [f"tiene {len(paginas)} página(s); se esperaban al menos 2"]

    p1 = paginas[0]
    if "Diagrama de Bloques de Agua (BFD)" not in p1:
        errores.append("página 1 sin el rótulo del BFD")
    if contar(paginas[0], "Caudales en m³/d") != 1:
        errores.append(
            f"página 1 con {contar(paginas[0], 'Caudales en m³/d')} pies «Caudales en m³/d» (esperado 1)"
        )
    if contar(paginas[0], "Control documental") != 1:
        errores.append(
            f"página 1 con {contar(paginas[0], 'Control documental')} controles (esperado 1)"
        )
    if "Tabla de entradas y salidas por bloque" in p1:
        errores.append("la tabla R-3 no debe empezar en la página 1")

    for indice, texto in enumerate(paginas, start=1):
        if "Control documental" not in texto:
            errores.append(f"página {indice} sin control documental")
        if not re.search(rf"Página {indice} de {len(paginas)}", texto):
            errores.append(f"página {indice} sin numeración «Página {indice} de {len(paginas)}»")

    for indice, texto in enumerate(paginas[1:], start=2):
        if not re.search(r"Δ\s*m³\s*/\s*d", texto):
            errores.append(f"página {indice} sin encabezado «Δ m³/d» real (H-08)")
        if not re.search(r"\|\s*Δ\s*%\s*\|", texto):
            errores.append(f"página {indice} sin encabezado «|Δ%|» real (H-08)")

    # Unicode real: Δ en tabla y acentos en el control documental.
    completo = " ".join(paginas)
    if "Δ" not in completo:
        errores.append("no aparece el carácter Δ en el texto extraído (¿fallback ASCII?)")
    if "m³/d" not in completo:
        errores.append("no aparece «m³/d» en el texto extraído")
    if not re.search(r"Página|Emisión|Período", completo):
        errores.append("no aparecen acentos (Página/Emisión/Período) en el texto extraído")

    # H-08 residual: TODAS las etiquetas del control documental y de la tabla
    # deben estar en español (Unicode), no en variantes ASCII.
    etiquetas_unicode = [
        "Título:",
        "Año base:",
        "Período:",
        "Versión:",
        "Emisión:",
        "Código · nombre",
        "exportación.",
    ]
    etiquetas_ascii = [
        "Titulo:",
        "Anio base:",
        "Periodo:",
        "Version:",
        "Emision:",
        "Codigo - nombre",
        "exportacion.",
    ]
    for etiqueta in etiquetas_unicode:
        if etiqueta not in completo:
            errores.append(f"falta la etiqueta Unicode «{etiqueta}» (H-08 residual)")
    for etiqueta in etiquetas_ascii:
        if etiqueta in completo:
            errores.append(f"aparece la etiqueta ASCII residual «{etiqueta}» (H-08 residual)")

    ultima = paginas[-1]
    if "exhaustividad del checklist es declarativa" not in ultima:
        errores.append("última página sin la nota de exhaustividad declarativa")
    return errores


def principal() -> int:
    carpeta = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".tmp/evidencias-p4")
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
            print(
                f"OK    {pdf.name}: {len(lector.pages)} páginas · DejaVu incrustada · "
                f"Δ/acentos reales · una sola cabecera/pie en pág. 1"
            )
    if fallos:
        print(f"RESULTADO: {fallos} PDF con fallos")
        return 1
    print(f"RESULTADO: {len(pdfs)} PDF válidos (pypdf, H-08)")
    return 0


if __name__ == "__main__":
    sys.exit(principal())
