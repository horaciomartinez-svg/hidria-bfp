/**
 * POST /api/proyectos/:id/verificar → verificación P1 del BFD.
 *
 * Respuesta EXACTA de `docs/00/API-P1.md` §5: grafo de 6 columnas, balance por
 * bloque y global, hallazgos (`severidad: "error"`), advertencias, `valido` y
 * `exportable`. La lógica vive en el módulo puro `src/lib/bfpGraph.ts`
 * (compartido con los tests unitarios, ADR-008 G1).
 */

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

    return json(validarBFD(proyecto, bloques, corrientes));
  },
});
