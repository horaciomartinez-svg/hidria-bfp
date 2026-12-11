/**
 * Catálogos cerrados del dominio BFD P0 (Arquitectura §4.2 y API-P0 §3).
 * La validación de dominio vive en el Worker, no en CHECK de SQL.
 */

/** Categorías de bloque: 1 CAP, 2 ALM, 3 PRE, 4 PRO, 5 TRA, 6 EVA. */
export type CatBloque = 1 | 2 | 3 | 4 | 5 | 6;

export const CATEGORIAS_BLOQUE: Readonly<Record<CatBloque, string>> = Object.freeze({
  1: "CAP",
  2: "ALM",
  3: "PRE",
  4: "PRO",
  5: "TRA",
  6: "EVA",
});

export const PREFIJOS_BLOQUE: readonly string[] = Object.freeze(
  Object.values(CATEGORIAS_BLOQUE),
);

/** Formato exigido al `codigo` de bloque (contrato API-P0 §3). */
export const REGEX_CODIGO_BLOQUE = /^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$/;

export function esCatBloque(valor: unknown): valor is CatBloque {
  return (
    typeof valor === "number" &&
    Number.isInteger(valor) &&
    valor >= 1 &&
    valor <= 6
  );
}

export function prefijoDeCategoria(categoria: CatBloque): string {
  return CATEGORIAS_BLOQUE[categoria];
}

/** Estados físicos admitidos (metadato, no se dibuja). */
export const ESTADOS_FISICOS = Object.freeze(["S", "L", "V"] as const);
export type EstadoFisico = (typeof ESTADOS_FISICOS)[number];

export function esEstadoFisico(valor: unknown): valor is EstadoFisico {
  return (
    typeof valor === "string" &&
    (ESTADOS_FISICOS as readonly string[]).includes(valor)
  );
}

/** Tipos de corriente del catálogo del Instructivo (Arquitectura §3). */
export const TIPOS_CORRIENTE = Object.freeze([
  "entrada_externa",
  "salida_bloque",
  "salida_sistema",
  "perdida_evap",
  "retiro_lodos",
  "recirculacion",
] as const);

export type TipoCorriente = (typeof TIPOS_CORRIENTE)[number];

export function esTipoCorriente(valor: unknown): valor is TipoCorriente {
  return (
    typeof valor === "string" &&
    (TIPOS_CORRIENTE as readonly string[]).includes(valor)
  );
}
