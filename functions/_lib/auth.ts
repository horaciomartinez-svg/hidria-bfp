/**
 * Seguridad ligera (DA-BFP-3b / Arquitectura §4.4).
 *
 * Regla única del contrato P0 (docs/00/API-P0.md §1):
 *   - Si `env.BFP_API_TOKEN` existe y al quitar espacios NO está vacía,
 *     TODAS las rutas `/api/*` exigen `Authorization: Bearer <token>`.
 *   - Si no existe o está vacía → acceso abierto.
 *
 * El token jamás se versiona ni se registra en logs.
 */

import type { Env } from "./types";
import { errorNoAutorizado } from "./http";

/** Modo de autenticación que se publica en `/api/health`. */
export type ModoAuth = "abierto" | "bearer";

/** Devuelve el token configurado o `null` si la seguridad está abierta. */
export function tokenConfigurado(env: Env): string | null {
  const valor: unknown = env.BFP_API_TOKEN;
  if (typeof valor !== "string") return null;
  const token = valor.trim();
  return token.length > 0 ? token : null;
}

/** Modo efectivo de autenticación del despliegue. */
export function modoAuth(env: Env): ModoAuth {
  return tokenConfigurado(env) === null ? "abierto" : "bearer";
}

/** Extrae el token de una cabecera `Authorization: Bearer <token>`. */
export function tokenDeRequest(request: Request): string | null {
  const cabecera = request.headers.get("authorization");
  if (cabecera === null) return null;
  const coincidencia = /^bearer\s+(.+)$/i.exec(cabecera.trim());
  if (coincidencia === null) return null;
  const token = coincidencia[1].trim();
  return token.length > 0 ? token : null;
}

/** Comparación en tiempo (casi) constante para no filtrar el token por timing. */
function compararTiempoConstante(recibido: string, esperado: string): boolean {
  if (recibido.length !== esperado.length) return false;
  let diferencia = 0;
  for (let indice = 0; indice < recibido.length; indice += 1) {
    diferencia |= recibido.charCodeAt(indice) ^ esperado.charCodeAt(indice);
  }
  return diferencia === 0;
}

/** `true` si la petición está autorizada según la configuración del entorno. */
export function estaAutorizado(request: Request, env: Env): boolean {
  const esperado = tokenConfigurado(env);
  if (esperado === null) return true;
  const recibido = tokenDeRequest(request);
  if (recibido === null) return false;
  return compararTiempoConstante(recibido, esperado);
}

/**
 * Devuelve la respuesta `401` si la petición no está autorizada, o `null`
 * si puede continuar. No expone si el fallo fue por token ausente o inválido.
 */
export function respuestaSiNoAutorizado(request: Request, env: Env): Response | null {
  return estaAutorizado(request, env) ? null : errorNoAutorizado();
}
