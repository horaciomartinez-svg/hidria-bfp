/**
 * GET /api/proyectos/:id/exportar → documento `snapflowh2o-bfd-json` 1.1
 * (API-P4 §3.1): metadatos + control documental, proyecto completo, diseño
 * efectivo, bloques, corrientes, contadores, códigos históricos y verificación
 * completa (P1/P2/P3, con checklist y candado RB-BFP-15).
 *
 * No genera PDF/PNG: la UI construye el JSON editable 1.1 a partir de esto.
 */

import { construirDocumentoExportacion } from "../../../_lib/documento-bfd";
import { obtenerDb } from "../../../_lib/db";
import { json } from "../../../_lib/http";
import { idDeProyecto } from "../../../_lib/params";
import {
  exigirProyecto,
  listarBloques,
  listarCodigosHistoricos,
  listarContadores,
  listarCorrientes,
  obtenerDiseno,
} from "../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../_lib/router";
import { construirVerificacion } from "../../../_lib/verificacion";

export const onRequest = manejarPorMetodo({
  GET: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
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
    const documento = construirDocumentoExportacion({
      proyecto,
      disenoFila,
      bloques,
      corrientes,
      contadores,
      codigosHistoricos,
      verificacion,
    });

    return json(documento);
  },
});
