/**
 * Acceso a D1 SIEMPRE parametrizado (`prepare(...).bind(...)`).
 * Nunca se concatena entrada del usuario en el SQL.
 */

import type { D1Database, D1Result, Env } from "./types";
import { HttpError } from "./http";

/** Obtiene el binding D1 (`DB`) o lanza un 500 si no está configurado. */
export function obtenerDb(env: Env): D1Database {
  const db: unknown = env.DB;
  if (
    db === null ||
    db === undefined ||
    typeof (db as D1Database).prepare !== "function"
  ) {
    throw new HttpError(
      500,
      "error_interno",
      'El binding D1 "DB" no está disponible en este despliegue.',
    );
  }
  return db as D1Database;
}

/** `SELECT` de varias filas con parámetros. */
export async function consultarFilas<T>(
  db: D1Database,
  sql: string,
  ...parametros: unknown[]
): Promise<T[]> {
  const resultado: D1Result<T> = await db
    .prepare(sql)
    .bind(...parametros)
    .all<T>();
  return resultado.results ?? [];
}

/** `SELECT` de una fila (o `null`) con parámetros. */
export async function consultarFila<T>(
  db: D1Database,
  sql: string,
  ...parametros: unknown[]
): Promise<T | null> {
  const fila = await db.prepare(sql).bind(...parametros).first<T>();
  return fila ?? null;
}

/** `INSERT`/`UPDATE`/`DELETE` con parámetros. */
export async function ejecutar(
  db: D1Database,
  sql: string,
  ...parametros: unknown[]
): Promise<D1Result> {
  return await db.prepare(sql).bind(...parametros).run();
}

/** Id generado por el último `INSERT` (meta.last_row_id de D1). */
export function idInsertado(resultado: D1Result): number {
  const id = resultado.meta?.last_row_id;
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
    throw new HttpError(
      500,
      "error_interno",
      "No se pudo obtener el id del registro insertado.",
    );
  }
  return id;
}

/** `true` si el error es una violación de restricción UNIQUE de SQLite/D1. */
export function esErrorUnicidad(error: unknown): boolean {
  return error instanceof Error && /unique constraint failed/i.test(error.message);
}
