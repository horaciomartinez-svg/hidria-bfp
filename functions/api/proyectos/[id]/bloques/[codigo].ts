/**
 * PUT    /api/proyectos/:id/bloques/:codigo → `200 { bloque, advertencias }`
 * DELETE /api/proyectos/:id/bloques/:codigo → `200 { ok, eliminado, corrientes_eliminadas }`
 *
 * PUT: parcial; `codigo` y `cat_bloque` son inmutables (si cambian → 400).
 * DELETE: batch transaccional que borra primero las corrientes que referencian
 * el bloque (origen o destino) y después el bloque; el código queda en el
 * histórico y no se reutiliza jamás (API-P1 §3.4, R-9/A-14).
 */

import { obtenerDb } from "../../../../_lib/db";
import { HttpError, json, leerCuerpoJson } from "../../../../_lib/http";
import { codigoDeBloque, idDeProyecto } from "../../../../_lib/params";
import {
  actualizarBloque,
  buscarBloquePorCodigo,
  eliminarBloqueConCorrientes,
  exigirProyecto,
} from "../../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../../_lib/router";
import {
  advertenciasDeBloque,
  validarBloqueParcial,
} from "../../../../_lib/validar-bloque";

export const onRequest = manejarPorMetodo({
  PUT: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    const codigo = codigoDeBloque(context);
    await exigirProyecto(db, proyectoId);

    const actual = await buscarBloquePorCodigo(db, proyectoId, codigo);
    if (actual === null) {
      throw new HttpError(
        404,
        "no_encontrado",
        `El bloque ${codigo} no existe en el proyecto ${proyectoId}.`,
      );
    }

    const cuerpo = await leerCuerpoJson(context.request);
    const campos = validarBloqueParcial(cuerpo, {
      codigo: actual.codigo,
      cat_bloque: actual.cat_bloque,
    });
    const bloque = await actualizarBloque(db, proyectoId, codigo, campos);
    return json({
      bloque,
      advertencias: advertenciasDeBloque(bloque.codigo, bloque.nombre_bloque),
    });
  },
  DELETE: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    const codigo = codigoDeBloque(context);
    await exigirProyecto(db, proyectoId);

    const actual = await buscarBloquePorCodigo(db, proyectoId, codigo);
    if (actual === null) {
      throw new HttpError(
        404,
        "no_encontrado",
        `El bloque ${codigo} no existe en el proyecto ${proyectoId}.`,
      );
    }

    const resultado = await eliminarBloqueConCorrientes(db, proyectoId, actual);
    if (!resultado.eliminado) {
      throw new HttpError(
        404,
        "no_encontrado",
        `El bloque ${codigo} no existe en el proyecto ${proyectoId}.`,
      );
    }
    return json({
      ok: true,
      eliminado: codigo,
      corrientes_eliminadas: resultado.corrientesEliminadas,
    });
  },
});
