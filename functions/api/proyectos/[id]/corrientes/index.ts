/**
 * GET  /api/proyectos/:id/corrientes → `{ corrientes: Corriente[] }`
 * POST /api/proyectos/:id/corrientes → `CorrienteInput` → `201 { corriente }`
 *
 * `caudal_m3d` se calcula SIEMPRE en el Worker con los factores del contrato
 * (m3/d: 1, l/s: 86.4, m3/h: 24, gpm: 5.45099296896) y se redondea a 6
 * decimales. Las validaciones de coherencia por tipo y la pertenencia de los
 * bloques al proyecto viven en `_lib/validar-corriente.ts`.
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
import {
  validarCorrienteCreacion,
  verificarBloquesDelProyecto,
} from "../../../../_lib/validar-corriente";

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
    const datos = validarCorrienteCreacion(cuerpo);

    const bloquesReferenciados = [
      datos.origen_bloque_id,
      datos.destino_bloque_id,
    ].filter((id): id is number => id !== null);
    await verificarBloquesDelProyecto(db, proyectoId, bloquesReferenciados);

    const corriente = await crearCorriente(db, proyectoId, datos);
    return json({ corriente }, 201);
  },
});
