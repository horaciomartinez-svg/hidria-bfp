/**
 * Validación del diseño personalizado del BFD (API-P2 §1, ADR-009 L3).
 *
 * El PUT recibe el `ParametrosDiseno` COMPLETO (sin actualización parcial):
 * - `color_linea` y `color_fuente`: `^#[0-9a-fA-F]{6}$`;
 * - `estilo_cuadro` ∈ {recto, redondeado, sombra};
 * - `fuente` ∈ catálogo cerrado de 6 fuentes;
 * - `tamano_texto` solo "auto" en v1.0 (RB-BFP-19 / DA-BFP-11);
 * - sin campos extra.
 *
 * La lectura del JSON persistido reutiliza la misma validación: un diseño
 * corrupto en D1 se reporta como `500 error_interno` (nunca se silencia ni se
 * sustituye por los defaults).
 */

import { HttpError } from "./http";
import type { EstiloCuadro, FuenteDiseno, ParametrosDiseno } from "./types";

export const ESTILOS_CUADRO = Object.freeze([
  "recto",
  "redondeado",
  "sombra",
] as const);

export const FUENTES_DISENO = Object.freeze([
  "Arial",
  "Helvetica",
  "Calibri",
  "Times New Roman",
  "Georgia",
  "Liberation Sans",
] as const);

/** Color hexadecimal #RRGGBB exigido por el contrato P2. */
export const REGEX_COLOR_HEX = /^#[0-9a-fA-F]{6}$/;

/** Defaults neutros del Instructivo (DA-BFP-10 / RB-BFP-18). */
export const DISENO_POR_DEFECTO: ParametrosDiseno = Object.freeze({
  color_linea: "#000000",
  estilo_cuadro: "recto",
  fuente: "Arial",
  color_fuente: "#000000",
  tamano_texto: "auto",
});

/** Campos exactos admitidos en el cuerpo del PUT. */
const CAMPOS_PERMITIDOS: readonly string[] = Object.freeze([
  "color_linea",
  "estilo_cuadro",
  "fuente",
  "color_fuente",
  "tamano_texto",
]);

function errorDiseno(mensaje: string): HttpError {
  return new HttpError(400, "datos_invalidos", mensaje);
}

function leerColor(valor: unknown, campo: string): string {
  if (typeof valor !== "string") {
    throw errorDiseno(
      `El campo "${campo}" es obligatorio y debe ser un color hex del tipo #RRGGBB.`,
    );
  }
  const color = valor.trim();
  if (!REGEX_COLOR_HEX.test(color)) {
    throw errorDiseno(
      `El campo "${campo}" debe cumplir el formato #RRGGBB (recibido "${color.slice(0, 40)}").`,
    );
  }
  return color;
}

function leerEstiloCuadro(valor: unknown): EstiloCuadro {
  if (typeof valor === "string") {
    const estilo = valor.trim();
    if ((ESTILOS_CUADRO as readonly string[]).includes(estilo)) {
      return estilo as EstiloCuadro;
    }
  }
  throw errorDiseno(
    `El campo "estilo_cuadro" debe ser uno de: ${ESTILOS_CUADRO.join(", ")}.`,
  );
}

function leerFuente(valor: unknown): FuenteDiseno {
  if (typeof valor === "string") {
    const fuente = valor.trim();
    if ((FUENTES_DISENO as readonly string[]).includes(fuente)) {
      return fuente as FuenteDiseno;
    }
  }
  throw errorDiseno(
    `El campo "fuente" debe ser una de: ${FUENTES_DISENO.join(", ")}.`,
  );
}

function leerTamanoTexto(valor: unknown): "auto" {
  if (valor !== "auto") {
    throw errorDiseno(
      'El campo "tamano_texto" solo admite "auto" en v1.0 (RB-BFP-19 / DA-BFP-11).',
    );
  }
  return "auto";
}

/**
 * Valida el `ParametrosDiseno` completo del PUT y devuelve exactamente los
 * cinco campos del contrato (sin campos extra).
 */
export function validarDiseno(cuerpo: Record<string, unknown>): ParametrosDiseno {
  const extras = Object.keys(cuerpo).filter(
    (clave) => !CAMPOS_PERMITIDOS.includes(clave),
  );
  if (extras.length > 0) {
    throw errorDiseno(
      `El diseño no admite campos extra: ${extras.join(", ")}. Se esperan solo ${CAMPOS_PERMITIDOS.join(", ")}.`,
    );
  }

  return {
    color_linea: leerColor(cuerpo.color_linea, "color_linea"),
    estilo_cuadro: leerEstiloCuadro(cuerpo.estilo_cuadro),
    fuente: leerFuente(cuerpo.fuente),
    color_fuente: leerColor(cuerpo.color_fuente, "color_fuente"),
    tamano_texto: leerTamanoTexto(cuerpo.tamano_texto),
  };
}

/**
 * Parsea y valida el JSON persistido en `bfp_disenos.parametros`.
 * Cualquier corrupción (JSON ilegible, tipo incorrecto o parámetros inválidos)
 * se reporta como 500 `error_interno`.
 */
export function disenoPersistido(texto: string): ParametrosDiseno {
  let parseado: unknown;
  try {
    parseado = JSON.parse(texto);
  } catch {
    throw new HttpError(
      500,
      "error_interno",
      "El diseño guardado está corrupto (JSON ilegible).",
    );
  }
  if (typeof parseado !== "object" || parseado === null || Array.isArray(parseado)) {
    throw new HttpError(
      500,
      "error_interno",
      "El diseño guardado está corrupto (no es un objeto JSON).",
    );
  }
  try {
    return validarDiseno(parseado as Record<string, unknown>);
  } catch {
    throw new HttpError(
      500,
      "error_interno",
      "El diseño guardado está corrupto (parámetros inválidos).",
    );
  }
}

// ---------------------------------------------------------------------------
// Presets de diseño (P4 · API-P4 §2)
// ---------------------------------------------------------------------------

/** Longitud máxima del nombre de un preset. */
export const MAX_NOMBRE_PRESET = 80;

/** Cuerpo validado de `POST /api/disenos`. */
export interface PresetCreacion {
  readonly nombre: string;
  readonly parametros: ParametrosDiseno;
}

function leerNombrePreset(valor: unknown): string {
  if (typeof valor !== "string") {
    throw errorDiseno('El campo "nombre" es obligatorio y debe ser texto.');
  }
  const nombre = valor.trim();
  if (nombre.length < 1 || nombre.length > MAX_NOMBRE_PRESET) {
    throw errorDiseno(
      `El campo "nombre" debe tener entre 1 y ${MAX_NOMBRE_PRESET} caracteres (recibidos ${nombre.length}).`,
    );
  }
  return nombre;
}

function leerParametrosPreset(valor: unknown): ParametrosDiseno {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw errorDiseno(
      'El campo "parametros" es obligatorio y debe ser un objeto ParametrosDiseno.',
    );
  }
  return validarDiseno(valor as Record<string, unknown>);
}

/**
 * Valida el cuerpo de alta de preset: `{nombre, parametros}` (sin campos extra).
 */
export function validarPreset(cuerpo: Record<string, unknown>): PresetCreacion {
  const extras = Object.keys(cuerpo).filter(
    (clave) => clave !== "nombre" && clave !== "parametros",
  );
  if (extras.length > 0) {
    throw errorDiseno(
      `El preset no admite campos extra: ${extras.join(", ")}. Se esperan solo nombre y parametros.`,
    );
  }
  return {
    nombre: leerNombrePreset(cuerpo.nombre),
    parametros: leerParametrosPreset(cuerpo.parametros),
  };
}
