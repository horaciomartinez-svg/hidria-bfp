/**
 * bfpUnits — catálogo y conversión de unidades de caudal de SnapFlowH2O (BFD MD-OHI).
 *
 * Módulo PURO de TypeScript: no importa APIs de Node, DOM ni Cloudflare Workers,
 * por lo que se puede usar desde el frontend (Vite), los tests y las Pages
 * Functions (Worker).
 *
 * Unidad canónica del diagrama: `m3/d` (DA-BFP-6 / RB-BFP-4).
 * Factores exactos fijados por `docs/00/API-P0.md` §3 (Normalización de caudal):
 *
 *   | unidad | factor a m³/d | deducción                          |
 *   |--------|---------------|------------------------------------|
 *   | m3/d   | 1             | unidad canónica                    |
 *   | l/s    | 86.4          | 0.001 m³/s × 86 400 s/d            |
 *   | m3/h   | 24            | 24 h/d                             |
 *   | gpm    | 5.45099296896 | galón US/min × 1 440 min/d         |
 *
 * `caudal_m3d = round(caudal × factor, 6)`.
 */

/** Unidades de caudal admitidas por el contrato P0. */
export type UnidadCaudal = "m3/d" | "l/s" | "m3/h" | "gpm";

/** Unidad en la que se persiste y dibuja todo el diagrama. */
export const UNIDAD_CANONICA: UnidadCaudal = "m3/d";

/** Precisión de redondeo exigida para `caudal_m3d` (6 decimales). */
export const DECIMALES_CAUDAL_M3D = 6;

/** Factores exactos de conversión a m³/d (contrato API-P0 §3). */
export const FACTORES_A_M3D: Readonly<Record<UnidadCaudal, number>> = Object.freeze({
  "m3/d": 1,
  "l/s": 86.4,
  "m3/h": 24,
  gpm: 5.45099296896,
});

/** Alias histórico del mapa de factores (compatibilidad con consumidores). */
export const FACTORES_CONVERSION_A_M3D = FACTORES_A_M3D;

/** Descriptor de catálogo para poblar selectores en la UI. */
export interface UnidadCaudalInfo {
  readonly id: UnidadCaudal;
  /** Etiqueta legible (usa superíndice tipográfico). */
  readonly etiqueta: string;
  readonly factorM3d: number;
  readonly nota: string;
}

/** Catálogo ordenado de unidades, con la canónica primero. */
export const CATALOGO_UNIDADES: readonly UnidadCaudalInfo[] = Object.freeze([
  {
    id: "m3/d",
    etiqueta: "m³/d",
    factorM3d: FACTORES_A_M3D["m3/d"],
    nota: "Unidad canónica del diagrama (DA-BFP-6).",
  },
  {
    id: "l/s",
    etiqueta: "L/s",
    factorM3d: FACTORES_A_M3D["l/s"],
    nota: "1 L/s = 86.4 m³/d.",
  },
  {
    id: "m3/h",
    etiqueta: "m³/h",
    factorM3d: FACTORES_A_M3D["m3/h"],
    nota: "1 m³/h = 24 m³/d.",
  },
  {
    id: "gpm",
    etiqueta: "gpm",
    factorM3d: FACTORES_A_M3D["gpm"],
    nota: "Galón estadounidense por minuto (1 gpm ≈ 5.45099296896 m³/d).",
  },
]);

/** Identificadores de unidad en orden de catálogo. */
export const UNIDADES_CAUDAL: readonly UnidadCaudal[] = Object.freeze(
  CATALOGO_UNIDADES.map((unidad) => unidad.id),
);

/** Alias corto del catálogo de identificadores. */
export const UNIDADES = UNIDADES_CAUDAL;

/**
 * Alias aceptados en la captura. La clave ya viene normalizada
 * (minúsculas, sin espacios, `³`→`3`). El contrato exige normalizar `m³/d`;
 * el resto son tolerancias de captura razonables.
 */
const ALIAS_UNIDAD = new Map<string, UnidadCaudal>([
  ["m3/d", "m3/d"],
  ["m3d", "m3/d"],
  ["l/s", "l/s"],
  ["lps", "l/s"],
  ["m3/h", "m3/h"],
  ["m3h", "m3/h"],
  ["gpm", "gpm"],
]);

/**
 * Normaliza una unidad de caudal al identificador del catálogo.
 * Tolera `m³/d`, mayúsculas y espacios; devuelve `null` si no es válida.
 */
export function normalizarUnidad(valor: unknown): UnidadCaudal | null {
  if (typeof valor !== "string") return null;
  const clave = valor
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/³/g, "3");
  return ALIAS_UNIDAD.get(clave) ?? null;
}

/** `true` si el valor es una unidad de caudal admitida. */
export function esUnidadCaudalValida(valor: unknown): boolean {
  return normalizarUnidad(valor) !== null;
}

/** Alias de `esUnidadCaudalValida` para consumidores breves. */
export const esUnidadValida = esUnidadCaudalValida;

/** `true` si el valor es un caudal numérico finito y no negativo. */
export function esCaudalValido(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor) && valor >= 0;
}

/**
 * Redondea a 6 decimales evitando el arrastre binario del `× 1e6`.
 * (p. ej. `10 × 86.4 = 864.0000000000001` → `864`).
 */
export function redondear6(valor: number): number {
  if (!Number.isFinite(valor) || valor === 0) return valor;
  const desplazado = Number(`${valor}e6`);
  if (!Number.isFinite(desplazado)) {
    const clasico = Math.round(valor * 1e6) / 1e6;
    return clasico === 0 ? 0 : clasico;
  }
  const redondeado = Number(`${Math.round(desplazado)}e-6`);
  if (!Number.isFinite(redondeado)) return valor;
  return redondeado === 0 ? 0 : redondeado;
}

/**
 * Convierte `caudal` de `unidad` a m³/d (redondeado a 6 decimales).
 * Devuelve `null` si la unidad o el caudal no son válidos.
 */
export function convertirAM3d(
  caudal: number,
  unidad: UnidadCaudal | string | null | undefined,
): number | null {
  const normalizada = normalizarUnidad(unidad);
  if (normalizada === null) return null;
  if (typeof caudal !== "number" || !Number.isFinite(caudal)) return null;
  return redondear6(caudal * FACTORES_A_M3D[normalizada]);
}

/** Alias de `convertirAM3d` con el orden de argumentos orientado a caudal. */
export const caudalAM3d = convertirAM3d;

/** Resultado de normalizar un caudal capturado. */
export interface CaudalNormalizado {
  readonly caudal: number;
  readonly unidad: UnidadCaudal;
  readonly caudal_m3d: number;
}

/**
 * Normaliza un caudal capturado: valida/normaliza la unidad y calcula
 * `caudal_m3d`. Si se omite la unidad se asume la canónica (`m3/d`).
 */
export function normalizarCaudal(
  caudal: number,
  unidad?: unknown,
): CaudalNormalizado | null {
  const normalizada = normalizarUnidad(unidad === undefined ? UNIDAD_CANONICA : unidad);
  if (normalizada === null) return null;
  if (typeof caudal !== "number" || !Number.isFinite(caudal)) return null;
  return {
    caudal,
    unidad: normalizada,
    caudal_m3d: redondear6(caudal * FACTORES_A_M3D[normalizada]),
  };
}
