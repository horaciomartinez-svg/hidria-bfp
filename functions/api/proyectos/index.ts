/**
 * GET  /api/proyectos → `{ proyectos: Proyecto[] }` (orden `id` asc)
 * POST /api/proyectos → `ProyectoInput` → `201 { proyecto: Proyecto }`
 */

import { obtenerDb } from "../../_lib/db";
import { json, leerCuerpoJson } from "../../_lib/http";
import { crearProyecto, listarProyectos } from "../../_lib/repositorio";
import { manejarPorMetodo } from "../../_lib/router";
import { validarProyectoCreacion } from "../../_lib/validar-proyecto";

export const onRequest = manejarPorMetodo({
  GET: async (context) => {
    const db = obtenerDb(context.env);
    const proyectos = await listarProyectos(db);
    return json({ proyectos });
  },
  POST: async (context) => {
    const db = obtenerDb(context.env);
    const cuerpo = await leerCuerpoJson(context.request);
    const datos = validarProyectoCreacion(cuerpo);
    const proyecto = await crearProyecto(db, datos);
    return json({ proyecto }, 201);
  },
});
