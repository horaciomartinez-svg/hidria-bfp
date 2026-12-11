/**
 * Repositorio D1 de la API P0: consultas parametrizadas y mapeo de filas a
 * objetos de respuesta. Todas las columnas son las de §4.2 del documento de
 * arquitectura; el `SELECT` es explícito (sin `*`) para fijar el contrato.
 */

import type {
  BloqueRow,
  Corriente,
  CorrienteRow,
  D1Database,
  ProyectoRow,
} from "./types";
import { consultarFila, consultarFilas, ejecutar, idInsertado } from "./db";
import { HttpError } from "./http";
import type { BloqueCreacion } from "./validar-bloque";
import type { CampoActualizable, ProyectoCreacion } from "./validar-proyecto";
import type { CorrienteCreacion } from "./validar-corriente";

const COLUMNAS_PROYECTO =
  "id, empresa, planta, descripcion_proceso, anio_base, periodo, unidad, " +
  "frontera_sistema, responsable, version, created_at, updated_at";

const COLUMNAS_BLOQUE =
  "id, proyecto_id, codigo, cat_bloque, nombre_bloque, descripcion_bloque, " +
  "estado_fisico, justificacion_balance";

const COLUMNAS_CORRIENTE =
  "id, proyecto_id, tipo, origen_bloque_id, origen_texto, destino_bloque_id, " +
  "destino_texto, caudal, unidad, caudal_m3d, es_estimado, metodo_estimacion, " +
  "estado_fisico";

// ---------------------------------------------------------------------------
// Proyectos
// ---------------------------------------------------------------------------

/** Lista de proyectos en orden `id` ascendente (contrato API-P0 §2). */
export async function listarProyectos(db: D1Database): Promise<ProyectoRow[]> {
  return consultarFilas<ProyectoRow>(
    db,
    `SELECT ${COLUMNAS_PROYECTO} FROM bfp_proyectos ORDER BY id ASC`,
  );
}

export async function obtenerProyecto(
  db: D1Database,
  id: number,
): Promise<ProyectoRow | null> {
  return consultarFila<ProyectoRow>(
    db,
    `SELECT ${COLUMNAS_PROYECTO} FROM bfp_proyectos WHERE id = ?`,
    id,
  );
}

/** Devuelve el proyecto o lanza 404 (contrato API-P0 §1). */
export async function exigirProyecto(
  db: D1Database,
  id: number,
): Promise<ProyectoRow> {
  const proyecto = await obtenerProyecto(db, id);
  if (proyecto === null) {
    throw new HttpError(404, "no_encontrado", `El proyecto ${id} no existe.`);
  }
  return proyecto;
}

export async function crearProyecto(
  db: D1Database,
  datos: ProyectoCreacion,
): Promise<ProyectoRow> {
  const resultado = await ejecutar(
    db,
    `INSERT INTO bfp_proyectos
       (empresa, planta, descripcion_proceso, anio_base, periodo, unidad,
        frontera_sistema, responsable)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    datos.empresa,
    datos.planta,
    datos.descripcion_proceso,
    datos.anio_base,
    datos.periodo,
    datos.unidad,
    datos.frontera_sistema,
    datos.responsable,
  );
  const id = idInsertado(resultado);
  const proyecto = await obtenerProyecto(db, id);
  if (proyecto === null) {
    throw new HttpError(500, "error_interno", "No se pudo leer el proyecto creado.");
  }
  return proyecto;
}

/**
 * UPDATE parcial: solo las columnas validadas presentes, más `version + 1` y
 * `updated_at` (control documental §3.7). Sin campos no se modifica la fila.
 */
export async function actualizarProyecto(
  db: D1Database,
  id: number,
  campos: readonly CampoActualizable[],
): Promise<ProyectoRow> {
  if (campos.length > 0) {
    const asignaciones = campos.map((campo) => `${campo.columna} = ?`).join(", ");
    const parametros: unknown[] = campos.map((campo) => campo.valor);
    await ejecutar(
      db,
      `UPDATE bfp_proyectos
          SET ${asignaciones}, version = version + 1, updated_at = datetime('now')
        WHERE id = ?`,
      ...parametros,
      id,
    );
  }
  const proyecto = await obtenerProyecto(db, id);
  if (proyecto === null) {
    throw new HttpError(404, "no_encontrado", `El proyecto ${id} no existe.`);
  }
  return proyecto;
}

/**
 * Borrado explícito de hijos y del proyecto en un batch transaccional de D1:
 * corrientes → bloques → proyecto. No se confía solo en el `ON DELETE CASCADE`.
 */
export async function eliminarProyectoConHijos(
  db: D1Database,
  id: number,
): Promise<boolean> {
  const resultados = await db.batch([
    db.prepare("DELETE FROM bfp_corrientes WHERE proyecto_id = ?").bind(id),
    db.prepare("DELETE FROM bfp_bloques WHERE proyecto_id = ?").bind(id),
    db.prepare("DELETE FROM bfp_proyectos WHERE id = ?").bind(id),
  ]);
  const filasBorradas = resultados[2]?.meta?.changes ?? 0;
  return filasBorradas > 0;
}

// ---------------------------------------------------------------------------
// Bloques
// ---------------------------------------------------------------------------

export async function listarBloques(
  db: D1Database,
  proyectoId: number,
): Promise<BloqueRow[]> {
  return consultarFilas<BloqueRow>(
    db,
    `SELECT ${COLUMNAS_BLOQUE} FROM bfp_bloques WHERE proyecto_id = ? ORDER BY id ASC`,
    proyectoId,
  );
}

export async function listarCodigosBloque(
  db: D1Database,
  proyectoId: number,
): Promise<string[]> {
  const filas = await consultarFilas<{ codigo: string }>(
    db,
    "SELECT codigo FROM bfp_bloques WHERE proyecto_id = ? ORDER BY codigo ASC",
    proyectoId,
  );
  return filas.map((fila) => fila.codigo);
}

export async function buscarBloquePorCodigo(
  db: D1Database,
  proyectoId: number,
  codigo: string,
): Promise<BloqueRow | null> {
  return consultarFila<BloqueRow>(
    db,
    `SELECT ${COLUMNAS_BLOQUE} FROM bfp_bloques WHERE proyecto_id = ? AND codigo = ?`,
    proyectoId,
    codigo,
  );
}

export async function obtenerBloque(
  db: D1Database,
  id: number,
): Promise<BloqueRow | null> {
  return consultarFila<BloqueRow>(
    db,
    `SELECT ${COLUMNAS_BLOQUE} FROM bfp_bloques WHERE id = ?`,
    id,
  );
}

export async function crearBloque(
  db: D1Database,
  proyectoId: number,
  codigo: string,
  datos: BloqueCreacion,
): Promise<BloqueRow> {
  const resultado = await ejecutar(
    db,
    `INSERT INTO bfp_bloques
       (proyecto_id, codigo, cat_bloque, nombre_bloque, descripcion_bloque,
        estado_fisico)
     VALUES (?, ?, ?, ?, ?, ?)`,
    proyectoId,
    codigo,
    datos.cat_bloque,
    datos.nombre_bloque,
    datos.descripcion_bloque,
    datos.estado_fisico,
  );
  const id = idInsertado(resultado);
  const bloque = await obtenerBloque(db, id);
  if (bloque === null) {
    throw new HttpError(500, "error_interno", "No se pudo leer el bloque creado.");
  }
  return bloque;
}

// ---------------------------------------------------------------------------
// Corrientes
// ---------------------------------------------------------------------------

/** Mapea la fila de D1 a `Corriente` (`es_estimado` booleano en el JSON). */
export function mapearCorriente(fila: CorrienteRow): Corriente {
  return { ...fila, es_estimado: fila.es_estimado !== 0 };
}

export async function listarCorrientes(
  db: D1Database,
  proyectoId: number,
): Promise<Corriente[]> {
  const filas = await consultarFilas<CorrienteRow>(
    db,
    `SELECT ${COLUMNAS_CORRIENTE} FROM bfp_corrientes WHERE proyecto_id = ? ORDER BY id ASC`,
    proyectoId,
  );
  return filas.map(mapearCorriente);
}

export async function crearCorriente(
  db: D1Database,
  proyectoId: number,
  datos: CorrienteCreacion,
): Promise<Corriente> {
  const resultado = await ejecutar(
    db,
    `INSERT INTO bfp_corrientes
       (proyecto_id, tipo, origen_bloque_id, origen_texto, destino_bloque_id,
        destino_texto, caudal, unidad, caudal_m3d, es_estimado,
        metodo_estimacion, estado_fisico)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    proyectoId,
    datos.tipo,
    datos.origen_bloque_id,
    datos.origen_texto,
    datos.destino_bloque_id,
    datos.destino_texto,
    datos.caudal,
    datos.unidad,
    datos.caudal_m3d,
    datos.es_estimado ? 1 : 0,
    datos.metodo_estimacion,
    datos.estado_fisico,
  );
  const id = idInsertado(resultado);
  const fila = await consultarFila<CorrienteRow>(
    db,
    `SELECT ${COLUMNAS_CORRIENTE} FROM bfp_corrientes WHERE id = ?`,
    id,
  );
  if (fila === null) {
    throw new HttpError(500, "error_interno", "No se pudo leer la corriente creada.");
  }
  return mapearCorriente(fila);
}
