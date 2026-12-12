/**
 * bfpChecklist — lista de verificación §8.1 del Instructivo SRHDS (P3).
 *
 * Módulo PURO (sin DOM, sin Node, sin Cloudflare): lo consumen la API
 * `POST /api/proyectos/:id/verificar`, la UI (`ChecklistPanel`) y los tests
 * unitarios (ADR-010 §C1, API-P3 §1).
 *
 * Los 10 puntos son los de la Tabla 6 del Instructivo, en su orden y con su
 * criterio oficial; no se reordenan ni se parafrasean. Los puntos 7 y 9 son
 * declarativos (`manual`, R-6): nunca se emiten como verdes automáticos.
 */

import {
  REGEX_CODIGO_BLOQUE_BFD,
  REGEX_PRODUCTO_INCORPORADO_BFD,
  TIPOS_CORRIENTE_BFD,
  type BloqueBFD,
  type CorrienteBFD,
  type VerificacionBFD,
} from "./bfpGraph";
import { redondear6 } from "./bfpUnits";

/** Estados admitidos por el contrato API-P3 §1 (orden del contrato). */
export const ESTADOS_CHECKLIST = Object.freeze([
  "pasa",
  "falla",
  "manual",
  "no_aplica",
] as const);
export type EstadoChecklist = (typeof ESTADOS_CHECKLIST)[number];

/** Un punto del checklist §8.1 con su evaluación. */
export interface PuntoChecklist {
  /** Número oficial del Instructivo (1–10). */
  readonly numero: number;
  /** Clave estable para la UI/E2E. */
  readonly clave: string;
  /** Título oficial del punto (Tabla 6). */
  readonly punto: string;
  /** Criterio de aceptación oficial (Tabla 6). */
  readonly criterio: string;
  readonly estado: EstadoChecklist;
  /** `true` si lo evalúa el sistema; `false` en los puntos manuales (7 y 9). */
  readonly automatico: boolean;
  /** Explicación verificable (conteos, bloques/corrientes involucrados). */
  readonly detalle: string;
}

/** Motivo concreto por el que el BFD no puede exportarse (candado RB-BFP-15). */
export interface MotivoNoExportable {
  readonly codigo: string;
  readonly mensaje: string;
}

/** Datos del proyecto que necesita el checklist (compatible con `ProyectoRow`). */
export interface ProyectoChecklist {
  readonly empresa?: string;
  readonly planta?: string | null;
  readonly descripcion_proceso?: string;
  readonly anio_base: number;
  readonly periodo: string;
  readonly unidad?: string | null;
  readonly frontera_sistema: string | null;
  readonly responsable: string | null;
  readonly version: number;
}

// ---------------------------------------------------------------------------
// Puntos oficiales (Instructivo SRHDS §8.1, Tabla 6)
// ---------------------------------------------------------------------------

interface DefinicionPunto {
  readonly numero: number;
  readonly clave: string;
  readonly punto: string;
  readonly criterio: string;
}

const PUNTOS: readonly DefinicionPunto[] = Object.freeze([
  {
    numero: 1,
    clave: "frontera",
    punto: "Frontera del sistema",
    criterio:
      "Todas las corrientes externas están identificadas y rotuladas, desde la toma hasta la disposición final.",
  },
  {
    numero: 2,
    clave: "categorias",
    punto: "Categorías",
    criterio:
      "Cada bloque tiene una sola de las seis categorías y su número es visible en el cuadro o en el encabezado de la columna.",
  },
  {
    numero: 3,
    clave: "codigo_nombre",
    punto: "Código y nombre",
    criterio:
      "Código único con el prefijo de su categoría y nombre de dos a cinco palabras escrito dentro del cuadro.",
  },
  {
    numero: 4,
    clave: "entradas_salidas",
    punto: "Entradas y salidas",
    criterio:
      "Ningún bloque queda sin flujo de entrada ni sin flujo de salida, y todas las salidas del bloque están dibujadas.",
  },
  {
    numero: 5,
    clave: "unidad_periodo",
    punto: "Unidad y periodo",
    criterio:
      "Una sola unidad en todo el diagrama y el año base declarado en la leyenda.",
  },
  {
    numero: 6,
    clave: "cierre_por_bloque",
    punto: "Cierre por bloque",
    criterio:
      "La entrada iguala a la suma de las salidas; toda diferencia está explicada y no excede el 5 %.",
  },
  {
    numero: 7,
    clave: "perdidas_consumos",
    punto: "Pérdidas y consumos",
    criterio:
      "La evaporación, el arrastre, el agua incorporada al producto y el agua de los lodos están declaradas como salidas.",
  },
  {
    numero: 8,
    clave: "trazabilidad_dato",
    punto: "Trazabilidad del dato",
    criterio:
      "Cada caudal puede rastrearse a un medidor, un recibo o una estimación con método declarado.",
  },
  {
    numero: 9,
    clave: "correspondencia_documental",
    punto: "Correspondencia documental",
    criterio:
      "Los códigos y los caudales coinciden con el inventario de infraestructura y con el balance hídrico del mismo año base.",
  },
  {
    numero: 10,
    clave: "control_documental",
    punto: "Control documental",
    criterio:
      "Hay versión, fecha y responsable; se entrega en PDF y en formato editable, y se lee al imprimirse en tamaño carta.",
  },
]);

/** Prefijo de categoría para verificar códigos (RB-BFP-2). */
const PREFIJOS_CATEGORIA: Readonly<Record<number, string>> = Object.freeze({
  1: "CAP",
  2: "ALM",
  3: "PRE",
  4: "PRO",
  5: "TRA",
  6: "EVA",
});

const TIPOS_SALIDA_EXTERNA: ReadonlySet<string> = new Set([
  "salida_sistema",
  "perdida_evap",
  "retiro_lodos",
]);

// ---------------------------------------------------------------------------
// Utilidades internas
// ---------------------------------------------------------------------------

function textoNoVacio(valor: string | null | undefined): string | null {
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  return texto.length > 0 ? texto : null;
}

function esTipoConocido(tipo: string): boolean {
  return (TIPOS_CORRIENTE_BFD as readonly string[]).includes(tipo);
}

function esEstimado(corriente: CorrienteBFD): boolean {
  return corriente.es_estimado === true || corriente.es_estimado === 1;
}

function cantidad(cantidadValor: number, singular: string, plural: string): string {
  return `${cantidadValor} ${cantidadValor === 1 ? singular : plural}`;
}

function formatearCaudal(valor: number): string {
  if (!Number.isFinite(valor)) return "0";
  return String(redondear6(valor));
}

function sumarCaudales(corrientes: readonly CorrienteBFD[]): number {
  return redondear6(
    corrientes.reduce(
      (total, corriente) =>
        total + (Number.isFinite(corriente.caudal_m3d) ? corriente.caudal_m3d : 0),
      0,
    ),
  );
}

function contarPalabras(nombre: string): number {
  return nombre.trim().split(/\s+/).filter((palabra) => palabra.length > 0).length;
}

interface Referencias {
  readonly porId: ReadonlyMap<number, BloqueBFD>;
  readonly porCodigo: ReadonlyMap<string, BloqueBFD>;
}

function construirReferencias(bloques: readonly BloqueBFD[]): Referencias {
  const porId = new Map<number, BloqueBFD>();
  const porCodigo = new Map<string, BloqueBFD>();
  for (const bloque of bloques) {
    if (typeof bloque.id === "number") porId.set(bloque.id, bloque);
    porCodigo.set(bloque.codigo, bloque);
  }
  return { porId, porCodigo };
}

function resolverBloque(
  referencias: Referencias,
  id: number | null | undefined,
  codigo: string | null | undefined,
): BloqueBFD | null {
  if (typeof id === "number") {
    const porId = referencias.porId.get(id);
    if (porId !== undefined) return porId;
  }
  if (typeof codigo === "string" && codigo.trim() !== "") {
    const porCodigo = referencias.porCodigo.get(codigo.trim());
    if (porCodigo !== undefined) return porCodigo;
  }
  return null;
}

function punto(
  definicion: DefinicionPunto,
  estado: EstadoChecklist,
  automatico: boolean,
  detalle: string,
): PuntoChecklist {
  return {
    numero: definicion.numero,
    clave: definicion.clave,
    punto: definicion.punto,
    criterio: definicion.criterio,
    estado,
    automatico,
    detalle,
  };
}

// ---------------------------------------------------------------------------
// Evaluación de cada punto (ADR-010 §C1)
// ---------------------------------------------------------------------------

function evaluarFrontera(
  proyecto: ProyectoChecklist,
  corrientes: readonly CorrienteBFD[],
): PuntoChecklist {
  const entradas = corrientes.filter((corriente) => corriente.tipo === "entrada_externa");
  const salidas = corrientes.filter((corriente) =>
    TIPOS_SALIDA_EXTERNA.has(corriente.tipo),
  );
  const sinRotuloEntrada = entradas.filter(
    (corriente) => textoNoVacio(corriente.origen_texto) === null,
  );
  const sinRotuloSalida = salidas.filter(
    (corriente) => textoNoVacio(corriente.destino_texto) === null,
  );
  const frontera = textoNoVacio(proyecto.frontera_sistema);

  const faltantes: string[] = [];
  if (frontera === null) faltantes.push("declarar la frontera del sistema");
  if (entradas.length === 0) faltantes.push("registrar al menos una entrada externa");
  if (salidas.length === 0) faltantes.push("registrar al menos una salida externa rotulada");
  if (sinRotuloEntrada.length > 0) {
    faltantes.push(
      `${cantidad(sinRotuloEntrada.length, "entrada externa", "entradas externas")} sin origen_texto (R-7)`,
    );
  }
  if (sinRotuloSalida.length > 0) {
    faltantes.push(
      `${cantidad(sinRotuloSalida.length, "salida externa", "salidas externas")} sin destino_texto (R-7)`,
    );
  }

  if (faltantes.length === 0) {
    return punto(
      PUNTOS[0],
      "pasa",
      true,
      `Frontera declarada; ${cantidad(entradas.length, "entrada externa registrada", "entradas externas registradas")} y ${cantidad(salidas.length, "salida externa registrada", "salidas externas registradas")} están rotuladas (R-7). La exhaustividad de fuentes y destinos es declarativa (R-6).`,
    );
  }
  return punto(
    PUNTOS[0],
    "falla",
    true,
    `Falta: ${faltantes.join("; ")}. La exhaustividad de las corrientes externas es declarativa (R-6).`,
  );
}

function evaluarCategorias(bloques: readonly BloqueBFD[]): PuntoChecklist {
  const invalidos = bloques.filter(
    (bloque) =>
      !Number.isInteger(bloque.cat_bloque) ||
      bloque.cat_bloque < 1 ||
      bloque.cat_bloque > 6,
  );
  if (invalidos.length === 0) {
    const detalle =
      bloques.length === 0
        ? "No hay bloques capturados; no hay categorías fuera de 1–6."
        : `${cantidad(bloques.length, "bloque", "bloques")} con exactamente una categoría 1–6 (CAP, ALM, PRE, PRO, TRA, EVA).`;
    return punto(PUNTOS[1], "pasa", true, detalle);
  }
  return punto(
    PUNTOS[1],
    "falla",
    true,
    `${cantidad(invalidos.length, "bloque", "bloques")} con categoría fuera de 1–6: ${invalidos
      .map((bloque) => `${bloque.codigo} (${String(bloque.cat_bloque)})`)
      .join(", ")}.`,
  );
}

function evaluarCodigoNombre(bloques: readonly BloqueBFD[]): PuntoChecklist {
  const invalidos: string[] = [];
  const duplicados = new Set<string>();
  const vistos = new Set<string>();
  const avisosI01: string[] = [];

  for (const bloque of bloques) {
    const codigo = typeof bloque.codigo === "string" ? bloque.codigo.trim() : "";
    const prefijoEsperado = PREFIJOS_CATEGORIA[bloque.cat_bloque];
    if (
      !REGEX_CODIGO_BLOQUE_BFD.test(codigo) ||
      (prefijoEsperado !== undefined && codigo.slice(0, 3) !== prefijoEsperado)
    ) {
      invalidos.push(bloque.codigo);
    }
    if (vistos.has(codigo)) duplicados.add(codigo);
    vistos.add(codigo);

    const nombre = textoNoVacio(bloque.nombre_bloque ?? null);
    if (nombre === null) {
      invalidos.push(`${bloque.codigo} (sin nombre)`);
      continue;
    }
    const palabras = contarPalabras(nombre);
    if (palabras < 2 || palabras > 5) {
      avisosI01.push(`${bloque.codigo}: "${nombre}" (${cantidad(palabras, "palabra", "palabras")})`);
    }
  }

  const falla = invalidos.length > 0 || duplicados.size > 0;
  const partes: string[] = [];
  if (falla) {
    if (invalidos.length > 0) {
      partes.push(`códigos/nombres inválidos: ${invalidos.join(", ")}`);
    }
    if (duplicados.size > 0) {
      partes.push(`códigos duplicados: ${Array.from(duplicados).join(", ")}`);
    }
  } else {
    partes.push(
      bloques.length === 0
        ? "No hay bloques capturados; no hay códigos que verificar."
        : `${cantidad(bloques.length, "código único", "códigos únicos")} con prefijo de categoría y nombre presente.`,
    );
  }
  if (avisosI01.length > 0) {
    partes.push(
      `Aviso I-01 (no bloqueante, R-8): ${cantidad(avisosI01.length, "nombre", "nombres")} fuera de 2–5 palabras — ${avisosI01.join("; ")}.`,
    );
  }
  return punto(PUNTOS[2], falla ? "falla" : "pasa", true, `${partes.join(" ")}`.trim());
}

function evaluarEntradasSalidas(
  bloques: readonly BloqueBFD[],
  corrientes: readonly CorrienteBFD[],
): PuntoChecklist {
  const referencias = construirReferencias(bloques);
  const conEntrada = new Set<string>();
  const conSalida = new Set<string>();

  for (const corriente of corrientes) {
    if (!esTipoConocido(corriente.tipo)) continue;
    const origen = resolverBloque(
      referencias,
      corriente.origen_bloque_id,
      corriente.origen_bloque,
    );
    const destino = resolverBloque(
      referencias,
      corriente.destino_bloque_id,
      corriente.destino_bloque,
    );
    // Un self-loop de recirculación no es flujo de entrada ni de salida.
    if (origen !== null && destino !== null && origen.codigo === destino.codigo) {
      continue;
    }
    if (destino !== null) conEntrada.add(destino.codigo);
    if (origen !== null) conSalida.add(origen.codigo);
  }

  const incompletos = bloques.filter(
    (bloque) => !conEntrada.has(bloque.codigo) || !conSalida.has(bloque.codigo),
  );
  if (incompletos.length === 0) {
    return punto(
      PUNTOS[3],
      "pasa",
      true,
      bloques.length === 0
        ? "No hay bloques capturados; no hay bloque sin entrada o sin salida."
        : `${cantidad(bloques.length, "bloque", "bloques")} con al menos una entrada y una salida declaradas (RB-BFP-5); se verifica ≥1 entrada y ≥1 salida por bloque. La exhaustividad de las salidas dibujadas es declarativa (R-6).`,
    );
  }
  return punto(
    PUNTOS[3],
    "falla",
    true,
    `${cantidad(incompletos.length, "bloque", "bloques")} sin flujo de entrada o de salida: ${incompletos
      .map((bloque) => bloque.codigo)
      .join(", ")} (RB-BFP-5). Se verifica ≥1 entrada y ≥1 salida por bloque; que «todas las salidas dibujadas» esté completo es declarativo (R-6).`,
  );
}

function evaluarUnidadPeriodo(proyecto: ProyectoChecklist): PuntoChecklist {
  const anioValido =
    Number.isInteger(proyecto.anio_base) &&
    proyecto.anio_base >= 1900 &&
    proyecto.anio_base <= 2100;
  const periodo = textoNoVacio(proyecto.periodo);
  if (anioValido && periodo !== null) {
    const unidadCaptura = textoNoVacio(proyecto.unidad ?? null) ?? "m3/d";
    return punto(
      PUNTOS[4],
      "pasa",
      true,
      `Año base ${proyecto.anio_base} y período "${periodo}" declarados (unidad de captura: ${unidadCaptura}); el documento se rotula siempre en m³/d (R-1).`,
    );
  }
  const faltantes: string[] = [];
  if (!anioValido) faltantes.push("año base válido (1900–2100)");
  if (periodo === null) faltantes.push("período de operación no vacío");
  return punto(PUNTOS[4], "falla", true, `Falta: ${faltantes.join("; ")}.`);
}

function evaluarCierrePorBloque(verificacion: VerificacionBFD): PuntoChecklist {
  const incumplidos = verificacion.bloques.filter(
    (bloque) => bloque.estado === "incumplido",
  );
  const ok = verificacion.bloques.filter((bloque) => bloque.estado === "ok");
  const justificados = verificacion.bloques.filter(
    (bloque) => bloque.estado === "justificado",
  );

  if (incumplidos.length === 0) {
    const detalle =
      verificacion.bloques.length === 0
        ? "No hay bloques capturados; no hay balances que incumplir."
        : `${cantidad(ok.length, "bloque cierra", "bloques cierran")} con Δ=0${justificados.length > 0 ? ` y ${cantidad(justificados.length, "bloque justificado", "bloques justificados")} con justificacion_balance` : ""}; ningún bloque incumplido (RB-BFP-6).`;
    return punto(PUNTOS[5], "pasa", true, detalle);
  }
  return punto(
    PUNTOS[5],
    "falla",
    true,
    `${cantidad(incumplidos.length, "bloque", "bloques")} con balance incumplido (|Δ%| ≥ 5 % o sin justificación): ${incumplidos
      .map((bloque) => `${bloque.codigo} (Δ ${bloque.delta_m3d} m³/d, ${bloque.delta_pct} %)`)
      .join(", ")} (RB-BFP-6).`,
  );
}

function evaluarPerdidasConsumos(
  corrientes: readonly CorrienteBFD[],
): PuntoChecklist {
  const perdidas = corrientes.filter((corriente) => corriente.tipo === "perdida_evap");
  const retiros = corrientes.filter((corriente) => corriente.tipo === "retiro_lodos");
  const producto = corrientes.filter(
    (corriente) =>
      corriente.tipo === "salida_sistema" &&
      REGEX_PRODUCTO_INCORPORADO_BFD.test(corriente.destino_texto ?? ""),
  );
  const detalle =
    `Declaración manual (R-6): ${cantidad(perdidas.length, "salida atmosférica", "salidas atmosféricas")} ` +
    `(${formatearCaudal(sumarCaudales(perdidas))} m³/d de evaporación/arrastre/venteos), ` +
    `${cantidad(retiros.length, "retiro de lodos", "retiros de lodos")} (${formatearCaudal(sumarCaudales(retiros))} m³/d) y ` +
    `${cantidad(producto.length, "salida de agua en producto", "salidas de agua en producto")} (${formatearCaudal(sumarCaudales(producto))} m³/d). ` +
    "Confirma que evaporación/arrastre, agua incorporada al producto y lodos están declaradas como salidas. La declaración del usuario solo habilita la exportación: el punto permanece manual (R-6).";
  return punto(PUNTOS[6], "manual", false, detalle);
}

function evaluarTrazabilidad(corrientes: readonly CorrienteBFD[]): PuntoChecklist {
  const medidos = corrientes.filter((corriente) => !esEstimado(corriente));
  const estimados = corrientes.filter((corriente) => esEstimado(corriente));
  const medidosSinFuente = medidos.filter(
    (corriente) => textoNoVacio(corriente.fuente_dato) === null,
  );
  const estimadosSinMetodo = estimados.filter(
    (corriente) => textoNoVacio(corriente.metodo_estimacion) === null,
  );

  if (medidosSinFuente.length === 0 && estimadosSinMetodo.length === 0) {
    return punto(
      PUNTOS[7],
      "pasa",
      true,
      corrientes.length === 0
        ? "No hay corrientes capturadas; no hay caudales que rastrear."
        : `${cantidad(medidos.length, "caudal medido", "caudales medidos")} con fuente_dato y ${cantidad(estimados.length, "caudal estimado", "caudales estimados")} con metodo_estimacion declarado (R-5).`,
    );
  }
  const faltantes: string[] = [];
  if (medidosSinFuente.length > 0) {
    faltantes.push(
      `${cantidad(medidosSinFuente.length, "caudal medido", "caudales medidos")} sin fuente_dato (${medidosSinFuente.map((corriente) => `id ${corriente.id ?? "?"}`).join(", ")})`,
    );
  }
  if (estimadosSinMetodo.length > 0) {
    faltantes.push(
      `${cantidad(estimadosSinMetodo.length, "caudal estimado", "caudales estimados")} sin metodo_estimacion (${estimadosSinMetodo.map((corriente) => `id ${corriente.id ?? "?"}`).join(", ")})`,
    );
  }
  return punto(PUNTOS[7], "falla", true, `Falta trazabilidad (R-5): ${faltantes.join("; ")}.`);
}

function evaluarCorrespondenciaDocumental(proyecto: ProyectoChecklist): PuntoChecklist {
  const anio = Number.isInteger(proyecto.anio_base) ? proyecto.anio_base : "sin año base";
  return punto(
    PUNTOS[8],
    "manual",
    false,
    `Cotejo manual (R-6): verifica que los códigos y caudales coincidan con el inventario de infraestructura y con el balance hídrico del año base ${String(anio)}. No hay integración automática con IIH/BHE en v1.0. La declaración del usuario solo habilita la exportación: el punto permanece manual (R-6).`,
  );
}

function evaluarControlDocumental(proyecto: ProyectoChecklist): PuntoChecklist {
  const versionValida =
    Number.isInteger(proyecto.version) && proyecto.version >= 1;
  const responsable = textoNoVacio(proyecto.responsable);
  if (versionValida && responsable !== null) {
    return punto(
      PUNTOS[9],
      "pasa",
      true,
      `Se comprueban versión v${proyecto.version} y responsable declarado; la fecha de emisión y los formatos PDF/editable se materializan al exportar (no se afirma que ya existan) (A-10 / RB-BFP-13).`,
    );
  }
  const faltantes: string[] = [];
  if (!versionValida) faltantes.push("versión válida (≥ 1)");
  if (responsable === null) faltantes.push("responsable no vacío (R-4)");
  return punto(
    PUNTOS[9],
    "falla",
    true,
    `Falta control documental: ${faltantes.join("; ")}. La fecha de emisión y los formatos PDF/editable se materializan al exportar (no se afirma que ya existan) (A-10 / RB-BFP-13).`,
  );
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

/**
 * Evalúa los 10 puntos oficiales del Instructivo §8.1 sobre un BFD.
 * No lanza excepciones: cualquier dato ausente se refleja en `falla` o en el
 * `detalle`, nunca en un error.
 */
export function evaluarChecklist(
  proyecto: ProyectoChecklist,
  bloques: readonly BloqueBFD[],
  corrientes: readonly CorrienteBFD[],
  verificacion: VerificacionBFD,
): PuntoChecklist[] {
  return [
    evaluarFrontera(proyecto, corrientes),
    evaluarCategorias(bloques),
    evaluarCodigoNombre(bloques),
    evaluarEntradasSalidas(bloques, corrientes),
    evaluarUnidadPeriodo(proyecto),
    evaluarCierrePorBloque(verificacion),
    evaluarPerdidasConsumos(corrientes),
    evaluarTrazabilidad(corrientes),
    evaluarCorrespondenciaDocumental(proyecto),
    evaluarControlDocumental(proyecto),
  ];
}

/**
 * Motivos concretos por los que el BFD no es exportable (ADR-010 §C2).
 *
 * Códigos del contrato: `sin_responsable`, `balance_incumplido`,
 * `hallazgos_error`, `sin_datos`, `checklist_falla`. El candado RB-BFP-15 del
 * API exige `motivos_no_exportable` vacío: una falla automática del checklist
 * (p. ej. frontera sin declarar) bloquea la exportación aunque el grafo sea
 * válido. Las declaraciones de los puntos manuales (7 y 9) son responsabilidad
 * de la UI (R-6), que las exige antes de habilitar la exportación.
 */
export function motivosNoExportable(
  proyecto: ProyectoChecklist,
  verificacion: VerificacionBFD,
  checklist: readonly PuntoChecklist[],
): MotivoNoExportable[] {
  const motivos: MotivoNoExportable[] = [];

  if (textoNoVacio(proyecto.responsable) === null) {
    motivos.push({
      codigo: "sin_responsable",
      mensaje: "Falta el responsable del BFD (R-4).",
    });
  }

  if (verificacion.grafo.nodos.length === 0) {
    motivos.push({
      codigo: "sin_datos",
      mensaje: "El BFD no tiene bloques capturados: no hay datos que exportar.",
    });
  }

  const incumplidos = verificacion.bloques.filter(
    (bloque) => bloque.estado === "incumplido",
  );
  if (incumplidos.length > 0) {
    motivos.push({
      codigo: "balance_incumplido",
      mensaje: `Hay ${cantidad(incumplidos.length, "bloque", "bloques")} con balance incumplido (${incumplidos
        .map((bloque) => bloque.codigo)
        .join(", ")}); corrige la diferencia o justifícala (RB-BFP-6).`,
    });
  }

  if (verificacion.hallazgos.length > 0) {
    const codigos = Array.from(
      new Set(verificacion.hallazgos.map((hallazgo) => hallazgo.codigo)),
    ).join(", ");
    motivos.push({
      codigo: "hallazgos_error",
      mensaje: `La verificación tiene ${cantidad(verificacion.hallazgos.length, "hallazgo", "hallazgos")} de severidad error (${codigos}).`,
    });
  }

  const fallas = checklist.filter((puntoChecklist) => puntoChecklist.estado === "falla");
  if (fallas.length > 0) {
    motivos.push({
      codigo: "checklist_falla",
      mensaje: `El checklist tiene ${cantidad(fallas.length, "punto", "puntos")} en falla: ${fallas
        .map((puntoChecklist) => puntoChecklist.numero)
        .join(", ")}. Corrígelos antes de exportar.`,
    });
  }

  return motivos;
}
