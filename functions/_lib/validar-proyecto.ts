/**
 * Validación de entrada de `Proyecto` (API-P0 §3) y armado del UPDATE parcial
 * de `PUT /api/proyectos/:id`.
 *
 * Las columnas de `CampoActualizable` salen de una lista fija (nunca del
 * cuerpo de la petición), por lo que el SET parametrizado es seguro.
 */

import { HttpError } from "./http";
import { leerEntero, leerTextoObligatorio, leerTextoOpcional } from "./values";
import {
  UNIDAD_CANONICA,
  UNIDADES_CAUDAL,
  normalizarUnidad,
  type UnidadCaudal,
} from "./unidades";

/** Valor por defecto de `descripcion_proceso` (DDL §4.2). */
export const DESCRIPCION_PROCESO_POR_DEFECTO = "Diagrama de Bloques de Agua";

export interface ProyectoCreacion {
  readonly empresa: string;
  readonly planta: string | null;
  readonly descripcion_proceso: string;
  readonly anio_base: number;
  readonly periodo: string;
  readonly unidad: UnidadCaudal;
  readonly frontera_sistema: string | null;
  readonly responsable: string | null;
}

/** Columna + valor ya validados para un UPDATE parcial. */
export interface CampoActualizable {
  readonly columna: string;
  readonly valor: string | number | null;
}

function leerUnidadProyecto(valor: unknown): UnidadCaudal {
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

function leerDescripcionProceso(valor: unknown): string {
  if (valor === undefined || valor === null) return DESCRIPCION_PROCESO_POR_DEFECTO;
  if (typeof valor !== "string") {
    throw new HttpError(
      400,
      "datos_invalidos",
      'El campo "descripcion_proceso" debe ser texto.',
    );
  }
  const texto = valor.trim();
  if (texto === "") return DESCRIPCION_PROCESO_POR_DEFECTO;
  if (texto.length > 300) {
    throw new HttpError(
      400,
      "datos_invalidos",
      'El campo "descripcion_proceso" no debe superar 300 caracteres.',
    );
  }
  return texto;
}

/** Valida el `ProyectoInput` completo de `POST /api/proyectos`. */
export function validarProyectoCreacion(
  cuerpo: Record<string, unknown>,
): ProyectoCreacion {
  return {
    empresa: leerTextoObligatorio(cuerpo.empresa, "empresa", 1, 200),
    planta: leerTextoOpcional(cuerpo.planta, "planta", 200),
    descripcion_proceso: leerDescripcionProceso(cuerpo.descripcion_proceso),
    anio_base: leerEntero(cuerpo.anio_base, "anio_base", 1900, 2100),
    periodo: leerTextoObligatorio(cuerpo.periodo, "periodo", 1, 120),
    unidad: leerUnidadProyecto(cuerpo.unidad),
    frontera_sistema: leerTextoOpcional(cuerpo.frontera_sistema, "frontera_sistema", 1000),
    responsable: leerTextoOpcional(cuerpo.responsable, "responsable", 200),
  };
}

/**
 * Valida el cuerpo parcial de `PUT /api/proyectos/:id`: solo se actualizan
 * las claves presentes. Un cuerpo vacío devuelve `[]` (no-op).
 */
export function validarProyectoParcial(
  cuerpo: Record<string, unknown>,
): CampoActualizable[] {
  const campos: CampoActualizable[] = [];

  if (cuerpo.empresa !== undefined) {
    campos.push({
      columna: "empresa",
      valor: leerTextoObligatorio(cuerpo.empresa, "empresa", 1, 200),
    });
  }
  if (cuerpo.planta !== undefined) {
    campos.push({
      columna: "planta",
      valor: leerTextoOpcional(cuerpo.planta, "planta", 200),
    });
  }
  if (cuerpo.descripcion_proceso !== undefined) {
    campos.push({
      columna: "descripcion_proceso",
      valor: leerDescripcionProceso(cuerpo.descripcion_proceso),
    });
  }
  if (cuerpo.anio_base !== undefined) {
    campos.push({
      columna: "anio_base",
      valor: leerEntero(cuerpo.anio_base, "anio_base", 1900, 2100),
    });
  }
  if (cuerpo.periodo !== undefined) {
    campos.push({
      columna: "periodo",
      valor: leerTextoObligatorio(cuerpo.periodo, "periodo", 1, 120),
    });
  }
  if (cuerpo.unidad !== undefined) {
    campos.push({ columna: "unidad", valor: leerUnidadProyecto(cuerpo.unidad) });
  }
  if (cuerpo.frontera_sistema !== undefined) {
    campos.push({
      columna: "frontera_sistema",
      valor: leerTextoOpcional(cuerpo.frontera_sistema, "frontera_sistema", 1000),
    });
  }
  if (cuerpo.responsable !== undefined) {
    campos.push({
      columna: "responsable",
      valor: leerTextoOpcional(cuerpo.responsable, "responsable", 200),
    });
  }

  return campos;
}
