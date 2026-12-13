/**
 * Exportación del BFD en el navegador (P3 / API-P3 §2, Instructivo §3.7).
 *
 * - PNG 2112×1632 (2× del lienzo carta horizontal) desde el SVG renderizado.
 * - PDF carta apaisada con jsPDF (MIT): página 1 encabezado documental RB-BFP-13
 *   + BFD; páginas siguientes tabla de entradas/salidas por bloque (R-3).
 * - JSON editable `snapflowh2o-bfd-json` v1.0 con verificación completa.
 *
 * Sin servidor, sin R2 y sin secretos: todo ocurre en el cliente.
 */

import type {
  BalanceBloque,
  Bloque,
  Corriente,
  Proyecto,
  ProyectoCompleto,
  Verificacion,
} from './api'
import type { ParametrosDiseno } from './bfpLayout'
import { exportarProyectoJson } from './api'

export type ExtensionExportacion = 'png' | 'pdf' | 'json'

export interface ControlDocumental {
  titulo: string
  empresa: string
  planta: string
  anio_base: number
  periodo: string
  unidad: string
  version: number
  fecha: string
  responsable: string
}

/** Fecha de emisión legible es-ES (control documental). */
export function fechaEmision(fecha = new Date()): string {
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' }).format(fecha)
}

/** `{empresa-slug}_BFD_{anio_base}_v{version}.{ext}` (API-P3 §2.1). */
export function nombreArchivo(proyecto: Proyecto, extension: ExtensionExportacion): string {
  const slug = (proyecto.empresa ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  const empresa = slug.length > 0 ? slug : 'Empresa'
  const anio = Number.isFinite(proyecto.anio_base) ? proyecto.anio_base : 0
  const version = Number.isFinite(proyecto.version) ? proyecto.version : 1
  return `${empresa}_BFD_${anio}_v${version}.${extension}`
}

/** Control documental RB-BFP-13 común a PNG/PDF/JSON. */
export function controlDocumental(
  proyecto: Proyecto,
  fecha: string = fechaEmision(),
): ControlDocumental {
  return {
    titulo: proyecto.descripcion_proceso?.trim() || 'Diagrama de Bloques de Agua',
    empresa: proyecto.empresa ?? '',
    planta: proyecto.planta ?? '',
    anio_base: proyecto.anio_base,
    periodo: proyecto.periodo ?? '',
    unidad: 'm³/d',
    version: proyecto.version,
    fecha,
    responsable: proyecto.responsable ?? '',
  }
}

/** Descarga un Blob con un nombre de archivo concreto. */
export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.rel = 'noopener'
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

function svgSerializado(svg: SVGSVGElement, soloBfd = false): string {
  const clon = svg.cloneNode(true) as SVGSVGElement
  clon.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clon.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')
  let ancho = 2112
  let alto = 1632
  if (soloBfd) {
    // H-03: el PDF dibuja el control documental y el pie por su cuenta; se
    // rasteriza sólo el cuerpo del BFD para no duplicarlos.
    clon.querySelector('[data-testid="bfd-encabezado"]')?.remove()
    clon.querySelector('[data-testid="bfd-pie"]')?.remove()
    clon.setAttribute('viewBox', '0 100 1056 620')
    ancho = 2112
    alto = Math.round((ancho * 620) / 1056)
  } else {
    clon.setAttribute('viewBox', clon.getAttribute('viewBox') ?? '0 0 1056 816')
  }
  clon.setAttribute('width', String(ancho))
  clon.setAttribute('height', String(alto))
  clon.style.background = '#ffffff'
  return new XMLSerializer().serializeToString(clon)
}

/**
 * Fallback ASCII de jsPDF/Helvetica cuando no se pudo cargar DejaVu (H-08):
 * normaliza acentos, Δ y símbolos tipográficos para no corromper el PDF.
 * Con DejaVu cargada (caso normal) no se aplica y las etiquetas van en español.
 */
function sanitizarPdf(texto: string): string {
  const reemplazos: Record<string, string> = {
    'Δ': 'Delta',
    'δ': 'delta',
    '≥': '>=',
    '≤': '<=',
    '→': '->',
    '←': '<-',
    '—': '-',
    '–': '-',
    '“': '"',
    '”': '"',
    '«': '"',
    '»': '"',
    '‘': "'",
    '’': "'",
    '…': '...',
    '×': 'x',
    '≈': '~',
    '±': '+/-',
    '•': '-',
  }
  const reemplazado = texto.replace(/[Δδ≥≤→←—–“”«»‘’…×≈±•]/g, (caracter) => reemplazos[caracter] ?? '')
  return reemplazado
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/³/g, '3')
    .replace(/·/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
}

/** Rasteriza el SVG del BFD a PNG 2112×1632 con fondo blanco. */
async function svgADataUrl(
  svg: SVGSVGElement,
  ancho = 2112,
  alto = 1632,
  tipo: 'image/png' | 'image/jpeg' = 'image/png',
  calidad = 0.92,
  soloBfd = false,
): Promise<string> {
  const serializado = svgSerializado(svg, soloBfd)
  const url = URL.createObjectURL(
    new Blob([serializado], { type: 'image/svg+xml;charset=utf-8' }),
  )
  try {
    const imagen = await new Promise<HTMLImageElement>((resolve, reject) => {
      const elemento = new Image()
      elemento.onload = () => resolve(elemento)
      elemento.onerror = () => reject(new Error('No se pudo rasterizar el SVG del BFD.'))
      elemento.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = ancho
    canvas.height = alto
    const contexto = canvas.getContext('2d')
    if (!contexto) throw new Error('El navegador no expone canvas 2D para exportar PNG.')
    contexto.fillStyle = '#ffffff'
    contexto.fillRect(0, 0, ancho, alto)
    contexto.drawImage(imagen, 0, 0, ancho, alto)
    return canvas.toDataURL(tipo, calidad)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Exporta el SVG como PNG 2112×1632. Devuelve el nombre descargado. */
export async function exportarPNG(
  svg: SVGSVGElement,
  proyecto: Proyecto,
): Promise<string> {
  const dataUrl = await svgADataUrl(svg)
  const nombre = nombreArchivo(proyecto, 'png')
  const respuesta = await fetch(dataUrl)
  const blob = await respuesta.blob()
  descargarBlob(blob, nombre)
  return nombre
}

// ---------------------------------------------------------------------------
// PDF (jsPDF, carta apaisada)
// ---------------------------------------------------------------------------

function caudalTexto(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '—'
  return `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(valor)} m³/d`
}

function deltaTexto(valor: number): string {
  const formateado = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(
    Math.abs(valor),
  )
  return `${valor < 0 ? '−' : valor > 0 ? '+' : ''}${formateado}`
}

function codigoBloque(datos: ProyectoCompleto, id: number | null): string | null {
  if (id === null || id === undefined) return null
  return datos.bloques.find((bloque) => bloque.id === id)?.codigo ?? null
}

function textoEntrada(datos: ProyectoCompleto, corriente: Corriente): string {
  const bloque = codigoBloque(datos, corriente.origen_bloque_id)
  const origen = bloque ?? corriente.origen_texto?.trim() ?? 'Externo'
  return `${origen} · ${caudalTexto(corriente.caudal_m3d)}`
}

function textoSalida(datos: ProyectoCompleto, corriente: Corriente): string {
  const bloque = codigoBloque(datos, corriente.destino_bloque_id)
  const destino = bloque ?? corriente.destino_texto?.trim() ?? 'Externo'
  return `${destino} · ${caudalTexto(corriente.caudal_m3d)}`
}

function detalleEntradas(datos: ProyectoCompleto, bloque: Bloque): string[] {
  return datos.corrientes
    .filter((corriente) => corriente.destino_bloque_id === bloque.id)
    .map((corriente) => textoEntrada(datos, corriente))
}

function detalleSalidas(datos: ProyectoCompleto, bloque: Bloque): string[] {
  return datos.corrientes
    .filter((corriente) => corriente.origen_bloque_id === bloque.id)
    .map((corriente) => textoSalida(datos, corriente))
}

function filaBalance(
  datos: ProyectoCompleto,
  bloque: Bloque,
  verificacion: Verificacion,
): { entradas: string; salidas: string; totales: string; delta: string; pct: string; estado: string } {
  const balance: BalanceBloque | undefined = verificacion.bloques.find(
    (fila) => fila.codigo === bloque.codigo,
  )
  const entradas = detalleEntradas(datos, bloque).join('\n') || '—'
  const salidas = detalleSalidas(datos, bloque).join('\n') || '—'
  const totales = `${caudalTexto(balance?.entradas_m3d ?? 0)}\n${caudalTexto(balance?.salidas_m3d ?? 0)}`
  const delta = deltaTexto(balance?.delta_m3d ?? 0)
  const pct = `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(
    Math.abs(balance?.delta_pct ?? 0),
  )} %`
  const estado =
    balance?.estado === 'justificado'
      ? 'Justificado'
      : balance?.estado === 'incumplido'
        ? 'Incumplido'
        : 'OK'
  return { entradas, salidas, totales, delta, pct, estado }
}

function bufferABase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binario = ''
  const bloque = 0x8000
  for (let i = 0; i < bytes.length; i += bloque) {
    binario += String.fromCharCode(...bytes.subarray(i, i + bloque))
  }
  return btoa(binario)
}

/**
 * H-08: incrusta DejaVu Sans (normal y negrita) desde `public/fonts/`.
 * Devuelve true si se pudo; si falla se usa el fallback ASCII saneado.
 */
async function prepararFuentePdf(doc: { addFileToVFS: (n: string, b: string) => void; addFont: (f: string, n: string, s: string) => void }): Promise<boolean> {
  try {
    const [normal, bold] = await Promise.all([
      fetch('/fonts/DejaVuSans.ttf').then((r) => {
        if (!r.ok) throw new Error('fuente normal no disponible')
        return r.arrayBuffer()
      }),
      fetch('/fonts/DejaVuSans-Bold.ttf').then((r) => {
        if (!r.ok) throw new Error('fuente negrita no disponible')
        return r.arrayBuffer()
      }),
    ])
    doc.addFileToVFS('DejaVuSans.ttf', bufferABase64(normal))
    doc.addFileToVFS('DejaVuSans-Bold.ttf', bufferABase64(bold))
    doc.addFont('DejaVuSans.ttf', 'DejaVu', 'normal')
    doc.addFont('DejaVuSans-Bold.ttf', 'DejaVu', 'bold')
    return true
  } catch {
    return false
  }
}

/** Exporta PDF carta apaisada con BFD + tabla de entradas/salidas por bloque. */
export async function exportarPDF(
  datos: ProyectoCompleto,
  verificacion: Verificacion,
  svg: SVGSVGElement,
  proyecto: Proyecto,
  _diseno: ParametrosDiseno,
): Promise<string> {
  void _diseno
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' })
  const unicode = await prepararFuentePdf(doc)
  const familia = unicode ? 'DejaVu' : 'helvetica'
  const textoPdf = (texto: string): string => (unicode ? texto : sanitizarPdf(texto))
  const anchoPagina = doc.internal.pageSize.getWidth()
  const altoPagina = doc.internal.pageSize.getHeight()
  const margen = 10
  const control = controlDocumental(proyecto)
  const nombre = nombreArchivo(proyecto, 'pdf')

  const encabezado = (pagina: number): number => {
    doc.setFont(familia, 'bold')
    doc.setFontSize(12)
    doc.text(textoPdf(control.titulo), margen, 12)
    doc.setFont(familia, 'normal')
    doc.setFontSize(7.5)
    const linea1 = `${control.empresa}${control.planta ? ` · ${control.planta}` : ''} · Año base ${control.anio_base} · Período: ${control.periodo}`
    const linea2 = `Unidad: ${control.unidad} · Versión ${control.version} · Emisión: ${control.fecha} · Responsable: ${control.responsable || '—'}`
    doc.text(textoPdf(linea1), margen, 17)
    doc.text(textoPdf(linea2), margen, 21)
    doc.setDrawColor(200)
    doc.line(margen, 24, anchoPagina - margen, 24)
    doc.setFontSize(7)
    doc.setTextColor(90)
    doc.text(textoPdf(`Control documental RB-BFP-13 · Página ${pagina}`), anchoPagina - margen, altoPagina - 6, {
      align: 'right',
    })
    doc.setTextColor(0)
    return 27
  }

  const imagen = await svgADataUrl(svg, 2112, 1243, 'image/jpeg', 0.86, true)
  let y = encabezado(1)
  doc.setFontSize(8)
  doc.text('Diagrama de Bloques de Agua (BFD)', margen, y)
  y += 3
  const anchoMax = anchoPagina - margen * 2
  const altoMax = altoPagina - y - 14
  const proporcion = 1056 / 620
  let anchoImagen = anchoMax
  let altoImagen = anchoImagen / proporcion
  if (altoImagen > altoMax) {
    altoImagen = altoMax
    anchoImagen = altoImagen * proporcion
  }
  doc.addImage(imagen, 'JPEG', margen + (anchoMax - anchoImagen) / 2, y, anchoImagen, altoImagen)
  y += altoImagen + 3
  doc.setFontSize(8)
  doc.text(textoPdf('Caudales en m³/d'), anchoPagina / 2, Math.min(y, altoPagina - 10), {
    align: 'center',
  })

  // --- Páginas siguientes: tabla por bloque.
  doc.addPage()
  let pagina = 2
  y = encabezado(pagina)
  doc.setFont(familia, 'bold')
  doc.setFontSize(10)
  doc.text(textoPdf('Tabla de entradas y salidas por bloque (R-3)'), margen, y)
  y += 4

  const tituloDelta = unicode ? 'Δ m³/d' : 'Delta m³/d'
  const tituloPct = unicode ? '|Δ%|' : '|Delta %|'
  const columnas = [
    { titulo: 'Código · nombre', ancho: 46 },
    { titulo: 'Cat.', ancho: 12 },
    { titulo: 'Entradas (origen · caudal)', ancho: 64 },
    { titulo: 'Salidas (destino · caudal)', ancho: 64 },
    { titulo: 'Totales E / S', ancho: 22 },
    { titulo: tituloDelta, ancho: 16 },
    { titulo: tituloPct, ancho: 12 },
    { titulo: 'Estado', ancho: 20 },
  ]
  const anchoTabla = columnas.reduce((total, columna) => total + columna.ancho, 0)
  const escala = Math.min(1, (anchoPagina - margen * 2) / anchoTabla)
  for (const columna of columnas) columna.ancho *= escala

  const dibujarCabeceraTabla = (): void => {
    doc.setFillColor(238, 242, 247)
    doc.setDrawColor(190)
    doc.setFont(familia, 'bold')
    doc.setFontSize(7.6)
    let x = margen
    const altoCabecera = 6
    for (const columna of columnas) {
      doc.rect(x, y, columna.ancho, altoCabecera, 'FD')
      doc.text(textoPdf(columna.titulo), x + 1, y + 4)
      x += columna.ancho
    }
    y += altoCabecera
    doc.setFont(familia, 'normal')
  }

  dibujarCabeceraTabla()

  for (const bloque of datos.bloques) {
    const fila = filaBalance(datos, bloque, verificacion)
    const celdas = [
      `${bloque.codigo} · ${bloque.nombre_bloque}`,
      String(bloque.cat_bloque),
      fila.entradas,
      fila.salidas,
      fila.totales,
      fila.delta,
      fila.pct,
      fila.estado,
    ]
    const textos = celdas.map((texto, indice) =>
      doc.splitTextToSize(textoPdf(texto), Math.max(4, (columnas[indice]?.ancho ?? 10) - 2)),
    )
    const lineas = Math.max(...textos.map((texto) => texto.length), 1)
    const altoFila = lineas * 3.45 + 2.2
    if (y + altoFila > altoPagina - 16) {
      doc.addPage()
      pagina += 1
      y = encabezado(pagina)
      dibujarCabeceraTabla()
    }
    let x = margen
    doc.setDrawColor(210)
    textos.forEach((celda, indice) => {
      const columna = columnas[indice]
      if (!columna) return
      doc.rect(x, y, columna.ancho, altoFila)
      doc.setFontSize(7.6)
      if (indice === 7) doc.setFont(familia, indice === 7 && fila.estado === 'Incumplido' ? 'bold' : 'normal')
      celda.forEach((linea: string, lineaIndice: number) => {
        doc.text(linea, x + 1, y + 3.9 + lineaIndice * 3.45)
      })
      if (indice === 7) doc.setFont(familia, 'normal')
      x += columna.ancho
    })
    y += altoFila
  }

  // Cierre: control documental y nota de alcance.
  if (y + 22 > altoPagina - 16) {
    doc.addPage()
    pagina += 1
    y = encabezado(pagina)
  }
  y += 5
  doc.setFont(familia, 'bold')
  doc.setFontSize(8)
  doc.text('Control documental', margen, y)
  y += 4
  doc.setFont(familia, 'normal')
  doc.setFontSize(7)
  doc.text(
    [
      `Título: ${control.titulo}`,
      `Empresa / planta: ${control.empresa}${control.planta ? ` / ${control.planta}` : ''}`,
      `Año base: ${control.anio_base} - Período: ${control.periodo} - Unidad: ${control.unidad}`,
      `Versión: ${control.version} - Emisión: ${control.fecha} - Responsable: ${control.responsable || '-'}`,
      'La exhaustividad del checklist es declarativa; el PDF y el formato editable se materializan con la exportación.',
    ].map((linea) => textoPdf(linea)),
    margen,
    y,
  )

  // Numeración definitiva en todas las páginas.
  const total = doc.getNumberOfPages()
  for (let indice = 1; indice <= total; indice += 1) {
    doc.setPage(indice)
    doc.setFontSize(6.5)
    doc.setTextColor(110)
    doc.text(textoPdf(`Página ${indice} de ${total}`), anchoPagina - margen, altoPagina - 3, {
      align: 'right',
    })
    doc.setTextColor(0)
  }
  doc.save(nombre)
  return nombre
}

// ---------------------------------------------------------------------------
// JSON editable (R-3)
// ---------------------------------------------------------------------------

export interface DocumentoBfdJson {
  meta: {
    formato: 'snapflowh2o-bfd-json'
    version_formato: '1.0'
    generado_en: string
    control_documental: ControlDocumental
  }
  proyecto: Proyecto
  diseno: ParametrosDiseno
  bloques: Bloque[]
  corrientes: Corriente[]
  verificacion: Verificacion
}

/** Construye el objeto JSON editable (sin descargar). */
export function construirJsonBfd(
  datos: ProyectoCompleto,
  verificacion: Verificacion,
  diseno: ParametrosDiseno,
  proyecto: Proyecto,
): DocumentoBfdJson {
  return {
    meta: {
      formato: 'snapflowh2o-bfd-json',
      version_formato: '1.0',
      generado_en: new Date().toISOString(),
      control_documental: controlDocumental(proyecto),
    },
    proyecto,
    diseno,
    bloques: datos.bloques,
    corrientes: datos.corrientes,
    verificacion,
  }
}

/**
 * Exporta el JSON editable. Usa `GET /proyectos/:id/exportar` (formato 1.1 con
 * contadores/histórico) y, si el endpoint no está disponible, degrada al 1.0
 * construido localmente (documentado en ADR-011 D4 / API-P4 §3.1).
 */
export async function exportarJSON(
  datos: ProyectoCompleto,
  verificacion: Verificacion,
  diseno: ParametrosDiseno,
  proyecto: Proyecto,
): Promise<string> {
  let payload: unknown
  try {
    payload = await exportarProyectoJson(proyecto.id)
  } catch {
    payload = construirJsonBfd(datos, verificacion, diseno, proyecto)
  }
  const nombre = nombreArchivo(proyecto, 'json')
  descargarBlob(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    nombre,
  )
  return nombre
}
