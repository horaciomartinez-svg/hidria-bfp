/**
 * Lectura de parámetros de ruta (`:id` de proyecto).
 * Un `:id` ausente o no numérico se trata como recurso inexistente (`404`).
 */

import { HttpError } from "./http";
import type { ApiContext } from "./types";

/** Id de proyecto a partir de `context.params.id` (entero ≥ 1). */
export function idDeProyecto(context: ApiContext): number {
  const valor = context.params.id;
  const texto = Array.isArray(valor) ? valor[0] : valor;
  if (typeof texto !== "string" || !/^\d+$/.test(texto.trim())) {
    throw new HttpError(404, "no_encontrado", "Proyecto no encontrado.");
  }
  const id = Number(texto.trim());
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(404, "no_encontrado", "Proyecto no encontrado.");
  }
  return id;
}
