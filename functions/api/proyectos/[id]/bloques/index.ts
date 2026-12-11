/**
 * GET  /api/proyectos/:id/bloques → `{ bloques: Bloque[] }`
 * POST /api/proyectos/:id/bloques → `BloqueInput` → `201 { bloque: Bloque }`
 *
 * Si el cuerpo omite `codigo` se autogenera el siguiente consecutivo de la
 * categoría (P0: calculado sobre los códigos existentes del proyecto).
 */

import { obtenerDb, esErrorUnicidad } from "../../../../_lib/db";
import { HttpError, json, leerCuerpoJson } from "../../../../_lib/http";
import { idDeProyecto } from "../../../../_lib/params";
import {
  buscarBloquePorCodigo,
  crearBloque,
  exigirProyecto,
  listarBloques,
  listarCodigosBloque,
} from "../../../../_lib/repositorio";
import { manejarPorMetodo } from "../../../../_lib/router";
import {
  siguienteCodigoDeCategoria,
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

    const codigo =
      datos.codigo ??
      siguienteCodigoDeCategoria(
        await listarCodigosBloque(db, proyectoId),
        datos.cat_bloque,
      );

    const duplicado = await buscarBloquePorCodigo(db, proyectoId, codigo);
    if (duplicado !== null) {
      throw new HttpError(
        400,
        "datos_invalidos",
        `El código "${codigo}" ya existe en este proyecto.`,
      );
    }

    try {
      const bloque = await crearBloque(db, proyectoId, codigo, datos);
      return json({ bloque }, 201);
    } catch (error) {
      // Defensa ante una carrera con otro insert del mismo código.
      if (esErrorUnicidad(error)) {
        throw new HttpError(
          400,
          "datos_invalidos",
          `El código "${codigo}" ya existe en este proyecto.`,
        );
      }
      throw error;
    }
  },
});
