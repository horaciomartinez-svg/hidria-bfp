/**
 * bfpLayout — motor puro de layout del BFD (fase P2).
 *
 * Módulo PURO: sin DOM, sin APIs de Node y sin Cloudflare. Lo consumen
 * `DiagramCanvas`, las pantallas de personalización/diagrama y los tests
 * unitarios (ADR-009 L1; contrato exacto en `docs/00/API-P2.md` §2).
 *
 * Decisiones de layout (ADR-009 L1/L2):
 *  - Lienzo fijo 1056 × 816 px lógicos (carta horizontal, DA-BFP-11), margen 24.
 *  - Encabezado documental RB-BFP-13 + pie «Caudales en m³/d».
 *  - Seis columnas iguales (1 Captación … 6 Evacuación); bloques apilados por
 *    código dentro de su columna, sin solapamientos.
 *  - Rutas ortogonales (solo segmentos H/V): entradas externas por el borde
 *    izquierdo, salidas del sistema por el derecho, pérdidas hacia arriba,
 *    retiros de lodos hacia abajo y recirculación discontinua. Los saltos de
 *    varias columnas y los retornos usan un corredor inferior para no cruzar
 *    bloques; las entradas a columnas > 1 usan ese mismo corredor.
 *  - Etiquetas: se estiman sus rectángulos de texto (ancho ≈ máx. caracteres ×
 *    fontSize × 0.60) y se colocan en el primer hueco libre sin invadir bloques,
 *    la barra de encabezado, el título/pie ni otras etiquetas (3 px de margen).
 *    Los rótulos largos se envuelven en líneas; nunca se recortan (R-7).
 *  - Texto automático (mínimo 9 px, RB-BFP-19): el tamaño baja con la densidad
 *    y el nombre del bloque se parte en líneas antes que recortar información.
 *  - Determinista: misma entrada → mismo `LayoutBFD` (la fecha por defecto es
 *    «hoy» salvo que se pase `fecha`, tal como fija el contrato).
 *  - La paleta por categoría es fija (RB-BFP-17); el diseño personalizado solo
 *    controla color de líneas, estilo de cuadro, fuente y color de fuente.
 */

import {
  CATEGORIAS_BFD,
  NOMBRE_COLUMNA,
  REGEX_PRODUCTO_INCORPORADO_BFD,
  type BloqueBFD,
  type CorrienteBFD,
} from "./bfpGraph";

// ---------------------------------------------------------------------------
// Diseño personalizado (contrato API-P2 §1)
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
  /** Color de líneas y flechas (#RRGGBB). */
  color_linea: string;
  estilo_cuadro: EstiloCuadro;
  fuente: FuenteDiseno;
  /** Color del texto del documento (#RRGGBB). */
  color_fuente: string;
  /** v1.0: solo «auto» (RB-BFP-19 / DA-BFP-11). */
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

/** Normaliza un diseño parcial: campos inválidos caen a los defaults. */
export function disenoEfectivo(parcial?: Partial<ParametrosDiseno>): ParametrosDiseno {
  const base = { ...DISENO_POR_DEFECTO };
  if (!parcial) return base;

  if (
    typeof parcial.color_linea === "string" &&
    REGEX_COLOR_HEX.test(parcial.color_linea)
  ) {
    base.color_linea = parcial.color_linea;
  }
  if (
    typeof parcial.color_fuente === "string" &&
    REGEX_COLOR_HEX.test(parcial.color_fuente)
  ) {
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

// ---------------------------------------------------------------------------
// Paleta fija por categoría (ADR-009 L2; el color nunca sustituye información)
// ---------------------------------------------------------------------------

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

/** Color de las barras de encabezado de columna (marca SnapFlowH2O). */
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
  /** Unidad de captura; el lienzo rotula siempre m³/d (R-1). */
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
  /** 0 recto; > 0 redondeado. */
  rx: number;
  sombra: boolean;
  fill: string;
  stroke: string;
  /** >= 9 (RB-BFP-19). */
  fontSize: number;
  nombreLineas: string[];
}

export interface EtiquetaLayout {
  /** Una línea completa (accesibilidad/tests). */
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
  /** Polilínea ortogonal: segmentos exclusivamente H o V. */
  puntos: PuntoLayout[];
  /** true solo para recirculación (RB-BFP-9). */
  dashed: boolean;
  etiqueta: EtiquetaLayout;
  /** color_linea del diseño activo. */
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
// Constantes geométricas del lienzo
// ---------------------------------------------------------------------------

const ANCHO_LIENZO = 1056;
const ALTO_LIENZO = 816;
const MARGEN = 24;

const NUM_COLUMNAS = 6;
const ANCHO_COLUMNA = (ANCHO_LIENZO - 2 * MARGEN) / NUM_COLUMNAS; // 168
const ANCHO_BLOQUE = 118;
const OFFSET_BLOQUE = (ANCHO_COLUMNA - ANCHO_BLOQUE) / 2; // 25

const TITULO_Y = 44;
const META_Y = 62;
const LINEA_META = 13;
const BANDA_Y = 108;
const BANDA_ALTO = 26;
const BLOQUES_TOP = 172;
const BLOQUES_BOTTOM = 704;
const ALTO_BLOQUE_MAX = 84;
const ALTO_BLOQUE_MIN = 40;
const SEPARACION_BLOQUES = 44;

const EVAP_ALTO = 20;
const LODOS_ALTO = 20;

const CORREDOR_RECIRCULACION = 736;
const CORREDOR_SALTO = 752;
const CORREDOR_ENTRADA = 768;
const CORREDOR_SALIDA = 778;

const X_SALIDA_IZQUIERDA = 12;
const X_SALIDA_DERECHA = ANCHO_LIENZO - 12;
const PIE_Y = ALTO_LIENZO - 18;

const FONT_MIN = 9;
const FONT_BASE_MAX = 13;

/** Estimación conservadora del ancho de carácter (em); cubre fuentes anchas. */
const FACTOR_ANCHO_TEXTO = 0.62;
const FACTOR_INTERLINEADO = 1.25;
const MARGEN_COLISION = 3;
const PADDING_ETIQUETA = 4;

/** Anchos máximos de rótulo por tipo (px), previos a envolver en líneas. */
const ANCHO_MAX_EXTERNA = 190;
const ANCHO_MAX_INTERNA = 150;
const ANCHO_MAX_PERDIDA = 160;

// ---------------------------------------------------------------------------
// Utilidades puras
// ---------------------------------------------------------------------------

function clamp(valor: number, minimo: number, maximo: number): number {
  if (valor < minimo) return minimo;
  if (valor > maximo) return maximo;
  return valor;
}

/** Formatea la parte numérica de un caudal (miles con coma, hasta 6 decimales). */
function formatearNumeroCaudal(valor: number): string {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0) {
    return "0";
  }
  const redondeado = Math.round(valor * 1e6) / 1e6;
  const [entero = "0", decimales = ""] = redondeado.toString().split(".");
  const conMiles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimalesLimpios = decimales.replace(/0+$/, "");
  return decimalesLimpios ? `${conMiles}.${decimalesLimpios}` : conMiles;
}

/** Formatea un caudal como en las figuras del Instructivo: 9,850 m³/d. */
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

/** Fecha de emisión por defecto: hoy en es-ES (el contrato lo permite). */
function fechaHoyEs(): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

/** Ancho aproximado (en px) de una línea de texto. */
function anchoTexto(texto: string, fontSize: number): number {
  return texto.length * fontSize * FACTOR_ANCHO_TEXTO;
}

/** Ancho aproximado (en px) de la línea más larga de una etiqueta. */
function anchoEtiqueta(lineas: readonly string[], fontSize: number): number {
  let maximo = 0;
  for (const linea of lineas) {
    const ancho = anchoTexto(linea, fontSize);
    if (ancho > maximo) maximo = ancho;
  }
  return maximo;
}

/** Alto estimado de un bloque de líneas (incluye ascendentes/descendentes). */
function altoEtiqueta(lineas: readonly string[], fontSize: number): number {
  const n = Math.max(1, lineas.length);
  return (n - 1) * fontSize * FACTOR_INTERLINEADO + fontSize * 1.2;
}

/** Parte un texto por palabras para que cada línea quepa en `anchoMaximo`. */
function envolverTexto(
  texto: string,
  anchoMaximo: number,
  fontSize: number,
): string[] {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [];
  const maxCaracteres = Math.max(
    4,
    Math.floor(anchoMaximo / (fontSize * FACTOR_ANCHO_TEXTO)),
  );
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

/** Construye las líneas de un rótulo (caudal + texto R-7 envuelto). */
function construirLineasEtiqueta(
  caudal: string,
  texto: string | null,
  anchoMaximo: number,
  fontSize: number,
): string[] {
  const lineas = [caudal];
  if (texto !== null) lineas.push(...envolverTexto(texto, anchoMaximo, fontSize));
  return lineas;
}

/** Parte un texto en líneas por palabras para un ancho aproximado (bloques). */
function partirEnLineas(
  texto: string,
  anchoMaximo: number,
  fontSize: number,
): string[] {
  const lineas = envolverTexto(texto, anchoMaximo, fontSize);
  return lineas.length > 0 ? lineas : [""];
}

/** Rectángulo aproximado de una etiqueta ya colocada. */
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
  if (ancho <= 0 || alto <= 0) return 0;
  return ancho * alto;
}

/** Ajusta la etiqueta para que no quede fuera del lienzo (API-P2 §2.1). */
function colocarEtiqueta(
  lineas: string[],
  x: number,
  y: number,
  anchor: EtiquetaLayout["anchor"],
  fontSize: number,
): EtiquetaLayout {
  const ancho = anchoEtiqueta(lineas, fontSize);

  let xFinal = x;
  if (anchor === "start") {
    xFinal = clamp(xFinal, MARGEN, ANCHO_LIENZO - MARGEN - ancho);
  } else if (anchor === "end") {
    xFinal = clamp(xFinal, MARGEN + ancho, ANCHO_LIENZO - MARGEN);
  } else {
    if (xFinal - ancho / 2 < MARGEN) {
      xFinal = MARGEN + ancho / 2;
    } else if (xFinal + ancho / 2 > ANCHO_LIENZO - MARGEN) {
      xFinal = ANCHO_LIENZO - MARGEN - ancho / 2;
    }
  }

  const yFinal = clamp(y, MARGEN, ALTO_LIENZO - MARGEN);

  return {
    texto: lineas.join(" "),
    lineas,
    x: Math.round(xFinal * 100) / 100,
    y: Math.round(yFinal * 100) / 100,
    anchor,
    fontSize,
  };
}

// ---------------------------------------------------------------------------
// Colocación de etiquetas con zonas ocupadas
// ---------------------------------------------------------------------------

interface CandidatoEtiqueta {
  x: number;
  y: number;
  anchor: EtiquetaLayout["anchor"];
}

function dentroDeZonaPermitida(caja: CajaTexto): boolean {
  return (
    caja.x >= MARGEN - 1 &&
    caja.x + caja.ancho <= ANCHO_LIENZO - MARGEN + 1 &&
    caja.y >= BANDA_Y + BANDA_ALTO + MARGEN_COLISION &&
    caja.y + caja.alto <= ALTO_LIENZO - MARGEN - 12
  );
}

/**
 * Elige el primer candidato libre (sin invadir zonas ocupadas), probando
 * desplazamientos verticales de 12–14 px y, si hace falta, horizontales.
 * Si ninguno está libre, devuelve el de menor área de solape (nunca recorta
 * texto: la legibilidad manda antes que la cercanía al tramo).
 */
function elegirEtiqueta(
  lineas: string[],
  preferidos: readonly CandidatoEtiqueta[],
  ocupados: CajaTexto[],
  fontSize: number,
): EtiquetaLayout {
  const paso = Math.max(12, Math.round(fontSize * FACTOR_INTERLINEADO) + 3);
  const nivelesY = [0, -paso, paso, -2 * paso, 2 * paso, -3 * paso, 3 * paso, -4 * paso, 4 * paso, -5 * paso, 5 * paso];
  const desplazamientosX = [0, -20, 20, -40, 40, -60, 60, -80, 80];

  interface Evaluacion {
    etiqueta: EtiquetaLayout;
    caja: CajaTexto;
    puntuacion: number;
    libre: boolean;
  }

  function evaluar(candidato: CandidatoEtiqueta): Evaluacion {
    const etiqueta = colocarEtiqueta(
      lineas,
      candidato.x,
      candidato.y,
      candidato.anchor,
      fontSize,
    );
    const caja = expandirCaja(cajaDeEtiqueta(etiqueta), PADDING_ETIQUETA);
    const permitida = dentroDeZonaPermitida(caja);
    let solape = 0;
    for (const ocupado of ocupados) solape += areaInterseccion(caja, ocupado);
    return {
      etiqueta,
      caja,
      puntuacion: (permitida ? 0 : 1e9) + solape,
      libre: permitida && solape === 0,
    };
  }

  let mejor: Evaluacion | null = null;

  function probar(candidato: CandidatoEtiqueta): Evaluacion | null {
    const evaluacion = evaluar(candidato);
    if (mejor === null || evaluacion.puntuacion < mejor.puntuacion) mejor = evaluacion;
    if (evaluacion.libre) {
      ocupados.push(evaluacion.caja);
      return evaluacion;
    }
    return null;
  }

  // 1) Candidatos preferidos, con desplazamientos verticales.
  for (const preferido of preferidos) {
    for (const desplazamientoY of nivelesY) {
      const elegida = probar({ ...preferido, y: preferido.y + desplazamientoY });
      if (elegida !== null) return elegida.etiqueta;
    }
  }

  // 2) Desplazamientos horizontales (para esquivar bloques/etiquetas).
  for (const preferido of preferidos) {
    for (const desplazamientoY of nivelesY) {
      for (const desplazamientoX of desplazamientosX) {
        if (desplazamientoX === 0) continue;
        const elegida = probar({
          ...preferido,
          x: preferido.x + desplazamientoX,
          y: preferido.y + desplazamientoY,
        });
        if (elegida !== null) return elegida.etiqueta;
      }
    }
  }

  // 3) Barrido de respaldo en la franja libre más cercana (por si no cabe
  //    junto al tramo): se conserva el texto completo, solo se aleja la caja.
  for (const preferido of preferidos) {
    for (let fila = 0; fila <= 12; fila += 1) {
      const desplazamientoY = fila * paso * (fila % 2 === 0 ? 1 : -1);
      for (let columna = 0; columna <= 16; columna += 1) {
        const desplazamientoX = columna * 24 * (columna % 2 === 0 ? 1 : -1);
        const elegida = probar({
          ...preferido,
          x: preferido.x + desplazamientoX,
          y: preferido.y + desplazamientoY,
        });
        if (elegida !== null) return elegida.etiqueta;
      }
    }
  }

  const elegido = mejor as Evaluacion | null;
  if (elegido === null) {
    return colocarEtiqueta(lineas, preferidos[0]?.x ?? MARGEN, preferidos[0]?.y ?? MARGEN, preferidos[0]?.anchor ?? "start", fontSize);
  }
  ocupados.push(elegido.caja);
  return elegido.etiqueta;
}

// ---------------------------------------------------------------------------
// Geometría de columnas y canales
// ---------------------------------------------------------------------------

function xColumna(indiceColumna: number): number {
  return MARGEN + indiceColumna * ANCHO_COLUMNA;
}

/** Canal vertical entre la columna `c` y la `c+1` (borde común). */
function canalDerecha(indiceColumna: number): number {
  return xColumna(indiceColumna) + ANCHO_COLUMNA;
}

/** Canal vertical a la izquierda de la columna `d` (columna 0: margen). */
function canalIzquierda(indiceColumna: number): number {
  if (indiceColumna === 0) return MARGEN + 12;
  return xColumna(indiceColumna);
}

function columnasDeCategoria(cat: number): number {
  const indice = CATEGORIAS_BFD.indexOf(cat as (typeof CATEGORIAS_BFD)[number]);
  return indice >= 0 ? indice : 0;
}

// ---------------------------------------------------------------------------
// Encabezado documental (RB-BFP-13)
// ---------------------------------------------------------------------------

function construirEncabezado(
  proyecto: ProyectoLayout,
  fecha: string,
  fontFamily: string,
  colorTexto: string,
  fontSize: number,
): LayoutBFD["encabezado"] {
  const empresa = textoNoVacio(proyecto.empresa) ?? "Empresa sin especificar";
  const planta = textoNoVacio(proyecto.planta);
  const responsable = textoNoVacio(proyecto.responsable) ?? "Sin responsable";

  const lineasMeta = [
    planta ? `${empresa} · ${planta}` : empresa,
    `Año base ${proyecto.anio_base} · Período: ${proyecto.periodo}`,
    `Unidad: m³/d · Versión ${proyecto.version} · Fecha: ${fecha}`,
    `Responsable: ${responsable}`,
  ];

  return {
    titulo: textoNoVacio(proyecto.descripcion_proceso) ?? "Diagrama de Bloques de Agua",
    lineasMeta,
    fontFamily,
    colorTexto,
    fontSize,
  };
}

// ---------------------------------------------------------------------------
// Bloques
// ---------------------------------------------------------------------------

interface BloqueGeometria {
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

/** Ajusta tamaño de letra y líneas del nombre para que quepa en el bloque. */
function ajustarTextoBloque(
  nombre: string,
  altoBloque: number,
  anchoBloque: number,
  fontSizeBase: number,
): { fontSize: number; lineas: string[] } {
  let fontSize: number = fontSizeBase;
  let lineas: string[] = [];
  while (fontSize >= FONT_MIN) {
    lineas = partirEnLineas(nombre, anchoBloque - 10, fontSize);
    const altoDisponible = altoBloque - 22; // deja espacio para el código
    const maxLineas = Math.max(1, Math.floor(altoDisponible / (fontSize * 1.2)));
    if (lineas.length <= maxLineas) {
      return { fontSize, lineas };
    }
    fontSize -= 1;
  }
  return {
    fontSize: FONT_MIN,
    lineas: partirEnLineas(nombre, anchoBloque - 10, FONT_MIN),
  };
}

function construirBloques(
  bloques: readonly BloqueBFD[],
  diseno: ParametrosDiseno,
  fontSizeBase: number,
): BloqueGeometria[] {
  const resultado: BloqueGeometria[] = [];
  const altoDisponible = BLOQUES_BOTTOM - BLOQUES_TOP;

  for (let indiceColumna = 0; indiceColumna < NUM_COLUMNAS; indiceColumna += 1) {
    const categoria = CATEGORIAS_BFD[indiceColumna];
    if (categoria === undefined) continue;
    const enColumna = bloques
      .filter((bloque) => bloque.cat_bloque === categoria)
      .slice()
      .sort((a, b) => compararCodigos(a.codigo, b.codigo));
    if (enColumna.length === 0) continue;

    const n = enColumna.length;
    let separacion = SEPARACION_BLOQUES;
    let altoBloque = Math.min(
      ALTO_BLOQUE_MAX,
      Math.floor((altoDisponible - (n - 1) * separacion) / n),
    );
    if (altoBloque < ALTO_BLOQUE_MIN) {
      // Columnas muy densas (>12 bloques): se compacta antes que solapar.
      separacion = 10;
      altoBloque = Math.max(
        26,
        Math.floor((altoDisponible - (n - 1) * separacion) / n),
      );
      separacion =
        n > 1
          ? Math.max(6, Math.floor((altoDisponible - n * altoBloque) / (n - 1)))
          : 0;
    }

    const x = xColumna(indiceColumna) + OFFSET_BLOQUE;
    const paleta = PALETA_CATEGORIA[categoria] ?? PALETA_CATEGORIA[1];
    const altoTotal = n * altoBloque + (n - 1) * separacion;
    // Centrado vertical acotado: el lienzo no queda con un vacío excesivo
    // bajo la barra de encabezado y las pérdidas tienen sitio arriba.
    const inicioColumna =
      BLOQUES_TOP +
      Math.min(28, Math.max(0, Math.floor((altoDisponible - altoTotal) / 2)));

    for (let indice = 0; indice < n; indice += 1) {
      const bloque = enColumna[indice];
      if (bloque === undefined) continue;
      const y = inicioColumna + indice * (altoBloque + separacion);
      const nombre = textoNoVacio(bloque.nombre_bloque) ?? bloque.codigo;
      const texto = ajustarTextoBloque(nombre, altoBloque, ANCHO_BLOQUE, fontSizeBase);
      resultado.push({
        codigo: bloque.codigo,
        nombre_bloque: nombre,
        cat_bloque: bloque.cat_bloque,
        x,
        y,
        ancho: ANCHO_BLOQUE,
        alto: altoBloque,
        rx: diseno.estilo_cuadro === "recto" ? 0 : 6,
        sombra: diseno.estilo_cuadro === "sombra",
        fill: paleta?.fill ?? "#EEF5FC",
        stroke: paleta?.stroke ?? "#0E4E8A",
        fontSize: texto.fontSize,
        nombreLineas: texto.lineas,
      });
    }
  }

  return resultado;
}

// ---------------------------------------------------------------------------
// Corrientes: rutas ortogonales y etiquetas sin colisión
// ---------------------------------------------------------------------------

type Lado = "izquierda" | "derecha" | "arriba" | "abajo";

function puntoLado(bloque: BloqueGeometria, lado: Lado): PuntoLayout {
  switch (lado) {
    case "izquierda":
      return { x: bloque.x, y: bloque.y + bloque.alto / 2 };
    case "derecha":
      return { x: bloque.x + bloque.ancho, y: bloque.y + bloque.alto / 2 };
    case "arriba":
      return { x: bloque.x + bloque.ancho / 2, y: bloque.y };
    case "abajo":
      return { x: bloque.x + bloque.ancho / 2, y: bloque.y + bloque.alto };
  }
}

interface CorrienteResuelta {
  readonly corriente: CorrienteBFD;
  readonly id: number;
  readonly origen: BloqueGeometria | null;
  readonly destino: BloqueGeometria | null;
}

function resolverCorrientes(
  corrientes: readonly CorrienteBFD[],
  bloques: readonly BloqueGeometria[],
  bloquesEntrada: readonly BloqueBFD[],
): CorrienteResuelta[] {
  const porId = new Map<number, BloqueGeometria>();
  const porCodigo = new Map<string, BloqueGeometria>();
  for (const bloque of bloques) porCodigo.set(bloque.codigo, bloque);
  for (const bloque of bloquesEntrada) {
    if (typeof bloque.id === "number") {
      const geometria = porCodigo.get(bloque.codigo);
      if (geometria !== undefined) porId.set(bloque.id, geometria);
    }
  }

  const resolver = (
    id: number | null | undefined,
    codigo: string | null | undefined,
  ): BloqueGeometria | null => {
    if (typeof id === "number") {
      const porIdB = porId.get(id);
      if (porIdB !== undefined) return porIdB;
    }
    if (typeof codigo === "string" && codigo.trim().length > 0) {
      const porCodigoB = porCodigo.get(codigo.trim());
      if (porCodigoB !== undefined) return porCodigoB;
    }
    return null;
  };

  return corrientes.map((corriente, indice) => ({
    corriente,
    id: typeof corriente.id === "number" ? corriente.id : indice + 1,
    origen: resolver(corriente.origen_bloque_id ?? null, corriente.origen_bloque ?? null),
    destino: resolver(corriente.destino_bloque_id ?? null, corriente.destino_bloque ?? null),
  }));
}

interface ContadoresCorredores {
  recirculacion: number;
  salto: number;
  entrada: number;
  salida: number;
  /** Desplazamiento vertical acumulado por bloque origen (fan-out). */
  etiquetaOrigen: Map<string, number>;
  /** N.º de flujos internos que llegan a cada bloque (para elegir el lado). */
  gradoEntrada: Map<string, number>;
}

function siguienteCorredor(base: number, indice: number, maximo = 788): number {
  return Math.min(base + (indice % 4) * 5, maximo);
}

/** Elimina puntos consecutivos duplicados (segmentos de longitud cero). */
function normalizarPuntos(corriente: CorrienteLayout): CorrienteLayout {
  const puntos: PuntoLayout[] = [];
  for (const punto of corriente.puntos) {
    const anterior = puntos[puntos.length - 1];
    if (
      anterior !== undefined &&
      Math.abs(anterior.x - punto.x) < 1e-6 &&
      Math.abs(anterior.y - punto.y) < 1e-6
    ) {
      continue;
    }
    puntos.push(punto);
  }
  return { ...corriente, puntos };
}

// --- Constructores de candidatos de etiqueta -------------------------------

function candidatosArribaDeBloque(
  bloque: BloqueGeometria,
  lineas: string[],
  fontSize: number,
): CandidatoEtiqueta[] {
  const alto = (lineas.length - 1) * fontSize * FACTOR_INTERLINEADO;
  const y = bloque.y - 8 - alto;
  return [
    { x: bloque.x + bloque.ancho / 2, y, anchor: "middle" },
    { x: bloque.x + 6, y, anchor: "start" },
    { x: bloque.x + bloque.ancho - 6, y, anchor: "end" },
  ];
}

function candidatosDebajoDeBloque(
  bloque: BloqueGeometria,
  _lineas: string[],
  fontSize: number,
): CandidatoEtiqueta[] {
  const y = bloque.y + bloque.alto + 8 + fontSize;
  return [
    { x: bloque.x + bloque.ancho / 2, y, anchor: "middle" },
    { x: bloque.x + 6, y, anchor: "start" },
    { x: bloque.x + bloque.ancho - 6, y, anchor: "end" },
  ];
}

function candidatosCostadosDeBloque(
  bloque: BloqueGeometria,
  lineas: string[],
  fontSize: number,
): CandidatoEtiqueta[] {
  const altoTexto = altoEtiqueta(lineas, fontSize);
  const y = bloque.y + bloque.alto / 2 - altoTexto / 2 + fontSize * 0.85;
  return [
    { x: bloque.x - 9, y, anchor: "end" },
    { x: bloque.x + bloque.ancho + 9, y, anchor: "start" },
    { x: bloque.x - 9, y: y - fontSize * FACTOR_INTERLINEADO, anchor: "end" },
    { x: bloque.x + bloque.ancho + 9, y: y - fontSize * FACTOR_INTERLINEADO, anchor: "start" },
  ];
}

function construirCorriente(
  resuelta: CorrienteResuelta,
  diseno: ParametrosDiseno,
  contadores: ContadoresCorredores,
  fontSizeEtiqueta: number,
  ocupados: CajaTexto[],
): CorrienteLayout | null {
  const { corriente, origen, destino } = resuelta;
  const tipo = corriente.tipo;
  const caudal = formatearCaudal(corriente.caudal_m3d);
  const color = diseno.color_linea;

  function colocar(
    lineas: string[],
    preferidos: CandidatoEtiqueta[],
  ): EtiquetaLayout {
    return elegirEtiqueta(lineas, preferidos, ocupados, fontSizeEtiqueta);
  }

  // --- Entrada externa: borde izquierdo del lienzo → borde izquierdo destino.
  if (tipo === "entrada_externa") {
    if (!destino) return null;
    const destinoPunto = puntoLado(destino, "izquierda");
    const columnaDestino = columnasDeCategoria(destino.cat_bloque);
    const origenTexto = textoNoVacio(corriente.origen_texto);
    const lineas = construirLineasEtiqueta(
      caudal,
      origenTexto,
      ANCHO_MAX_EXTERNA,
      fontSizeEtiqueta,
    );

    if (columnaDestino === 0) {
      const puntos: PuntoLayout[] = [
        { x: X_SALIDA_IZQUIERDA, y: destinoPunto.y },
        { x: destinoPunto.x, y: destinoPunto.y },
      ];
      const preferidos = [
        ...candidatosArribaDeBloque(destino, lineas, fontSizeEtiqueta),
        ...candidatosDebajoDeBloque(destino, lineas, fontSizeEtiqueta),
      ];
      const etiqueta = colocar(lineas, preferidos);
      return { id: resuelta.id, tipo, puntos, dashed: false, etiqueta, color };
    }

    const corredor = siguienteCorredor(CORREDOR_ENTRADA, contadores.entrada);
    contadores.entrada += 1;
    const canal = canalIzquierda(columnaDestino);
    const puntos: PuntoLayout[] = [
      { x: X_SALIDA_IZQUIERDA, y: destinoPunto.y },
      { x: X_SALIDA_IZQUIERDA, y: corredor },
      { x: canal, y: corredor },
      { x: canal, y: destinoPunto.y },
      { x: destinoPunto.x, y: destinoPunto.y },
    ];
    const preferidos: CandidatoEtiqueta[] = [
      { x: canal + 4, y: corredor - 6 - (lineas.length - 1) * fontSizeEtiqueta * FACTOR_INTERLINEADO, anchor: "start" },
      { x: X_SALIDA_IZQUIERDA + 4, y: corredor - 6 - (lineas.length - 1) * fontSizeEtiqueta * FACTOR_INTERLINEADO, anchor: "start" },
      ...candidatosArribaDeBloque(destino, lineas, fontSizeEtiqueta),
    ];
    const etiqueta = colocar(lineas, preferidos);
    return { id: resuelta.id, tipo, puntos, dashed: false, etiqueta, color };
  }

  // --- Pérdida por evaporación: borde superior del bloque → hacia arriba.
  if (tipo === "perdida_evap") {
    if (!origen) return null;
    const inicio = puntoLado(origen, "arriba");
    const fin = { x: inicio.x, y: Math.max(MARGEN + 8, inicio.y - EVAP_ALTO) };
    const lineas = construirLineasEtiqueta(
      caudal,
      textoNoVacio(corriente.destino_texto),
      ANCHO_MAX_PERDIDA,
      fontSizeEtiqueta,
    );
    const preferidos = [
      ...candidatosArribaDeBloque(origen, lineas, fontSizeEtiqueta),
      ...candidatosCostadosDeBloque(origen, lineas, fontSizeEtiqueta),
      ...candidatosDebajoDeBloque(origen, lineas, fontSizeEtiqueta),
    ];
    const etiqueta = colocar(lineas, preferidos);
    return {
      id: resuelta.id,
      tipo,
      puntos: [inicio, fin],
      dashed: false,
      etiqueta,
      color,
    };
  }

  // --- Retiro de lodos: borde inferior del bloque → hacia abajo.
  if (tipo === "retiro_lodos") {
    if (!origen) return null;
    const inicio = puntoLado(origen, "abajo");
    const fin = {
      x: inicio.x,
      y: Math.min(ALTO_LIENZO - MARGEN - 22, inicio.y + LODOS_ALTO),
    };
    const lineas = construirLineasEtiqueta(
      caudal,
      textoNoVacio(corriente.destino_texto),
      ANCHO_MAX_PERDIDA,
      fontSizeEtiqueta,
    );
    const preferidos = [
      ...candidatosDebajoDeBloque(origen, lineas, fontSizeEtiqueta),
      ...candidatosCostadosDeBloque(origen, lineas, fontSizeEtiqueta),
      ...candidatosArribaDeBloque(origen, lineas, fontSizeEtiqueta),
    ];
    const etiqueta = colocar(lineas, preferidos);
    return {
      id: resuelta.id,
      tipo,
      puntos: [inicio, fin],
      dashed: false,
      etiqueta,
      color,
    };
  }

  // --- Salida del sistema: borde derecho del bloque → borde derecho del lienzo.
  if (tipo === "salida_sistema") {
    if (!origen) return null;
    const inicio = puntoLado(origen, "derecha");
    const columnaOrigen = columnasDeCategoria(origen.cat_bloque);
    const lineas = construirLineasEtiqueta(
      caudal,
      textoNoVacio(corriente.destino_texto),
      ANCHO_MAX_EXTERNA,
      fontSizeEtiqueta,
    );

    if (columnaOrigen === NUM_COLUMNAS - 1) {
      const puntos: PuntoLayout[] = [inicio, { x: X_SALIDA_DERECHA, y: inicio.y }];
      // Prioridad: hueco bajo el bloque (caso EVA-01/EVA-02) → encima →
      // margen derecho (solo si el rótulo cabe) → costados.
      const preferidos: CandidatoEtiqueta[] = [
        ...candidatosDebajoDeBloque(origen, lineas, fontSizeEtiqueta),
        ...candidatosArribaDeBloque(origen, lineas, fontSizeEtiqueta),
        { x: X_SALIDA_DERECHA - 4, y: origen.y + origen.alto / 2, anchor: "end" },
        ...candidatosCostadosDeBloque(origen, lineas, fontSizeEtiqueta),
      ];
      const etiqueta = colocar(lineas, preferidos);
      return { id: resuelta.id, tipo, puntos, dashed: false, etiqueta, color };
    }

    // Producto (A-02b) desde categoría distinta de EVA: corredor inferior
    // hasta el margen derecho; el rótulo va junto al extremo del corredor.
    const corredor = siguienteCorredor(CORREDOR_SALIDA, contadores.salida);
    contadores.salida += 1;
    const canal = canalDerecha(columnaOrigen);
    const puntos: PuntoLayout[] = [
      inicio,
      { x: canal, y: inicio.y },
      { x: canal, y: corredor },
      { x: X_SALIDA_DERECHA, y: corredor },
    ];
    const yCorredor = corredor - 6 - (lineas.length - 1) * fontSizeEtiqueta * FACTOR_INTERLINEADO;
    const preferidos: CandidatoEtiqueta[] = [
      { x: X_SALIDA_DERECHA - 6, y: yCorredor, anchor: "end" },
      { x: X_SALIDA_DERECHA - 80, y: yCorredor, anchor: "end" },
      { x: (canal + X_SALIDA_DERECHA) / 2, y: yCorredor, anchor: "middle" },
      ...candidatosArribaDeBloque(origen, lineas, fontSizeEtiqueta),
      ...candidatosCostadosDeBloque(origen, lineas, fontSizeEtiqueta),
    ];
    const etiqueta = colocar(lineas, preferidos);
    return { id: resuelta.id, tipo, puntos, dashed: false, etiqueta, color };
  }

  // --- Recirculación: discontinua, por el corredor inferior.
  if (tipo === "recirculacion") {
    if (!origen || !destino) return null;
    const inicio = puntoLado(origen, "derecha");
    const fin = puntoLado(destino, "izquierda");
    const columnaOrigen = columnasDeCategoria(origen.cat_bloque);
    const columnaDestino = columnasDeCategoria(destino.cat_bloque);
    const lineas = construirLineasEtiqueta(
      caudal,
      "recirculación / reúso",
      ANCHO_MAX_INTERNA,
      fontSizeEtiqueta,
    );

    if (origen.codigo === destino.codigo) {
      const canal = canalDerecha(columnaOrigen);
      const puntos: PuntoLayout[] = [
        inicio,
        { x: canal, y: inicio.y },
        { x: canal, y: inicio.y - 20 },
        { x: inicio.x, y: inicio.y - 20 },
      ];
      const preferidos: CandidatoEtiqueta[] = [
        { x: canal + 4, y: inicio.y - 30 - (lineas.length - 1) * fontSizeEtiqueta * FACTOR_INTERLINEADO, anchor: "start" },
        ...candidatosCostadosDeBloque(origen, lineas, fontSizeEtiqueta),
      ];
      const etiqueta = colocar(lineas, preferidos);
      return { id: resuelta.id, tipo, puntos, dashed: true, etiqueta, color };
    }

    const corredor = siguienteCorredor(CORREDOR_RECIRCULACION, contadores.recirculacion);
    contadores.recirculacion += 1;
    const canalOrigen = canalDerecha(columnaOrigen);
    const canalDestino = canalIzquierda(columnaDestino);
    const puntos: PuntoLayout[] = [
      inicio,
      { x: canalOrigen, y: inicio.y },
      { x: canalOrigen, y: corredor },
      { x: canalDestino, y: corredor },
      { x: canalDestino, y: fin.y },
      { x: fin.x, y: fin.y },
    ];
    const izquierda = Math.min(canalOrigen, canalDestino);
    const derecha = Math.max(canalOrigen, canalDestino);
    const anchoDisponible = derecha - izquierda;
    const yCorredor = corredor - 6 - (lineas.length - 1) * fontSizeEtiqueta * FACTOR_INTERLINEADO;
    const preferidos: CandidatoEtiqueta[] = [
      { x: izquierda + anchoDisponible / 2, y: yCorredor, anchor: "middle" },
      { x: izquierda + anchoDisponible * 0.25, y: yCorredor, anchor: "middle" },
      { x: izquierda + anchoDisponible * 0.75, y: yCorredor, anchor: "middle" },
    ];
    const etiqueta = colocar(lineas, preferidos);
    return { id: resuelta.id, tipo, puntos, dashed: true, etiqueta, color };
  }

  // --- Salida de bloque (interna): borde derecho origen → borde izquierdo destino.
  if (!origen || !destino) return null;
  const inicio = puntoLado(origen, "derecha");
  const fin = puntoLado(destino, "izquierda");
  const columnaOrigen = columnasDeCategoria(origen.cat_bloque);
  const columnaDestino = columnasDeCategoria(destino.cat_bloque);
  const lineasInternas = construirLineasEtiqueta(
    caudal,
    null,
    ANCHO_MAX_INTERNA,
    fontSizeEtiqueta,
  );

  // Misma columna: se rodea el bloque destino por el canal derecho.
  if (columnaOrigen === columnaDestino) {
    const canal = canalDerecha(columnaOrigen);
    const porArriba = origen.y <= destino.y;
    const referenciaY = porArriba ? destino.y - 8 : destino.y + destino.alto + 8;
    const puntos: PuntoLayout[] = [
      inicio,
      { x: canal, y: inicio.y },
      { x: canal, y: referenciaY },
      { x: destino.x - 8, y: referenciaY },
      { x: destino.x - 8, y: fin.y },
      { x: fin.x, y: fin.y },
    ];
    const preferidos: CandidatoEtiqueta[] = porArriba
      ? candidatosArribaDeBloque(destino, lineasInternas, fontSizeEtiqueta)
      : candidatosDebajoDeBloque(destino, lineasInternas, fontSizeEtiqueta);
    const etiqueta = colocar(lineasInternas, preferidos);
    return { id: resuelta.id, tipo, puntos, dashed: false, etiqueta, color };
  }

  const altoLineas = (lineasInternas.length - 1) * fontSizeEtiqueta * FACTOR_INTERLINEADO;

  // Columnas adyacentes hacia la derecha.
  if (columnaDestino === columnaOrigen + 1) {
    const canal = canalDerecha(columnaOrigen);
    const puntos: PuntoLayout[] = [
      inicio,
      { x: canal, y: inicio.y },
      { x: canal, y: fin.y },
      { x: fin.x, y: fin.y },
    ];
    const gradoEntrada = contadores.gradoEntrada.get(destino.codigo) ?? 0;
    let preferidos: CandidatoEtiqueta[] = [];

    if (gradoEntrada <= 1) {
      // Un solo flujo interno llega al destino: rótulo sobre el tramo de
      // llegada, retrocediendo desde el borde izquierdo del bloque destino.
      for (const desplazamiento of [12, 44, 76, 108]) {
        preferidos.push({
          x: destino.x - desplazamiento,
          y: fin.y - 8 - altoLineas,
          anchor: "end",
        });
      }
      preferidos.push({ x: canal + 3, y: (inicio.y + fin.y) / 2, anchor: "start" });
      preferidos.push({ x: inicio.x + 3, y: inicio.y - 8 - altoLineas, anchor: "start" });
    } else {
      // Varios flujos llegan al mismo bloque: se rotulan cerca de su origen
      // (cada uno en su fila) y se apilan para el fan-out del mismo bloque.
      const desplazamiento = contadores.etiquetaOrigen.get(origen.codigo) ?? 0;
      contadores.etiquetaOrigen.set(
        origen.codigo,
        desplazamiento + lineasInternas.length * fontSizeEtiqueta * FACTOR_INTERLINEADO + 3,
      );
      preferidos.push({
        x: inicio.x + 3,
        y: inicio.y - 8 - desplazamiento - altoLineas,
        anchor: "start",
      });
      preferidos.push({
        x: inicio.x + 3,
        y: inicio.y + 8 + fontSizeEtiqueta + desplazamiento,
        anchor: "start",
      });
      preferidos.push({ x: canal + 3, y: (inicio.y + fin.y) / 2, anchor: "start" });
    }

    preferidos = preferidos.concat(
      candidatosArribaDeBloque(destino, lineasInternas, fontSizeEtiqueta),
      candidatosDebajoDeBloque(destino, lineasInternas, fontSizeEtiqueta),
    );
    const etiqueta = colocar(lineasInternas, preferidos);
    return { id: resuelta.id, tipo, puntos, dashed: false, etiqueta, color };
  }

  // Saltos de varias columnas o flujos hacia atrás: corredor inferior.
  const corredor = siguienteCorredor(CORREDOR_SALTO, contadores.salto);
  contadores.salto += 1;
  const canalOrigen = canalDerecha(columnaOrigen);
  const canalDestino = canalIzquierda(columnaDestino);
  const puntos: PuntoLayout[] = [
    inicio,
    { x: canalOrigen, y: inicio.y },
    { x: canalOrigen, y: corredor },
    { x: canalDestino, y: corredor },
    { x: canalDestino, y: fin.y },
    { x: fin.x, y: fin.y },
  ];
  const izquierda = Math.min(canalOrigen, canalDestino);
  const derecha = Math.max(canalOrigen, canalDestino);
  const yCorredor = corredor - 6 - altoLineas;
  const preferidos: CandidatoEtiqueta[] = [
    { x: izquierda + (derecha - izquierda) / 2, y: yCorredor, anchor: "middle" },
    { x: izquierda + (derecha - izquierda) * 0.25, y: yCorredor, anchor: "middle" },
    { x: izquierda + (derecha - izquierda) * 0.75, y: yCorredor, anchor: "middle" },
  ];
  const etiqueta = colocar(lineasInternas, preferidos);
  return { id: resuelta.id, tipo, puntos, dashed: false, etiqueta, color };
}

// ---------------------------------------------------------------------------
// Cálculo principal
// ---------------------------------------------------------------------------

/**
 * Calcula el layout completo del BFD a partir de las tablas y el diseño.
 *
 * Determinista para la misma entrada (salvo la fecha por defecto, que se puede
 * fijar con `fecha`). No lanza: las corrientes cuya referencia de bloque no
 * exista se omiten del dibujo (la validación P1 ya reporta el hallazgo).
 */
export function calcularLayout(entrada: {
  proyecto: ProyectoLayout;
  bloques: readonly BloqueBFD[];
  corrientes: readonly CorrienteBFD[];
  diseno?: Partial<ParametrosDiseno>;
  fecha?: string;
}): LayoutBFD {
  const diseno = disenoEfectivo(entrada.diseno);
  const fecha = textoNoVacio(entrada.fecha) ?? fechaHoyEs();

  // Tamaño automático por densidad (RB-BFP-19, mínimo 9 px).
  const densidad = entrada.bloques.length + entrada.corrientes.length * 0.6;
  const fontSizeBase = clamp(
    Math.round(FONT_BASE_MAX - densidad * 0.12),
    FONT_MIN,
    FONT_BASE_MAX,
  );
  const fontSizeEtiqueta = Math.max(FONT_MIN, fontSizeBase - 1);
  const fontSizeEncabezado = Math.max(FONT_MIN, fontSizeBase);

  const columnas: ColumnaLayout[] = CATEGORIAS_BFD.map((categoria, indice) => ({
    categoria,
    nombre: NOMBRE_COLUMNA[categoria],
    x: xColumna(indice),
    ancho: ANCHO_COLUMNA,
    etiqueta: `${categoria} · ${NOMBRE_COLUMNA[categoria]}`,
  }));

  const bloques = construirBloques(entrada.bloques, diseno, fontSizeBase);
  const resueltas = resolverCorrientes(entrada.corrientes, bloques, entrada.bloques);

  const gradoEntrada = new Map<string, number>();
  for (const resuelta of resueltas) {
    if (resuelta.destino === null) continue;
    if (resuelta.corriente.tipo !== "salida_bloque") continue;
    gradoEntrada.set(
      resuelta.destino.codigo,
      (gradoEntrada.get(resuelta.destino.codigo) ?? 0) + 1,
    );
  }

  const contadores: ContadoresCorredores = {
    recirculacion: 0,
    salto: 0,
    entrada: 0,
    salida: 0,
    etiquetaOrigen: new Map<string, number>(),
    gradoEntrada,
  };

  // Zonas ocupadas: bloques, barra de encabezado, título/meta y pie.
  const ocupados: CajaTexto[] = [
    { x: 0, y: 0, ancho: ANCHO_LIENZO, alto: BANDA_Y + BANDA_ALTO + MARGEN_COLISION },
    { x: 0, y: ALTO_LIENZO - MARGEN - 12, ancho: ANCHO_LIENZO, alto: MARGEN + 12 },
    ...bloques.map((bloque) =>
      expandirCaja(
        { x: bloque.x, y: bloque.y, ancho: bloque.ancho, alto: bloque.alto },
        MARGEN_COLISION,
      ),
    ),
  ];

  const corrientes: CorrienteLayout[] = [];
  for (const resuelta of resueltas) {
    const corriente = construirCorriente(
      resuelta,
      diseno,
      contadores,
      fontSizeEtiqueta,
      ocupados,
    );
    if (corriente !== null) corrientes.push(normalizarPuntos(corriente));
  }

  return {
    ancho: ANCHO_LIENZO,
    alto: ALTO_LIENZO,
    encabezado: construirEncabezado(
      entrada.proyecto,
      fecha,
      diseno.fuente,
      diseno.color_fuente,
      fontSizeEncabezado,
    ),
    columnas,
    bloques: bloques.map((bloque) => ({ ...bloque })),
    corrientes,
    pie: "Caudales en m³/d",
    diseno,
  };
}

// ---------------------------------------------------------------------------
// Detección de colisiones (para tests de legibilidad / no solape)
// ---------------------------------------------------------------------------

export interface ColisionEtiqueta {
  tipo: "etiqueta-bloque" | "etiqueta-etiqueta";
  a: string;
  b: string;
  area: number;
}

/**
 * Detecta solapes entre los rectángulos estimados de las etiquetas de corriente
 * y los bloques/otras etiquetas. Pensado para tests unitarios y verificación
 * de legibilidad (RB-BFP-19); no altera el layout.
 */
export function detectarColisionesEtiquetas(
  layout: LayoutBFD,
  margen = MARGEN_COLISION,
): ColisionEtiqueta[] {
  const colisiones: ColisionEtiqueta[] = [];
  const cajasEtiquetas = layout.corrientes.map((corriente) => ({
    corriente,
    caja: expandirCaja(cajaDeEtiqueta(corriente.etiqueta), margen),
  }));

  for (const { corriente, caja } of cajasEtiquetas) {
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
        });
      }
    }
  }

  for (let i = 0; i < cajasEtiquetas.length; i += 1) {
    for (let j = i + 1; j < cajasEtiquetas.length; j += 1) {
      const a = cajasEtiquetas[i];
      const b = cajasEtiquetas[j];
      if (a === undefined || b === undefined) continue;
      const area = areaInterseccion(a.caja, b.caja);
      if (area > 0) {
        colisiones.push({
          tipo: "etiqueta-etiqueta",
          a: `corriente ${a.corriente.id}: ${a.corriente.etiqueta.texto}`,
          b: `corriente ${b.corriente.id}: ${b.corriente.etiqueta.texto}`,
          area: Math.round(area),
        });
      }
    }
  }

  return colisiones;
}

// ---------------------------------------------------------------------------
// Utilidades de presentación reutilizables (canvas y pantallas)
// ---------------------------------------------------------------------------

/** Geometría base del lienzo, compartida con `DiagramCanvas` (una sola fuente). */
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

/** Reexporta el regex de producto para que la UI explique la excepción A-02b. */
export { REGEX_PRODUCTO_INCORPORADO_BFD };
