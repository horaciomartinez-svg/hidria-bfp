/**
 * Validación de entrada de `Corriente` (API-P0 §3):
 * - normalización de caudal a m³/d con factores del contrato (en el Worker);
 * - `es_estimado` obliga a `metodo_estimacion`;
 * - coherencia origen/destino según el tipo de corriente (RB-BFP-3/5/8);
 * - los bloques referenciados deben existir en el mismo proyecto.
 */

import type { D1Database } from "./types";
import { consultarFilas } from "./db";
import {
  TIPOS_CORRIENTE,
  esTipoCorriente,
  type EstadoFisico,
  type TipoCorriente,
} from "./catalogo";
import { HttpError } from "./http";
import {
  UNIDADES_CAUDAL,
  UNIDAD_CANONICA,
  convertirAM3d,
  normalizarUnidad,
  type UnidadCaudal,
} from "./unidades";
import {
  leerBooleano,
  leerEstadoFisicoOpcional,
  leerIdOpcional,
  leerNumeroNoNegativo,
  leerTextoObligatorio,
  leerTextoOpcional,
} from "./values";

/** Longitud máxima de las notas de texto (guarda de entrada, contrato P0). */
const MAX_TEXTO_CORRIENTE = 500;

export interface CorrienteCreacion {
  readonly tipo: TipoCorriente;
  readonly origen_bloque_id: number | null;
  readonly origen_texto: string | null;
  readonly destino_bloque_id: number | null;
  readonly destino_texto: string | null;
  readonly caudal: number;
  readonly unidad: UnidadCaudal;
  readonly caudal_m3d: number;
  readonly es_estimado: boolean;
  readonly metodo_estimacion: string | null;
  readonly estado_fisico: EstadoFisico | null;
}

function leerTipoCorriente(valor: unknown): TipoCorriente {
  if (esTipoCorriente(valor)) return valor;
  throw new HttpError(
    400,
    "datos_invalidos",
    `El campo "tipo" debe ser uno de: ${TIPOS_CORRIENTE.join(", ")}.`,
  );
}

function leerUnidadCorriente(valor: unknown): UnidadCaudal {
  if (valor === undefined) return UNIDAD_CANONICA;
  const unidad = normalizarUnidad(valor);
  if (unidad === null) {
    throw new HttpError(
      400,
      "datos_invalidos",
      `El campo "unidad" debe ser una de: ${UNIDADES_CAUDAL.join(", ")} (se normaliza m³/d → m3/d).`,
    );
  }
  return unidad;
}

/** Coherencia origen/destino obligatoria por tipo de corriente. */
export function validarCoherenciaPorTipo(
  tipo: TipoCorriente,
  origenBloqueId: number | null,
  destinoBloqueId: number | null,
): void {
  const error = (mensaje: string): HttpError =>
    new HttpError(400, "datos_invalidos", mensaje);

  switch (tipo) {
    case "entrada_externa":
      if (origenBloqueId !== null) {
        throw error(
          'Una corriente "entrada_externa" no debe declarar "origen_bloque_id" (su origen es externo al sistema).',
        );
      }
      if (destinoBloqueId === null) {
        throw error('Una corriente "entrada_externa" requiere "destino_bloque_id".');
      }
      return;
    case "salida_bloque":
    case "recirculacion":
      if (origenBloqueId === null || destinoBloqueId === null) {
        throw error(
          `Una corriente "${tipo}" requiere "origen_bloque_id" y "destino_bloque_id".`,
        );
      }
      return;
    case "salida_sistema":
    case "perdida_evap":
    case "retiro_lodos":
      if (origenBloqueId === null) {
        throw error(`Una corriente "${tipo}" requiere "origen_bloque_id".`);
      }
      if (destinoBloqueId !== null) {
        throw error(
          `Una corriente "${tipo}" no debe declarar "destino_bloque_id" (sale del sistema).`,
        );
      }
      return;
    default: {
      // Exhaustividad: si se añade un tipo al catálogo, TypeScript falla aquí.
      const tipoNoContemplado: never = tipo;
      throw new HttpError(
        400,
        "datos_invalidos",
        `Tipo de corriente no soportado: ${String(tipoNoContemplado)}.`,
      );
    }
  }
}

/** Valida el `CorrienteInput` de `POST /api/proyectos/:id/corrientes`. */
export function validarCorrienteCreacion(
  cuerpo: Record<string, unknown>,
): CorrienteCreacion {
  const tipo = leerTipoCorriente(cuerpo.tipo);
  const caudal = leerNumeroNoNegativo(cuerpo.caudal, "caudal");
  const unidad = leerUnidadCorriente(cuerpo.unidad);
  const caudal_m3d = convertirAM3d(caudal, unidad);
  if (caudal_m3d === null) {
    throw new HttpError(500, "error_interno", "No se pudo normalizar el caudal a m³/d.");
  }

  const es_estimado = leerBooleano(cuerpo.es_estimado, "es_estimado", false);
  const metodo_estimacion = es_estimado
    ? leerTextoObligatorio(
        cuerpo.metodo_estimacion,
        "metodo_estimacion",
        1,
        MAX_TEXTO_CORRIENTE,
      )
    : null;

  const origen_bloque_id = leerIdOpcional(cuerpo.origen_bloque_id, "origen_bloque_id");
  const destino_bloque_id = leerIdOpcional(cuerpo.destino_bloque_id, "destino_bloque_id");
  validarCoherenciaPorTipo(tipo, origen_bloque_id, destino_bloque_id);

  return {
    tipo,
    origen_bloque_id,
    origen_texto: leerTextoOpcional(
      cuerpo.origen_texto,
      "origen_texto",
      MAX_TEXTO_CORRIENTE,
    ),
    destino_bloque_id,
    destino_texto: leerTextoOpcional(
      cuerpo.destino_texto,
      "destino_texto",
      MAX_TEXTO_CORRIENTE,
    ),
    caudal,
    unidad,
    caudal_m3d,
    es_estimado,
    metodo_estimacion,
    estado_fisico: leerEstadoFisicoOpcional(cuerpo.estado_fisico, "estado_fisico"),
  };
}

/**
 * Comprueba que todos los bloques referenciados existen y pertenecen al
 * proyecto indicado; si no, lanza 400 (contrato API-P0 §3).
 */
export async function verificarBloquesDelProyecto(
  db: D1Database,
  proyectoId: number,
  bloquesIds: readonly number[],
): Promise<void> {
  const unicos = Array.from(new Set(bloquesIds));
  if (unicos.length === 0) return;

  const marcadores = unicos.map(() => "?").join(", ");
  const filas = await consultarFilas<{ id: number }>(
    db,
    `SELECT id FROM bfp_bloques WHERE proyecto_id = ? AND id IN (${marcadores})`,
    proyectoId,
    ...unicos,
  );
  const encontrados = new Set(filas.map((fila) => fila.id));
  const faltantes = unicos.filter((id) => !encontrados.has(id));
  if (faltantes.length > 0) {
    throw new HttpError(
      400,
      "datos_invalidos",
      `Los siguientes bloques no pertenecen al proyecto ${proyectoId}: ${faltantes.join(", ")}.`,
    );
  }
}
