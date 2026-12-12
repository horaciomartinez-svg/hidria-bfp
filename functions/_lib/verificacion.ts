/**
 * Construcción de la verificación completa del BFD (P1/P2/P3 reutilizada).
 *
 * Vive en `_lib` para que la compartan `POST /api/proyectos/:id/verificar` y
 * `GET /api/proyectos/:id/exportar` sin duplicar la lógica: la respuesta es
 * exactamente la del contrato API-P3 §1 (grafo/balance P1 + checklist P3).
 *
 * La lógica de dominio está en módulos puros compartidos:
 * `src/lib/bfpGraph.ts` (grafo/balance) y `src/lib/bfpChecklist.ts` (checklist).
 */

import { evaluarChecklist, motivosNoExportable } from "../../src/lib/bfpChecklist";
import type {
  Advertencia,
  BalanceBloque,
  BalanceGlobal,
  GrafoBFD,
  Hallazgo,
  VerificacionBFD,
} from "../../src/lib/bfpGraph";
import { validarBFD } from "../../src/lib/bfpGraph";
import type { PuntoChecklist } from "../../src/lib/bfpChecklist";
import type { MotivoNoExportable } from "../../src/lib/bfpChecklist";
import type { BloqueRow, Corriente, ProyectoRow } from "./types";

/** Resumen del checklist por estado (API-P3 §1). */
export interface ResumenChecklist {
  readonly pasa: number;
  readonly falla: number;
  readonly manual: number;
  readonly no_aplica: number;
}

/**
 * Respuesta completa de `POST /api/proyectos/:id/verificar`:
 * la verificación P1/P2 más el checklist y el candado RB-BFP-15.
 */
export interface VerificacionCompleta extends VerificacionBFD {
  /** Candado RB-BFP-15: veredicto del grafo + sin motivos de bloqueo. */
  readonly exportable: boolean;
  readonly checklist: PuntoChecklist[];
  readonly resumen_checklist: ResumenChecklist;
  readonly motivos_no_exportable: MotivoNoExportable[];
}

/** Tipos reexportados para comodidad de las rutas. */
export type {
  Advertencia,
  BalanceBloque,
  BalanceGlobal,
  GrafoBFD,
  Hallazgo,
  MotivoNoExportable,
  PuntoChecklist,
};

/**
 * Construye la verificación completa de un BFD.
 *
 * `valido` es el veredicto del grafo (P1/P2) y no se modifica. `exportable`
 * aplica RB-BFP-15: `valido && responsable` del grafo **y** que no haya motivos
 * de bloqueo (`motivos_no_exportable` vacío), de modo que una falla automática
 * del checklist impide exportar aunque el grafo sea válido.
 */
export function construirVerificacion(
  proyecto: ProyectoRow,
  bloques: readonly BloqueRow[],
  corrientes: readonly Corriente[],
): VerificacionCompleta {
  const verificacion = validarBFD(proyecto, bloques, corrientes);
  const checklist = evaluarChecklist(proyecto, bloques, corrientes, verificacion);
  const motivos = motivosNoExportable(proyecto, verificacion, checklist);

  const resumen = { pasa: 0, falla: 0, manual: 0, no_aplica: 0 };
  for (const punto of checklist) {
    resumen[punto.estado] += 1;
  }

  return {
    ...verificacion,
    exportable: verificacion.exportable && motivos.length === 0,
    checklist,
    resumen_checklist: resumen,
    motivos_no_exportable: motivos,
  };
}
