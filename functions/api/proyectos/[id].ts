/**
 * GET    /api/proyectos/:id → `{ proyecto, bloques, corrientes }`
 * PUT    /api/proyectos/:id → `ProyectoInput` parcial → `{ proyecto }`
 * DELETE /api/proyectos/:id → `{ ok: true, eliminado: <id> }`
 *
 * El DELETE borra explícitamente corrientes y bloques en un batch
 * transaccional antes del proyecto (no se confía solo en el FK cascade).
 */

import { obtenerDb } from "../../_lib/db";
import { HttpError, json, leerCuerpoJson } from "../../_lib/http";
import { idDeProyecto } from "../../_lib/params";
import {
  actualizarProyecto,
  eliminarProyectoConHijos,
  exigirProyecto,
  listarBloques,
  listarCorrientes,
} from "../../_lib/repositorio";
import { manejarPorMetodo } from "../../_lib/router";
import { validarProyectoParcial } from "../../_lib/validar-proyecto";

export const onRequest = manejarPorMetodo({
  GET: async (context) => {
    const db = obtenerDb(context.env);
    const id = idDeProyecto(context);
    const proyecto = await exigirProyecto(db, id);
    const [bloques, corrientes] = await Promise.all([
      listarBloques(db, id),
      listarCorrientes(db, id),
    ]);
    return json({ proyecto, bloques, corrientes });
  },
  PUT: async (context) => {
    const db = obtenerDb(context.env);
    const id = idDeProyecto(context);
    await exigirProyecto(db, id);
    const cuerpo = await leerCuerpoJson(context.request);
    const campos = validarProyectoParcial(cuerpo);
    const proyecto = await actualizarProyecto(db, id, campos);
    return json({ proyecto });
  },
  DELETE: async (context) => {
    const db = obtenerDb(context.env);
    const id = idDeProyecto(context);
    await exigirProyecto(db, id);
    const eliminado = await eliminarProyectoConHijos(db, id);
    if (!eliminado) {
      throw new HttpError(404, "no_encontrado", `El proyecto ${id} no existe.`);
    }
    return json({ ok: true, eliminado: id });
  },
});
