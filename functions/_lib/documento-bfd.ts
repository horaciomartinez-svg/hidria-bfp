/**
 * Documento JSON `snapflowh2o-bfd-json` 1.1 (exportación) — API-P4 §3.1.
 *
 * Es el formato editable del proyecto, retrocompatible con 1.0: añade
 * `contadores` y `codigos_historicos` para que la reimportación preserve la
 * no reutilización de códigos (R-9/A-14). El JSON 1.0 (P3) sigue siendo válido
 * como entrada de `POST /api/proyectos/importar`.
 */

import type {
  BloqueRow,
  CodigoHistoricoRow,
  ContadorRow,
  Corriente,
  DisenoRow,
  ParametrosDiseno,
  PresetRow,
  ProyectoRow,
} from "./types";
import { DISENO_POR_DEFECTO, disenoPersistido } from "./validar-diseno";
import type { VerificacionCompleta } from "./verificacion";

/** Identificador del formato editable (API-P3 §2.4 / API-P4 §3.1). */
export const FORMATO_BFD_JSON = "snapflowh2o-bfd-json";

/** Versión de formato que emite la API en P4 (retrocompatible con 1.0). */
export const VERSION_FORMATO_EXPORTACION = "1.1";

/** Control documental RB-BFP-13 común a PNG/PDF/JSON. */
export interface ControlDocumental {
  readonly titulo: string;
  readonly empresa: string;
  readonly planta: string;
  readonly anio_base: number;
  readonly periodo: string;
  /** El documento se rotula siempre en m³/d (R-1). */
  readonly unidad: string;
  readonly version: number;
  readonly fecha: string;
  readonly responsable: string;
}

/** Metadatos del documento JSON. */
export interface MetaDocumentoBfd {
  readonly formato: typeof FORMATO_BFD_JSON;
  readonly version_formato: string;
  readonly generado_en: string;
  readonly control_documental: ControlDocumental;
}

/** Documento exportable `snapflowh2o-bfd-json` 1.1 (API-P4 §3.1). */
export interface DocumentoBfdJson {
  readonly meta: MetaDocumentoBfd;
  readonly proyecto: ProyectoRow;
  readonly diseno: ParametrosDiseno;
  readonly bloques: readonly BloqueRow[];
  readonly corrientes: readonly Corriente[];
  readonly contadores: readonly ContadorRow[];
  readonly codigos_historicos: readonly CodigoHistoricoRow[];
  readonly verificacion: VerificacionCompleta;
}

/** Fecha de emisión legible es-ES (control documental, A-10). */
export function fechaEmision(fecha: Date = new Date()): string {
  return new Intl.DateTimeFormat("es-ES", { dateStyle: "long" }).format(fecha);
}

/** Control documental RB-BFP-13 del proyecto. */
export function construirControlDocumental(
  proyecto: ProyectoRow,
  fecha: string = fechaEmision(),
): ControlDocumental {
  const descripcion = proyecto.descripcion_proceso?.trim();
  return {
    titulo: descripcion !== undefined && descripcion !== "" ? descripcion : "Diagrama de Bloques de Agua",
    empresa: proyecto.empresa,
    planta: proyecto.planta ?? "",
    anio_base: proyecto.anio_base,
    periodo: proyecto.periodo,
    unidad: "m³/d",
    version: proyecto.version,
    fecha,
    responsable: proyecto.responsable ?? "",
  };
}

/** Preset visible por la API (parámetros ya parseados, API-P4 §2). */
export interface PresetVisible {
  readonly id: number;
  readonly nombre: string;
  readonly parametros: ParametrosDiseno;
  readonly created_at: string;
  readonly updated_at: string;
}

/** Mapea una fila de preset a la representación de la API-P4 §2. */
export function presetVisible(fila: PresetRow): PresetVisible {
  return {
    id: fila.id,
    nombre: fila.nombre,
    parametros: disenoPersistido(fila.parametros),
    created_at: fila.created_at,
    updated_at: fila.updated_at,
  };
}

/**
 * Diseño efectivo: el guardado del proyecto o los defaults neutros RB-BFP-18.
 * Un JSON persistido corrupto lanza 500 (no se silencia).
 */
export function disenoEfectivoDeFila(fila: DisenoRow | null): ParametrosDiseno {
  return fila === null ? DISENO_POR_DEFECTO : disenoPersistido(fila.parametros);
}

/** Construye el documento 1.1 completo a partir de las filas de la base. */
export function construirDocumentoExportacion(args: {
  readonly proyecto: ProyectoRow;
  readonly disenoFila: DisenoRow | null;
  readonly bloques: readonly BloqueRow[];
  readonly corrientes: readonly Corriente[];
  readonly contadores: readonly ContadorRow[];
  readonly codigosHistoricos: readonly CodigoHistoricoRow[];
  readonly verificacion: VerificacionCompleta;
}): DocumentoBfdJson {
  return {
    meta: {
      formato: FORMATO_BFD_JSON,
      version_formato: VERSION_FORMATO_EXPORTACION,
      generado_en: new Date().toISOString(),
      control_documental: construirControlDocumental(args.proyecto),
    },
    proyecto: args.proyecto,
    diseno: disenoEfectivoDeFila(args.disenoFila),
    bloques: args.bloques,
    corrientes: args.corrientes,
    contadores: args.contadores,
    codigos_historicos: args.codigosHistoricos,
    verificacion: args.verificacion,
  };
}
