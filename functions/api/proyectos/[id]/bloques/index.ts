/**
 * GET  /api/proyectos/:id/bloques → `{ bloques: Bloque[] }`
 * POST /api/proyectos/:id/bloques → `201 { bloque, advertencias }`
 *
 * El código se reserva con el contador persistente (R-9/A-14): nunca se calcula
 * sobre los códigos vivos; el código explícito se rechaza si ya existe o figura
 * en el histórico del proyecto. `advertencias` (I-01) nunca son bloqueantes.
 */

import { esErrorUnicidad, obtenerDb } from "../../../../_lib/db";
import { HttpError, json, leerCuerpoJson } from "../../../../_lib/http";
import { idDeProyecto } from "../../../../_lib/params";
import {
  crearBloqueConCodigo,
  exigirProyecto,
  listarBloques,
  reservarCodigoAutogenerado,
  verificarCodigoDisponible,
} from "../../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../../_lib/router";
import {
  advertenciasDeBloque,
  consecutivoDeCodigo,
  validarBloqueCreacion,
} from "../../../../_lib/validar-bloque";

export const onRequest = manejarPorMetodo({
  GET: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    await exigirProyecto(db, proyectoId);
    const bloques = await listarBloques(db, proyectoId);
    return json({ bloques });
  },
  POST: async (context) => {
    const db = obtenerDb(context.env);
    const proyectoId = idDeProyecto(context);
    await exigirProyecto(db, proyectoId);

    const cuerpo = await leerCuerpoJson(context.request);
    const datos = validarBloqueCreacion(cuerpo);
    let codigo: string | null = datos.codigo;

    try {
      let bloque;
      if (datos.codigo !== null) {
        // Código explícito: disponible en bloques vivos e histórico.
        await verificarCodigoDisponible(db, proyectoId, datos.codigo);
        bloque = await crearBloqueConCodigo(db, proyectoId, datos.codigo, datos, {
          avanzarContadorHasta: consecutivoDeCodigo(datos.codigo),
        });
      } else {
        // Autogenerado: reserva atómica del consecutivo del contador persistente.
        const reserva = await reservarCodigoAutogenerado(
          db,
          proyectoId,
          datos.cat_bloque,
        );
        codigo = reserva.codigo;
        bloque = await crearBloqueConCodigo(db, proyectoId, reserva.codigo, datos);
      }
      return json(
        { bloque, advertencias: advertenciasDeBloque(bloque.codigo, bloque.nombre_bloque) },
        201,
      );
    } catch (error) {
      // Defensa ante una carrera con otra alta del mismo código.
      if (esErrorUnicidad(error)) {
        throw new HttpError(
          400,
          "datos_invalidos",
          `El código "${codigo ?? "autogenerado"}" ya existe o figura en el histórico del proyecto (R-9/A-14).`,
        );
      }
      throw error;
    }
  },
});
