/**
 * POST /api/proyectos/:id/verificar → verificación completa P1/P2/P3.
 *
 * Respuesta:
 * - P1/P2 intacta: grafo de 6 columnas, balance por bloque y global, hallazgos,
 *   advertencias, `valido` y `exportable` (docs/00/API-P1.md §5).
 * - P3 añade: `checklist` (10 puntos del Instructivo §8.1), `resumen_checklist`
 *   y `motivos_no_exportable` (docs/00/API-P3.md §1, ADR-010 §C1–C2).
 *
 * La lógica vive en módulos puros compartidos:
 * `src/lib/bfpGraph.ts` (grafo/balance) y `src/lib/bfpChecklist.ts` (checklist).
 */

import { evaluarChecklist, motivosNoExportable } from "../../../../src/lib/bfpChecklist";
import { validarBFD } from "../../../../src/lib/bfpGraph";
import { obtenerDb } from "../../../_lib/db";
import { json } from "../../../_lib/http";
import { idDeProyecto } from "../../../_lib/params";
import {
  exigirProyecto,
  listarBloques,
  listarCorrientes,
} from "../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../_lib/router";

export const onRequest = manejarPorMetodo({
  POST: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    const proyecto = await exigirProyecto(db, proyectoId);

    const [bloques, corrientes] = await Promise.all([
      listarBloques(db, proyectoId),
      listarCorrientes(db, proyectoId),
    ]);

    const verificacion = validarBFD(proyecto, bloques, corrientes);
    const checklist = evaluarChecklist(
      proyecto,
      bloques,
      corrientes,
      verificacion,
    );
    const motivos = motivosNoExportable(proyecto, verificacion, checklist);

    const resumen = { pasa: 0, falla: 0, manual: 0, no_aplica: 0 };
    for (const punto of checklist) {
      resumen[punto.estado] += 1;
    }

    return json({
      ...verificacion,
      checklist,
      resumen_checklist: resumen,
      motivos_no_exportable: motivos,
    });
  },
});
