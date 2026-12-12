/**
 * PUT    /api/proyectos/:id/corrientes/:corrienteId → `200 { corriente, advertencias }`
 * DELETE /api/proyectos/:id/corrientes/:corrienteId → `200 { ok: true, eliminado }`
 *
 * El PUT revalida el `CorrienteInput` completo (API-P1 §4.1 y ADR-007 D3): no
 * hay actualizaciones parciales silenciosas de caudal sin revalidar unidad,
 * fuente del dato ni coherencia de bloques.
 */

import { obtenerDb } from "../../../../_lib/db";
import { HttpError, json, leerCuerpoJson } from "../../../../_lib/http";
import { idDeCorriente, idDeProyecto } from "../../../../_lib/params";
import {
  actualizarCorrienteCompleta,
  eliminarCorriente,
  exigirCorriente,
  exigirProyecto,
} from "../../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../../_lib/router";
import { validarCorrienteParaProyecto } from "../../../../_lib/validar-corriente";

export const onRequest = manejarPorMetodo({
  PUT: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    const corrienteId = idDeCorriente(context);
    await exigirProyecto(db, proyectoId);
    await exigirCorriente(db, proyectoId, corrienteId);

    const cuerpo = await leerCuerpoJson(context.request);
    const { datos, advertencias } = await validarCorrienteParaProyecto(
      db,
      proyectoId,
      cuerpo,
    );
    const corriente = await actualizarCorrienteCompleta(
      db,
      proyectoId,
      corrienteId,
      datos,
    );
    return json({ corriente, advertencias });
  },
  DELETE: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    const corrienteId = idDeCorriente(context);
    await exigirProyecto(db, proyectoId);
    await exigirCorriente(db, proyectoId, corrienteId);

    const eliminado = await eliminarCorriente(db, proyectoId, corrienteId);
    if (!eliminado) {
      throw new HttpError(
        404,
        "no_encontrado",
        `La corriente ${corrienteId} no existe en el proyecto ${proyectoId}.`,
      );
    }
    return json({ ok: true, eliminado: corrienteId });
  },
});
