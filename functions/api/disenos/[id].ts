/**
 * DELETE /api/disenos/:id → `204` (solo presets; 404 si no existe o si el id
 * corresponde a un diseño de proyecto).
 *
 * API-P4 §2. El diseño de un proyecto no se borra por esta ruta: se gestiona
 * con `GET/PUT /api/proyectos/:id/diseno`.
 */

import { obtenerDb } from "../../_lib/db";
import { HttpError, sinContenido } from "../../_lib/http";
import { idDeDiseno } from "../../_lib/params";
import { eliminarPreset } from "../../_lib/repositorio";
import { manejarPorMetodo } from "../../_lib/router";

export const onRequest = manejarPorMetodo({
  DELETE: async (context) => {
    const db = obtenerDb(context.env);
    const id = idDeDiseno(context);
    const eliminado = await eliminarPreset(db, id);
    if (!eliminado) {
      throw new HttpError(404, "no_encontrado", "Preset no encontrado.");
    }
    return sinContenido();
  },
});
