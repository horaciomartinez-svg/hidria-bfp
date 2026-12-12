/**
 * GET  /api/disenos → `{ disenos: [{id, nombre, parametros, created_at, updated_at}] }`
 * POST /api/disenos → `{nombre, parametros}` → `201 { diseno }`
 *
 * Presets de diseño reutilizables (`bfp_disenos` con `proyecto_id IS NULL`,
 * migración 0004; API-P4 §2). Los diseños de proyecto se gestionan en
 * `GET/PUT /api/proyectos/:id/diseno`, sin cambios respecto a P2.
 */

import { obtenerDb } from "../../_lib/db";
import { presetVisible } from "../../_lib/documento-bfd";
import { json, leerCuerpoJson } from "../../_lib/http";
import { crearPreset, listarPresets } from "../../_lib/repositorio";
import { manejarPorMetodo } from "../../_lib/router";
import { validarPreset } from "../../_lib/validar-diseno";

export const onRequest = manejarPorMetodo({
  GET: async (context) => {
    const db = obtenerDb(context.env);
    const filas = await listarPresets(db);
    return json({ disenos: filas.map(presetVisible) });
  },
  POST: async (context) => {
    const db = obtenerDb(context.env);
    const cuerpo = await leerCuerpoJson(context.request);
    const preset = validarPreset(cuerpo);
    const fila = await crearPreset(db, preset.nombre, preset.parametros);
    return json({ diseno: presetVisible(fila) }, 201);
  },
});
