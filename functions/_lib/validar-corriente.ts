/**
 * Validación de entrada de `Corriente` (API-P1 §4).
 *
 * - normalización de caudal a m³/d con los factores del contrato (en el Worker);
 * - `caudal > 0` (A-13/RB-BFP-5);
 * - `es_estimado = true` exige `metodo_estimacion`; `false` exige `fuente_dato`
 *   (R-5: todo dato medido registra su fuente);
 * - coherencia origen/destino por tipo (RB-BFP-3/5/8) y rótulos R-7;
 * - reglas de categoría: `salida_sistema` y `retiro_lodos` solo desde EVA (A-02),
 *   con la excepción normativa «agua incorporada al producto» (ADR-007 D5);
 * - los bloques referenciados deben existir en el mismo proyecto.
 */

import type { D1Database } from "./types";
import { consultarFilas } from "./db";
import {
  CATEGORIA_EVACUACION,
  TIPOS_CORRIENTE,
  esTipoCorriente,
  esTipoSalidaSistema,
  type EstadoFisico,
  type TipoCorriente,
} from "./catalogo";
import { HttpError } from "./http";
import type { Advertencia } from "./resultados";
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
  leerNumeroPositivo,
  leerTextoObligatorio,
  leerTextoOpcional,
} from "./values";

/** Longitud máxima de textos y fuentes del Instructivo (contrato API-P1 §4.2). */
export const MAX_TEXTO_CORRIENTE = 500;

/**
 * Excepción normativa ADR-007 D5: `salida_sistema` desde categoría ≠ 6 se
 * acepta si `destino_texto` declara producto o agua incorporada
 * (Ejemplo 1 del Instructivo: 96 m³/d desde PRO-01).
 */
export const REGEX_PRODUCTO_INCORPORADO = /producto|incorporad[oa]s?/i;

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
  /** R-5: fuente del dato medido (obligatoria si `es_estimado = false`). */
  readonly fuente_dato: string | null;
  readonly estado_fisico: EstadoFisico | null;
}

/** Bloque referenciado por una corriente, con su categoría para reglas A-02. */
export interface BloqueReferencia {
  readonly id: number;
  readonly codigo: string;
  readonly cat_bloque: number;
}

function errorCorriente(mensaje: string): HttpError {
  return new HttpError(400, "datos_invalidos", mensaje);
}

function leerTipoCorriente(valor: unknown): TipoCorriente {
  if (esTipoCorriente(valor)) return valor;
  throw errorCorriente(
    `El campo "tipo" debe ser uno de: ${TIPOS_CORRIENTE.join(", ")}.`,
  );
}

function leerUnidadCorriente(valor: unknown): UnidadCaudal {
  if (valor === undefined) return UNIDAD_CANONICA;
  const unidad = normalizarUnidad(valor);
  if (unidad === null) {
    throw errorCorriente(
      `El campo "unidad" debe ser una de: ${UNIDADES_CAUDAL.join(", ")} (se normaliza m³/d → m3/d).`,
    );
  }
  return unidad;
}

/** Coherencia estructura origen/destino obligatoria por tipo de corriente. */
export function validarCoherenciaPorTipo(
  tipo: TipoCorriente,
  origenBloqueId: number | null,
  destinoBloqueId: number | null,
): void {
  switch (tipo) {
    case "entrada_externa":
      if (origenBloqueId !== null) {
        throw errorCorriente(
          'Una corriente "entrada_externa" no debe declarar "origen_bloque_id" (su origen es externo al sistema).',
        );
      }
      if (destinoBloqueId === null) {
        throw errorCorriente(
          'Una corriente "entrada_externa" requiere "destino_bloque_id".',
        );
      }
      return;
    case "salida_bloque":
    case "recirculacion":
      if (origenBloqueId === null || destinoBloqueId === null) {
        throw errorCorriente(
          `Una corriente "${tipo}" requiere "origen_bloque_id" y "destino_bloque_id".`,
        );
      }
      return;
    case "salida_sistema":
    case "perdida_evap":
    case "retiro_lodos":
      if (origenBloqueId === null) {
        throw errorCorriente(`Una corriente "${tipo}" requiere "origen_bloque_id".`);
      }
      if (destinoBloqueId !== null) {
        throw errorCorriente(
          `Una corriente "${tipo}" no debe declarar "destino_bloque_id" (sale del sistema).`,
        );
      }
      return;
    default: {
      // Exhaustividad: si se añade un tipo al catálogo, TypeScript falla aquí.
      const tipoNoContemplado: never = tipo;
      throw errorCorriente(`Tipo de corriente no soportado: ${String(tipoNoContemplado)}.`);
    }
  }
}

/** Rótulos obligatorios R-7 de las corrientes externas. */
export function validarRotulosObligatorios(
  tipo: TipoCorriente,
  origenTexto: string | null,
  destinoTexto: string | null,
): void {
  if (tipo === "entrada_externa" && origenTexto === null) {
    throw errorCorriente(
      'La corriente "entrada_externa" requiere "origen_texto" no vacío: rótulo de procedencia (R-7).',
    );
  }
  if (esTipoSalidaSistema(tipo) && destinoTexto === null) {
    throw errorCorriente(
      `La corriente "${tipo}" requiere "destino_texto" no vacío: rótulo del destino externo (R-7).`,
    );
  }
}

/** Valida el `CorrienteInput` completo (POST y PUT revalidado). */
export function validarCorrienteCreacion(
  cuerpo: Record<string, unknown>,
): CorrienteCreacion {
  const tipo = leerTipoCorriente(cuerpo.tipo);
  const caudal = leerNumeroPositivo(cuerpo.caudal, "caudal");
  const unidad = leerUnidadCorriente(cuerpo.unidad);
  const caudal_m3d = convertirAM3d(caudal, unidad);
  if (caudal_m3d === null) {
    throw new HttpError(500, "error_interno", "No se pudo normalizar el caudal a m³/d.");
  }

  const es_estimado = leerBooleano(cuerpo.es_estimado, "es_estimado", false);
  // R-5 / RB-BFP-7: estimado → método; medido → fuente del dato.
  const metodo_estimacion = es_estimado
    ? leerTextoObligatorio(
        cuerpo.metodo_estimacion,
        "metodo_estimacion",
        1,
        MAX_TEXTO_CORRIENTE,
      )
    : null;
  const fuente_dato = es_estimado
    ? leerTextoOpcional(cuerpo.fuente_dato, "fuente_dato", MAX_TEXTO_CORRIENTE)
    : leerTextoObligatorio(cuerpo.fuente_dato, "fuente_dato", 1, MAX_TEXTO_CORRIENTE);

  const origen_bloque_id = leerIdOpcional(cuerpo.origen_bloque_id, "origen_bloque_id");
  const destino_bloque_id = leerIdOpcional(cuerpo.destino_bloque_id, "destino_bloque_id");
  validarCoherenciaPorTipo(tipo, origen_bloque_id, destino_bloque_id);

  const origen_texto = leerTextoOpcional(
    cuerpo.origen_texto,
    "origen_texto",
    MAX_TEXTO_CORRIENTE,
  );
  const destino_texto = leerTextoOpcional(
    cuerpo.destino_texto,
    "destino_texto",
    MAX_TEXTO_CORRIENTE,
  );
  validarRotulosObligatorios(tipo, origen_texto, destino_texto);

  return {
    tipo,
    origen_bloque_id,
    origen_texto,
    destino_bloque_id,
    destino_texto,
    caudal,
    unidad,
    caudal_m3d,
    es_estimado,
    metodo_estimacion,
    fuente_dato,
    estado_fisico: leerEstadoFisicoOpcional(cuerpo.estado_fisico, "estado_fisico"),
  };
}

/**
 * Carga los bloques referenciados del proyecto y falla con 400 si alguno no
 * existe o pertenece a otro proyecto (contrato API-P1 §4.2).
 */
export async function cargarBloquesReferenciados(
  db: D1Database,
  proyectoId: number,
  bloquesIds: readonly number[],
): Promise<Map<number, BloqueReferencia>> {
  const unicos = Array.from(new Set(bloquesIds));
  if (unicos.length === 0) return new Map();

  const marcadores = unicos.map(() => "?").join(", ");
  const filas = await consultarFilas<BloqueReferencia>(
    db,
    `SELECT id, codigo, cat_bloque FROM bfp_bloques WHERE proyecto_id = ? AND id IN (${marcadores})`,
    proyectoId,
    ...unicos,
  );
  const encontrados = new Set(filas.map((fila) => fila.id));
  const faltantes = unicos.filter((id) => !encontrados.has(id));
  if (faltantes.length > 0) {
    throw errorCorriente(
      `Los siguientes bloques no pertenecen al proyecto ${proyectoId}: ${faltantes.join(", ")}.`,
    );
  }
  return new Map(filas.map((fila) => [fila.id, fila]));
}

/**
 * Reglas de categoría A-02 + excepción D5:
 * - `salida_sistema`: solo desde categoría 6, salvo «producto/agua incorporada».
 * - `retiro_lodos`: solo desde categoría 6.
 * - `perdida_evap`: desde cualquier bloque (A-01: toda salida atmosférica).
 */
export function validarReglasDeCategoria(
  tipo: TipoCorriente,
  origen: BloqueReferencia | null,
  destinoTexto: string | null,
): void {
  if (tipo === "salida_sistema") {
    if (origen === null) {
      throw errorCorriente('Una corriente "salida_sistema" requiere un bloque de origen.');
    }
    if (origen.cat_bloque !== CATEGORIA_EVACUACION) {
      const esProducto = REGEX_PRODUCTO_INCORPORADO.test(destinoTexto ?? "");
      if (!esProducto) {
        throw errorCorriente(
          `Una corriente "salida_sistema" solo puede originarse en un bloque de categoría 6 (EVA); el bloque ${origen.codigo} es categoría ${origen.cat_bloque}. Excepción: declarar en "destino_texto" producto/agua incorporada (ADR-007 D5).`,
        );
      }
    }
  }
  if (tipo === "retiro_lodos" && origen !== null) {
    if (origen.cat_bloque !== CATEGORIA_EVACUACION) {
      throw errorCorriente(
        `Una corriente "retiro_lodos" solo puede originarse en un bloque de categoría 6 (EVA); el bloque ${origen.codigo} es categoría ${origen.cat_bloque}.`,
      );
    }
  }
}

/** Advertencias A-08: entrada externa que no llega a Captación (cat. 1). */
export function advertenciasDeCorriente(
  datos: CorrienteCreacion,
  bloques: ReadonlyMap<number, BloqueReferencia>,
): Advertencia[] {
  if (datos.tipo !== "entrada_externa") return [];
  const destino =
    datos.destino_bloque_id === null
      ? null
      : (bloques.get(datos.destino_bloque_id) ?? null);
  if (destino === null || destino.cat_bloque === 1) return [];
  return [
    {
      codigo: "A-08",
      mensaje: `La entrada externa llega al bloque ${destino.codigo} (categoría ${destino.cat_bloque}); se recomienda dirigir las fuentes a Captación (categoría 1).`,
      bloque: destino.codigo,
    },
  ];
}

/**
 * Validación completa de una corriente contra el proyecto: cuerpo + pertenencia
 * de bloques + reglas de categoría + advertencias. Usada por POST y PUT.
 */
export async function validarCorrienteParaProyecto(
  db: D1Database,
  proyectoId: number,
  cuerpo: Record<string, unknown>,
): Promise<{ datos: CorrienteCreacion; advertencias: Advertencia[] }> {
  const datos = validarCorrienteCreacion(cuerpo);

  const ids = [datos.origen_bloque_id, datos.destino_bloque_id].filter(
    (id): id is number => id !== null,
  );
  const bloques = await cargarBloquesReferenciados(db, proyectoId, ids);
  const origen =
    datos.origen_bloque_id === null
      ? null
      : (bloques.get(datos.origen_bloque_id) ?? null);
  validarReglasDeCategoria(datos.tipo, origen, datos.destino_texto);

  return { datos, advertencias: advertenciasDeCorriente(datos, bloques) };
}
