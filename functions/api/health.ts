/**
 * GET /api/health — verificación de disponibilidad de la app y su D1.
 * Respuesta del contrato API-P0 §2:
 *   `{"ok":true,"app":"SnapFlowH2O","db":"bfp-db","auth":"abierto"|"bearer"}`
 */

import { modoAuth, respuestaSiNoAutorizado } from "../_lib/auth";
import { consultarFila, obtenerDb } from "../_lib/db";
import { json, respuestaDeError } from "../_lib/http";
import type { ApiHandler } from "../_lib/types";

export const onRequest: ApiHandler = async (context) => {
  try {
    // El middleware de `/api` ya lo exige; se reaplica aquí para que health
    // siga protegido aunque el middleware no se ejecute (defensa en profundidad).
    const denegado = respuestaSiNoAutorizado(context.request, context.env);
    if (denegado !== null) return denegado;

    const db = obtenerDb(context.env);
    // Comprobación mínima de que el binding D1 responde.
    await consultarFila<{ ok: number }>(db, "SELECT 1 AS ok");
    return json({
      ok: true,
      app: "SnapFlowH2O",
      db: "bfp-db",
      auth: modoAuth(context.env),
    });
  } catch (error) {
    return respuestaDeError(error);
  }
};
