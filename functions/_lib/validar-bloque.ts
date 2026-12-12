/**
 * Validación de entrada de `Bloque` (API-P1 §3.2).
 *
 * - `codigo` opcional solo en POST; si falta, la ruta lo autogenera con el
 *   contador persistente (R-9/A-14).
 * - formato `^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$` y prefijo coherente con
 *   `cat_bloque`.
 * - en PUT `codigo` y `cat_bloque` son inmutables; el resto se actualiza parcial.
 * - el conteo de palabras del nombre (2–5) es **advertencia** I-01/R-8, nunca 400.
 */

import {
  esCatBloque,
  prefijoDeCategoria,
  REGEX_CODIGO_BLOQUE,
  type CatBloque,
  type EstadoFisico,
} from "./catalogo";
import { HttpError } from "./http";
import type { Advertencia } from "./resultados";
import {
  leerEstadoFisicoOpcional,
  leerTextoObligatorio,
  leerTextoOpcional,
} from "./values";

/** Longitud máxima de `justificacion_balance` (contrato API-P1 §3.2). */
export const MAX_JUSTIFICACION_BALANCE = 500;

export interface BloqueCreacion {
  /** `null` → la ruta autogenera el consecutivo de la categoría. */
  readonly codigo: string | null;
  readonly cat_bloque: CatBloque;
  readonly nombre_bloque: string;
  readonly descripcion_bloque: string | null;
  readonly estado_fisico: EstadoFisico | null;
  readonly justificacion_balance: string | null;
}

/** Columna + valor ya validados para un UPDATE parcial de bloque. */
export interface CampoBloqueActualizable {
  readonly columna:
    | "nombre_bloque"
    | "descripcion_bloque"
    | "estado_fisico"
    | "justificacion_balance";
  readonly valor: string | null;
}

function errorBloque(mensaje: string): HttpError {
  return new HttpError(400, "datos_invalidos", mensaje);
}

/** Valida y estrecha `cat_bloque` a 1..6. */
export function leerCatBloque(valor: unknown): CatBloque {
  if (esCatBloque(valor)) return valor;
  throw errorBloque(
    'El campo "cat_bloque" debe ser un entero entre 1 y 6 (1 CAP, 2 ALM, 3 PRE, 4 PRO, 5 TRA, 6 EVA).',
  );
}

function leerCodigoOpcional(valor: unknown, categoria: CatBloque): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") {
    throw errorBloque('El campo "codigo" debe ser texto.');
  }
  const codigo = valor.trim().toUpperCase();
  if (codigo === "") return null;
  if (!REGEX_CODIGO_BLOQUE.test(codigo)) {
    throw errorBloque(
      'El campo "codigo" debe respetar el formato CAP-01, ALM-01, PRE-01, PRO-01, TRA-01 o EVA-01 (prefijo de categoría, guion y dos dígitos).',
    );
  }
  const prefijo = codigo.slice(0, 3);
  const esperado = prefijoDeCategoria(categoria);
  if (prefijo !== esperado) {
    throw errorBloque(
      `El código "${codigo}" no corresponde a la categoría ${categoria} (${esperado}); se esperaba un código con prefijo "${esperado}".`,
    );
  }
  // Códigos válidos solo 01–99: el consecutivo 00 no existe (RB-BFP-2).
  consecutivoDeCodigo(codigo);
  return codigo;
}

/** Valida el `BloqueInput` de `POST /api/proyectos/:id/bloques`. */
export function validarBloqueCreacion(
  cuerpo: Record<string, unknown>,
): BloqueCreacion {
  const cat_bloque = leerCatBloque(cuerpo.cat_bloque);
  return {
    codigo: leerCodigoOpcional(cuerpo.codigo, cat_bloque),
    cat_bloque,
    nombre_bloque: leerTextoObligatorio(cuerpo.nombre_bloque, "nombre_bloque", 2, 120),
    descripcion_bloque: leerTextoOpcional(
      cuerpo.descripcion_bloque,
      "descripcion_bloque",
      300,
    ),
    estado_fisico: leerEstadoFisicoOpcional(cuerpo.estado_fisico, "estado_fisico"),
    justificacion_balance: leerTextoOpcional(
      cuerpo.justificacion_balance,
      "justificacion_balance",
      MAX_JUSTIFICACION_BALANCE,
    ),
  };
}

/**
 * Valida el cuerpo parcial de `PUT /api/proyectos/:id/bloques/:codigo`.
 * `codigo` y `cat_bloque` son inmutables: si el cuerpo intenta cambiarlos → 400.
 * Un cuerpo vacío devuelve `[]` (no-op).
 */
export function validarBloqueParcial(
  cuerpo: Record<string, unknown>,
  actual: { readonly codigo: string; readonly cat_bloque: number },
): CampoBloqueActualizable[] {
  if (cuerpo.codigo !== undefined) {
    if (typeof cuerpo.codigo !== "string") {
      throw errorBloque('El campo "codigo" debe ser texto.');
    }
    const codigo = cuerpo.codigo.trim().toUpperCase();
    if (codigo !== "" && codigo !== actual.codigo) {
      throw errorBloque(
        `El código de un bloque es inmutable (se intentó cambiar ${actual.codigo} → ${codigo}). Para usar otro código debe eliminarse y crearse el bloque.`,
      );
    }
  }
  if (cuerpo.cat_bloque !== undefined) {
    const categoria = leerCatBloque(cuerpo.cat_bloque);
    if (categoria !== actual.cat_bloque) {
      throw errorBloque(
        `La categoría de un bloque es inmutable (se intentó cambiar ${actual.cat_bloque} → ${categoria}). Para cambiarla debe eliminarse y crearse el bloque (RB-BFP-2).`,
      );
    }
  }

  const campos: CampoBloqueActualizable[] = [];
  if (cuerpo.nombre_bloque !== undefined) {
    campos.push({
      columna: "nombre_bloque",
      valor: leerTextoObligatorio(cuerpo.nombre_bloque, "nombre_bloque", 2, 120),
    });
  }
  if (cuerpo.descripcion_bloque !== undefined) {
    campos.push({
      columna: "descripcion_bloque",
      valor: leerTextoOpcional(cuerpo.descripcion_bloque, "descripcion_bloque", 300),
    });
  }
  if (cuerpo.estado_fisico !== undefined) {
    campos.push({
      columna: "estado_fisico",
      valor: leerEstadoFisicoOpcional(cuerpo.estado_fisico, "estado_fisico"),
    });
  }
  if (cuerpo.justificacion_balance !== undefined) {
    campos.push({
      columna: "justificacion_balance",
      valor: leerTextoOpcional(
        cuerpo.justificacion_balance,
        "justificacion_balance",
        MAX_JUSTIFICACION_BALANCE,
      ),
    });
  }
  return campos;
}

/**
 * Consecutivo numérico de un código (`CAP-07` → 7).
 * Los códigos válidos usan consecutivos 01–99; `00` se rechaza (RB-BFP-2).
 */
export function consecutivoDeCodigo(codigo: string): number {
  const coincidencia = /-(\d{2})$/.exec(codigo);
  if (coincidencia === null) {
    throw errorBloque(`El código "${codigo}" no tiene un consecutivo de dos dígitos.`);
  }
  const consecutivo = Number(coincidencia[1]);
  if (!Number.isInteger(consecutivo) || consecutivo < 1 || consecutivo > 99) {
    throw errorBloque(
      `El consecutivo del código "${codigo}" debe estar entre 01 y 99 (no se admite 00).`,
    );
  }
  return consecutivo;
}

/** Cuenta las palabras de un nombre de bloque (separadas por espacios). */
export function contarPalabras(nombre: string): number {
  return nombre.trim().split(/\s+/).filter((palabra) => palabra.length > 0).length;
}

/**
 * Advertencias I-01/R-8: el Instructivo recomienda nombres de 2–5 palabras;
 * nunca es un error bloqueante (las siglas son válidas).
 */
export function advertenciasDeBloque(
  codigo: string,
  nombreBloque: string,
): Advertencia[] {
  const palabras = contarPalabras(nombreBloque);
  if (palabras >= 2 && palabras <= 5) return [];
  const sustantivo = palabras === 1 ? "palabra" : "palabras";
  return [
    {
      codigo: "I-01",
      mensaje: `El nombre del bloque ${codigo} tiene ${palabras} ${sustantivo} (se recomiendan 2–5).`,
      bloque: codigo,
    },
  ];
}
