/**
 * bfpLayout — motor puro de layout del BFD (fase P2). Contrato API-P2 §2.
 *
 * Rediseño H-01/H-02 (dictamen P2): asignación determinista de carriles y
 * etiquetas pegadas a su propia corriente.
 *  - Lienzo 1056×816; gutter izquierdo 0–80 (entradas externas), área de
 *    columnas 80–1010 (155 px cada una), gutter derecho 1010–1056 (salidas).
 *  - Bloque 76 px de ancho; alto dinámico por columna según el máximo de
 *    entradas/salidas de sus bloques (k=0..3 con separación 25 px).
 *  - Cada corriente entrante tiene su propio carril vertical en el pasillo
 *    izquierdo del bloque destino (xLane = blockX − 12·(k+1)) y un punto de
 *    entrada distinto (yEntrada = blockY + 10 + 14·k).
 *  - Etiquetas internas en 2 líneas («180» / «m³/d»; texto «180 m³/d»):
 *    borde derecho = xLane − 3, base = ySalida − 3, anchor end. Queda a 3 px
 *    de su tramo y los carriles ajenos están ≥12 px a la derecha.
 *  - Fan-out: un ySalida propio por rama (separación 25 px) y etiqueta encima
 *    de su tramo; saltos >1 columna por corredor inferior con y único por
 *    corriente (separación 34 px).
 *  - Entradas externas: rótulo de 2 líneas en el gutter izquierdo; salidas del
 *    sistema: 2–3 líneas sobre el bloque EVA o en el extremo del corredor.
 *  - Pérdidas/retiros: 2 líneas a 5 px del costado del tramo vertical.
 *  - Texto ≥9 px, completo, envuelto; sin recortes (R-7/RB-BFP-19).
 *  - Determinista; sin DOM/Node/Worker; sin drag-and-drop (RB-BFP-16).
 */

import {
  CATEGORIAS_BFD,
  NOMBRE_COLUMNA,
  REGEX_PRODUCTO_INCORPORADO_BFD,
  type BloqueBFD,
  type CorrienteBFD,
} from "./bfpGraph";

// ---------------------------------------------------------------------------
// Diseño y paleta (contrato API-P2 §1; ADR-009 L2)
// ---------------------------------------------------------------------------

export type EstiloCuadro = "recto" | "redondeado" | "sombra";

export type FuenteDiseno =
  | "Arial"
  | "Helvetica"
  | "Calibri"
  | "Times New Roman"
  | "Georgia"
  | "Liberation Sans";

export interface ParametrosDiseno {
  color_linea: string;
  estilo_cuadro: EstiloCuadro;
  fuente: FuenteDiseno;
  color_fuente: string;
  tamano_texto: "auto";
}

export const DISENO_POR_DEFECTO: ParametrosDiseno = Object.freeze({
  color_linea: "#000000",
  estilo_cuadro: "recto",
  fuente: "Arial",
  color_fuente: "#000000",
  tamano_texto: "auto",
});

export const ESTILOS_CUADRO: readonly EstiloCuadro[] = Object.freeze([
  "recto",
  "redondeado",
  "sombra",
]);

export const FUENTES_DISENO: readonly FuenteDiseno[] = Object.freeze([
  "Arial",
  "Helvetica",
  "Calibri",
  "Times New Roman",
  "Georgia",
  "Liberation Sans",
]);

const REGEX_COLOR_HEX = /^#[0-9a-fA-F]{6}$/;

export function disenoEfectivo(parcial?: Partial<ParametrosDiseno>): ParametrosDiseno {
  const base = { ...DISENO_POR_DEFECTO };
  if (!parcial) return base;
  if (typeof parcial.color_linea === "string" && REGEX_COLOR_HEX.test(parcial.color_linea)) {
    base.color_linea = parcial.color_linea;
  }
  if (typeof parcial.color_fuente === "string" && REGEX_COLOR_HEX.test(parcial.color_fuente)) {
    base.color_fuente = parcial.color_fuente;
  }
  if (
    typeof parcial.estilo_cuadro === "string" &&
    (ESTILOS_CUADRO as readonly string[]).includes(parcial.estilo_cuadro)
  ) {
    base.estilo_cuadro = parcial.estilo_cuadro;
  }
  if (
    typeof parcial.fuente === "string" &&
    (FUENTES_DISENO as readonly string[]).includes(parcial.fuente)
  ) {
    base.fuente = parcial.fuente;
  }
  base.tamano_texto = "auto";
  return base;
}

export interface PaletaCategoria {
  readonly fill: string;
  readonly stroke: string;
}

export const PALETA_CATEGORIA: Readonly<Record<number, PaletaCategoria>> =
  Object.freeze({
    1: { fill: "#EEF5FC", stroke: "#0E4E8A" },
    2: { fill: "#E8F7FB", stroke: "#0F6E7E" },
    3: { fill: "#EAF8F1", stroke: "#157A58" },
    4: { fill: "#FFF5E8", stroke: "#8A5300" },
    5: { fill: "#F3EEFB", stroke: "#5B3F8A" },
    6: { fill: "#EEF1F4", stroke: "#2E3A46" },
  });

export const COLOR_BANDA_COLUMNA = "#0E4E8A";

// ---------------------------------------------------------------------------
// Tipos de salida (contrato API-P2 §2)
// ---------------------------------------------------------------------------

export interface ProyectoLayout {
  empresa: string;
  planta: string | null;
  descripcion_proceso: string;
  anio_base: number;
  periodo: string;
  unidad: string;
  version: number;
  responsable: string | null;
}

export interface PuntoLayout {
  x: number;
  y: number;
}

export interface ColumnaLayout {
  categoria: number;
  nombre: string;
  x: number;
  ancho: number;
  etiqueta: string;
}

export interface BloqueLayout {
  codigo: string;
  nombre_bloque: string;
  cat_bloque: number;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  rx: number;
  sombra: boolean;
  fill: string;
  stroke: string;
  fontSize: number;
  nombreLineas: string[];
}

export interface EtiquetaLayout {
  texto: string;
  lineas: string[];
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  fontSize: number;
}

export interface CorrienteLayout {
  id: number;
  tipo: string;
  puntos: PuntoLayout[];
  dashed: boolean;
  etiqueta: EtiquetaLayout;
  color: string;
}

export interface LayoutBFD {
  ancho: 1056;
  alto: 816;
  encabezado: {
    titulo: string;
    lineasMeta: string[];
    fontFamily: string;
    colorTexto: string;
    fontSize: number;
  };
  columnas: ColumnaLayout[];
  bloques: BloqueLayout[];
  corrientes: CorrienteLayout[];
  pie: string;
  diseno: ParametrosDiseno;
}

// ---------------------------------------------------------------------------
// Geometría base
// ---------------------------------------------------------------------------

const ANCHO_LIENZO = 1056;
const ALTO_LIENZO = 816;
const MARGEN = 24;
const GUTTER_IZQ = 80;
const GUTTER_DER = 46;
const ANCHO_COLUMNA = (ANCHO_LIENZO - GUTTER_IZQ - GUTTER_DER) / 6; // 155
const ANCHO_BLOQUE = 74;

const TITULO_Y = 44;
const META_Y = 62;
const LINEA_META = 13;
const BANDA_Y = 108;
const BANDA_ALTO = 26;
const BLOQUES_TOP = 172;
const BLOQUES_BOTTOM = 704;
const ALTO_AREA = BLOQUES_BOTTOM - BLOQUES_TOP;
const OFFSET_BLOQUE = (ANCHO_COLUMNA - ANCHO_BLOQUE) / 2; // 39.5

const X_SALIDA_DER = ANCHO_LIENZO - 12;
const X_ENTRADA_IZQ = 12;
const CORREDOR_BASE = BLOQUES_BOTTOM + 2;
const CORREDOR_PASO = 26;
const PIE_Y = ALTO_LIENZO - 18;

const FONT_MIN = 9;
const FONT_BASE_MAX = 13;
const FACTOR_ANCHO_TEXTO = 0.62;
const FACTOR_INTERLINEADO = 1.25;
const MARGEN_COLISION = 3;
const DISTANCIA_ASOCIACION_MAX = 16;
const GAP_ETIQUETA_LINEA = 6;

const ANCHO_MAX_EXTERNA = 90;
const ANCHO_MAX_LABEL_EVA = 110;

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function clamp(valor: number, minimo: number, maximo: number): number {
  if (valor < minimo) return minimo;
  if (valor > maximo) return maximo;
  return valor;
}

function formatearNumeroCaudal(valor: number): string {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0) return "0";
  const redondeado = Math.round(valor * 1e6) / 1e6;
  const [entero = "0", decimales = ""] = redondeado.toString().split(".");
  const conMiles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimalesLimpios = decimales.replace(/0+$/, "");
  return decimalesLimpios ? `${conMiles}.${decimalesLimpios}` : conMiles;
}

function formatearCaudal(valor: number): string {
  return `${formatearNumeroCaudal(valor)} m³/d`;
}

function textoNoVacio(valor: string | null | undefined): string | null {
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  return texto.length > 0 ? texto : null;
}

function compararCodigos(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function fechaHoyEs(): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function anchoTexto(texto: string, fontSize: number): number {
  return texto.length * fontSize * FACTOR_ANCHO_TEXTO;
}

function anchoEtiqueta(lineas: readonly string[], fontSize: number): number {
  let maximo = 0;
  for (const linea of lineas) {
    const ancho = anchoTexto(linea, fontSize);
    if (ancho > maximo) maximo = ancho;
  }
  return maximo;
}

function altoEtiqueta(lineas: readonly string[], fontSize: number): number {
  const n = Math.max(1, lineas.length);
  return (n - 1) * fontSize * FACTOR_INTERLINEADO + fontSize * 1.2;
}

function envolverTexto(texto: string, anchoMaximo: number, fontSize: number): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];
  const maxCaracteres = Math.max(4, Math.floor(anchoMaximo / (fontSize * FACTOR_ANCHO_TEXTO)));
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of palabras) {
    const candidato = actual.length === 0 ? palabra : `${actual} ${palabra}`;
    if (candidato.length <= maxCaracteres || actual.length === 0) {
      actual = candidato;
      continue;
    }
    lineas.push(actual);
    actual = palabra;
  }
  if (actual.length > 0) lineas.push(actual);
  return lineas;
}

/** Caja de una etiqueta (para el verificador de colisiones). */
export interface CajaTexto {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

function cajaDeEtiqueta(etiqueta: EtiquetaLayout): CajaTexto {
  const ancho = anchoEtiqueta(etiqueta.lineas, etiqueta.fontSize);
  const alto = altoEtiqueta(etiqueta.lineas, etiqueta.fontSize);
  let x = etiqueta.x;
  if (etiqueta.anchor === "middle") x -= ancho / 2;
  else if (etiqueta.anchor === "end") x -= ancho;
  return { x, y: etiqueta.y - etiqueta.fontSize, ancho, alto };
}

function expandirCaja(caja: CajaTexto, margen: number): CajaTexto {
  return {
    x: caja.x - margen,
    y: caja.y - margen,
    ancho: caja.ancho + margen * 2,
    alto: caja.alto + margen * 2,
  };
}

function areaInterseccion(a: CajaTexto, b: CajaTexto): number {
  const ancho = Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x);
  const alto = Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y);
  return ancho > 0 && alto > 0 ? ancho * alto : 0;
}

interface Segmento {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  horizontal: boolean;
}

function normalizarPuntos(puntos: readonly PuntoLayout[]): PuntoLayout[] {
  const resultado: PuntoLayout[] = [];
  for (const punto of puntos) {
    const anterior = resultado[resultado.length - 1];
    if (anterior !== undefined && Math.abs(anterior.x - punto.x) < 1e-6 && Math.abs(anterior.y - punto.y) < 1e-6) continue;
    resultado.push(punto);
  }
  return resultado;
}

function segmentosDePolilinea(puntos: readonly PuntoLayout[]): Segmento[] {
  const segmentos: Segmento[] = [];
  for (let i = 1; i < puntos.length; i += 1) {
    const a = puntos[i - 1];
    const b = puntos[i];
    if (a === undefined || b === undefined) continue;
    if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6) continue;
    segmentos.push({
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      horizontal: Math.abs(a.y - b.y) < 1e-6,
    });
  }
  return segmentos;
}

function distanciaCajaSegmento(caja: CajaTexto, segmento: Segmento): number {
  const segMinX = Math.min(segmento.x1, segmento.x2);
  const segMaxX = Math.max(segmento.x1, segmento.x2);
  const segMinY = Math.min(segmento.y1, segmento.y2);
  const segMaxY = Math.max(segmento.y1, segmento.y2);
  const gapX = Math.max(0, segMinX - (caja.x + caja.ancho), caja.x - segMaxX);
  const gapY = Math.max(0, segMinY - (caja.y + caja.alto), caja.y - segMaxY);
  return Math.hypot(gapX, gapY);
}

function distanciaMinimaASegmentos(caja: CajaTexto, segmentos: readonly Segmento[]): number {
  let minima = Number.POSITIVE_INFINITY;
  for (const segmento of segmentos) {
    const distancia = distanciaCajaSegmento(caja, segmento);
    if (distancia < minima) minima = distancia;
  }
  return minima;
}

function partirEnLineas(texto: string, anchoMaximo: number, fontSize: number): string[] {
  const lineas = envolverTexto(texto, anchoMaximo, fontSize);
  return lineas.length > 0 ? lineas : [""];
}

function baseArriba(bordeInferior: number, lineas: readonly string[], fontSize: number): number {
  return bordeInferior - GAP_ETIQUETA_LINEA - (lineas.length - 1) * fontSize * FACTOR_INTERLINEADO - 0.2 * fontSize;
}

function baseDebajo(bordeSuperior: number, fontSize: number): number {
  return bordeSuperior + GAP_ETIQUETA_LINEA + fontSize;
}

function makeEtiqueta(
  lineas: string[],
  x: number,
  y: number,
  anchor: EtiquetaLayout["anchor"],
  fontSize: number,
): EtiquetaLayout {
  const ancho = anchoEtiqueta(lineas, fontSize);
  let xFinal = x;
  if (anchor === "start") xFinal = clamp(xFinal, MARGEN, ANCHO_LIENZO - MARGEN - ancho);
  else if (anchor === "end") xFinal = clamp(xFinal, MARGEN + ancho, ANCHO_LIENZO - MARGEN);
  else xFinal = clamp(xFinal, MARGEN + ancho / 2, ANCHO_LIENZO - MARGEN - ancho / 2);
  const yFinal = clamp(y, MARGEN, ALTO_LIENZO - MARGEN);
  return { texto: lineas.join(" "), lineas, x: Math.round(xFinal * 100) / 100, y: Math.round(yFinal * 100) / 100, anchor, fontSize };
}

// ---------------------------------------------------------------------------
// Entidades y conteos deterministas
// ---------------------------------------------------------------------------

interface BloqueBase {
  codigo: string;
  cat_bloque: number;
  nombre_bloque: string;
  id: number | null;
}

interface CorrienteResuelta {
  id: number;
  tipo: string;
  caudal: number;
  origen: BloqueBase | null;
  destino: BloqueBase | null;
  origenTexto: string | null;
  destinoTexto: string | null;
}

function indiceColumna(categoria: number): number {
  const indice = CATEGORIAS_BFD.indexOf(categoria as (typeof CATEGORIAS_BFD)[number]);
  return indice >= 0 ? indice : 0;
}

function xColumna(indice: number): number {
  return GUTTER_IZQ + indice * ANCHO_COLUMNA;
}

function resolverCorrientes(
  corrientesEntrada: readonly CorrienteBFD[],
  bloquesEntrada: readonly BloqueBFD[],
): { bloques: BloqueBase[]; corrientes: CorrienteResuelta[] } {
  const bloques: BloqueBase[] = bloquesEntrada
    .slice()
    .sort((a, b) => compararCodigos(a.codigo, b.codigo))
    .map((bloque) => ({
      codigo: bloque.codigo,
      cat_bloque: bloque.cat_bloque,
      nombre_bloque: textoNoVacio(bloque.nombre_bloque) ?? bloque.codigo,
      id: typeof bloque.id === "number" ? bloque.id : null,
    }));
  const porId = new Map<number, BloqueBase>();
  const porCodigo = new Map<string, BloqueBase>();
  for (const bloque of bloques) {
    porCodigo.set(bloque.codigo, bloque);
    if (bloque.id !== null) porId.set(bloque.id, bloque);
  }
  const resolver = (
    id: number | null | undefined,
    codigo: string | null | undefined,
  ): BloqueBase | null => {
    if (typeof id === "number") {
      const encontrado = porId.get(id);
      if (encontrado !== undefined) return encontrado;
    }
    if (typeof codigo === "string" && codigo.trim().length > 0) {
      return porCodigo.get(codigo.trim()) ?? null;
    }
    return null;
  };
  const corrientes = corrientesEntrada.map((corriente, indice) => ({
    id: typeof corriente.id === "number" ? corriente.id : indice + 1,
    tipo: corriente.tipo,
    caudal: corriente.caudal_m3d,
    origen: resolver(corriente.origen_bloque_id ?? null, corriente.origen_bloque ?? null),
    destino: resolver(corriente.destino_bloque_id ?? null, corriente.destino_bloque ?? null),
    origenTexto: textoNoVacio(corriente.origen_texto),
    destinoTexto: textoNoVacio(corriente.destino_texto),
  }));
  return { bloques, corrientes };
}

function claveOrden(corriente: CorrienteResuelta): string {
  return [
    corriente.destino?.codigo ?? "ZZZ",
    corriente.origen?.codigo ?? "ZZZ",
    corriente.tipo,
    String(corriente.id).padStart(6, "0"),
  ].join("|");
}

// ---------------------------------------------------------------------------
// Encabezado (RB-BFP-13)
// ---------------------------------------------------------------------------

function construirEncabezado(
  proyecto: ProyectoLayout,
  fecha: string,
  diseno: ParametrosDiseno,
  fontSize: number,
): LayoutBFD["encabezado"] {
  const empresa = textoNoVacio(proyecto.empresa) ?? "Empresa sin especificar";
  const planta = textoNoVacio(proyecto.planta);
  const responsable = textoNoVacio(proyecto.responsable) ?? "Sin responsable";
  return {
    titulo: textoNoVacio(proyecto.descripcion_proceso) ?? "Diagrama de Bloques de Agua",
    lineasMeta: [
      planta ? `${empresa} · ${planta}` : empresa,
      `Año base ${proyecto.anio_base} · Período: ${proyecto.periodo}`,
      `Unidad: m³/d · Versión ${proyecto.version} · Fecha: ${fecha}`,
      `Responsable: ${responsable}`,
    ],
    fontFamily: diseno.fuente,
    colorTexto: diseno.color_fuente,
    fontSize,
  };
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export function calcularLayout(entrada: {
  proyecto: ProyectoLayout;
  bloques: readonly BloqueBFD[];
  corrientes: readonly CorrienteBFD[];
  diseno?: Partial<ParametrosDiseno>;
  fecha?: string;
}): LayoutBFD {
  const diseno = disenoEfectivo(entrada.diseno);
  const fecha = textoNoVacio(entrada.fecha) ?? fechaHoyEs();
  const densidad = entrada.bloques.length + entrada.corrientes.length * 0.6;
  const fontSizeBase = clamp(Math.round(FONT_BASE_MAX - densidad * 0.12), FONT_MIN, FONT_BASE_MAX);
  const fontSizeEtiqueta = Math.max(FONT_MIN, fontSizeBase - 1);
  const fontSizeEncabezado = Math.max(FONT_MIN, fontSizeBase);

  const { bloques, corrientes } = resolverCorrientes(entrada.corrientes, entrada.bloques);

  // Entradas y salidas ordenadas (asignación determinista de k/j).
  const entradasPorDestino = new Map<string, CorrienteResuelta[]>();
  const salidasPorOrigen = new Map<string, CorrienteResuelta[]>();
  for (const corriente of corrientes) {
    if (corriente.destino !== null) {
      const lista = entradasPorDestino.get(corriente.destino.codigo) ?? [];
      lista.push(corriente);
      entradasPorDestino.set(corriente.destino.codigo, lista);
    }
    if (corriente.origen !== null) {
      const lista = salidasPorOrigen.get(corriente.origen.codigo) ?? [];
      lista.push(corriente);
      salidasPorOrigen.set(corriente.origen.codigo, lista);
    }
  }
  for (const lista of entradasPorDestino.values()) lista.sort((a, b) => claveOrden(a).localeCompare(claveOrden(b)));
  for (const lista of salidasPorOrigen.values())
    lista.sort((a, b) =>
      [a.destino?.codigo ?? "ZZZ", a.tipo, String(a.id).padStart(6, "0")]
        .join("|")
        .localeCompare(
          [b.destino?.codigo ?? "ZZZ", b.tipo, String(b.id).padStart(6, "0")].join("|"),
        ),
    );

  const indiceEntrada = new Map<number, number>();
  const indiceSalida = new Map<number, number>();
  for (const lista of entradasPorDestino.values()) {
    lista.forEach((corriente, indice) => indiceEntrada.set(corriente.id, indice));
  }
  for (const lista of salidasPorOrigen.values()) {
    lista.forEach((corriente, indice) => indiceSalida.set(corriente.id, indice));
  }

  // Alto de bloque por columna (dinámico por máximo de entradas/salidas).
  const altoPorColumna = new Array<number>(6).fill(64);
  for (const bloque of bloques) {
    const indice = indiceColumna(bloque.cat_bloque);
    const nEntradas = entradasPorDestino.get(bloque.codigo)?.length ?? 0;
    const nSalidas = salidasPorOrigen.get(bloque.codigo)?.length ?? 0;
    const necesario = Math.max(
      64,
      24 + 14 * Math.max(0, nEntradas - 1),
      18 + 40 * Math.max(0, nSalidas - 1),
    );
    altoPorColumna[indice] = Math.max(altoPorColumna[indice] ?? 64, necesario);
  }

  const bloquesGeometria: BloqueLayout[] = [];
  const porCodigo = new Map<string, BloqueLayout>();
  const bloquesPorColumna = new Map<number, BloqueBase[]>();
  for (const bloque of bloques) {
    const indice = indiceColumna(bloque.cat_bloque);
    const lista = bloquesPorColumna.get(indice) ?? [];
    lista.push(bloque);
    bloquesPorColumna.set(indice, lista);
  }

  for (let indice = 0; indice < 6; indice += 1) {
    const enColumna = bloquesPorColumna.get(indice) ?? [];
    if (enColumna.length === 0) continue;
    const n = enColumna.length;
    let alto = altoPorColumna[indice] ?? 64;
    let separacion = n > 1 ? Math.min(72, Math.floor((ALTO_AREA - n * alto) / (n - 1))) : 0;
    if (n > 1 && separacion < 10) {
      separacion = 10;
      alto = Math.max(48, Math.floor((ALTO_AREA - (n - 1) * separacion) / n));
    }
    const altoTotal = n * alto + (n - 1) * separacion;
    const inicio = BLOQUES_TOP + Math.max(0, Math.floor((ALTO_AREA - altoTotal) / 2));
    const x = xColumna(indice) + OFFSET_BLOQUE;
    enColumna.forEach((bloque, orden) => {
      const y = inicio + orden * (alto + separacion);
      const nombre = partirEnLineas(bloque.nombre_bloque, ANCHO_BLOQUE - 10, fontSizeEtiqueta);
      const paleta = PALETA_CATEGORIA[bloque.cat_bloque] ?? PALETA_CATEGORIA[1];
      const geometria: BloqueLayout = {
        codigo: bloque.codigo,
        nombre_bloque: bloque.nombre_bloque,
        cat_bloque: bloque.cat_bloque,
        x,
        y,
        ancho: ANCHO_BLOQUE,
        alto,
        rx: diseno.estilo_cuadro === "recto" ? 0 : 6,
        sombra: diseno.estilo_cuadro === "sombra",
        fill: paleta?.fill ?? "#EEF5FC",
        stroke: paleta?.stroke ?? "#0E4E8A",
        fontSize: fontSizeEtiqueta,
        nombreLineas: nombre,
      };
      bloquesGeometria.push(geometria);
      porCodigo.set(bloque.codigo, geometria);
    });
  }

  // Ancho máximo de rótulo por columna de origen (para que el primer tramo
  // horizontal del bloque origen tenga longitud suficiente).
  const corredores = new Map<number, number>();
  let corredorSiguiente = 0;
  const maxAnchoSalida = new Map<number, number>();
  for (const corriente of corrientes) {
    if (!corriente.origen) continue;
    if (corriente.tipo !== "salida_bloque" && corriente.tipo !== "recirculacion") continue;
    const columna = indiceColumna(corriente.origen.cat_bloque);
    const ancho = anchoEtiqueta([formatearCaudal(corriente.caudal)], fontSizeEtiqueta);
    maxAnchoSalida.set(columna, Math.max(maxAnchoSalida.get(columna) ?? 0, ancho));
  }

  const rutas: { corriente: CorrienteResuelta; puntos: PuntoLayout[]; dashed: boolean; etiqueta: EtiquetaLayout }[] = [];

  function etiquetaInterna(corriente: CorrienteResuelta): string[] {
    return corriente.tipo === "recirculacion"
      ? [formatearCaudal(corriente.caudal), "recirculación / reúso"]
      : [formatearCaudal(corriente.caudal)];
  }

  function agregarEtiqueta(
    lineas: string[],
    x: number,
    y: number,
    anchor: EtiquetaLayout["anchor"],
  ): EtiquetaLayout {
    return makeEtiqueta(lineas, x, y, anchor, fontSizeEtiqueta);
  }

  function corridorY(corriente: CorrienteResuelta): number {
    const existente = corredores.get(corriente.id);
    if (existente !== undefined) return existente;
    const y = CORREDOR_BASE + corredorSiguiente * CORREDOR_PASO;
    corredorSiguiente += 1;
    corredores.set(corriente.id, y);
    return y;
  }

  for (const corriente of corrientes) {
    const { tipo, origen, destino } = corriente;
    if (!origen && tipo !== "entrada_externa") continue;

    const k = indiceEntrada.get(corriente.id) ?? 0;
    const j = indiceSalida.get(corriente.id) ?? 0;

    // --- Entrada externa.
    if (tipo === "entrada_externa") {
      if (!destino) continue;
      const bloque = porCodigo.get(destino.codigo);
      if (!bloque) continue;
      const yEntrada = bloque.y + 10 + 14 * k;
      const columnaDestino = indiceColumna(destino.cat_bloque);
      const lineas = [
        formatearCaudal(corriente.caudal),
        ...envolverTexto(
          corriente.origenTexto ?? "Procedencia externa",
          ANCHO_MAX_EXTERNA,
          fontSizeEtiqueta,
        ),
      ];
      if (columnaDestino === 0) {
        rutas.push({
          corriente,
          puntos: [
            { x: X_ENTRADA_IZQ, y: yEntrada },
            { x: bloque.x, y: yEntrada },
          ],
          dashed: false,
          etiqueta: agregarEtiqueta(
            lineas,
            4,
            baseArriba(yEntrada, lineas, fontSizeEtiqueta),
            "start",
          ),
        });
      } else {
        const y = corridorY(corriente);
        const xLane = bloque.x - 4;
        rutas.push({
          corriente,
          puntos: [
            { x: X_ENTRADA_IZQ, y: yEntrada },
            { x: X_ENTRADA_IZQ, y },
            { x: xLane, y },
            { x: xLane, y: yEntrada },
            { x: bloque.x, y: yEntrada },
          ],
          dashed: false,
          etiqueta: agregarEtiqueta(
            lineas,
            4,
            baseArriba(y, lineas, fontSizeEtiqueta),
            "start",
          ),
        });
      }
      continue;
    }

    if (!origen) continue;
    const bloqueOrigen = porCodigo.get(origen.codigo);
    if (!bloqueOrigen) continue;
    const ySalida = bloqueOrigen.y + 10 + 40 * j;
    const columnaOrigen = indiceColumna(origen.cat_bloque);

    // --- Pérdida por evaporación.
    if (tipo === "perdida_evap") {
      const inicio = { x: bloqueOrigen.x + bloqueOrigen.ancho / 2, y: bloqueOrigen.y };
      const fin = { x: inicio.x, y: Math.max(MARGEN + 10, inicio.y - 22) };
      const lineas = [
        formatearCaudal(corriente.caudal),
        ...envolverTexto(corriente.destinoTexto ?? "Evaporación", 90, fontSizeEtiqueta),
      ];
      rutas.push({
        corriente,
        puntos: [inicio, fin],
        dashed: false,
        etiqueta: agregarEtiqueta(
          lineas,
          inicio.x,
          baseArriba(bloqueOrigen.y - 22, lineas, fontSizeEtiqueta),
          "middle",
        ),
      });
      continue;
    }

    // --- Retiro de lodos.
    if (tipo === "retiro_lodos") {
      const inicio = { x: bloqueOrigen.x + bloqueOrigen.ancho / 2, y: bloqueOrigen.y + bloqueOrigen.alto };
      const fin = { x: inicio.x, y: Math.min(ALTO_LIENZO - MARGEN - 24, inicio.y + 22) };
      const lineas = [
        formatearCaudal(corriente.caudal),
        ...envolverTexto(corriente.destinoTexto ?? "Retiro de lodos", 90, fontSizeEtiqueta),
      ];
      rutas.push({
        corriente,
        puntos: [inicio, fin],
        dashed: false,
        etiqueta: agregarEtiqueta(
          lineas,
          inicio.x,
          baseDebajo(bloqueOrigen.y + bloqueOrigen.alto + 22, fontSizeEtiqueta),
          "middle",
        ),
      });
      continue;
    }

    // --- Salida del sistema.
    if (tipo === "salida_sistema") {
      const lineas = [
        formatearCaudal(corriente.caudal),
        ...envolverTexto(corriente.destinoTexto ?? "Salida del sistema", ANCHO_MAX_LABEL_EVA, fontSizeEtiqueta),
      ];
      if (columnaOrigen === 5) {
        rutas.push({
          corriente,
          puntos: [
            { x: bloqueOrigen.x + bloqueOrigen.ancho, y: ySalida },
            { x: X_SALIDA_DER, y: ySalida },
          ],
          dashed: false,
          etiqueta: agregarEtiqueta(
            lineas,
            X_SALIDA_DER,
            baseArriba(bloqueOrigen.y + 2, lineas, fontSizeEtiqueta),
            "end",
          ),
        });
      } else {
        const y = corridorY(corriente);
        corredorSiguiente += Math.max(0, Math.ceil((altoEtiqueta(lineas, fontSizeEtiqueta) + 6) / CORREDOR_PASO) - 1);
        const xCanal = bloqueOrigen.x + bloqueOrigen.ancho + (maxAnchoSalida.get(columnaOrigen) ?? 45) + 20;
        rutas.push({
          corriente,
          puntos: [
            { x: bloqueOrigen.x + bloqueOrigen.ancho, y: ySalida },
            { x: xCanal, y: ySalida },
            { x: xCanal, y },
            { x: X_SALIDA_DER, y },
          ],
          dashed: false,
          etiqueta: agregarEtiqueta(
            lineas,
            X_SALIDA_DER,
            baseDebajo(y, fontSizeEtiqueta),
            "end",
          ),
        });
      }
      continue;
    }

    if (!destino) continue;
    const bloqueDestino = porCodigo.get(destino.codigo);
    if (!bloqueDestino) continue;
    const columnaDestino = indiceColumna(destino.cat_bloque);
    const yEntrada = bloqueDestino.y + 10 + 14 * k;
    const lineas = etiquetaInterna(corriente);
    const origenDerecha = bloqueOrigen.x + bloqueOrigen.ancho;
    const maxAncho = maxAnchoSalida.get(columnaOrigen) ?? 45;
    const xLane = origenDerecha + maxAncho + 12;
    const dashed = tipo === "recirculacion";
    const puntos: PuntoLayout[] = [];

    if (columnaOrigen === columnaDestino) {
      const referenciaY = yEntrada <= ySalida ? bloqueDestino.y - 8 : bloqueDestino.y + bloqueDestino.alto + 8;
      puntos.push(
        { x: origenDerecha, y: ySalida },
        { x: xLane, y: ySalida },
        { x: xLane, y: referenciaY },
        { x: bloqueDestino.x - 8, y: referenciaY },
        { x: bloqueDestino.x - 8, y: yEntrada },
        { x: bloqueDestino.x, y: yEntrada },
      );
    } else if (columnaDestino === columnaOrigen + 1) {
      puntos.push(
        { x: origenDerecha, y: ySalida },
        { x: xLane, y: ySalida },
        { x: xLane, y: yEntrada },
        { x: bloqueDestino.x, y: yEntrada },
      );
    } else {
      const y = corridorY(corriente);
      const xAprox = bloqueDestino.x - 4;
      puntos.push(
        { x: origenDerecha, y: ySalida },
        { x: xLane, y: ySalida },
        { x: xLane, y },
        { x: xAprox, y },
        { x: xAprox, y: yEntrada },
        { x: bloqueDestino.x, y: yEntrada },
      );
    }

    rutas.push({
      corriente,
      puntos,
      dashed,
      etiqueta: agregarEtiqueta(
        lineas,
        origenDerecha + 4,
        baseArriba(ySalida, lineas, fontSizeEtiqueta),
        "start",
      ),
    });
  }

  return {
    ancho: ANCHO_LIENZO,
    alto: ALTO_LIENZO,
    encabezado: construirEncabezado(entrada.proyecto, fecha, diseno, fontSizeEncabezado),
    columnas: CATEGORIAS_BFD.map((categoria, indice) => ({
      categoria,
      nombre: NOMBRE_COLUMNA[categoria],
      x: xColumna(indice),
      ancho: ANCHO_COLUMNA,
      etiqueta: `${categoria} · ${NOMBRE_COLUMNA[categoria]}`,
    })),
    bloques: bloquesGeometria,
    corrientes: rutas.map((ruta) => ({
      id: ruta.corriente.id,
      tipo: ruta.corriente.tipo,
      puntos: normalizarPuntos(ruta.puntos),
      dashed: ruta.dashed,
      etiqueta: ruta.etiqueta,
      color: diseno.color_linea,
    })),
    pie: "Caudales en m³/d",
    diseno,
  };
}

// ---------------------------------------------------------------------------
// Detección de colisiones y asociación
// ---------------------------------------------------------------------------

export interface ColisionEtiqueta {
  tipo: "etiqueta-bloque" | "etiqueta-etiqueta" | "etiqueta-linea" | "asociacion";
  a: string;
  b: string;
  area: number;
  corrienteId?: number;
  distanciaPropia?: number;
  distanciaAjena?: number;
}

export function detectarColisionesEtiquetas(
  layout: LayoutBFD,
  margen = MARGEN_COLISION,
  margenLinea = 2.5,
): ColisionEtiqueta[] {
  const colisiones: ColisionEtiqueta[] = [];
  const segmentosPorCorriente = new Map<number, Segmento[]>();
  for (const corriente of layout.corrientes) {
    segmentosPorCorriente.set(corriente.id, segmentosDePolilinea(corriente.puntos));
  }
  const cajas = layout.corrientes.map((corriente) => ({
    corriente,
    caja: cajaDeEtiqueta(corriente.etiqueta),
  }));

  for (const { corriente, caja } of cajas) {
    for (const bloque of layout.bloques) {
      const cajaBloque = expandirCaja(
        { x: bloque.x, y: bloque.y, ancho: bloque.ancho, alto: bloque.alto },
        margen,
      );
      const area = areaInterseccion(caja, cajaBloque);
      if (area > 0) {
        colisiones.push({
          tipo: "etiqueta-bloque",
          a: `corriente ${corriente.id}: ${corriente.etiqueta.texto}`,
          b: bloque.codigo,
          area: Math.round(area),
          corrienteId: corriente.id,
        });
      }
    }
  }

  for (let i = 0; i < cajas.length; i += 1) {
    for (let j = i + 1; j < cajas.length; j += 1) {
      const a = cajas[i];
      const b = cajas[j];
      if (a === undefined || b === undefined) continue;
      if (areaInterseccion(expandirCaja(a.caja, margen), b.caja) > 0) {
        colisiones.push({
          tipo: "etiqueta-etiqueta",
          a: `corriente ${a.corriente.id}: ${a.corriente.etiqueta.texto}`,
          b: `corriente ${b.corriente.id}: ${b.corriente.etiqueta.texto}`,
          area: 1,
          corrienteId: a.corriente.id,
        });
      }
    }
  }

  for (const { corriente, caja } of cajas) {
    for (const [id, segmentos] of segmentosPorCorriente) {
      for (const segmento of segmentos) {
        const distancia = distanciaCajaSegmento(caja, segmento);
        if (distancia < margenLinea) {
          colisiones.push({
            tipo: "etiqueta-linea",
            a: `corriente ${corriente.id}: ${corriente.etiqueta.texto}`,
            b: `segmento de corriente ${id}`,
            area: 0,
            corrienteId: corriente.id,
            distanciaPropia: Math.round(distancia * 100) / 100,
          });
        }
      }
    }
  }

  for (const { corriente } of cajas) {
    const caja = cajaDeEtiqueta(corriente.etiqueta);
    const propios = segmentosPorCorriente.get(corriente.id) ?? [];
    const propia = distanciaMinimaASegmentos(caja, propios);
    let ajena = Number.POSITIVE_INFINITY;
    let ajenaId: number | null = null;
    for (const [id, segmentos] of segmentosPorCorriente) {
      if (id === corriente.id) continue;
      const distancia = distanciaMinimaASegmentos(caja, segmentos);
      if (distancia < ajena) {
        ajena = distancia;
        ajenaId = id;
      }
    }
    if (propia > DISTANCIA_ASOCIACION_MAX || !(propia < ajena - 0.5)) {
      colisiones.push({
        tipo: "asociacion",
        a: `corriente ${corriente.id}: ${corriente.etiqueta.texto}`,
        b: ajenaId === null ? "sin ajenas" : `corriente ${ajenaId}`,
        area: 0,
        corrienteId: corriente.id,
        distanciaPropia: Math.round(propia * 100) / 100,
        distanciaAjena: Number.isFinite(ajena) ? Math.round(ajena * 100) / 100 : undefined,
      });
    }
  }

  return colisiones;
}

// ---------------------------------------------------------------------------
// Utilidades de presentación
// ---------------------------------------------------------------------------

export const GEOMETRIA_LIENZO = Object.freeze({
  ancho: ANCHO_LIENZO,
  alto: ALTO_LIENZO,
  margen: MARGEN,
  tituloY: TITULO_Y,
  metaY: META_Y,
  lineaMeta: LINEA_META,
  bandaY: BANDA_Y,
  bandaAlto: BANDA_ALTO,
  bloquesTop: BLOQUES_TOP,
  bloquesBottom: BLOQUES_BOTTOM,
  pieY: PIE_Y,
});

export { REGEX_PRODUCTO_INCORPORADO_BFD };
