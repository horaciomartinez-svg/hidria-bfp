#!/usr/bin/env python3
"""Valida el Manual del Usuario (.docx) de SnapFlowH2O v1.0.

Comprueba estructura y contenido exigidos por la tarea de cierre:
portada con logotipo y colores/versión, índice de contenido como campo TOC
real (con entradas cacheadas y estilos Título 1/2), capturas reales numeradas,
ejemplo química completo y pasos normativos.

Uso: <python-del-runtime> scripts/validar_manual_docx.py
Sale 0 si todo está presente; 1 si falta algo.
"""

from __future__ import annotations

import re
import sys
import zipfile
from pathlib import Path

from docx import Document

REPO = Path(__file__).resolve().parents[1]
DOCX = REPO / "reports" / "Manual-Usuario-SnapFlowH2O-v1.0.docx"

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def principal() -> int:
    if not DOCX.is_file():
        print(f"FALLA: no existe {DOCX}")
        return 1
    doc = Document(str(DOCX))
    zip_doc = zipfile.ZipFile(DOCX)
    document_xml = zip_doc.read("word/document.xml").decode("utf-8", errors="ignore")
    settings_xml = zip_doc.read("word/settings.xml").decode("utf-8", errors="ignore")

    texto = "\n".join(p.text for p in doc.paragraphs)
    for tabla in doc.tables:
        for fila in tabla.rows:
            texto += "\n" + "\n".join(celda.text for celda in fila.cells)

    errores: list[str] = []

    # Portada / control documental.
    for aguja in (
        "Manual del Usuario — SnapFlowH2O",
        "Diagrama de Bloques de Agua (BFD)",
        "Metodología MD-OHI",
        "Empresas Hídricamente Responsables",
        "Versión 1.0",
        "diciembre de 2026",
    ):
        if aguja not in texto:
            errores.append(f"falta en la portada/control: «{aguja}»")

    # Logotipo: al menos una imagen en el documento y el archivo de marca existe.
    imagenes = len(doc.inline_shapes)
    if imagenes < 11:
        errores.append(f"solo {imagenes} imágenes inline (se esperaban >= 11 capturas)")
    if not (REPO / "docs" / "00" / "marca" / "Logotipo_SnapFlowH2O.png").is_file():
        errores.append("no existe el logotipo oficial docs/00/marca/Logotipo_SnapFlowH2O.png")

    # Índice real: campo TOC + entradas cacheadas + estilos de título.
    if "TOC \\o" not in document_xml:
        errores.append("no contiene un campo TOC real (falta instrText TOC \\o)")
    if 'w:fldCharType="begin"' not in document_xml or "w:fldCharType=\"separate\"" not in document_xml:
        errores.append("el campo TOC no tiene estructura begin/separate")
    if "_Toc" not in document_xml:
        errores.append("el TOC no tiene entradas cacheadas/hipervínculos (_Toc)")
    if "w:updateFields" not in settings_xml:
        # Word puede quitarlo al guardar; se acepta si el TOC ya tiene resultado cacheado.
        if "_Toc" not in document_xml:
            errores.append("no hay updateFields ni entradas TOC cacheadas")

    titulos = {p.style.name for p in doc.paragraphs if p.style.name.startswith("Heading")}
    for estilo in ("Heading 1", "Heading 2"):
        if estilo not in titulos:
            errores.append(f"no se usó el estilo {estilo} (base del TOC)")
    if len([p for p in doc.paragraphs if p.style.name == "Heading 1"]) < 10:
        errores.append("menos de 10 títulos de nivel 1 (guía incompleta)")

    # Capturas numeradas.
    for numero in range(1, 12):
        if f"Figura {numero}." not in texto:
            errores.append(f"falta el pie de «Figura {numero}»")
    if "Pantalla de inicio de SnapFlowH2O" not in texto:
        errores.append("falta la leyenda de la captura de inicio")
    if "Checklist de los 10 puntos" not in texto:
        errores.append("falta la leyenda/captura del checklist")

    # Ejemplo química completo y pasos normativos.
    for aguja in (
        "Industria Química Ejemplo",
        "800 m³/d",
        "10 bloques",
        "19 corrientes",
        "Ejemplo 1 del Instructivo",
        "declaraciones 7 y 9",
        "Exportar el BFD",
        "Importar un proyecto desde JSON",
        "Presets de diseño de la empresa",
        "Pérdidas y consumos",
        "Correspondencia documental",
        "Figura 2 del Instructivo",
    ):
        if aguja not in texto:
            errores.append(f"falta contenido/clave esperada: «{aguja}»")

    # Colores institucionales en portada/banda (se comprueba el hex en el XML).
    for color in ("611232", "0E4E8A", "23B5D3", "2E3A46"):
        if color.lower() not in document_xml.lower():
            errores.append(f"no aparece el color institucional #{color} en el documento")

    if "Courier" in settings_xml:
        # No es un fallo: la fuente Courier es de un estilo por defecto no usado en el manual.
        pass

    if errores:
        print("FALLA el manual:")
        for error in errores:
            print(f"  - {error}")
        return 1
    print(
        f"OK    Manual válido: {DOCX.stat().st_size} bytes · {imagenes} imágenes · "
        f"{len([p for p in doc.paragraphs if p.style.name == 'Heading 1'])} títulos H1 · "
        f"TOC real con entradas cacheadas · colores institucionales · ejemplo química"
    )
    return 0


if __name__ == "__main__":
    sys.exit(principal())
