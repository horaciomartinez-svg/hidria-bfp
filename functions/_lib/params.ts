/**
 * Lectura de parámetros de ruta (`:id` de proyecto, `:codigo` de bloque y
 * `:corrienteId`). Un parámetro ausente o con formato inválido se trata como
 * recurso inexistente (`404`), nunca como error de validación del cuerpo.
 */

import { HttpError } from "./http";
import { REGEX_CODIGO_BLOQUE } from "./catalogo";
import type { ApiContext } from "./types";

/** Extrae un parámetro de ruta como texto (Pages puede entregarlo como array). */
export function parametroDeRuta(
  context: ApiContext,
  nombre: string,
): string | null {
  const valor = context.params[nombre];
  const texto = Array.isArray(valor) ? valor[0] : valor;
  return typeof texto === "string" && texto.trim() !== "" ? texto.trim() : null;
}

/** Id de proyecto a partir de `context.params.id` (entero ≥ 1). */
export function idDeProyecto(context: ApiContext): number {
  const texto = parametroDeRuta(context, "id");
  if (texto === null || !/^\d+$/.test(texto)) {
    throw new HttpError(404, "no_encontrado", "Proyecto no encontrado.");
  }
  const id = Number(texto);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(404, "no_encontrado", "Proyecto no encontrado.");
  }
  return id;
}

/**
 * Código de bloque de la ruta `:codigo`, normalizado a mayúsculas.
 * Formato inválido → 404 (la ruta no identifica un bloque existente).
 */
export function codigoDeBloque(context: ApiContext): string {
  const texto = parametroDeRuta(context, "codigo");
  if (texto === null) {
    throw new HttpError(404, "no_encontrado", "Bloque no encontrado.");
  }
  const codigo = texto.toUpperCase();
  if (!REGEX_CODIGO_BLOQUE.test(codigo)) {
    throw new HttpError(404, "no_encontrado", "Bloque no encontrado.");
  }
  return codigo;
}

/** Id de corriente de la ruta `:corrienteId` (entero ≥ 1). */
export function idDeCorriente(context: ApiContext): number {
  const texto = parametroDeRuta(context, "corrienteId");
  if (texto === null || !/^\d+$/.test(texto)) {
    throw new HttpError(404, "no_encontrado", "Corriente no encontrada.");
  }
  const id = Number(texto);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(404, "no_encontrado", "Corriente no encontrada.");
  }
  return id;
}

/** Id de preset de la ruta `/api/disenos/:id` (entero ≥ 1). */
export function idDeDiseno(context: ApiContext): number {
  const texto = parametroDeRuta(context, "id");
  if (texto === null || !/^\d+$/.test(texto)) {
    throw new HttpError(404, "no_encontrado", "Preset no encontrado.");
  }
  const id = Number(texto);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(404, "no_encontrado", "Preset no encontrado.");
  }
  return id;
}
