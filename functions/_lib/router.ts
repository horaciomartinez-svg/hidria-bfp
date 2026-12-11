/**
 * Router de método para Pages Functions.
 *
 * Cada archivo de ruta exporta un único `onRequest` que delega en el manejador
 * del método o responde `405` en JSON (el contrato exige errores JSON).
 * Además reaplica la comprobación de seguridad ligera (defensa en profundidad
 * respecto de `functions/api/_middleware.ts`).
 */

import { respuestaSiNoAutorizado } from "./auth";
import { errorMetodoNoPermitido, respuestaDeError } from "./http";
import type { ApiContext, ApiHandler } from "./types";

/** Manejador de un método HTTP concreto. */
export type ManejadorDeMetodo = (
  context: ApiContext,
) => Response | Promise<Response>;

/**
 * Construye el `onRequest` de una ruta. `manejadores` está indexado por método
 * HTTP en mayúsculas (`GET`, `POST`, ...).
 */
export function manejarPorMetodo(
  manejadores: Partial<Record<string, ManejadorDeMetodo>>,
): ApiHandler {
  const permitidos = Object.keys(manejadores);

  return async (context: ApiContext): Promise<Response> => {
    try {
      const denegado = respuestaSiNoAutorizado(context.request, context.env);
      if (denegado !== null) return denegado;

      const metodo = context.request.method.toUpperCase();
      const manejador = manejadores[metodo];
      if (manejador === undefined) return errorMetodoNoPermitido(permitidos);
      return await manejador(context);
    } catch (error) {
      return respuestaDeError(error);
    }
  };
}
