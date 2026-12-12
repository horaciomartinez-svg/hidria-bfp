/**
 * POST /api/proyectos/:id/verificar → verificación completa P1/P2/P3.
 *
 * Respuesta:
 * - P1/P2: grafo de 6 columnas, balance por bloque y global, hallazgos,
 *   advertencias y `valido` (veredicto del grafo, docs/00/API-P1.md §5).
 * - P3 añade: `checklist` (10 puntos del Instructivo §8.1), `resumen_checklist`
 *   y `motivos_no_exportable` (docs/00/API-P3.md §1, ADR-010 §C1–C2).
 *
 * Candado RB-BFP-15 (API-P3 §1.2): `exportable` es `valido && responsable` del
 * grafo **y además** exige que `motivos_no_exportable` esté vacío, de modo que
 * una falla automática del checklist (p. ej. frontera sin declarar) bloquea la
 * exportación aunque el grafo sea válido. `valido` no se altera: sigue siendo
 * el veredicto del grafo.
 *
 * La construcción vive en `functions/_lib/verificacion.ts` (compartida con
 * `GET /api/proyectos/:id/exportar`).
 */

import { obtenerDb } from "../../../_lib/db";
import { json } from "../../../_lib/http";
import { idDeProyecto } from "../../../_lib/params";
import {
  exigirProyecto,
  listarBloques,
  listarCorrientes,
} from "../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../_lib/router";
import { construirVerificacion } from "../../../_lib/verificacion";

export const onRequest = manejarPorMetodo({
  POST: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    const proyecto = await exigirProyecto(db, proyectoId);

    const [bloques, corrientes] = await Promise.all([
      listarBloques(db, proyectoId),
      listarCorrientes(db, proyectoId),
    ]);

    return json(construirVerificacion(proyecto, bloques, corrientes));
  },
});
