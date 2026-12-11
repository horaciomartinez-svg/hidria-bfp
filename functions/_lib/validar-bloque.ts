/**
 * Validación de entrada de `Bloque` (API-P0 §3):
 * - `codigo` opcional; si falta se autogenera el siguiente consecutivo de la
 *   categoría (en P0 se calcula sobre los códigos existentes; la no reutilización
 *   persistente es de P1).
 * - formato `^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$` y prefijo coherente con
 *   `cat_bloque`.
 */

import {
  esCatBloque,
  prefijoDeCategoria,
  REGEX_CODIGO_BLOQUE,
  type CatBloque,
  type EstadoFisico,
} from "./catalogo";
import { HttpError } from "./http";
import { leerEstadoFisicoOpcional, leerTextoObligatorio, leerTextoOpcional } from "./values";

export interface BloqueCreacion {
  /** `null` → la ruta autogenera el consecutivo de la categoría. */
  readonly codigo: string | null;
  readonly cat_bloque: CatBloque;
  readonly nombre_bloque: string;
  readonly descripcion_bloque: string | null;
  readonly estado_fisico: EstadoFisico | null;
}

function errorCodigo(mensaje: string): HttpError {
  return new HttpError(400, "datos_invalidos", mensaje);
}

/** Valida y estrecha `cat_bloque` a 1..6. */
export function leerCatBloque(valor: unknown): CatBloque {
  if (esCatBloque(valor)) return valor;
  throw errorCodigo(
    'El campo "cat_bloque" debe ser un entero entre 1 y 6 (1 CAP, 2 ALM, 3 PRE, 4 PRO, 5 TRA, 6 EVA).',
  );
}

function leerCodigoOpcional(valor: unknown, categoria: CatBloque): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== "string") {
    throw errorCodigo('El campo "codigo" debe ser texto.');
  }
  const codigo = valor.trim().toUpperCase();
  if (codigo === "") return null;
  if (!REGEX_CODIGO_BLOQUE.test(codigo)) {
    throw errorCodigo(
      'El campo "codigo" debe respetar el formato CAP-01, ALM-01, PRE-01, PRO-01, TRA-01 o EVA-01 (prefijo de categoría, guion y dos dígitos).',
    );
  }
  const prefijo = codigo.slice(0, 3);
  const esperado = prefijoDeCategoria(categoria);
  if (prefijo !== esperado) {
    throw errorCodigo(
      `El código "${codigo}" no corresponde a la categoría ${categoria} (${esperado}); se esperaba un código con prefijo "${esperado}".`,
    );
  }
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
  };
}

/**
 * Siguiente consecutivo de la categoría calculado sobre los códigos existentes.
 * P0 usa formato de dos dígitos (máx. 99 por categoría y proyecto).
 */
export function siguienteCodigoDeCategoria(
  codigosExistentes: readonly string[],
  categoria: CatBloque,
): string {
  const prefijo = prefijoDeCategoria(categoria);
  const patron = new RegExp(`^${prefijo}-(\\d{2,})$`);
  let maximo = 0;

  for (const codigo of codigosExistentes) {
    const coincidencia = patron.exec(codigo.trim().toUpperCase());
    if (coincidencia === null) continue;
    const numero = Number(coincidencia[1]);
    if (Number.isInteger(numero) && numero > maximo) maximo = numero;
  }

  const siguiente = maximo + 1;
  if (siguiente > 99) {
    throw errorCodigo(
      `No hay consecutivos de dos dígitos disponibles para la categoría ${prefijo} (máximo 99 por proyecto en P0).`,
    );
  }
  return `${prefijo}-${String(siguiente).padStart(2, "0")}`;
}
