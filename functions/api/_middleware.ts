/**
 * Middleware de seguridad ligera para TODO el prefijo `/api/*` (DA-BFP-3b).
 *
 * Si `env.BFP_API_TOKEN` existe y no está vacío, cualquier petición sin
 * `Authorization: Bearer <token>` recibe `401 {"error":"no_autorizado"}`.
 * Si no está configurado, el acceso queda abierto (comportamiento P0).
 *
 * El middleware vive en `functions/api/`, por lo que solo cubre `/api/*` y no
 * la app estática.
 */

import { respuestaSiNoAutorizado } from "../_lib/auth";
import { respuestaDeError } from "../_lib/http";
import type { ApiContext } from "../_lib/types";

export const onRequest = async (context: ApiContext): Promise<Response> => {
  try {
    const denegado = respuestaSiNoAutorizado(context.request, context.env);
    if (denegado !== null) return denegado;
    return await context.next();
  } catch (error) {
    return respuestaDeError(error);
  }
};
