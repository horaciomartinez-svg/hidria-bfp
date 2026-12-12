/**
 * Importación del JSON editable `snapflowh2o-bfd-json` 1.0/1.1 (API-P4 §3.2).
 *
 * Reglas:
 * - Se valida TODO con las mismas reglas del CRUD (no se confía en el JSON ni
 *   se ejecuta nada de su contenido).
 * - Se crea SIEMPRE un proyecto nuevo (nunca sobrescribe); las FKs de las
 *   corrientes se remapean: el JSON referencia bloques por `id` del propio
 *   documento (se traduce a `codigo`) o directamente por código.
 * - `proyecto.version` se conserva; ids internos y timestamps no.
 * - 1.1: se restauran `contadores` y `codigos_historicos`; 1.0: se reconstruyen
 *   con la lógica del backfill 0002 (MAX por prefijo + códigos vivos).
 * - Todo se ejecuta en un único `db.batch` transaccional de D1.
 */

import type {
  D1Database,
  D1PreparedStatement,
  ParametrosDiseno,
} from "./types";
import { HttpError } from "./http";
import { PREFIJOS_BLOQUE, REGEX_CODIGO_BLOQUE } from "./catalogo";
import { NOMBRE_DISENO_PROYECTO } from "./repositorio";
import {
  consecutivoDeCodigo,
  validarBloqueCreacion,
  type BloqueCreacion,
} from "./validar-bloque";
import {
  validarCorrienteCreacion,
  validarReglasDeCategoria,
} from "./validar-corriente";
import type { CorrienteCreacion } from "./validar-corriente";
import { validarDiseno } from "./validar-diseno";
import { validarProyectoCreacion } from "./validar-proyecto";
import type { ProyectoCreacion } from "./validar-proyecto";
import { FORMATO_BFD_JSON } from "./documento-bfd";

/** Tamaño máximo del JSON de importación (API-P4 §3.2: ≤ 2 MB). */
export const MAX_BYTES_IMPORTACION = 2 * 1024 * 1024;
/** Topes de filas para mantener el batch D1 en tiempos razonables. */
export const MAX_BLOQUES_IMPORTACION = 2000;
export const MAX_CORRIENTES_IMPORTACION = 20000;
export const MAX_HISTORICOS_IMPORTACION = 20000;
/** Tope de sentencias del batch (cada statement D1 tiene su propio límite). */
export const MAX_SENTENCIAS_IMPORTACION = 5000;

const VERSIONES_FORMATO = new Set(["1.0", "1.1"]);

/** Bloque validado, con su código canónico. */
export interface BloqueImportado {
  readonly codigo: string;
  readonly datos: BloqueCreacion;
}

/** Corriente validada, con los códigos de bloque a los que se remapeará. */
export interface CorrienteImportada {
  readonly codigoOrigen: string | null;
  readonly codigoDestino: string | null;
  readonly datos: CorrienteCreacion;
}

/** Paquete validado listo para ejecutarse en un batch transaccional. */
export interface ImportacionValidada {
  readonly versionFormato: "1.0" | "1.1";
  readonly versionProyecto: number;
  readonly proyecto: ProyectoCreacion;
  readonly bloques: readonly BloqueImportado[];
  readonly corrientes: readonly CorrienteImportada[];
  readonly diseno: ParametrosDiseno | null;
  readonly contadores: ReadonlyMap<string, number>;
  readonly codigosHistoricos: readonly string[];
}

function errorImportacion(mensaje: string): HttpError {
  return new HttpError(400, "datos_invalidos", mensaje);
}

function leerObjeto(valor: unknown, campo: string): Record<string, unknown> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw errorImportacion(`El campo "${campo}" debe ser un objeto JSON.`);
  }
  return valor as Record<string, unknown>;
}

function leerArreglo(valor: unknown, campo: string): unknown[] {
  if (!Array.isArray(valor)) {
    throw errorImportacion(`El campo "${campo}" debe ser un arreglo JSON.`);
  }
  return valor;
}

function textoNoVacio(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  return texto.length > 0 ? texto : null;
}

/** Versión del proyecto: entero ≥ 1; si falta se asume 1 (compatibilidad). */
function leerVersionProyecto(valor: unknown): number {
  if (valor === undefined || valor === null) return 1;
  let numero: number;
  if (typeof valor === "number") {
    numero = valor;
  } else if (typeof valor === "string" && /^\d+$/.test(valor.trim())) {
    numero = Number(valor.trim());
  } else {
    throw errorImportacion(
      'El campo "proyecto.version" debe ser un entero mayor o igual a 1.',
    );
  }
  if (!Number.isInteger(numero) || numero < 1) {
    throw errorImportacion(
      'El campo "proyecto.version" debe ser un entero mayor o igual a 1.',
    );
  }
  return numero;
}

/** Código canónico de bloque (`PREFIJO-NN`, consecutivo 01–99). */
function leerCodigoCanonico(valor: unknown, campo: string): string {
  if (typeof valor !== "string") {
    throw errorImportacion(`El campo "${campo}" debe ser un código de texto.`);
  }
  const codigo = valor.trim().toUpperCase();
  if (!REGEX_CODIGO_BLOQUE.test(codigo)) {
    throw errorImportacion(
      `El campo "${campo}" no respeta el formato PREFIJO-NN (${codigo}).`,
    );
  }
  if (consecutivoDeCodigo(codigo) < 1) {
    throw errorImportacion(
      `El campo "${campo}" usa el consecutivo 00; los códigos válidos van de 01 a 99.`,
    );
  }
  return codigo;
}

/** Acumula el máximo consecutivo por prefijo a partir de códigos canónicos. */
function acumularMaximos(
  acumulado: Map<string, number>,
  codigos: Iterable<string>,
): void {
  for (const codigo of codigos) {
    const prefijo = codigo.slice(0, 3);
    const consecutivo = consecutivoDeCodigo(codigo);
    acumulado.set(prefijo, Math.max(acumulado.get(prefijo) ?? 0, consecutivo));
  }
}

// ---------------------------------------------------------------------------
// Validación del documento
// ---------------------------------------------------------------------------

/** Valida el documento 1.0/1.1 completo y devuelve el paquete a importar. */
export function validarImportacion(
  cuerpo: Record<string, unknown>,
): ImportacionValidada {
  // 1) Metadatos / formato.
  const meta = leerObjeto(cuerpo.meta, "meta");
  if (meta.formato !== FORMATO_BFD_JSON) {
    throw errorImportacion(
      `El formato no es "${FORMATO_BFD_JSON}" (recibido ${JSON.stringify(meta.formato)}).`,
    );
  }
  const versionFormato = textoNoVacio(meta.version_formato);
  if (versionFormato === null || !VERSIONES_FORMATO.has(versionFormato)) {
    throw errorImportacion(
      'El campo "meta.version_formato" debe ser "1.0" o "1.1".',
    );
  }
  const formato = versionFormato as "1.0" | "1.1";

  // 2) Proyecto: mismas reglas que POST /api/proyectos + versión preservada.
  const proyectoRaw = leerObjeto(cuerpo.proyecto, "proyecto");
  const proyecto = validarProyectoCreacion(proyectoRaw);
  const versionProyecto = leerVersionProyecto(proyectoRaw.version);

  // 3) Bloques: validados como el CRUD; código explícito obligatorio.
  const bloquesRaw = leerArreglo(cuerpo.bloques, "bloques");
  if (bloquesRaw.length > MAX_BLOQUES_IMPORTACION) {
    throw errorImportacion(
      `El documento supera el máximo de ${MAX_BLOQUES_IMPORTACION} bloques.`,
    );
  }
  const bloques: BloqueImportado[] = [];
  const idsAntiguos = new Map<number, string>();
  const codigosVivos = new Set<string>();
  const categoriaPorCodigo = new Map<string, number>();

  for (let indice = 0; indice < bloquesRaw.length; indice += 1) {
    const bloqueRaw = leerObjeto(bloquesRaw[indice], `bloques[${indice}]`);
    if (typeof bloqueRaw.codigo !== "string") {
      throw errorImportacion(
        `El bloque bloques[${indice}] debe declarar "codigo" (la importación no autogenera códigos).`,
      );
    }
    const datos = validarBloqueCreacion({
      codigo: bloqueRaw.codigo,
      cat_bloque: bloqueRaw.cat_bloque,
      nombre_bloque: bloqueRaw.nombre_bloque,
      descripcion_bloque: bloqueRaw.descripcion_bloque,
      estado_fisico: bloqueRaw.estado_fisico,
      justificacion_balance: bloqueRaw.justificacion_balance,
    });
    const codigo = leerCodigoCanonico(datos.codigo, `bloques[${indice}].codigo`);
    if (codigosVivos.has(codigo)) {
      throw errorImportacion(`El código de bloque "${codigo}" está duplicado.`);
    }
    codigosVivos.add(codigo);
    categoriaPorCodigo.set(codigo, datos.cat_bloque);
    bloques.push({ codigo, datos: { ...datos, codigo } });

    if (typeof bloqueRaw.id === "number" && Number.isInteger(bloqueRaw.id)) {
      if (idsAntiguos.has(bloqueRaw.id)) {
        throw errorImportacion(
          `El id de bloque ${bloqueRaw.id} está duplicado en el documento.`,
        );
      }
      idsAntiguos.set(bloqueRaw.id, codigo);
    }
  }

  /** Resuelve una referencia de corriente: id del documento o código. */
  const resolverBloque = (
    valorId: unknown,
    valorCodigo: unknown,
    campo: string,
  ): string | null => {
    if (valorId !== undefined && valorId !== null) {
      if (typeof valorId === "number") {
        if (!Number.isInteger(valorId) || valorId <= 0) {
          throw errorImportacion(`La referencia "${campo}" tiene un id inválido.`);
        }
        const codigo = idsAntiguos.get(valorId);
        if (codigo === undefined) {
          throw errorImportacion(
            `La referencia "${campo}" apunta al id ${valorId}, que no existe entre los bloques del documento.`,
          );
        }
        return codigo;
      }
      const codigo = leerCodigoCanonico(valorId, campo);
      if (!codigosVivos.has(codigo)) {
        throw errorImportacion(
          `La referencia "${campo}" apunta al bloque "${codigo}", que no existe en el documento.`,
        );
      }
      return codigo;
    }
    if (valorCodigo !== undefined && valorCodigo !== null) {
      const texto = textoNoVacio(valorCodigo);
      if (texto === null) return null;
      const codigo = leerCodigoCanonico(texto, campo);
      if (!codigosVivos.has(codigo)) {
        throw errorImportacion(
          `La referencia "${campo}" apunta al bloque "${codigo}", que no existe en el documento.`,
        );
      }
      return codigo;
    }
    return null;
  };

  // 4) Corrientes: validación completa y remapeo a códigos.
  const corrientesRaw = leerArreglo(cuerpo.corrientes, "corrientes");
  if (corrientesRaw.length > MAX_CORRIENTES_IMPORTACION) {
    throw errorImportacion(
      `El documento supera el máximo de ${MAX_CORRIENTES_IMPORTACION} corrientes.`,
    );
  }
  const corrientes: CorrienteImportada[] = [];

  for (let indice = 0; indice < corrientesRaw.length; indice += 1) {
    const corrienteRaw = leerObjeto(
      corrientesRaw[indice],
      `corrientes[${indice}]`,
    );
    const codigoOrigen = resolverBloque(
      corrienteRaw.origen_bloque_id,
      corrienteRaw.origen_bloque,
      `corrientes[${indice}].origen_bloque_id`,
    );
    const codigoDestino = resolverBloque(
      corrienteRaw.destino_bloque_id,
      corrienteRaw.destino_bloque,
      `corrientes[${indice}].destino_bloque_id`,
    );

    // Ids simulados no nulos para reutilizar la coherencia estructural por
    // tipo; las FKs reales se reconstruyen por código en el batch.
    const cuerpoCorriente: Record<string, unknown> = {
      ...corrienteRaw,
      origen_bloque_id: codigoOrigen === null ? null : 1,
      destino_bloque_id: codigoDestino === null ? null : 2,
    };
    const datos = validarCorrienteCreacion(cuerpoCorriente);

    // `caudal_m3d` (si viene) debe coincidir con caudal × factor (DA-BFP-6).
    const caudalM3dDeclarado = corrienteRaw.caudal_m3d;
    if (caudalM3dDeclarado !== undefined && caudalM3dDeclarado !== null) {
      if (
        typeof caudalM3dDeclarado !== "number" ||
        !Number.isFinite(caudalM3dDeclarado)
      ) {
        throw errorImportacion(
          `El campo "corrientes[${indice}].caudal_m3d" debe ser numérico.`,
        );
      }
      if (Math.abs(caudalM3dDeclarado - datos.caudal_m3d) > 1e-6) {
        throw errorImportacion(
          `El caudal_m3d declarado en corrientes[${indice}] (${caudalM3dDeclarado}) no coincide con caudal × factor (${datos.caudal_m3d}).`,
        );
      }
    }

    // Reglas de categoría A-02/A-02b con la categoría del bloque origen real
    // (incluye la excepción de producto desde categorías ≠ 6, ADR-007 D5).
    validarReglasDeCategoria(
      datos.tipo,
      codigoOrigen === null
        ? null
        : {
            id: 1,
            codigo: codigoOrigen,
            cat_bloque: categoriaPorCodigo.get(codigoOrigen) ?? 0,
          },
      datos.destino_texto,
    );

    corrientes.push({ codigoOrigen, codigoDestino, datos });
  }

  // 5) Diseño: opcional; si viene debe ser válido.
  let diseno: ParametrosDiseno | null = null;
  if (cuerpo.diseno !== undefined && cuerpo.diseno !== null) {
    diseno = validarDiseno(leerObjeto(cuerpo.diseno, "diseno"));
  }

  // 6) Contadores e histórico (1.1) / reconstrucción (1.0).
  const contadoresIngresados = new Map<string, number>();
  const historicosIngresados = new Set<string>();

  if (formato === "1.1") {
    if (cuerpo.contadores !== undefined) {
      const contadoresRaw = leerArreglo(cuerpo.contadores, "contadores");
      for (let indice = 0; indice < contadoresRaw.length; indice += 1) {
        const fila = leerObjeto(contadoresRaw[indice], `contadores[${indice}]`);
        const prefijo = fila.prefijo;
        if (typeof prefijo !== "string" || !PREFIJOS_BLOQUE.includes(prefijo)) {
          throw errorImportacion(
            `El prefijo de contadores[${indice}] debe ser uno de: ${PREFIJOS_BLOQUE.join(", ")}.`,
          );
        }
        if (contadoresIngresados.has(prefijo)) {
          throw errorImportacion(
            `El contador del prefijo "${prefijo}" está duplicado.`,
          );
        }
        const ultimo = fila.ultimo_consecutivo;
        if (
          typeof ultimo !== "number" ||
          !Number.isInteger(ultimo) ||
          ultimo < 0 ||
          ultimo > 99
        ) {
          throw errorImportacion(
            `El contador ${prefijo} de contadores[${indice}] debe ser un entero entre 0 y 99.`,
          );
        }
        contadoresIngresados.set(prefijo, ultimo);
      }
    }

    if (cuerpo.codigos_historicos !== undefined) {
      const historicosRaw = leerArreglo(
        cuerpo.codigos_historicos,
        "codigos_historicos",
      );
      if (historicosRaw.length > MAX_HISTORICOS_IMPORTACION) {
        throw errorImportacion(
          `El documento supera el máximo de ${MAX_HISTORICOS_IMPORTACION} códigos históricos.`,
        );
      }
      for (let indice = 0; indice < historicosRaw.length; indice += 1) {
        const fila = leerObjeto(
          historicosRaw[indice],
          `codigos_historicos[${indice}]`,
        );
        const codigo = leerCodigoCanonico(
          fila.codigo,
          `codigos_historicos[${indice}].codigo`,
        );
        if (historicosIngresados.has(codigo)) {
          throw errorImportacion(
            `El código histórico "${codigo}" está duplicado.`,
          );
        }
        historicosIngresados.add(codigo);
      }
    }
  }

  // 7) Normalización defensiva: el contador nunca queda por debajo del máximo
  //    consecutivo usado (bloques o histórico), para no reutilizar códigos.
  const maximos = new Map<string, number>();
  acumularMaximos(maximos, codigosVivos);
  acumularMaximos(maximos, historicosIngresados);

  const contadores = new Map<string, number>();
  for (const [prefijo, valor] of contadoresIngresados) {
    contadores.set(prefijo, valor);
  }
  for (const [prefijo, maximo] of maximos) {
    contadores.set(prefijo, Math.max(contadores.get(prefijo) ?? 0, maximo));
  }

  const codigosHistoricos = new Set<string>(historicosIngresados);
  for (const codigo of codigosVivos) codigosHistoricos.add(codigo);

  const sentencias =
    1 +
    bloques.length +
    corrientes.length +
    (diseno === null ? 0 : 1) +
    contadores.size +
    codigosHistoricos.size;
  if (sentencias > MAX_SENTENCIAS_IMPORTACION) {
    throw errorImportacion(
      `La importación requiere ${sentencias} sentencias y supera el máximo transaccional de ${MAX_SENTENCIAS_IMPORTACION}.`,
    );
  }

  return {
    versionFormato: formato,
    versionProyecto,
    proyecto,
    bloques,
    corrientes,
    diseno,
    contadores,
    codigosHistoricos: Array.from(codigosHistoricos).sort(),
  };
}

// ---------------------------------------------------------------------------
// Ejecución transaccional
// ---------------------------------------------------------------------------

/**
 * Ejecuta la importación validada en un único batch transaccional de D1.
 * Devuelve el id del proyecto nuevo. Si el batch falla, D1 revierte todo.
 */
export async function ejecutarImportacion(
  db: D1Database,
  paquete: ImportacionValidada,
): Promise<number> {
  const proyectoRef = "(SELECT MAX(id) FROM bfp_proyectos)";
  const sentencias: D1PreparedStatement[] = [];

  sentencias.push(
    db
      .prepare(
        `INSERT INTO bfp_proyectos
           (empresa, planta, descripcion_proceso, anio_base, periodo, unidad,
            frontera_sistema, responsable, version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        paquete.proyecto.empresa,
        paquete.proyecto.planta,
        paquete.proyecto.descripcion_proceso,
        paquete.proyecto.anio_base,
        paquete.proyecto.periodo,
        paquete.proyecto.unidad,
        paquete.proyecto.frontera_sistema,
        paquete.proyecto.responsable,
        paquete.versionProyecto,
      ),
  );

  for (const bloque of paquete.bloques) {
    sentencias.push(
      db
        .prepare(
          `INSERT INTO bfp_bloques
             (proyecto_id, codigo, cat_bloque, nombre_bloque,
              descripcion_bloque, estado_fisico, justificacion_balance)
           VALUES (${proyectoRef}, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          bloque.codigo,
          bloque.datos.cat_bloque,
          bloque.datos.nombre_bloque,
          bloque.datos.descripcion_bloque,
          bloque.datos.estado_fisico,
          bloque.datos.justificacion_balance,
        ),
    );
  }

  for (const corriente of paquete.corrientes) {
    const datos = corriente.datos;
    sentencias.push(
      db
        .prepare(
          `INSERT INTO bfp_corrientes
             (proyecto_id, tipo, origen_bloque_id, origen_texto,
              destino_bloque_id, destino_texto, caudal, unidad, caudal_m3d,
              es_estimado, metodo_estimacion, fuente_dato, estado_fisico)
           VALUES (${proyectoRef}, ?,
                   (SELECT id FROM bfp_bloques WHERE proyecto_id = ${proyectoRef} AND codigo = ?),
                   ?,
                   (SELECT id FROM bfp_bloques WHERE proyecto_id = ${proyectoRef} AND codigo = ?),
                   ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          datos.tipo,
          corriente.codigoOrigen,
          datos.origen_texto,
          corriente.codigoDestino,
          datos.destino_texto,
          datos.caudal,
          datos.unidad,
          datos.caudal_m3d,
          datos.es_estimado ? 1 : 0,
          datos.metodo_estimacion,
          datos.fuente_dato,
          datos.estado_fisico,
        ),
    );
  }

  if (paquete.diseno !== null) {
    sentencias.push(
      db
        .prepare(
          `INSERT INTO bfp_disenos (proyecto_id, nombre, parametros)
           VALUES (${proyectoRef}, ?, ?)`,
        )
        .bind(NOMBRE_DISENO_PROYECTO, JSON.stringify(paquete.diseno)),
    );
  }

  for (const [prefijo, ultimo] of paquete.contadores) {
    sentencias.push(
      db
        .prepare(
          `INSERT INTO bfp_contadores_codigo
             (proyecto_id, prefijo, ultimo_consecutivo)
           VALUES (${proyectoRef}, ?, ?)`,
        )
        .bind(prefijo, ultimo),
    );
  }

  for (const codigo of paquete.codigosHistoricos) {
    sentencias.push(
      db
        .prepare(
          `INSERT INTO bfp_codigos_historicos (proyecto_id, codigo)
           VALUES (${proyectoRef}, ?)`,
        )
        .bind(codigo),
    );
  }

  const resultados = await db.batch(sentencias);
  const proyectoId = resultados[0]?.meta?.last_row_id;
  if (
    typeof proyectoId !== "number" ||
    !Number.isInteger(proyectoId) ||
    proyectoId <= 0
  ) {
    throw new HttpError(
      500,
      "error_interno",
      "No se pudo identificar el proyecto importado.",
    );
  }
  return proyectoId;
}
