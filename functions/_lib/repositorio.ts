/**
 * Repositorio D1 de la API (P0 + P1 + P2): consultas parametrizadas y mapeo de
 * filas a objetos de respuesta. El `SELECT` es explícito (sin `*`) para fijar
 * el contrato; las columnas son las de §4.2 de la arquitectura más los añadidos
 * de las migraciones 0002 (`fuente_dato`) y 0003 (`bfp_disenos`).
 *
 * Contadores e histórico de códigos (R-9/A-14): las reservas se hacen en batch
 * transaccional de D1; nunca se calcula el consecutivo con `MAX(codigo)` sobre
 * bloques vivos.
 */

import type {
  BloqueRow,
  CodigoHistoricoRow,
  ContadorRow,
  Corriente,
  CorrienteRow,
  D1Database,
  D1PreparedStatement,
  DisenoRow,
  ParametrosDiseno,
  PresetRow,
  ProyectoRow,
} from "./types";
import { consultarFila, consultarFilas, ejecutar, idInsertado } from "./db";
import { HttpError } from "./http";
import { prefijoDeCategoria, type CatBloque } from "./catalogo";
import type {
  BloqueCreacion,
  CampoBloqueActualizable,
} from "./validar-bloque";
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
  "fuente_dato, estado_fisico";

const COLUMNAS_DISENO =
  "id, proyecto_id, nombre, parametros, created_at, updated_at";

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
 * Borrado explícito de hijos, contadores e histórico y del proyecto en un batch
 * transaccional de D1 (API-P1 §2). No se confía solo en el `ON DELETE CASCADE`.
 */
export async function eliminarProyectoConHijos(
  db: D1Database,
  id: number,
): Promise<boolean> {
  const resultados = await db.batch([
    db.prepare("DELETE FROM bfp_corrientes WHERE proyecto_id = ?").bind(id),
    db.prepare("DELETE FROM bfp_bloques WHERE proyecto_id = ?").bind(id),
    db.prepare("DELETE FROM bfp_contadores_codigo WHERE proyecto_id = ?").bind(id),
    db.prepare("DELETE FROM bfp_codigos_historicos WHERE proyecto_id = ?").bind(id),
    db.prepare("DELETE FROM bfp_proyectos WHERE id = ?").bind(id),
  ]);
  const filasBorradas = resultados[4]?.meta?.changes ?? 0;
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

/**
 * Comprueba que un código explícito puede usarse: no existe como bloque vivo ni
 * figura en el histórico (los códigos eliminados no se reutilizan, R-9).
 */
export async function verificarCodigoDisponible(
  db: D1Database,
  proyectoId: number,
  codigo: string,
): Promise<void> {
  const existente = await consultarFila<{ id: number }>(
    db,
    "SELECT id FROM bfp_bloques WHERE proyecto_id = ? AND codigo = ?",
    proyectoId,
    codigo,
  );
  if (existente !== null) {
    throw new HttpError(
      400,
      "datos_invalidos",
      `El código "${codigo}" ya existe en este proyecto.`,
    );
  }
  const historico = await consultarFila<{ codigo: string }>(
    db,
    "SELECT codigo FROM bfp_codigos_historicos WHERE proyecto_id = ? AND codigo = ?",
    proyectoId,
    codigo,
  );
  if (historico !== null) {
    throw new HttpError(
      400,
      "datos_invalidos",
      `El código "${codigo}" ya se usó en este proyecto y no puede reutilizarse (R-9/A-14).`,
    );
  }
}

/** Resultado de reservar un consecutivo autogenerado. */
export interface CodigoReservado {
  readonly codigo: string;
  readonly consecutivo: number;
}

/**
 * Reserva atómica del siguiente consecutivo (R-9/A-14) con un batch de D1:
 * `INSERT OR IGNORE` de la fila del contador + `UPDATE ... + 1` + `SELECT`.
 * Si el contador ya está en 99 se devuelve 400 (no hay dos dígitos disponibles).
 */
export async function reservarCodigoAutogenerado(
  db: D1Database,
  proyectoId: number,
  categoria: CatBloque,
): Promise<CodigoReservado> {
  const prefijo = prefijoDeCategoria(categoria);
  const resultados = await db.batch<{ ultimo_consecutivo: number }>([
    db
      .prepare(
        `INSERT OR IGNORE INTO bfp_contadores_codigo
           (proyecto_id, prefijo, ultimo_consecutivo)
         VALUES (?, ?, 0)`,
      )
      .bind(proyectoId, prefijo),
    db
      .prepare(
        `UPDATE bfp_contadores_codigo
            SET ultimo_consecutivo = ultimo_consecutivo + 1
          WHERE proyecto_id = ? AND prefijo = ? AND ultimo_consecutivo < 99`,
      )
      .bind(proyectoId, prefijo),
    db
      .prepare(
        `SELECT ultimo_consecutivo FROM bfp_contadores_codigo
          WHERE proyecto_id = ? AND prefijo = ?`,
      )
      .bind(proyectoId, prefijo),
  ]);

  const cambios = resultados[1]?.meta?.changes;
  const consecutivo = resultados[2]?.results?.[0]?.ultimo_consecutivo;
  if (typeof consecutivo !== "number" || !Number.isInteger(consecutivo)) {
    throw new HttpError(
      500,
      "error_interno",
      "No se pudo reservar el consecutivo de código del proyecto.",
    );
  }
  // Códigos válidos solo 01–99: el autogenerado nunca reserva 00 (arranca en 01).
  if (cambios === 0 || consecutivo < 1 || consecutivo > 99) {
    throw new HttpError(
      400,
      "datos_invalidos",
      `No hay consecutivos disponibles entre 01 y 99 para la categoría ${prefijo} (máximo 99 por proyecto).`,
    );
  }
  return {
    codigo: `${prefijo}-${String(consecutivo).padStart(2, "0")}`,
    consecutivo,
  };
}

/**
 * Crea un bloque con un código ya validado de forma transaccional: registra el
 * código en el histórico y, si procede (código explícito), avanza el contador a
 * `max(actual, consecutivo)`. Todo en un único batch de D1.
 */
export async function crearBloqueConCodigo(
  db: D1Database,
  proyectoId: number,
  codigo: string,
  datos: BloqueCreacion,
  opciones: { readonly avanzarContadorHasta?: number } = {},
): Promise<BloqueRow> {
  const prefijo = codigo.slice(0, 3);
  const sentencias: D1PreparedStatement[] = [];

  if (opciones.avanzarContadorHasta !== undefined) {
    sentencias.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO bfp_contadores_codigo
             (proyecto_id, prefijo, ultimo_consecutivo)
           VALUES (?, ?, 0)`,
        )
        .bind(proyectoId, prefijo),
    );
    sentencias.push(
      db
        .prepare(
          `UPDATE bfp_contadores_codigo
              SET ultimo_consecutivo = MAX(ultimo_consecutivo, ?)
            WHERE proyecto_id = ? AND prefijo = ?`,
        )
        .bind(opciones.avanzarContadorHasta, proyectoId, prefijo),
    );
  }

  sentencias.push(
    db
      .prepare(
        "INSERT INTO bfp_codigos_historicos (proyecto_id, codigo) VALUES (?, ?)",
      )
      .bind(proyectoId, codigo),
  );
  sentencias.push(
    db
      .prepare(
        `INSERT INTO bfp_bloques
           (proyecto_id, codigo, cat_bloque, nombre_bloque, descripcion_bloque,
            estado_fisico, justificacion_balance)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        proyectoId,
        codigo,
        datos.cat_bloque,
        datos.nombre_bloque,
        datos.descripcion_bloque,
        datos.estado_fisico,
        datos.justificacion_balance,
      ),
  );

  await db.batch(sentencias);

  const bloque = await buscarBloquePorCodigo(db, proyectoId, codigo);
  if (bloque === null) {
    throw new HttpError(500, "error_interno", "No se pudo leer el bloque creado.");
  }
  return bloque;
}

/** UPDATE parcial de bloque (solo columnas validadas; `codigo` es inmutable). */
export async function actualizarBloque(
  db: D1Database,
  proyectoId: number,
  codigo: string,
  campos: readonly CampoBloqueActualizable[],
): Promise<BloqueRow> {
  if (campos.length > 0) {
    const asignaciones = campos.map((campo) => `${campo.columna} = ?`).join(", ");
    const parametros: unknown[] = campos.map((campo) => campo.valor);
    await ejecutar(
      db,
      `UPDATE bfp_bloques SET ${asignaciones}
        WHERE proyecto_id = ? AND codigo = ?`,
      ...parametros,
      proyectoId,
      codigo,
    );
  }
  const bloque = await buscarBloquePorCodigo(db, proyectoId, codigo);
  if (bloque === null) {
    throw new HttpError(404, "no_encontrado", `El bloque ${codigo} no existe.`);
  }
  return bloque;
}

/**
 * Borra en un batch transaccional las corrientes que referencian el bloque
 * (origen o destino) y después el bloque (API-P1 §3.4). El código permanece en
 * `bfp_codigos_historicos` y no se reutiliza.
 */
export async function eliminarBloqueConCorrientes(
  db: D1Database,
  proyectoId: number,
  bloque: BloqueRow,
): Promise<{ corrientesEliminadas: number; eliminado: boolean }> {
  const resultados = await db.batch([
    db
      .prepare(
        `DELETE FROM bfp_corrientes
          WHERE proyecto_id = ?
            AND (origen_bloque_id = ? OR destino_bloque_id = ?)`,
      )
      .bind(proyectoId, bloque.id, bloque.id),
    db
      .prepare("DELETE FROM bfp_bloques WHERE proyecto_id = ? AND id = ?")
      .bind(proyectoId, bloque.id),
  ]);
  return {
    corrientesEliminadas: resultados[0]?.meta?.changes ?? 0,
    eliminado: (resultados[1]?.meta?.changes ?? 0) > 0,
  };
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

export async function buscarCorriente(
  db: D1Database,
  proyectoId: number,
  id: number,
): Promise<Corriente | null> {
  const fila = await consultarFila<CorrienteRow>(
    db,
    `SELECT ${COLUMNAS_CORRIENTE} FROM bfp_corrientes WHERE proyecto_id = ? AND id = ?`,
    proyectoId,
    id,
  );
  return fila === null ? null : mapearCorriente(fila);
}

/** Devuelve la corriente del proyecto o lanza 404. */
export async function exigirCorriente(
  db: D1Database,
  proyectoId: number,
  id: number,
): Promise<Corriente> {
  const corriente = await buscarCorriente(db, proyectoId, id);
  if (corriente === null) {
    throw new HttpError(
      404,
      "no_encontrado",
      `La corriente ${id} no existe en el proyecto ${proyectoId}.`,
    );
  }
  return corriente;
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
        metodo_estimacion, fuente_dato, estado_fisico)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    datos.fuente_dato,
    datos.estado_fisico,
  );
  const id = idInsertado(resultado);
  const corriente = await buscarCorriente(db, proyectoId, id);
  if (corriente === null) {
    throw new HttpError(500, "error_interno", "No se pudo leer la corriente creada.");
  }
  return corriente;
}

/** PUT de corriente: actualización completa revalidada (API-P1 §4.1). */
export async function actualizarCorrienteCompleta(
  db: D1Database,
  proyectoId: number,
  id: number,
  datos: CorrienteCreacion,
): Promise<Corriente> {
  await ejecutar(
    db,
    `UPDATE bfp_corrientes
        SET tipo = ?, origen_bloque_id = ?, origen_texto = ?,
            destino_bloque_id = ?, destino_texto = ?, caudal = ?, unidad = ?,
            caudal_m3d = ?, es_estimado = ?, metodo_estimacion = ?,
            fuente_dato = ?, estado_fisico = ?
      WHERE id = ? AND proyecto_id = ?`,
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
    datos.fuente_dato,
    datos.estado_fisico,
    id,
    proyectoId,
  );
  const corriente = await buscarCorriente(db, proyectoId, id);
  if (corriente === null) {
    throw new HttpError(
      404,
      "no_encontrado",
      `La corriente ${id} no existe en el proyecto ${proyectoId}.`,
    );
  }
  return corriente;
}

/** Borra una corriente del proyecto; `true` si existía. */
export async function eliminarCorriente(
  db: D1Database,
  proyectoId: number,
  id: number,
): Promise<boolean> {
  const resultado = await ejecutar(
    db,
    "DELETE FROM bfp_corrientes WHERE id = ? AND proyecto_id = ?",
    id,
    proyectoId,
  );
  return (resultado.meta?.changes ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Diseño personalizado (P2/P4 · bfp_disenos, migraciones 0003/0004)
// ---------------------------------------------------------------------------

/** Nombre por defecto de los diseños ligados a un proyecto (migración 0004). */
export const NOMBRE_DISENO_PROYECTO = "Diseño del proyecto";

/** Diseño guardado del proyecto, o `null` si aún no se ha personalizado. */
export async function obtenerDiseno(
  db: D1Database,
  proyectoId: number,
): Promise<DisenoRow | null> {
  return consultarFila<DisenoRow>(
    db,
    `SELECT ${COLUMNAS_DISENO} FROM bfp_disenos WHERE proyecto_id = ?`,
    proyectoId,
  );
}

/** Fila de diseño por id (de proyecto o preset). */
export async function obtenerDisenoPorId(
  db: D1Database,
  id: number,
): Promise<DisenoRow | null> {
  return consultarFila<DisenoRow>(
    db,
    `SELECT ${COLUMNAS_DISENO} FROM bfp_disenos WHERE id = ?`,
    id,
  );
}

/**
 * Upsert del diseño por proyecto (un diseño por proyecto, UNIQUE(proyecto_id)):
 * INSERT o UPDATE de `parametros` y `updated_at`. Los parámetros llegan ya
 * validados y se serializan como JSON. El nombre del diseño de proyecto es el
 * valor por defecto de la migración 0004.
 */
export async function guardarDiseno(
  db: D1Database,
  proyectoId: number,
  parametros: ParametrosDiseno,
): Promise<DisenoRow> {
  const parametrosJson = JSON.stringify(parametros);
  await ejecutar(
    db,
    `INSERT INTO bfp_disenos (proyecto_id, nombre, parametros)
     VALUES (?, ?, ?)
     ON CONFLICT(proyecto_id) DO UPDATE SET
       parametros = excluded.parametros,
       updated_at = datetime('now')`,
    proyectoId,
    NOMBRE_DISENO_PROYECTO,
    parametrosJson,
  );

  const fila = await obtenerDiseno(db, proyectoId);
  if (fila === null) {
    throw new HttpError(500, "error_interno", "No se pudo leer el diseño guardado.");
  }
  return fila;
}

// ---------------------------------------------------------------------------
// Presets de diseño (P4 · API-P4 §2: bfp_disenos con proyecto_id NULL)
// ---------------------------------------------------------------------------

/** Lista los presets reutilizables (`proyecto_id IS NULL`) en orden `id`. */
export async function listarPresets(db: D1Database): Promise<PresetRow[]> {
  return consultarFilas<PresetRow>(
    db,
    `SELECT ${COLUMNAS_DISENO} FROM bfp_disenos
      WHERE proyecto_id IS NULL
      ORDER BY id ASC`,
  );
}

/** Crea un preset global (sin proyecto). */
export async function crearPreset(
  db: D1Database,
  nombre: string,
  parametros: ParametrosDiseno,
): Promise<PresetRow> {
  const resultado = await ejecutar(
    db,
    `INSERT INTO bfp_disenos (proyecto_id, nombre, parametros)
     VALUES (NULL, ?, ?)`,
    nombre,
    JSON.stringify(parametros),
  );
  const id = idInsertado(resultado);
  const preset = await obtenerDisenoPorId(db, id);
  if (preset === null) {
    throw new HttpError(500, "error_interno", "No se pudo leer el preset creado.");
  }
  return preset;
}

/**
 * Borra un preset (`proyecto_id IS NULL`). Devuelve `false` si no existe o si
 * el id corresponde a un diseño de proyecto (no se borran por esta ruta).
 */
export async function eliminarPreset(
  db: D1Database,
  id: number,
): Promise<boolean> {
  const resultado = await ejecutar(
    db,
    "DELETE FROM bfp_disenos WHERE id = ? AND proyecto_id IS NULL",
    id,
  );
  return (resultado.meta?.changes ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Contadores e histórico de códigos (exportación/importación 1.1)
// ---------------------------------------------------------------------------

/** Contadores persistentes del proyecto, ordenados por prefijo. */
export async function listarContadores(
  db: D1Database,
  proyectoId: number,
): Promise<ContadorRow[]> {
  return consultarFilas<ContadorRow>(
    db,
    `SELECT prefijo, ultimo_consecutivo FROM bfp_contadores_codigo
      WHERE proyecto_id = ?
      ORDER BY prefijo ASC`,
    proyectoId,
  );
}

/** Códigos históricos del proyecto (todo código asignado, vivo o borrado). */
export async function listarCodigosHistoricos(
  db: D1Database,
  proyectoId: number,
): Promise<CodigoHistoricoRow[]> {
  return consultarFilas<CodigoHistoricoRow>(
    db,
    `SELECT codigo, creado_en FROM bfp_codigos_historicos
      WHERE proyecto_id = ?
      ORDER BY codigo ASC`,
    proyectoId,
  );
}
