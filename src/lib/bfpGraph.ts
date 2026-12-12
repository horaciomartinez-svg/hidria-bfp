/**
 * bfpGraph — motor puro de grafo y verificación del BFD (fase P1).
 *
 * Sin DOM, sin APIs de Node y sin dependencias de Cloudflare Workers: se
 * comparte entre el endpoint `POST /api/proyectos/:id/verificar` y los tests
 * unitarios (ADR-008 G1). Solo importa `bfpUnits` (también puro).
 *
 * Contrato: docs/00/API-P1.md §5. Reglas: ADR-007 D7 (balance), ADR-004
 * A-01/A-02/A-03/A-04 (semántica del Instructivo), RB-BFP-5/6/7/9/11/13.
 */

import { redondear6 } from "./bfpUnits";

/** Estado del balance de un bloque (contrato API-P1 §5.2). */
export type EstadoBalance = "ok" | "justificado" | "incumplido";

/** Tolerancia de cierre: los caudales se persisten con 6 decimales. */
const EPSILON_CIERRE = 1e-6;
/** Umbral de justificación del balance (A-04). */
const UMBRAL_JUSTIFICACION_PCT = 5;

/** Columnas fijas del BFD, de izquierda a derecha (Arquitectura §6.1). */
export const CATEGORIAS_BFD = [1, 2, 3, 4, 5, 6] as const;
export type CategoriaBFD = (typeof CATEGORIAS_BFD)[number];

export const NOMBRE_COLUMNA: Readonly<Record<CategoriaBFD, string>> = Object.freeze({
  1: "Captación",
  2: "Almacenamiento",
  3: "Pretratamiento",
  4: "Proceso",
  5: "Tratamiento",
  6: "Evacuación",
});

const PREFIJOS_CATEGORIA: Readonly<Record<CategoriaBFD, string>> = Object.freeze({
  1: "CAP",
  2: "ALM",
  3: "PRE",
  4: "PRO",
  5: "TRA",
  6: "EVA",
});

export const TIPOS_CORRIENTE_BFD = Object.freeze([
  "entrada_externa",
  "salida_bloque",
  "salida_sistema",
  "perdida_evap",
  "retiro_lodos",
  "recirculacion",
] as const);
export type TipoCorrienteBFD = (typeof TIPOS_CORRIENTE_BFD)[number];

/** Tipos que abandonan el sistema (no cuentan en el balance interno). */
const SALIDAS_SISTEMA: ReadonlySet<string> = new Set([
  "salida_sistema",
  "perdida_evap",
  "retiro_lodos",
]);

export const REGEX_CODIGO_BLOQUE_BFD = /^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$/;
export const REGEX_PRODUCTO_INCORPORADO_BFD = /producto|incorporad[oa]s?/i;
/** Categoría EVA (única con salidas del sistema, salvo excepción D5). */
const CATEGORIA_EVA = 6;

// ---------------------------------------------------------------------------
// Tipos de entrada (compatibles con las filas de la API y con los fixtures)
// ---------------------------------------------------------------------------

export interface BloqueBFD {
  readonly id?: number;
  readonly codigo: string;
  readonly cat_bloque: number;
  readonly nombre_bloque?: string;
  readonly descripcion_bloque?: string | null;
  readonly justificacion_balance?: string | null;
  readonly estado_fisico?: string | null;
}

/**
 * Corriente para el motor. Acepta las referencias por id (filas de la API) y,
 * como comodidad para tests/fixtures, por código de bloque (`origen_bloque` /
 * `destino_bloque`).
 */
export interface CorrienteBFD {
  readonly id?: number;
  readonly tipo: string;
  readonly origen_bloque_id?: number | null;
  readonly destino_bloque_id?: number | null;
  readonly origen_bloque?: string | null;
  readonly destino_bloque?: string | null;
  readonly origen_texto?: string | null;
  readonly destino_texto?: string | null;
  readonly caudal_m3d: number;
  readonly es_estimado?: boolean | number;
  readonly metodo_estimacion?: string | null;
  readonly fuente_dato?: string | null;
  readonly estado_fisico?: string | null;
}

export interface ProyectoBFD {
  readonly id?: number;
  readonly empresa?: string;
  readonly responsable?: string | null;
  readonly unidad?: string | null;
}

// ---------------------------------------------------------------------------
// Tipos de salida (JSON exacto de API-P1 §5.1)
// ---------------------------------------------------------------------------

export interface ColumnaGrafo {
  readonly categoria: number;
  readonly nombre: string;
  readonly bloques: string[];
}

export interface NodoGrafo {
  readonly codigo: string;
  readonly cat_bloque: number;
  readonly columna: number;
  readonly orden: number;
}

export interface GrafoBFD {
  readonly columnas: ColumnaGrafo[];
  readonly nodos: NodoGrafo[];
}

export interface BalanceBloque {
  readonly codigo: string;
  readonly cat_bloque: number;
  readonly entradas_m3d: number;
  readonly salidas_m3d: number;
  readonly delta_m3d: number;
  readonly delta_pct: number;
  readonly estado: EstadoBalance;
  readonly justificacion_balance: string | null;
}

export interface BalanceGlobal {
  readonly entradas_m3d: number;
  readonly salidas_m3d: number;
  readonly delta_m3d: number;
  readonly delta_pct: number;
  readonly cierra: boolean;
}

export interface Hallazgo {
  readonly codigo: string;
  readonly severidad: "error";
  readonly mensaje: string;
  readonly bloque?: string;
  readonly corriente_id?: number;
}

export interface Advertencia {
  readonly codigo: string;
  readonly mensaje: string;
  readonly bloque?: string;
  readonly corriente_id?: number;
}

export interface VerificacionBFD {
  readonly valido: boolean;
  readonly exportable: boolean;
  readonly grafo: GrafoBFD;
  readonly bloques: BalanceBloque[];
  readonly balance_global: BalanceGlobal;
  readonly hallazgos: Hallazgo[];
  readonly advertencias: Advertencia[];
}

// ---------------------------------------------------------------------------
// Utilidades internas
// ---------------------------------------------------------------------------

function esCategoria(valor: number): valor is CategoriaBFD {
  return Number.isInteger(valor) && valor >= 1 && valor <= 6;
}

function esTipoCorriente(valor: string): valor is TipoCorrienteBFD {
  return (TIPOS_CORRIENTE_BFD as readonly string[]).includes(valor);
}

function compararCodigos(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function textoNoVacio(valor: string | null | undefined): string | null {
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  return texto.length > 0 ? texto : null;
}

function caudalPositivo(valor: number): number {
  return typeof valor === "number" && Number.isFinite(valor) && valor > 0 ? valor : 0;
}

function contarPalabras(nombre: string): number {
  return nombre.trim().split(/\s+/).filter((palabra) => palabra.length > 0).length;
}

interface CorrienteResuelta {
  readonly corriente: CorrienteBFD;
  readonly idOrigen: number | null;
  readonly idDestino: number | null;
  readonly codOrigen: string | null;
  readonly codDestino: string | null;
  readonly origen: BloqueBFD | null;
  readonly destino: BloqueBFD | null;
  readonly caudal: number;
}

// ---------------------------------------------------------------------------
// construirGrafo — seis columnas fijas, bloques apilados por código
// ---------------------------------------------------------------------------

/**
 * Construye el grafo de seis columnas fijas (1·Captación … 6·Evacuación) con
 * cada bloque en la columna de su categoría, ordenado por código. No calcula
 * rutas ni SVG (eso es P2).
 */
export function construirGrafo(bloques: readonly BloqueBFD[]): GrafoBFD {
  const columnas: ColumnaGrafo[] = CATEGORIAS_BFD.map((categoria) => ({
    categoria,
    nombre: NOMBRE_COLUMNA[categoria],
    bloques: [],
  }));
  const nodos: NodoGrafo[] = [];

  for (const categoria of CATEGORIAS_BFD) {
    const enColumna = bloques
      .filter((bloque) => bloque.cat_bloque === categoria)
      .slice()
      .sort((a, b) => compararCodigos(a.codigo, b.codigo));
    const columna = columnas[categoria - 1];
    for (let orden = 0; orden < enColumna.length; orden += 1) {
      const bloque = enColumna[orden];
      if (bloque === undefined) continue;
      columna.bloques.push(bloque.codigo);
      nodos.push({
        codigo: bloque.codigo,
        cat_bloque: categoria,
        columna: categoria,
        orden,
      });
    }
  }

  return { columnas, nodos };
}

// ---------------------------------------------------------------------------
// validarBFD — balance y reglas (contrato API-P1 §5)
// ---------------------------------------------------------------------------

/**
 * Verifica el BFD: grafo de seis columnas, balance por bloque y global,
 * hallazgos bloqueantes (severidad `error`) y advertencias no bloqueantes.
 *
 * `valido` es `true` solo si no hay bloques `incumplido` ni hallazgos `error`;
 * `exportable = valido && responsable no vacío` (R-4).
 */
export function validarBFD(
  proyecto: ProyectoBFD,
  bloques: readonly BloqueBFD[],
  corrientes: readonly CorrienteBFD[],
): VerificacionBFD {
  const hallazgos: Hallazgo[] = [];
  const advertencias: Advertencia[] = [];

  const agregarError = (
    codigo: string,
    mensaje: string,
    extra: { readonly bloque?: string; readonly corriente_id?: number } = {},
  ): void => {
    hallazgos.push({ codigo, severidad: "error", mensaje, ...extra });
  };

  // P3 (ADR-010 §C1): un BFD sin datos no es válido; un proyecto vacío produce
  // falla y nunca un falso verde. `exportable = valido && responsable` (R-4) lo
  // refleja, y `motivos_no_exportable` lo explica con `sin_datos`.
  if (bloques.length === 0) {
    agregarError(
      "RB-BFP-5",
      "El BFD no tiene bloques capturados: no hay datos que verificar (RB-BFP-5).",
    );
  }

  const porId = new Map<number, BloqueBFD>();
  const porCodigo = new Map<string, BloqueBFD>();
  for (const bloque of bloques) {
    if (typeof bloque.id === "number") porId.set(bloque.id, bloque);
    porCodigo.set(bloque.codigo, bloque);
  }

  // 1) Bloques: catálogo de categorías, formato/prefijo/duplicado de código e I-01.
  const codigosVistos = new Set<string>();
  for (const bloque of bloques) {
    const extra = { bloque: bloque.codigo };
    if (!esCategoria(bloque.cat_bloque)) {
      agregarError(
        "RB-BFP-3",
        `El bloque ${bloque.codigo} tiene una categoría fuera de 1–6 (${bloque.cat_bloque}).`,
        extra,
      );
    }
    if (!REGEX_CODIGO_BLOQUE_BFD.test(bloque.codigo)) {
      agregarError(
        "RB-BFP-2",
        `El código "${bloque.codigo}" no respeta el formato PREFIJO-NN (CAP/ALM/PRE/PRO/TRA/EVA + dos dígitos).`,
        extra,
      );
    } else {
      // Códigos válidos solo 01–99: el consecutivo 00 no existe (RB-BFP-2).
      if (bloque.codigo.slice(4) === "00") {
        agregarError(
          "RB-BFP-2",
          `El código "${bloque.codigo}" usa el consecutivo 00; los códigos válidos van de 01 a 99.`,
          extra,
        );
      }
      if (esCategoria(bloque.cat_bloque)) {
        const prefijo = bloque.codigo.slice(0, 3);
        const esperado = PREFIJOS_CATEGORIA[bloque.cat_bloque];
        if (prefijo !== esperado) {
          agregarError(
            "RB-BFP-2",
            `El código "${bloque.codigo}" no corresponde a la categoría ${bloque.cat_bloque} (${esperado}).`,
            extra,
          );
        }
      }
    }
    if (codigosVistos.has(bloque.codigo)) {
      agregarError(
        "RB-BFP-2",
        `El código "${bloque.codigo}" está duplicado en el proyecto.`,
        extra,
      );
    }
    codigosVistos.add(bloque.codigo);

    if (typeof bloque.nombre_bloque === "string") {
      const palabras = contarPalabras(bloque.nombre_bloque);
      if (palabras < 2 || palabras > 5) {
        const sustantivo = palabras === 1 ? "palabra" : "palabras";
        advertencias.push({
          codigo: "I-01",
          mensaje: `El nombre del bloque ${bloque.codigo} tiene ${palabras} ${sustantivo} (se recomiendan 2–5).`,
          bloque: bloque.codigo,
        });
      }
    }
  }

  // 2) Resolución de referencias de corrientes (ids de la API o códigos).
  const resolver = (
    id: number | null | undefined,
    codigo: string | null | undefined,
  ): BloqueBFD | null => {
    if (typeof id === "number") {
      const porIdB = porId.get(id);
      if (porIdB !== undefined) return porIdB;
    }
    if (typeof codigo === "string" && codigo.trim() !== "") {
      const porCodigoB = porCodigo.get(codigo.trim());
      if (porCodigoB !== undefined) return porCodigoB;
    }
    return null;
  };

  const resueltas: CorrienteResuelta[] = corrientes.map((corriente) => {
    const idOrigen = corriente.origen_bloque_id ?? null;
    const idDestino = corriente.destino_bloque_id ?? null;
    const codOrigen = corriente.origen_bloque ?? null;
    const codDestino = corriente.destino_bloque ?? null;
    return {
      corriente,
      idOrigen,
      idDestino,
      codOrigen,
      codDestino,
      origen: resolver(idOrigen, codOrigen),
      destino: resolver(idDestino, codDestino),
      caudal: caudalPositivo(corriente.caudal_m3d),
    };
  });

  // 3) Corrientes: catálogo, referencias, caudal, trazabilidad (RB-BFP-7),
  //    rótulos (R-7) y reglas de categoría (A-02 con excepción D5).
  for (const resuelta of resueltas) {
    const { corriente } = resuelta;
    const extra: { corriente_id?: number } =
      typeof corriente.id === "number" ? { corriente_id: corriente.id } : {};

    if (!esTipoCorriente(corriente.tipo)) {
      agregarError(
        "RB-BFP-3",
        `Tipo de corriente fuera del catálogo: "${corriente.tipo}".`,
        extra,
      );
      continue;
    }
    const tipo = corriente.tipo;

    if (!(typeof corriente.caudal_m3d === "number") || !Number.isFinite(corriente.caudal_m3d) || corriente.caudal_m3d <= 0) {
      agregarError(
        "RB-BFP-5",
        "La corriente tiene caudal ≤ 0 (RB-BFP-5: sin cifras no hay bloque).",
        extra,
      );
    }

    // RB-BFP-7: estimado → método; medido → fuente (R-5).
    if (corriente.es_estimado === true || corriente.es_estimado === 1) {
      if (textoNoVacio(corriente.metodo_estimacion) === null) {
        agregarError(
          "RB-BFP-7",
          "La corriente es estimada y no declara metodo_estimacion.",
          extra,
        );
      }
    } else if (textoNoVacio(corriente.fuente_dato) === null) {
      agregarError(
        "RB-BFP-7",
        "El dato es medido y no declara fuente_dato (R-5).",
        extra,
      );
    }

    // R-7: rótulos obligatorios de corrientes externas.
    if (tipo === "entrada_externa" && textoNoVacio(corriente.origen_texto) === null) {
      agregarError(
        "R-7",
        'La entrada externa no declara "origen_texto" (rótulo de procedencia, R-7).',
        extra,
      );
    }
    if (SALIDAS_SISTEMA.has(tipo) && textoNoVacio(corriente.destino_texto) === null) {
      agregarError(
        "R-7",
        `La corriente "${tipo}" no declara "destino_texto" (rótulo del destino externo, R-7).`,
        extra,
      );
    }

    // Referencias dadas pero inexistentes (RB-BFP-3).
    if (resuelta.idOrigen !== null && resuelta.origen === null) {
      agregarError(
        "RB-BFP-3",
        `La corriente referencia un bloque de origen inexistente (id ${resuelta.idOrigen}).`,
        extra,
      );
    }
    if (resuelta.idDestino !== null && resuelta.destino === null) {
      agregarError(
        "RB-BFP-3",
        `La corriente referencia un bloque de destino inexistente (id ${resuelta.idDestino}).`,
        extra,
      );
    }
    if (textoNoVacio(resuelta.codOrigen) !== null && resuelta.origen === null) {
      agregarError(
        "RB-BFP-3",
        `La corriente referencia el bloque de origen inexistente "${resuelta.codOrigen}".`,
        extra,
      );
    }
    if (textoNoVacio(resuelta.codDestino) !== null && resuelta.destino === null) {
      agregarError(
        "RB-BFP-3",
        `La corriente referencia el bloque de destino inexistente "${resuelta.codDestino}".`,
        extra,
      );
    }

    // Coherencia estructural por tipo (re-verificación defensiva).
    switch (tipo) {
      case "entrada_externa":
        if (resuelta.idOrigen !== null || textoNoVacio(resuelta.codOrigen) !== null) {
          agregarError(
            "RB-BFP-3",
            'Una corriente "entrada_externa" no debe declarar bloque de origen.',
            extra,
          );
        }
        if (resuelta.destino === null) {
          agregarError(
            "RB-BFP-3",
            'Una corriente "entrada_externa" requiere un bloque de destino.',
            extra,
          );
        }
        break;
      case "salida_bloque":
      case "recirculacion":
        if (resuelta.origen === null || resuelta.destino === null) {
          agregarError(
            "RB-BFP-3",
            `Una corriente "${tipo}" requiere bloques de origen y destino.`,
            extra,
          );
        }
        break;
      case "salida_sistema":
      case "perdida_evap":
      case "retiro_lodos":
        if (resuelta.origen === null) {
          agregarError(
            "RB-BFP-3",
            `Una corriente "${tipo}" requiere un bloque de origen.`,
            extra,
          );
        }
        if (resuelta.idDestino !== null || textoNoVacio(resuelta.codDestino) !== null) {
          agregarError(
            "RB-BFP-3",
            `Una corriente "${tipo}" no debe declarar bloque de destino.`,
            extra,
          );
        }
        break;
      default:
        break;
    }

    // A-02 / A-03 / D5: salidas del sistema solo desde EVA (salvo producto).
    if (tipo === "salida_sistema" && resuelta.origen !== null) {
      if (resuelta.origen.cat_bloque !== CATEGORIA_EVA) {
        const esProducto = REGEX_PRODUCTO_INCORPORADO_BFD.test(
          corriente.destino_texto ?? "",
        );
        if (!esProducto) {
          agregarError(
            "RB-BFP-11",
            `La salida del sistema del bloque ${resuelta.origen.codigo} no proviene de un bloque EVA y no declara producto/agua incorporada (A-02/D5).`,
            extra,
          );
        }
      }
    }
    if (tipo === "retiro_lodos" && resuelta.origen !== null) {
      if (resuelta.origen.cat_bloque !== CATEGORIA_EVA) {
        agregarError(
          "RB-BFP-11",
          `El retiro de lodos del bloque ${resuelta.origen.codigo} no proviene de un bloque EVA (A-02).`,
          extra,
        );
      }
    }

    // A-08: aviso (no bloqueante) si una entrada externa no llega a Captación.
    if (tipo === "entrada_externa" && resuelta.destino !== null) {
      if (resuelta.destino.cat_bloque !== 1) {
        advertencias.push({
          codigo: "A-08",
          mensaje: `La entrada externa llega al bloque ${resuelta.destino.codigo} (categoría ${resuelta.destino.cat_bloque}); se recomienda dirigir las fuentes a Captación (categoría 1).`,
          bloque: resuelta.destino.codigo,
          ...(typeof corriente.id === "number" ? { corriente_id: corriente.id } : {}),
        });
      }
    }
  }

  // 4) Balance por bloque: Σ entradas vs Σ salidas en m³/d.
  //    La recirculación se cuenta una vez por bloque; un self-loop se excluye.
  const grafo = construirGrafo(bloques);
  const balances: BalanceBloque[] = [];

  for (const nodo of grafo.nodos) {
    const bloque = porCodigo.get(nodo.codigo);
    if (bloque === undefined) continue;

    let entradas = 0;
    let salidas = 0;
    for (const resuelta of resueltas) {
      const codOrigen = resuelta.origen?.codigo ?? null;
      const codDestino = resuelta.destino?.codigo ?? null;
      if (codOrigen !== null && codOrigen === codDestino) continue; // self-loop excluido
      if (codDestino === bloque.codigo) entradas += resuelta.caudal;
      if (codOrigen === bloque.codigo) salidas += resuelta.caudal;
    }
    entradas = redondear6(entradas);
    salidas = redondear6(salidas);
    const delta = redondear6(entradas - salidas);
    const deltaPct =
      entradas > 0 ? redondear6((Math.abs(delta) / entradas) * 100) : 0;
    const justificacion = textoNoVacio(bloque.justificacion_balance);

    let estado: EstadoBalance;
    if (entradas <= 0 || salidas <= 0) {
      estado = "incumplido";
    } else if (delta === 0) {
      estado = "ok";
    } else if (deltaPct < UMBRAL_JUSTIFICACION_PCT && justificacion !== null) {
      estado = "justificado";
    } else {
      estado = "incumplido";
    }

    if (entradas <= 0 || salidas <= 0) {
      agregarError(
        "RB-BFP-5",
        `El bloque ${bloque.codigo} no tiene ${entradas <= 0 ? "entrada" : "salida"} declarada (RB-BFP-5).`,
        { bloque: bloque.codigo },
      );
    }
    if (estado === "incumplido") {
      agregarError(
        "RB-BFP-6",
        `El bloque ${bloque.codigo} no cierra su balance: entradas ${entradas} m³/d, salidas ${salidas} m³/d, Δ = ${delta} m³/d (${deltaPct}%).${justificacion === null ? " Falta justificacion_balance." : ""}`,
        { bloque: bloque.codigo },
      );
    }

    balances.push({
      codigo: bloque.codigo,
      cat_bloque: bloque.cat_bloque,
      entradas_m3d: entradas,
      salidas_m3d: salidas,
      delta_m3d: delta,
      delta_pct: deltaPct,
      estado,
      justificacion_balance: justificacion,
    });
  }

  // 5) Rutas internas (A-03/RB-BFP-11): todo camino que continúe por bloques
  //    (salida_bloque) debe terminar en un bloque EVA o en una salida externa
  //    (atmósfera, producto, lodos). Las flechas terminales externas no cuentan
  //    como bloque final; la recirculación no es una continuación de ruta.
  const salidasInternas = new Map<string, string[]>();
  const tieneSalidaExterna = new Set<string>();
  for (const resuelta of resueltas) {
    if (resuelta.origen === null) continue;
    const tipo = resuelta.corriente.tipo;
    if (tipo === "salida_bloque" && resuelta.destino !== null) {
      const previas = salidasInternas.get(resuelta.origen.codigo) ?? [];
      previas.push(resuelta.destino.codigo);
      salidasInternas.set(resuelta.origen.codigo, previas);
    } else if (SALIDAS_SISTEMA.has(tipo)) {
      tieneSalidaExterna.add(resuelta.origen.codigo);
    }
  }

  const memoRuta = new Map<string, boolean>();
  const caminoValido = (codigo: string, pila: Set<string>): boolean => {
    const memo = memoRuta.get(codigo);
    if (memo !== undefined) return memo;
    const bloque = porCodigo.get(codigo);
    if (bloque === undefined) return false;
    if (bloque.cat_bloque === CATEGORIA_EVA) {
      memoRuta.set(codigo, true);
      return true;
    }
    const siguientes = salidasInternas.get(codigo) ?? [];
    if (siguientes.length === 0) {
      const valido = tieneSalidaExterna.has(codigo);
      memoRuta.set(codigo, valido);
      return valido;
    }
    if (pila.has(codigo)) return false; // ciclo sin terminal EVA/atmósfera
    pila.add(codigo);
    let valido = true;
    for (const siguiente of siguientes) {
      if (!caminoValido(siguiente, pila)) {
        valido = false;
        break;
      }
    }
    pila.delete(codigo);
    memoRuta.set(codigo, valido);
    return valido;
  };

  for (const bloque of bloques) {
    if (bloque.cat_bloque === CATEGORIA_EVA) continue;
    const siguientes = salidasInternas.get(bloque.codigo) ?? [];
    if (siguientes.length === 0) continue;
    if (!caminoValido(bloque.codigo, new Set())) {
      agregarError(
        "RB-BFP-11",
        `Una ruta interna del bloque ${bloque.codigo} no termina en un bloque EVA ni en una salida atmosférica/producto (A-03).`,
        { bloque: bloque.codigo },
      );
    }
  }

  // 6) Balance global: entradas externas vs salidas del sistema.
  //    La recirculación y las corrientes internas no cuentan.
  let entradasGlobal = 0;
  let salidasGlobal = 0;
  for (const resuelta of resueltas) {
    const tipo = resuelta.corriente.tipo;
    if (tipo === "entrada_externa") {
      entradasGlobal += resuelta.caudal;
    } else if (SALIDAS_SISTEMA.has(tipo)) {
      salidasGlobal += resuelta.caudal;
    }
  }
  entradasGlobal = redondear6(entradasGlobal);
  salidasGlobal = redondear6(salidasGlobal);
  const deltaGlobal = redondear6(entradasGlobal - salidasGlobal);
  const deltaGlobalPct =
    entradasGlobal > 0
      ? redondear6((Math.abs(deltaGlobal) / entradasGlobal) * 100)
      : 0;
  const cierra = Math.abs(deltaGlobal) < EPSILON_CIERRE;
  if (!cierra && (entradasGlobal > 0 || salidasGlobal > 0)) {
    agregarError(
      "RB-BFP-6",
      `El balance global no cierra: entradas ${entradasGlobal} m³/d, salidas ${salidasGlobal} m³/d, Δ = ${deltaGlobal} m³/d (${deltaGlobalPct}%).`,
    );
  }

  // 7) RB-BFP-13: sin responsable el BFD no es exportable (R-4).
  const responsable = textoNoVacio(proyecto.responsable);
  if (responsable === null) {
    advertencias.push({
      codigo: "RB-BFP-13",
      mensaje:
        "El BFD no tiene responsable declarado; puede guardarse como borrador pero no es exportable (R-4).",
    });
  }

  const hayError = hallazgos.length > 0;
  const hayIncumplido = balances.some((balance) => balance.estado === "incumplido");
  const valido = !hayError && !hayIncumplido;
  const exportable = valido && responsable !== null;

  return {
    valido,
    exportable,
    grafo,
    bloques: balances,
    balance_global: {
      entradas_m3d: entradasGlobal,
      salidas_m3d: salidasGlobal,
      delta_m3d: deltaGlobal,
      delta_pct: deltaGlobalPct,
      cierra,
    },
    hallazgos,
    advertencias,
  };
}
