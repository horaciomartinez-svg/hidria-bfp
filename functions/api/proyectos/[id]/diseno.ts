/**
 * GET /api/proyectos/:id/diseno → `{ diseno, guardado }`
 * PUT /api/proyectos/:id/diseno → `{ diseno, guardado: true, actualizado_en }`
 *
 * Contrato: docs/00/API-P2.md §1 · ADR-009 §L3.
 * - GET: 404 si el proyecto no existe; si no hay fila devuelve los defaults con
 *   `guardado: false`; si hay, parsea el JSON persistido (corrupto → 500).
 * - PUT: cuerpo `ParametrosDiseno` completo y validado (hex, catálogos,
 *   `tamano_texto: "auto"`, sin campos extra); upsert por `proyecto_id`.
 *
 * Un proyecto tiene como máximo un diseño (`UNIQUE(proyecto_id)` en 0003).
 */

import { obtenerDb } from "../../../_lib/db";
import { json, leerCuerpoJson } from "../../../_lib/http";
import { idDeProyecto } from "../../../_lib/params";
import {
  exigirProyecto,
  guardarDiseno,
  obtenerDiseno,
} from "../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../_lib/router";
import {
  DISENO_POR_DEFECTO,
  disenoPersistido,
  validarDiseno,
} from "../../../_lib/validar-diseno";

export const onRequest = manejarPorMetodo({
  GET: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    await exigirProyecto(db, proyectoId);

    const fila = await obtenerDiseno(db, proyectoId);
    if (fila === null) {
      return json({ diseno: DISENO_POR_DEFECTO, guardado: false });
    }
    return json({
      diseno: disenoPersistido(fila.parametros),
      guardado: true,
      actualizado_en: fila.updated_at,
    });
  },
  PUT: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    await exigirProyecto(db, proyectoId);

    const cuerpo = await leerCuerpoJson(context.request);
    const diseno = validarDiseno(cuerpo);
    const fila = await guardarDiseno(db, proyectoId, diseno);

    return json({
      diseno,
      guardado: true,
      actualizado_en: fila.updated_at,
    });
  },
});
