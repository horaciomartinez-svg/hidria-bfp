import type { UnidadCaudal } from './bfpUnits'
import type { ParametrosDiseno } from './bfpLayout'

/** Contrato vinculante: docs/00/API-P2.md (extiende API-P1/API-P0). */

export interface Proyecto {
  id: number
  empresa: string
  planta: string | null
  descripcion_proceso: string
  anio_base: number
  periodo: string
  /** Unidad de captura (R-1); el documento/BD siempre se rotula en m³/d. */
  unidad: UnidadCaudal
  frontera_sistema: string | null
  responsable: string | null
  version: number
  created_at: string
  updated_at: string
}

export interface ProyectoInput {
  empresa: string
  planta?: string | null
  descripcion_proceso?: string
  anio_base: number
  periodo: string
  unidad?: UnidadCaudal
  frontera_sistema?: string | null
  responsable?: string | null
}

export interface Bloque {
  id: number
  proyecto_id: number
  codigo: string
  cat_bloque: number
  nombre_bloque: string
  descripcion_bloque: string | null
  estado_fisico: string | null
  justificacion_balance: string | null
}

export interface BloqueInput {
  codigo?: string
  cat_bloque: number
  nombre_bloque: string
  descripcion_bloque?: string | null
  estado_fisico?: string | null
  justificacion_balance?: string | null
}

export type TipoCorriente =
  | 'entrada_externa'
  | 'salida_bloque'
  | 'salida_sistema'
  | 'perdida_evap'
  | 'retiro_lodos'
  | 'recirculacion'

export type EstadoFisico = 'S' | 'L' | 'V'

export interface Corriente {
  id: number
  proyecto_id: number
  tipo: TipoCorriente
  origen_bloque_id: number | null
  origen_texto: string | null
  destino_bloque_id: number | null
  destino_texto: string | null
  caudal: number
  unidad: UnidadCaudal
  /** Normalizado por el Worker (DA-BFP-6). */
  caudal_m3d: number
  es_estimado: boolean | number
  metodo_estimacion: string | null
  fuente_dato: string | null
  estado_fisico: string | null
}

export interface CorrienteInput {
  tipo: TipoCorriente
  origen_bloque_id: number | null
  origen_texto?: string | null
  destino_bloque_id: number | null
  destino_texto?: string | null
  caudal: number
  unidad: UnidadCaudal
  es_estimado: boolean
  metodo_estimacion?: string | null
  fuente_dato?: string | null
  estado_fisico?: EstadoFisico | null
}

export interface Advertencia {
  codigo: string
  mensaje: string
}

export interface Hallazgo extends Advertencia {
  severidad: string
  bloque?: string | null
  corriente_id?: number | null
}

export interface BalanceBloque {
  codigo: string
  cat_bloque: number
  entradas_m3d: number
  salidas_m3d: number
  delta_m3d: number
  delta_pct: number
  estado: 'ok' | 'justificado' | 'incumplido'
  justificacion_balance: string | null
}

export interface BalanceGlobal {
  entradas_m3d: number
  salidas_m3d: number
  delta_m3d: number
  delta_pct: number
  cierra: boolean
}

export interface NodoGrafo {
  codigo: string
  cat_bloque: number
  columna: number
  orden: number
}

export interface ColumnaGrafo {
  categoria: number
  nombre: string
  bloques: string[]
}

export type EstadoChecklist = 'pasa' | 'falla' | 'manual' | 'no_aplica'

/** Punto del checklist §8.1 del Instructivo (API-P3 §1). */
export interface PuntoChecklist {
  numero: number
  clave: string
  punto: string
  criterio: string
  estado: EstadoChecklist
  automatico: boolean
  detalle: string
}

export interface ResumenChecklist {
  pasa: number
  falla: number
  manual: number
  no_aplica: number
}

export interface MotivoNoExportable {
  codigo: string
  mensaje: string
}

export interface Verificacion {
  valido: boolean
  exportable: boolean
  grafo: {
    columnas: ColumnaGrafo[]
    nodos: NodoGrafo[]
  }
  bloques: BalanceBloque[]
  balance_global: BalanceGlobal
  hallazgos: Hallazgo[]
  advertencias: Advertencia[]
  /** P3 (API-P3 §1): presente cuando la API extendida está desplegada. */
  checklist?: PuntoChecklist[]
  resumen_checklist?: ResumenChecklist
  motivos_no_exportable?: MotivoNoExportable[]
}

/** Resultado de escritura con advertencias no bloqueantes. */
export interface ResultadoConAdvertencias<T> {
  dato: T
  advertencias: Advertencia[]
}

export interface ProyectoCompleto {
  proyecto: Proyecto
  bloques: Bloque[]
  corrientes: Corriente[]
}

export class ApiError extends Error {
  readonly status: number
  readonly codigo: string | null

  constructor(mensaje: string, status: number, codigo: string | null = null) {
    super(mensaje)
    this.name = 'ApiError'
    this.status = status
    this.codigo = codigo
  }
}

export function esAborto(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  )
}

export function mensajeDeError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  return 'Ocurrió un error inesperado.'
}

const BASE_API = '/api'

interface CuerpoError {
  error?: unknown
  mensaje?: unknown
}

async function peticion<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const tieneCuerpo = init.body !== undefined
  const cabeceras = new Headers({ Accept: 'application/json' })
  if (tieneCuerpo) cabeceras.set('Content-Type', 'application/json')
  new Headers(init.headers).forEach((valor, clave) => cabeceras.set(clave, valor))

  let respuesta: Response
  try {
    respuesta = await fetch(`${BASE_API}${ruta}`, { ...init, headers: cabeceras })
  } catch (error) {
    if (esAborto(error)) throw error
    throw new ApiError(
      'No se pudo conectar con la API. ¿Está corriendo `npm run dev:cf`?',
      0,
      'sin_conexion',
    )
  }

  const texto = await respuesta.text()
  let datos: unknown = null
  if (texto.trim()) {
    try {
      datos = JSON.parse(texto)
    } catch {
      datos = null
    }
  }

  if (!respuesta.ok) {
    const cuerpo = (typeof datos === 'object' && datos !== null ? datos : {}) as CuerpoError
    const codigo = typeof cuerpo.error === 'string' ? cuerpo.error : null
    let mensaje = typeof cuerpo.mensaje === 'string' ? cuerpo.mensaje.trim() : ''
    if (!mensaje) {
      if (respuesta.status === 401) {
        mensaje =
          'La API exige el token BFP_API_TOKEN; revisa la configuración del despliegue.'
      } else if (respuesta.status === 404) {
        mensaje = 'No se encontró el recurso solicitado.'
      } else {
        mensaje = `La API respondió ${respuesta.status} ${respuesta.statusText}`.trim()
      }
    }
    throw new ApiError(mensaje, respuesta.status, codigo)
  }

  return datos as T
}

export async function listarProyectos(): Promise<Proyecto[]> {
  const datos = await peticion<{ proyectos: Proyecto[] }>('/proyectos')
  return datos.proyectos
}

export async function obtenerProyecto(id: number): Promise<ProyectoCompleto> {
  return peticion<ProyectoCompleto>(`/proyectos/${id}`)
}

export async function crearProyecto(input: ProyectoInput): Promise<Proyecto> {
  const datos = await peticion<{ proyecto: Proyecto }>('/proyectos', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  return datos.proyecto
}

export async function actualizarProyecto(
  id: number,
  input: ProyectoInput,
): Promise<Proyecto> {
  const datos = await peticion<{ proyecto: Proyecto }>(`/proyectos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
  return datos.proyecto
}

export async function eliminarProyecto(id: number): Promise<void> {
  await peticion<{ ok: boolean }>(`/proyectos/${id}`, { method: 'DELETE' })
}

export async function listarBloques(proyectoId: number): Promise<Bloque[]> {
  const datos = await peticion<{ bloques: Bloque[] }>(
    `/proyectos/${proyectoId}/bloques`,
  )
  return datos.bloques
}

export async function crearBloque(
  proyectoId: number,
  input: BloqueInput,
): Promise<ResultadoConAdvertencias<Bloque>> {
  const datos = await peticion<{ bloque: Bloque; advertencias?: Advertencia[] }>(
    `/proyectos/${proyectoId}/bloques`,
    { method: 'POST', body: JSON.stringify(input) },
  )
  return { dato: datos.bloque, advertencias: datos.advertencias ?? [] }
}

export async function actualizarBloque(
  proyectoId: number,
  codigo: string,
  input: BloqueInput,
): Promise<ResultadoConAdvertencias<Bloque>> {
  const datos = await peticion<{ bloque: Bloque; advertencias?: Advertencia[] }>(
    `/proyectos/${proyectoId}/bloques/${encodeURIComponent(codigo)}`,
    { method: 'PUT', body: JSON.stringify({ ...input, codigo }) },
  )
  return { dato: datos.bloque, advertencias: datos.advertencias ?? [] }
}

export async function eliminarBloque(
  proyectoId: number,
  codigo: string,
): Promise<{ eliminado: string; corrientesEliminadas: number }> {
  const datos = await peticion<{
    ok: boolean
    eliminado: string
    corrientes_eliminadas?: number
  }>(`/proyectos/${proyectoId}/bloques/${encodeURIComponent(codigo)}`, {
    method: 'DELETE',
  })
  return {
    eliminado: datos.eliminado,
    corrientesEliminadas: datos.corrientes_eliminadas ?? 0,
  }
}

export async function listarCorrientes(proyectoId: number): Promise<Corriente[]> {
  const datos = await peticion<{ corrientes: Corriente[] }>(
    `/proyectos/${proyectoId}/corrientes`,
  )
  return datos.corrientes
}

export async function crearCorriente(
  proyectoId: number,
  input: CorrienteInput,
): Promise<ResultadoConAdvertencias<Corriente>> {
  const datos = await peticion<{ corriente: Corriente; advertencias?: Advertencia[] }>(
    `/proyectos/${proyectoId}/corrientes`,
    { method: 'POST', body: JSON.stringify(input) },
  )
  return { dato: datos.corriente, advertencias: datos.advertencias ?? [] }
}

export async function actualizarCorriente(
  proyectoId: number,
  corrienteId: number,
  input: CorrienteInput,
): Promise<ResultadoConAdvertencias<Corriente>> {
  const datos = await peticion<{ corriente: Corriente; advertencias?: Advertencia[] }>(
    `/proyectos/${proyectoId}/corrientes/${corrienteId}`,
    { method: 'PUT', body: JSON.stringify(input) },
  )
  return { dato: datos.corriente, advertencias: datos.advertencias ?? [] }
}

export async function eliminarCorriente(
  proyectoId: number,
  corrienteId: number,
): Promise<void> {
  await peticion<{ ok: boolean }>(
    `/proyectos/${proyectoId}/corrientes/${corrienteId}`,
    { method: 'DELETE' },
  )
}

export async function verificarBFD(proyectoId: number): Promise<Verificacion> {
  return peticion<Verificacion>(`/proyectos/${proyectoId}/verificar`, { method: 'POST' })
}

// ---------------------------------------------------------------------------
// Diseño personalizado (P2 / DA-BFP-10, contrato API-P2 §1)
// ---------------------------------------------------------------------------

export interface DisenoRespuesta {
  diseno: ParametrosDiseno
  /** false si el proyecto aún no tiene diseño guardado (se devuelven defaults). */
  guardado: boolean
}

export interface DisenoGuardadoRespuesta {
  diseno: ParametrosDiseno
  guardado: true
  actualizado_en: string
}

export async function obtenerDiseno(proyectoId: number): Promise<DisenoRespuesta> {
  return peticion<DisenoRespuesta>(`/proyectos/${proyectoId}/diseno`)
}

export async function guardarDiseno(
  proyectoId: number,
  diseno: ParametrosDiseno,
): Promise<DisenoGuardadoRespuesta> {
  return peticion<DisenoGuardadoRespuesta>(`/proyectos/${proyectoId}/diseno`, {
    method: 'PUT',
    body: JSON.stringify(diseno),
  })
}

// ---------------------------------------------------------------------------
// P4: presets de empresa, exportación 1.1 e importación JSON (API-P4 §2–§3)
// ---------------------------------------------------------------------------

export interface DisenoPreset {
  id: number
  nombre: string
  parametros: ParametrosDiseno
  created_at: string
  updated_at: string
}

export async function listarDisenos(): Promise<DisenoPreset[]> {
  const datos = await peticion<{ disenos: DisenoPreset[] }>('/disenos')
  return datos.disenos
}

export async function crearDisenoPreset(
  nombre: string,
  parametros: ParametrosDiseno,
): Promise<DisenoPreset> {
  const datos = await peticion<{ diseno: DisenoPreset }>('/disenos', {
    method: 'POST',
    body: JSON.stringify({ nombre, parametros }),
  })
  return datos.diseno
}

export async function eliminarDisenoPreset(id: number): Promise<void> {
  await peticion<unknown>(`/disenos/${id}`, { method: 'DELETE' })
}

/** Documento JSON exportable 1.1 (`GET /proyectos/:id/exportar`). */
export interface DocumentoExportadoP4 {
  meta: {
    formato: string
    version_formato: string
    generado_en: string
    control_documental: Record<string, unknown>
  }
  proyecto: Proyecto
  diseno: ParametrosDiseno
  bloques: Bloque[]
  corrientes: Corriente[]
  contadores?: { prefijo: string; ultimo_consecutivo: number }[]
  codigos_historicos?: { codigo: string; creado_en: string }[]
  verificacion?: Verificacion
}

export async function exportarProyectoJson(proyectoId: number): Promise<DocumentoExportadoP4> {
  return peticion<DocumentoExportadoP4>(`/proyectos/${proyectoId}/exportar`)
}

export interface ResultadoImportacion {
  proyecto: Proyecto
  bloques: Bloque[]
  corrientes: Corriente[]
  diseno: ParametrosDiseno | null
  contadores?: { prefijo: string; ultimo_consecutivo: number }[]
  codigos_historicos?: { codigo: string; creado_en: string }[]
}

/** Importa un JSON exportado 1.0/1.1; crea siempre un proyecto nuevo (API-P4 §3.2). */
export async function importarProyecto(documento: unknown): Promise<ResultadoImportacion> {
  return peticion<ResultadoImportacion>('/proyectos/importar', {
    method: 'POST',
    body: JSON.stringify(documento),
  })
}
