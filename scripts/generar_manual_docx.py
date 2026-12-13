#!/usr/bin/env python3
"""Genera el Manual del Usuario de SnapFlowH2O v1.0 en Word (.docx).

Usa python-docx del runtime de dependencias del harness. Incluye portada con
logotipo y colores institucionales, índice de contenido real (campo TOC),
guía paso a paso del Ejemplo 1 del Instructivo (800 m³/d), capturas reales de
la app y figuras numeradas.

Salida: reports/Manual-Usuario-SnapFlowH2O-v1.0.docx
Uso: <python-del-runtime> scripts/generar_manual_docx.py
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

REPO = Path(__file__).resolve().parents[1]
SALIDA = REPO / "reports" / "Manual-Usuario-SnapFlowH2O-v1.0.docx"
CAPTURAS = REPO / ".tmp" / "manual-capturas"
LOGO = REPO / "docs" / "00" / "marca" / "Logotipo_SnapFlowH2O.png"
FIXTURE = REPO / "tests" / "fixtures" / "ejemplo1-quimica.json"

VINO = RGBColor(0x61, 0x12, 0x32)
AZUL = RGBColor(0x0E, 0x4E, 0x8A)
TURQUESA = RGBColor(0x23, 0xB5, 0xD3)
ANTRACITA = RGBColor(0x2E, 0x3A, 0x46)
GRIS = RGBColor(0x55, 0x5F, 0x6B)
BLANCO = RGBColor(0xFF, 0xFF, 0xFF)
FUENTE = "Calibri"
FECHA = "diciembre de 2026"


def hex_cell(celda, color: str) -> None:
    tc_pr = celda._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color)
    tc_pr.append(shd)


def bordes_celda(celda, color: str = "D9D2D5", tamano: int = 4) -> None:
    tc_pr = celda._tc.get_or_add_tcPr()
    borders = OxmlElement("w:tcBorders")
    for lado in ("top", "left", "bottom", "right"):
        borde = OxmlElement(f"w:{lado}")
        borde.set(qn("w:val"), "single")
        borde.set(qn("w:sz"), str(tamano))
        borde.set(qn("w:color"), color)
        borders.append(borde)
    tc_pr.append(borders)


def agregar_campo(parrafo, instruccion: str, marcador: str = "") -> None:
    run = parrafo.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = instruccion
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    texto = OxmlElement("w:t")
    texto.text = marcador
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.append(begin)
    run._r.append(instr)
    run._r.append(separate)
    run._r.append(texto)
    run._r.append(end)


def configurar_estilos(doc: Document) -> None:
    normal = doc.styles["Normal"]
    normal.font.name = FUENTE
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = ANTRACITA
    normal.paragraph_format.space_after = Pt(5)
    normal.paragraph_format.line_spacing = 1.12

    for nombre, tamano, color, espacio in (
        ("Heading 1", 18, VINO, 14),
        ("Heading 2", 13.5, AZUL, 10),
        ("Heading 3", 11.5, ANTRACITA, 8),
    ):
        estilo = doc.styles[nombre]
        estilo.font.name = FUENTE
        estilo.font.size = Pt(tamano)
        estilo.font.bold = True
        estilo.font.color.rgb = color
        estilo.paragraph_format.space_before = Pt(espacio)
        estilo.paragraph_format.space_after = Pt(5)
        estilo.paragraph_format.keep_with_next = True


def configurar_pagina(doc: Document) -> None:
    for seccion in doc.sections:
        seccion.top_margin = Inches(0.8)
        seccion.bottom_margin = Inches(0.75)
        seccion.left_margin = Inches(0.9)
        seccion.right_margin = Inches(0.9)


def pie_y_encabezado(doc: Document) -> None:
    seccion = doc.sections[0]
    seccion.different_first_page_header_footer = True

    encabezado = seccion.header.paragraphs[0]
    encabezado.text = ""
    run = encabezado.add_run()
    if LOGO.exists():
        run.add_picture(str(LOGO), width=Inches(0.75))
    encabezado.add_run("   SnapFlowH2O — Manual del Usuario v1.0")
    for r in encabezado.runs:
        r.font.name = FUENTE
        r.font.size = Pt(8)
        r.font.color.rgb = GRIS
    encabezado.alignment = WD_ALIGN_PARAGRAPH.RIGHT

    pie = seccion.footer.paragraphs[0]
    pie.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = pie.add_run("SnapFlowH2O v1.0 · Manual del Usuario · " + FECHA + " · Página ")
    r.font.name = FUENTE
    r.font.size = Pt(8)
    r.font.color.rgb = GRIS
    agregar_campo(pie, "PAGE", "1")
    r = pie.add_run(" de ")
    r.font.name = FUENTE
    r.font.size = Pt(8)
    r.font.color.rgb = GRIS
    agregar_campo(pie, "NUMPAGES", "1")


def portada(doc: Document) -> None:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(18)
    if LOGO.exists():
        p.add_run().add_picture(str(LOGO), width=Inches(4.4))

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    r = p.add_run("MD-OHI · Programa «Empresas Hídricamente Responsables»")
    r.font.name = FUENTE
    r.font.size = Pt(9.5)
    r.font.bold = True
    r.font.color.rgb = TURQUESA

    tabla = doc.add_table(rows=1, cols=1)
    tabla.alignment = WD_TABLE_ALIGNMENT.CENTER
    celda = tabla.cell(0, 0)
    celda.width = Inches(6.6)
    hex_cell(celda, "611232")
    parrafo = celda.paragraphs[0]
    parrafo.alignment = WD_ALIGN_PARAGRAPH.CENTER
    parrafo.paragraph_format.space_before = Pt(18)
    parrafo.paragraph_format.space_after = Pt(18)
    r = parrafo.add_run("Manual del Usuario — SnapFlowH2O")
    r.font.name = FUENTE
    r.font.size = Pt(28)
    r.font.bold = True
    r.font.color.rgb = BLANCO

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(14)
    r = p.add_run("Diagrama de Bloques de Agua (BFD) · Metodología MD-OHI")
    r.font.name = FUENTE
    r.font.size = Pt(15)
    r.font.bold = True
    r.font.color.rgb = AZUL

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Guía práctica para elaborar, verificar y entregar el BFD de una planta")
    r.font.name = FUENTE
    r.font.size = Pt(11)
    r.font.color.rgb = GRIS

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(10)
    r = p.add_run("Versión 1.0  ·  " + FECHA)
    r.font.name = FUENTE
    r.font.size = Pt(11)
    r.font.bold = True
    r.font.color.rgb = ANTRACITA

    # Banda de colores institucionales.
    tabla = doc.add_table(rows=1, cols=4)
    tabla.alignment = WD_TABLE_ALIGNMENT.CENTER
    for indice, color in enumerate(("611232", "0E4E8A", "23B5D3", "2E3A46")):
        celda = tabla.cell(0, indice)
        hex_cell(celda, color)
        celda.width = Inches(1.6)
        celda.paragraphs[0].text = " "

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Documento de uso operativo · App web instalable (PWA)")
    r.font.name = FUENTE
    r.font.size = Pt(8.5)
    r.font.color.rgb = GRIS


def indice(doc: Document) -> None:
    doc.add_page_break()
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(10)
    r = p.add_run("Índice de contenido")
    r.font.name = FUENTE
    r.font.size = Pt(20)
    r.font.bold = True
    r.font.color.rgb = VINO

    p = doc.add_paragraph()
    r = p.add_run(
        "Este índice es un campo automático de Word basado en los estilos Título 1 y Título 2. "
        "Si al abrir el documento no aparece actualizado, haz clic derecho sobre él y elige "
        "«Actualizar campo» (o pulsa F9)."
    )
    r.font.name = FUENTE
    r.font.size = Pt(9)
    r.font.italic = True
    r.font.color.rgb = GRIS

    p = doc.add_paragraph()
    agregar_campo(
        p,
        'TOC \\o "1-3" \\h \\z \\u',
        "El índice se actualizará al abrir el documento. Si no ocurre, pulsa F9.",
    )

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    r = p.add_run(
        "Convenciones del manual: los recuadros «Consejo» y «Atención» resaltan prácticas "
        "recomendadas y errores frecuentes. Las figuras numeradas corresponden a la app "
        "SnapFlowH2O v1.0 con el Ejemplo 1 del Instructivo (industria química, 800 m³/d)."
    )
    r.font.name = FUENTE
    r.font.size = Pt(9.5)
    r.font.color.rgb = ANTRACITA


def parrafo(doc: Document, texto: str, negrita: bool = False, cursiva: bool = False) -> None:
    p = doc.add_paragraph()
    r = p.add_run(texto)
    r.font.name = FUENTE
    r.font.size = Pt(10.5)
    r.font.bold = negrita
    r.font.italic = cursiva
    r.font.color.rgb = ANTRACITA


def vinetas(doc: Document, textos: list[str]) -> None:
    for texto in textos:
        p = doc.add_paragraph(style="List Bullet")
        r = p.add_run(texto)
        r.font.name = FUENTE
        r.font.size = Pt(10.5)
        r.font.color.rgb = ANTRACITA


def numerada(doc: Document, textos: list[str]) -> None:
    for texto in textos:
        p = doc.add_paragraph(style="List Number")
        r = p.add_run(texto)
        r.font.name = FUENTE
        r.font.size = Pt(10.5)
        r.font.color.rgb = ANTRACITA


def aviso(doc: Document, titulo: str, texto: str, color_fondo: str = "F7F4F5") -> None:
    tabla = doc.add_table(rows=1, cols=1)
    tabla.alignment = WD_TABLE_ALIGNMENT.CENTER
    celda = tabla.cell(0, 0)
    celda.width = Inches(6.6)
    hex_cell(celda, color_fondo)
    bordes_celda(celda, "D9D2D5")
    p = celda.paragraphs[0]
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(titulo + "  ")
    r.font.name = FUENTE
    r.font.size = Pt(9.5)
    r.font.bold = True
    r.font.color.rgb = VINO
    r = p.add_run(texto)
    r.font.name = FUENTE
    r.font.size = Pt(9.5)
    r.font.color.rgb = ANTRACITA
    doc.add_paragraph()


def tabla(
    doc: Document,
    encabezados: list[str],
    filas: list[list[str]],
    anchos: list[float] | None = None,
    tamano: float = 9,
) -> None:
    t = doc.add_table(rows=1, cols=len(encabezados))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.style = "Table Grid"
    for indice, texto in enumerate(encabezados):
        celda = t.cell(0, indice)
        if anchos:
            celda.width = Inches(anchos[indice])
        hex_cell(celda, "611232")
        p = celda.paragraphs[0]
        r = p.add_run(texto)
        r.font.name = FUENTE
        r.font.size = Pt(tamano)
        r.font.bold = True
        r.font.color.rgb = BLANCO
    # Repite la fila de encabezado si la tabla se parte entre páginas y evita
    # que una fila quede cortada.
    tr_pr = t.rows[0]._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)
    for fila in filas:
        celdas = t.add_row().cells
        tr_pr = celdas[0]._tc.getparent().get_or_add_trPr()
        no_split = OxmlElement("w:cantSplit")
        no_split.set(qn("w:val"), "true")
        tr_pr.append(no_split)
        for indice, texto in enumerate(fila):
            if anchos:
                celdas[indice].width = Inches(anchos[indice])
            p = celdas[indice].paragraphs[0]
            r = p.add_run(str(texto))
            r.font.name = FUENTE
            r.font.size = Pt(tamano)
            r.font.color.rgb = ANTRACITA
    doc.add_paragraph()


def figura(doc: Document, archivo: str, numero: str, pie: str, ancho: float = 6.4) -> None:
    ruta = CAPTURAS / archivo
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.keep_with_next = True
    if ruta.exists():
        p.add_run().add_picture(str(ruta), width=Inches(ancho))
    else:
        p.add_run(f"[Falta la captura {archivo}]")
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_together = True
    r = p.add_run(f"Figura {numero}. {pie}")
    r.font.name = FUENTE
    r.font.size = Pt(8.5)
    r.font.italic = True
    r.font.color.rgb = GRIS


def leer_fixture() -> dict:
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def contenido(doc: Document) -> None:
    fixture = leer_fixture()
    proyecto = fixture["proyecto"]
    bloques = fixture["bloques"]
    corrientes = fixture["corrientes"]

    # ------------------------------------------------------------------
    doc.add_page_break()
    doc.add_heading("1. Presentación y propósito", level=1)
    parrafo(
        doc,
        "SnapFlowH2O es una aplicación web instalable que ayuda a elaborar el Diagrama de "
        "Bloques de Agua (BFD) que solicita la Metodología de Diagnóstico para la Optimización "
        "Hídrica Industrial (MD-OHI). La aplicación convierte dos tablas —bloques y corrientes— "
        "en un diagrama ordenado, verifica el balance de agua y permite entregar el documento "
        "en PNG, PDF y un archivo JSON editable.",
    )
    parrafo(
        doc,
        "El BFD es un esquema de las etapas funcionales por las que pasa el agua en la planta: "
        "captación, almacenamiento, pretratamiento, proceso, tratamiento y evacuación. No es un "
        "plano de tuberías ni un diagrama de equipos: representa funciones y caudales. El "
        "Instructivo SRHDS es la norma de contenido y dibujo; cuando hay duda, manda el Instructivo.",
    )
    doc.add_heading("1.1 ¿Qué puede hacer con SnapFlowH2O?", level=2)
    vinetas(
        doc,
        [
            "Crear un proyecto por planta o por año base, con sus datos generales y responsable.",
            "Capturar los bloques por categoría y las corrientes con su caudal en m³/d.",
            "Generar automáticamente el BFD en seis columnas, sin arrastrar ni dibujar a mano.",
            "Personalizar líneas, cuadros y fuente, y guardar presets de diseño de la empresa.",
            "Verificar el balance por bloque y el checklist de 10 puntos del Instructivo.",
            "Exportar el BFD en PNG (2112×1632), PDF con tabla de entradas/salidas y JSON editable.",
            "Importar un JSON exportado para reutilizar o revisar un proyecto.",
        ],
    )
    aviso(
        doc,
        "Alcance de esta versión:",
        "v1.0 no incluye autenticación de usuarios ni almacenamiento en la nube de los archivos "
        "exportados. Los datos del proyecto se guardan en la base de la aplicación; las "
        "exportaciones se descargan en su equipo.",
    )

    # ------------------------------------------------------------------
    doc.add_heading("2. Antes de empezar", level=1)
    doc.add_heading("2.1 Requisitos", level=2)
    vinetas(
        doc,
        [
            "Un navegador actualizado (Chrome, Edge, Safari o Firefox) en computadora, tableta o teléfono.",
            "Conexión a Internet para abrir y guardar el proyecto (la app puede instalarse y abrir "
            "sus pantallas sin conexión después de la primera visita, pero guardar cambios requiere red).",
            "Los datos de la planta: empresa, planta, año base, período, frontera del sistema y "
            "responsable del BFD.",
            "La información de bloques y caudales, con su fuente de dato o método de estimación.",
        ],
    )
    doc.add_heading("2.2 Conceptos que conviene tener claros", level=2)
    tabla(
        doc,
        ["Concepto", "Qué significa en esta app"],
        [
            ["Bloque", "Etapa funcional del manejo del agua (no un equipo). Se identifica con un código y un nombre."],
            ["Corriente", "Flecha de agua entre bloques o hacia fuera del sistema, con caudal y rótulos."],
            ["m³/d", "Unidad única del documento. La app convierte automáticamente lo que capture en L/s, m³/h o gpm."],
            ["Diseño", "Apariencia del diagrama: color de líneas, estilo de cuadro, fuente y color de fuente."],
            ["Preset", "Diseño reutilizable de la empresa, aplicable a proyectos nuevos como diseño inicial."],
            ["Checklist", "Los 10 puntos de verificación del Instructivo §8.1; algunos son automáticos y otros manuales."],
        ],
        anchos=[1.4, 5.2],
    )

    # ------------------------------------------------------------------
    doc.add_heading("3. Acceso e instalación de la PWA", level=1)
    parrafo(
        doc,
        "Abra su navegador y entre a https://hidria-bfp.pages.dev. Verá la pantalla de Proyectos "
        "con el logotipo de SnapFlowH2O y el acceso a «Nuevo BFD».",
    )
    figura(
        doc,
        "01-acceso-pwa.png",
        "1",
        "Pantalla de inicio de SnapFlowH2O con la marca y el acceso a los proyectos.",
    )
    doc.add_heading("3.1 Instalar la aplicación en su dispositivo", level=2)
    numerada(
        doc,
        [
            "Abra la app en el navegador y espere a que cargue por completo.",
            "En Chrome o Edge, use el menú del navegador (⋮) y elija «Instalar aplicación» o "
            "«Instalar SnapFlowH2O» (también puede aparecer un icono de instalación en la barra de direcciones).",
            "En Safari (iPhone/iPad), use «Compartir» → «Añadir a pantalla de inicio».",
            "Confirme la instalación. Se creará un icono con el nombre SnapFlowH2O.",
            "Abra la app desde ese icono: se verá en modo independiente, sin la barra del navegador.",
        ],
    )
    aviso(
        doc,
        "Consejo:",
        "La primera visita guarda en el dispositivo las pantallas y recursos de la app. Después "
        "puede abrir las pantallas sin conexión; para guardar o consultar datos actualizados "
        "necesita conexión. No hay una cola de cambios sin conexión en v1.0.",
        "EEF5FC",
    )

    # ------------------------------------------------------------------
    doc.add_heading("4. Crear el proyecto (datos generales)", level=1)
    parrafo(
        doc,
        "El ejemplo trabajado de este manual es el Ejemplo 1 del Instructivo: una industria "
        "química con 10 bloques, 19 corrientes y 800 m³/d de agua de entrada. Use «Nuevo BFD» "
        "y capture los datos generales tal como se muestran en la figura.",
    )
    figura(
        doc,
        "02-crear-proyecto.png",
        "2",
        "Formulario de datos generales con el Ejemplo 1 del Instructivo.",
    )
    tabla(
        doc,
        ["Campo", "Valor del ejemplo", "Para qué sirve"],
        [
            ["Empresa", proyecto.get("empresa", "Industria Química Ejemplo"), "Nombre de la empresa atendida."],
            ["Planta", proyecto.get("planta", ""), "Planta o sitio que corresponde al BFD."],
            ["Descripción del proceso", proyecto.get("descripcion_proceso", ""), "Título del documento."],
            ["Año base", str(proyecto.get("anio_base", 2026)), "Año de referencia de los datos."],
            ["Período", proyecto.get("periodo", ""), "Días u horas de operación que representan los caudales."],
            ["Frontera del sistema", proyecto.get("frontera_sistema", ""), "Desde dónde hasta dónde se analiza el agua."],
            ["Responsable", proyecto.get("responsable", ""), "Persona o área que respalda el BFD."],
            ["Unidad de captura", "m³/d", "El documento siempre se rotula en m³/d; la conversión es automática."],
        ],
        anchos=[1.35, 2.2, 3.05],
    )
    aviso(
        doc,
        "Importante:",
        "El responsable es obligatorio para poder exportar. Un BFD sin responsable puede "
        "guardarse, pero la app mantendrá bloqueada la exportación (RB-BFP-15 / R-4).",
    )
    parrafo(
        doc,
        "Si tiene un diseño de empresa ya guardado como preset, elija «Diseño inicial» antes de "
        "crear el proyecto. Si no, se usan los valores neutros: líneas negras, cuadros rectos, "
        "Arial y texto negro del tamaño automático.",
    )

    # ------------------------------------------------------------------
    doc.add_heading("5. Capturar los bloques", level=1)
    parrafo(
        doc,
        "Abra la pestaña «Bloques». Cada fila representa una etapa funcional del agua. Use el "
        "botón «Agregar bloque», elija la categoría y escriba un nombre de 2 a 5 palabras. La app "
        "propone el código automáticamente (CAP-01, ALM-01, PRE-01, PRO-01, TRA-01, EVA-01…) y "
        "no reutiliza códigos eliminados.",
    )
    figura(
        doc,
        "03-capturar-bloques.png",
        "3",
        "Tabla de bloques del Ejemplo 1, con códigos autogenerados y categoría.",
        ancho=6.3,
    )
    filas_bloques = [
        [b["codigo"], b["nombre_bloque"], str(b["cat_bloque"])] for b in bloques
    ]
    tabla(
        doc,
        ["Código", "Nombre del bloque", "Categoría"],
        filas_bloques,
        anchos=[1.0, 3.8, 1.8],
        tamano=8.5,
    )
    parrafo(
        doc,
        "Categorías: 1 Captación · 2 Almacenamiento · 3 Pretratamiento · 4 Proceso · "
        "5 Tratamiento · 6 Evacuación. El último bloque del recorrido debe ser de Evacuación "
        "(EVA); si un bloque queda sin salida o el recorrido termina antes, la verificación lo "
        "señalará.",
    )
    aviso(
        doc,
        "Consejo:",
        "Si dos equipos cumplen la misma función y comparten entradas y salidas, dibuje un solo "
        "bloque. El Instructivo pide funciones, no equipos.",
    )

    # ------------------------------------------------------------------
    doc.add_heading("6. Capturar las corrientes", level=1)
    parrafo(
        doc,
        "Abra la pestaña «Corrientes». Cada fila es una flecha de agua: entrada externa, salida "
        "interna entre bloques, salida del sistema, pérdida por evaporación, retiro de lodos o "
        "recirculación. Capture el caudal, la unidad y el origen/destino que corresponda.",
    )
    figura(
        doc,
        "04-capturar-corrientes.png",
        "4",
        "Tabla de corrientes del Ejemplo 1: tipos, caudales y rótulos.",
        ancho=6.3,
    )
    tipos: dict[str, int] = {}
    for corriente in corrientes:
        tipos[corriente["tipo"]] = tipos.get(corriente["tipo"], 0) + 1
    filas_tipos = [
        ["Entrada externa", "Agua que entra al sistema desde fuera (red, pozo, río).", "Origen en texto; destino a un bloque."],
        ["Salida de bloque", "Agua que pasa de un bloque a otro.", "Origen y destino obligatorios."],
        ["Salida del sistema", "Agua que sale del sistema (descarga, producto, etc.).", "Destino en texto; desde EVA, o desde otra categoría si es producto/agua incorporada."],
        ["Pérdida por evaporación", "Agua que se pierde en la atmósfera.", "Desde cualquier bloque; destino en texto."],
        ["Retiro de lodos", "Agua retirada con lodos.", "Desde EVA; destino en texto."],
        ["Recirculación", "Agua que vuelve de un bloque a otro.", "Línea discontinua; no suma al balance global."],
    ]
    tabla(doc, ["Tipo de corriente", "Qué representa", "Regla práctica"], filas_tipos, anchos=[1.5, 2.7, 2.4], tamano=8.3)
    parrafo(
        doc,
        "Para cada corriente, la app solicita la fuente del dato si el caudal es medido "
        "(por ejemplo, «Medidor M-12» o «Recibo 2026-03») o el método de estimación si es "
        "estimado. Un caudal estimado sin método es rechazado.",
    )
    tabla(
        doc,
        ["Tipo en el Ejemplo 1", "Cantidad"],
        [[nombre.replace("_", " ").capitalize(), str(cantidad)] for nombre, cantidad in tipos.items()],
        anchos=[3.2, 1.4],
        tamano=8.5,
    )
    aviso(
        doc,
        "Atención:",
        "No mezcle unidades en el mismo proyecto. Capture en la unidad que tenga; la app "
        "convierte a m³/d y el documento siempre se rotula en m³/d.",
    )

    # ------------------------------------------------------------------
    doc.add_heading("7. Personalizar el diseño", level=1)
    parrafo(
        doc,
        "La pestaña «Personalizar» permite ajustar la apariencia del BFD sin cambiar los datos "
        "obligatorios. La vista previa se actualiza en vivo y los colores de categoría se "
        "conservan siempre: la personalización no oculta códigos, categorías ni caudales.",
    )
    figura(
        doc,
        "05-personalizar-diseno.png",
        "5",
        "Pantalla Personalizar: parámetros, presets de empresa, paleta institucional y vista previa.",
    )
    doc.add_heading("7.1 Parámetros disponibles", level=2)
    vinetas(
        doc,
        [
            "Color de líneas y flechas (por defecto negro).",
            "Estilo de los cuadros: recto (por defecto), esquinas redondeadas o con sombra sutil.",
            "Fuente de los textos (por defecto Arial).",
            "Color de la fuente (por defecto negro).",
            "Tamaño del texto: automático según la densidad del diagrama; no se edita a mano.",
        ],
    )
    parrafo(
        doc,
        "La «Paleta institucional» ofrece combinaciones de la identidad MD-OHI/SRHDS: vino "
        "#611232, azul océano #0E4E8A y antracita #2E3A46. Aplicar una paleta cambia líneas y "
        "color de fuente, pero no los rellenos de categoría (RB-BFP-17).",
    )
    parrafo(
        doc,
        "Cuando termine, pulse «Guardar diseño». El diseño se guarda en el proyecto y se usará "
        "en el diagrama, en el PNG y en el PDF. Si desea reutilizarlo en otros proyectos, "
        "guárdelo como preset (sección 12).",
    )

    # ------------------------------------------------------------------
    doc.add_heading("8. Generar y leer el diagrama", level=1)
    parrafo(
        doc,
        "Abra la pestaña «Diagrama». La app dibuja automáticamente el BFD en seis columnas, de "
        "izquierda a derecha: Captación, Almacenamiento, Pretratamiento, Proceso, Tratamiento y "
        "Evacuación. Cada bloque lleva su código y nombre; cada corriente lleva su caudal y "
        "rótulos de origen/destino.",
    )
    figura(
        doc,
        "06-diagrama.png",
        "6",
        "Diagrama del Ejemplo 1 generado automáticamente en seis columnas.",
    )
    doc.add_heading("8.1 Convenciones que debe reconocer", level=2)
    tabla(
        doc,
        ["Elemento", "Cómo se representa"],
        [
            ["Entradas externas", "Por el borde izquierdo, con el origen en texto."],
            ["Salidas del sistema", "Por el borde derecho, con el destino en texto."],
            ["Pérdidas por evaporación", "Hacia arriba, rotuladas como pérdida."],
            ["Lodos y retiros", "Hacia abajo, rotulados."],
            ["Recirculación", "Línea discontinua, rotulada como recirculación."],
            ["Encabezado", "Título, empresa/planta, año base, período, unidad, versión, fecha y responsable."],
            ["Pie", "«Caudales en m³/d»."],
        ],
        anchos=[1.8, 4.8],
    )

    # ------------------------------------------------------------------
    doc.add_heading("9. Verificar el balance y el checklist", level=1)
    parrafo(
        doc,
        "Debajo del diagrama encontrará el panel de balance y el checklist de 10 puntos del "
        "Instructivo. Revise primero el balance global y el de cada bloque. Un bloque en verde "
        "cierra; uno ámbar tiene una diferencia justificada; uno rojo impide exportar.",
    )
    figura(
        doc,
        "07a-balance.png",
        "7",
        "Panel de balance: totales globales y balance por bloque del Ejemplo 1.",
    )
    figura(
        doc,
        "07b-checklist.png",
        "8",
        "Checklist de los 10 puntos del Instructivo, con estados y casillas de declaración.",
    )
    doc.add_heading("9.1 Los 10 puntos del checklist", level=2)
    tabla(
        doc,
        ["#", "Punto", "Qué revisar"],
        [
            ["1", "Frontera del sistema", "Que la frontera esté declarada y las corrientes externas registradas estén rotuladas."],
            ["2", "Categorías", "Que cada bloque tenga una de las seis categorías."],
            ["3", "Código y nombre", "Código con prefijo y consecutivo; nombre claro de 2 a 5 palabras."],
            ["4", "Entradas y salidas", "Que cada bloque tenga al menos una entrada y una salida."],
            ["5", "Unidad y período", "Año base y período completos; documento en m³/d."],
            ["6", "Cierre por bloque", "Que la entrada y la suma de salidas coincidan (o estén justificadas)."],
            ["7", "Pérdidas y consumos", "Declarar evaporación, agua en producto, lodos y retiros que correspondan."],
            ["8", "Trazabilidad del dato", "Fuente del dato medido o método de la estimación."],
            ["9", "Correspondencia documental", "Cotejar con el inventario y el balance hídrico del mismo año base."],
            ["10", "Control documental", "Versión, fecha y responsable; entrega en PDF y formato editable."],
        ],
        anchos=[0.35, 1.6, 4.65],
        tamano=8.5,
    )
    parrafo(
        doc,
        "Los puntos 7 y 9 son manuales: la app no puede deducir si faltó declarar una pérdida o "
        "si el inventario coincide. Debe revisarlos y marcar «He revisado este punto» para "
        "habilitar la exportación. Una declaración no convierte el punto en verde automático; "
        "solo confirma que usted lo revisó.",
    )
    aviso(
        doc,
        "Atención:",
        "El candado de exportación (RB-BFP-15) exige que el BFD sea válido, tenga responsable y "
        "no tenga fallas automáticas en el checklist. Si algo falta, la app muestra el motivo "
        "concreto y mantiene deshabilitados los botones de descarga.",
    )

    # ------------------------------------------------------------------
    doc.add_heading("10. Exportar el BFD", level=1)
    parrafo(
        doc,
        "Con el checklist revisado y las declaraciones 7 y 9 marcadas, el botón de exportación "
        "se habilita. La app ofrece tres entregables con el mismo control documental: título, "
        "empresa/planta, año base, período, unidad, versión, fecha de emisión y responsable.",
    )
    figura(
        doc,
        "08-exportar.png",
        "9",
        "Barra de exportación habilitada tras declarar los puntos manuales 7 y 9.",
        ancho=6.4,
    )
    tabla(
        doc,
        ["Formato", "Para qué sirve", "Qué contiene"],
        [
            ["PNG", "Imprimir o insertar el BFD en una presentación.", "Imagen 2112×1632 px, carta horizontal, con encabezado y pie."],
            ["PDF", "Archivo de lectura y entrega formal.", "Página 1 con control documental y BFD; páginas siguientes con tabla de entradas/salidas por bloque, Δ, |Δ%| y estado."],
            ["JSON", "Formato editable y respaldo del proyecto.", "Proyecto, diseño, bloques, corrientes, contadores, histórico de códigos y verificación completa."],
        ],
        anchos=[0.8, 2.3, 3.5],
        tamano=8.5,
    )
    parrafo(
        doc,
        "Los archivos se descargan con un nombre como "
        "«Industria_Quimica_Ejemplo_BFD_2026_v1.pdf». El PDF usa una fuente Unicode: los acentos "
        "y el símbolo Δ (delta) se leen correctamente en todas las etiquetas.",
    )
    aviso(
        doc,
        "Consejo:",
        "Guarde el JSON junto con el PDF. El JSON es el formato editable que permite reimportar "
        "el proyecto; el PDF es el documento de entrega.",
        "EEF5FC",
    )

    # ------------------------------------------------------------------
    doc.add_heading("11. Importar un proyecto desde JSON", level=1)
    parrafo(
        doc,
        "En la pantalla de Proyectos, pulse «Importar JSON» y seleccione un archivo exportado "
        "por SnapFlowH2O. La app valida el archivo y crea un proyecto nuevo; no sobrescribe el "
        "proyecto original.",
    )
    figura(
        doc,
        "09-importar-json.png",
        "10",
        "Pantalla de Proyectos con el botón «Importar JSON» para reutilizar un proyecto.",
    )
    doc.add_heading("11.1 Qué se conserva y qué no", level=2)
    tabla(
        doc,
        ["Elemento", "¿Se conserva al importar?"],
        [
            ["Empresa, planta, año, período, frontera y responsable", "Sí"],
            ["Versión del proyecto", "Sí"],
            ["Bloques, corrientes y diseño", "Sí (se remapean los identificadores internos)"],
            ["Contadores e histórico de códigos", "Sí con formato 1.1; se reconstruyen con formato 1.0"],
            ["Identificadores internos y fechas de creación", "No (se generan nuevos)"],
            ["Declaraciones manuales 7 y 9", "No; debe revisarlas y declararlas de nuevo"],
        ],
        anchos=[3.2, 3.4],
        tamano=8.5,
    )
    parrafo(
        doc,
        "La importación es idempotente en los datos del dominio: si importa el mismo archivo dos "
        "veces, obtendrá dos proyectos con la misma información de negocio, cada uno con sus "
        "propios identificadores.",
    )

    # ------------------------------------------------------------------
    doc.add_heading("12. Presets de diseño de la empresa", level=1)
    parrafo(
        doc,
        "Un preset es un diseño reutilizable de la empresa. Se crea desde «Personalizar»: ajuste "
        "los parámetros y pulse «Guardar diseño actual como preset», con un nombre como "
        "«Institucional Química». Aparecerá en la lista de presets y podrá aplicarlo a este u "
        "otros proyectos.",
    )
    figura(
        doc,
        "10-presets-empresa.png",
        "11",
        "Sección «Presets de empresa» con un preset institucional aplicado.",
        ancho=5.2,
    )
    numerada(
        doc,
        [
            "En «Personalizar», ajuste color de líneas, estilo de cuadro, fuente y color de fuente.",
            "Escriba un nombre para el preset y pulse «Guardar diseño actual como preset».",
            "Para aplicarlo a un proyecto existente, pulse «Aplicar» y luego «Guardar diseño».",
            "Para usarlo en un proyecto nuevo, elíjalo en «Diseño inicial» al crear el proyecto.",
            "Si un preset ya no se usa, puede eliminarlo con el botón «Eliminar»; los proyectos "
            "que ya lo usaron conservan su diseño guardado.",
        ],
    )
    aviso(
        doc,
        "Consejo:",
        "Los presets son globales de la instalación y se identifican por su nombre. Use nombres "
        "que distingan a la empresa o a la planta (por ejemplo, «Institucional Valia»).",
    )

    # ------------------------------------------------------------------
    doc.add_heading("13. Buenas prácticas y solución de problemas", level=1)
    doc.add_heading("13.1 Buenas prácticas", level=2)
    vinetas(
        doc,
        [
            "Use un proyecto por planta y año base; no mezcle períodos distintos.",
            "Capture primero todos los bloques y después las corrientes; así los destinos ya existen.",
            "Revise el balance de cada bloque antes de pasar a la exportación.",
            "Guarde el diseño como preset cuando la empresa tenga colores institucionales definidos.",
            "Conserve el JSON exportado; es el respaldo editable del proyecto.",
        ],
    )
    doc.add_heading("13.2 Problemas frecuentes", level=2)
    tabla(
        doc,
        ["Síntoma", "Causa probable", "Qué hacer"],
        [
            ["No aparece el botón de exportar", "Falta el responsable, hay un bloque en rojo o faltan las declaraciones 7 y 9.", "Revise el aviso del candado y el checklist; complete lo que indique."],
            ["La app no abre sin conexión", "La primera visita no terminó de guardar los recursos o el navegador borró los datos del sitio.", "Vuelva a abrirla con conexión y recárguela una vez."],
            ["Un caudal fue rechazado", "El valor es cero/negativo o es estimado y falta el método.", "Corrija el caudal o capture el método de estimación."],
            ["El bloque no aparece en el diagrama", "El proyecto no tiene corrientes o el bloque no está guardado.", "Guarde los cambios y revise que el bloque tenga entrada y salida."],
            ["El PDF no muestra acentos", "Está usando una versión anterior; v1.0 usa fuente Unicode.", "Vuelva a exportar desde la versión final."],
        ],
        anchos=[1.6, 2.6, 2.4],
        tamano=8.3,
    )

    # ------------------------------------------------------------------
    doc.add_heading("14. Glosario", level=1)
    tabla(
        doc,
        ["Término", "Definición"],
        [
            ["BFD", "Block Flow Diagram: Diagrama de Bloques de Agua."],
            ["MD-OHI", "Metodología de Diagnóstico para la Optimización Hídrica Industrial."],
            ["PWA", "Aplicación web progresiva: se instala desde el navegador y puede abrirse como una app."],
            ["RB-BFP", "Regla de negocio del proyecto BFD; las reglas citadas están en la Arquitectura y el Instructivo."],
            ["Control documental", "Datos que identifican el documento: título, empresa, año, período, unidad, versión, fecha y responsable."],
            ["Checklist", "Lista de verificación de 10 puntos del Instructivo §8.1."],
        ],
        anchos=[1.5, 5.1],
        tamano=8.5,
    )

    # ------------------------------------------------------------------
    doc.add_heading("15. Anexo: datos del Ejemplo 1", level=1)
    parrafo(
        doc,
        "El Ejemplo 1 del Instructivo se usa en este manual como caso trabajado. Sus datos "
        "principales son: industria química, 800 m³/d de entrada, 10 bloques, 19 corrientes, "
        "año base 2026 y 300 días de operación al año.",
    )
    tabla(
        doc,
        ["Indicador", "Valor"],
        [
            ["Entradas externas", "800 m³/d"],
            ["Salidas del sistema", "800 m³/d"],
            ["Balance global", "0 m³/d (0 %)"],
            ["Bloques", "10"],
            ["Corrientes", "19"],
            ["Checklist", "8 pasa · 0 falla · 2 manuales (puntos 7 y 9)"],
        ],
        anchos=[2.4, 2.8],
        tamano=9,
    )
    parrafo(
        doc,
        "Para reproducirlo: cree el proyecto con los datos de la sección 4, capture los bloques y "
        "corrientes del Instructivo, guarde el diseño, abra el diagrama, revise el balance, "
        "declare los puntos 7 y 9 y exporte. El resultado debe coincidir con la Figura 2 del "
        "Instructivo.",
    )


def principal() -> None:
    doc = Document()
    configurar_estilos(doc)
    configurar_pagina(doc)
    pie_y_encabezado(doc)
    doc.core_properties.title = "Manual del Usuario — SnapFlowH2O v1.0"
    doc.core_properties.subject = "Diagrama de Bloques de Agua (BFD) · Metodología MD-OHI"
    doc.core_properties.author = "bfp_coding_team · SnapFlowH2O"
    doc.core_properties.comments = "Manual de usuario de SnapFlowH2O v1.0, Programa Empresas Hídricamente Responsables."
    portada(doc)
    indice(doc)
    contenido(doc)

    # Actualiza los campos (TOC, PAGE, NUMPAGES) al abrir en Word.
    settings = doc.settings.element
    update = OxmlElement("w:updateFields")
    update.set(qn("w:val"), "true")
    settings.append(update)

    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    doc.save(SALIDA)
    print(f"OK: {SALIDA} ({SALIDA.stat().st_size} bytes)")


if __name__ == "__main__":
    principal()
