/**
 * POST /api/proyectos/importar → `201 {proyecto, bloques, corrientes, diseno,
 * contadores, codigos_historicos, verificacion}` (API-P4 §3.2).
 *
 * Acepta el JSON editable `snapflowh2o-bfd-json` 1.0 (P3) o 1.1 (P4). Crea
 * siempre un proyecto NUEVO (nunca sobrescribe), preserva `proyecto.version`,
 * remapea las FKs por código y ejecuta todo en un único batch transaccional.
 */

import { disenoEfectivoDeFila } from "../../_lib/documento-bfd";
import { obtenerDb } from "../../_lib/db";
import { json, leerCuerpoJson } from "../../_lib/http";
import {
  MAX_BYTES_IMPORTACION,
  ejecutarImportacion,
  validarImportacion,
} from "../../_lib/importacion";
import {
  exigirProyecto,
  listarBloques,
  listarCodigosHistoricos,
  listarContadores,
  listarCorrientes,
  obtenerDiseno,
} from "../../_lib/repositorio";
import { manejarPorMetodo } from "../../_lib/router";
import { construirVerificacion } from "../../_lib/verificacion";

export const onRequest = manejarPorMetodo({
  POST: async (context) => {
    const db = obtenerDb(context.env);
    const cuerpo = await leerCuerpoJson(
      context.request,
      MAX_BYTES_IMPORTACION,
    );
    const paquete = validarImportacion(cuerpo);
    const proyectoId = await ejecutarImportacion(db, paquete);

    const proyecto = await exigirProyecto(db, proyectoId);
    const [bloques, corrientes, disenoFila, contadores, codigosHistoricos] =
      await Promise.all([
        listarBloques(db, proyectoId),
        listarCorrientes(db, proyectoId),
        obtenerDiseno(db, proyectoId),
        listarContadores(db, proyectoId),
        listarCodigosHistoricos(db, proyectoId),
      ]);
    const verificacion = construirVerificacion(proyecto, bloques, corrientes);

    return json(
      {
        proyecto,
        bloques,
        corrientes,
        diseno: disenoEfectivoDeFila(disenoFila),
        contadores,
        codigos_historicos: codigosHistoricos,
        verificacion,
      },
      201,
    );
  },
});
