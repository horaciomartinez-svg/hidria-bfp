/**
 * GET  /api/proyectos/:id/corrientes → `{ corrientes: Corriente[] }`
 * POST /api/proyectos/:id/corrientes → `201 { corriente, advertencias }`
 *
 * `caudal_m3d` se calcula SIEMPRE en el Worker con los factores del contrato
 * (m3/d: 1, l/s: 86.4, m3/h: 24, gpm: 5.45099296896) y se redondea a 6
 * decimales. Validaciones P1: caudal > 0, fuente_dato/método de estimación,
 * coherencia por tipo, rótulos R-7 y reglas EVA/producto (ADR-007 D5).
 */

import { obtenerDb } from "../../../../_lib/db";
import { json, leerCuerpoJson } from "../../../../_lib/http";
import { idDeProyecto } from "../../../../_lib/params";
import {
  crearCorriente,
  exigirProyecto,
  listarCorrientes,
} from "../../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../../_lib/router";
import { validarCorrienteParaProyecto } from "../../../../_lib/validar-corriente";

export const onRequest = manejarPorMetodo({
  GET: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    await exigirProyecto(db, proyectoId);
    const corrientes = await listarCorrientes(db, proyectoId);
    return json({ corrientes });
  },
  POST: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    await exigirProyecto(db, proyectoId);

    const cuerpo = await leerCuerpoJson(context.request);
    const { datos, advertencias } = await validarCorrienteParaProyecto(
      db,
      proyectoId,
      cuerpo,
    );
    const corriente = await crearCorriente(db, proyectoId, datos);
    return json({ corriente, advertencias }, 201);
  },
});
