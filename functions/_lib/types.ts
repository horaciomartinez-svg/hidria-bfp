/**
 * Tipos mínimos de Pages Functions + D1 para SnapFlowH2O.
 *
 * Se declaran localmente (en vez de depender de `@cloudflare/workers-types`)
 * para que las Functions se puedan tipar y verificar sin añadir dependencias
 * al `package.json` del frontend. El binding D1 se llama `DB`.
 */

export interface D1Meta {
  readonly duration?: number;
  readonly changes?: number;
  readonly last_row_id?: number;
  readonly rows_read?: number;
  readonly rows_written?: number;
}

export interface D1Result<T = unknown> {
  readonly success: boolean;
  readonly results?: T[];
  readonly meta?: D1Meta;
  readonly error?: string;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run<T = unknown>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<{ count: number; duration: number }>;
}

/** Variables de entorno disponibles en las Pages Functions. */
export interface Env {
  /** Binding D1 declarado en `wrangler.toml` (binding = "DB"). */
  DB: D1Database;
  /**
   * Token opcional de seguridad ligera (DA-BFP-3b). Si existe y no está vacío,
   * todas las rutas `/api/*` exigen `Authorization: Bearer <token>`.
   * Nunca se versiona: se define por entorno del despliegue o `.dev.vars`.
   */
  BFP_API_TOKEN?: string;
}

/** Contexto simplificado que entrega Pages Functions a cada handler. */
export interface ApiContext<E extends Env = Env> {
  readonly request: Request;
  readonly env: E;
  readonly params: Record<string, string | string[]>;
  readonly data: Record<string, unknown>;
  next(input?: Request | string, init?: RequestInit): Promise<Response>;
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

/** Firma de un handler de Pages Functions (usada por `onRequest`). */
export type ApiHandler<E extends Env = Env> = (
  context: ApiContext<E>,
) => Response | Promise<Response>;

// ---------------------------------------------------------------------------
// Filas de D1 (columnas exactas de docs/00/Arquitectura_BFP_OHI.md §4.2)
// ---------------------------------------------------------------------------

export interface ProyectoRow {
  readonly id: number;
  readonly empresa: string;
  readonly planta: string | null;
  readonly descripcion_proceso: string;
  readonly anio_base: number;
  readonly periodo: string;
  readonly unidad: string;
  readonly frontera_sistema: string | null;
  readonly responsable: string | null;
  readonly version: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface BloqueRow {
  readonly id: number;
  readonly proyecto_id: number;
  readonly codigo: string;
  readonly cat_bloque: number;
  readonly nombre_bloque: string;
  readonly descripcion_bloque: string | null;
  readonly estado_fisico: string | null;
  readonly justificacion_balance: string | null;
}

export interface CorrienteRow {
  readonly id: number;
  readonly proyecto_id: number;
  readonly tipo: string;
  readonly origen_bloque_id: number | null;
  readonly origen_texto: string | null;
  readonly destino_bloque_id: number | null;
  readonly destino_texto: string | null;
  readonly caudal: number;
  readonly unidad: string;
  readonly caudal_m3d: number;
  readonly es_estimado: number;
  readonly metodo_estimacion: string | null;
  /** R-5 (P1): fuente del dato medido (medidor, recibo, bitácora). */
  readonly fuente_dato: string | null;
  readonly estado_fisico: string | null;
}

/** `Corriente` tal como se devuelve por la API (`es_estimado` booleano). */
export interface Corriente extends Omit<CorrienteRow, "es_estimado"> {
  readonly es_estimado: boolean;
}

// ---------------------------------------------------------------------------
// Diseño personalizado (P2 · migración 0003, ADR-009 L3 / API-P2 §1)
// ---------------------------------------------------------------------------

/** Estilo del cuadro de bloque personalizable. */
export type EstiloCuadro = "recto" | "redondeado" | "sombra";

/** Fuentes ofrecidas por la pantalla de personalización. */
export type FuenteDiseno =
  | "Arial"
  | "Helvetica"
  | "Calibri"
  | "Times New Roman"
  | "Georgia"
  | "Liberation Sans";

/**
 * Parámetros de presentación personalizables del BFD (DA-BFP-10).
 * La paleta por categoría NO es personalizable (RB-BFP-17).
 */
export interface ParametrosDiseno {
  readonly color_linea: string;
  readonly estilo_cuadro: EstiloCuadro;
  readonly fuente: FuenteDiseno;
  readonly color_fuente: string;
  /** v1.0: solo "auto" (RB-BFP-19 / DA-BFP-11). */
  readonly tamano_texto: "auto";
}

/** Fila de `bfp_disenos` (0004): preset si `proyecto_id` es NULL. */
export interface DisenoRow {
  readonly id: number;
  /** NULL = preset reutilizable por empresa; no NULL = diseño del proyecto. */
  readonly proyecto_id: number | null;
  readonly nombre: string;
  readonly parametros: string;
  readonly created_at: string;
  readonly updated_at: string;
}

/** Preset reutilizable: fila de `bfp_disenos` con `proyecto_id` NULL. */
export type PresetRow = DisenoRow;

/** Fila de `bfp_contadores_codigo` (migración 0002). */
export interface ContadorRow {
  readonly prefijo: string;
  readonly ultimo_consecutivo: number;
}

/** Fila de `bfp_codigos_historicos` (migración 0002). */
export interface CodigoHistoricoRow {
  readonly codigo: string;
  readonly creado_en: string;
}
