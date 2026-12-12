import { CATALOGO_UNIDADES, type UnidadCaudal } from './bfpUnits'
import type { EstadoFisico, TipoCorriente } from './api'

export interface CategoriaBloqueInfo {
  valor: number
  prefijo: string
  nombre: string
  descripcion: string
}

/** Seis columnas de categoría del Instructivo (§3.3 / Arquitectura §6.1). */
export const CATEGORIAS_BLOQUE: readonly CategoriaBloqueInfo[] = [
  {
    valor: 1,
    prefijo: 'CAP',
    nombre: 'Captación',
    descripcion: 'Toma de agua de fuentes externas (red, pozo, río…).',
  },
  {
    valor: 2,
    prefijo: 'ALM',
    nombre: 'Almacenamiento',
    descripcion: 'Tanques, cisternas o presas que resguardan el agua.',
  },
  {
    valor: 3,
    prefijo: 'PRE',
    nombre: 'Pretratamiento',
    descripcion: 'Acondicionamiento previo al proceso (filtros, suavizado…).',
  },
  {
    valor: 4,
    prefijo: 'PRO',
    nombre: 'Proceso',
    descripcion: 'Etapas donde el agua cumple la función productiva.',
  },
  {
    valor: 5,
    prefijo: 'TRA',
    nombre: 'Tratamiento',
    descripcion: 'Tratamiento del agua para reúso o descarga.',
  },
  {
    valor: 6,
    prefijo: 'EVA',
    nombre: 'Evacuación',
    descripcion: 'Salida final del sistema (descarga, lodos, evaporación).',
  },
]

export function categoriaPorValor(valor: number): CategoriaBloqueInfo | undefined {
  return CATEGORIAS_BLOQUE.find((categoria) => categoria.valor === valor)
}

export function prefijoCategoria(valor: number): string {
  return categoriaPorValor(valor)?.prefijo ?? '¿?'
}

export function nombreCategoria(valor: number): string {
  return categoriaPorValor(valor)?.nombre ?? `Categoría ${valor}`
}

export interface TipoCorrienteInfo {
  valor: TipoCorriente
  etiqueta: string
  descripcion: string
}

/** Catálogo de tipos de corriente (API-P1 §4.2 / Instructivo §4.1). */
export const TIPOS_CORRIENTE: readonly TipoCorrienteInfo[] = [
  {
    valor: 'entrada_externa',
    etiqueta: 'Entrada externa',
    descripcion: 'Cruza la frontera del sistema; se rotula con su procedencia.',
  },
  {
    valor: 'salida_bloque',
    etiqueta: 'Salida de bloque',
    descripcion: 'Corriente interna entre dos bloques del sistema.',
  },
  {
    valor: 'salida_sistema',
    etiqueta: 'Salida del sistema',
    descripcion: 'Cruza la frontera hacia el exterior (descarga o producto).',
  },
  {
    valor: 'perdida_evap',
    etiqueta: 'Pérdida por evaporación',
    descripcion: 'Salida a la atmósfera: evaporación, arrastre, venteos o vapor.',
  },
  {
    valor: 'retiro_lodos',
    etiqueta: 'Retiro de lodos',
    descripcion: 'Retiro de lodos o residuos hacia su disposición final.',
  },
  {
    valor: 'recirculacion',
    etiqueta: 'Recirculación / reúso',
    descripcion: 'Línea discontinua que regresa agua a un bloque anterior.',
  },
]

export function infoTipoCorriente(tipo: TipoCorriente): TipoCorrienteInfo {
  return (
    TIPOS_CORRIENTE.find((info) => info.valor === tipo) ?? {
      valor: tipo,
      etiqueta: tipo,
      descripcion: '',
    }
  )
}

export interface ReglasCorriente {
  usaOrigenBloque: boolean
  usaDestinoBloque: boolean
  requiereOrigenTexto: boolean
  requiereDestinoTexto: boolean
  /** La corriente sale del sistema (descarga, pérdida o retiro). */
  esSalidaExterna: boolean
}

/** Coherencia origen/destino por tipo (API-P1 §4.3 / R-7). */
export function reglasDeTipo(tipo: TipoCorriente): ReglasCorriente {
  switch (tipo) {
    case 'entrada_externa':
      return {
        usaOrigenBloque: false,
        usaDestinoBloque: true,
        requiereOrigenTexto: true,
        requiereDestinoTexto: false,
        esSalidaExterna: false,
      }
    case 'salida_bloque':
      return {
        usaOrigenBloque: true,
        usaDestinoBloque: true,
        requiereOrigenTexto: false,
        requiereDestinoTexto: false,
        esSalidaExterna: false,
      }
    case 'salida_sistema':
    case 'perdida_evap':
    case 'retiro_lodos':
      return {
        usaOrigenBloque: true,
        usaDestinoBloque: false,
        requiereOrigenTexto: false,
        requiereDestinoTexto: true,
        esSalidaExterna: true,
      }
    case 'recirculacion':
      return {
        usaOrigenBloque: true,
        usaDestinoBloque: true,
        requiereOrigenTexto: false,
        requiereDestinoTexto: false,
        esSalidaExterna: false,
      }
    default:
      return {
        usaOrigenBloque: true,
        usaDestinoBloque: true,
        requiereOrigenTexto: false,
        requiereDestinoTexto: false,
        esSalidaExterna: false,
      }
  }
}

export interface UnidadCapturaInfo {
  valor: UnidadCaudal
  etiqueta: string
  factorM3d: number
  nota: string
}

/** Unidades de captura con etiqueta legible (R-1: el BFD se rotula en m³/d). */
export const UNIDADES_CAPTURA: readonly UnidadCapturaInfo[] = CATALOGO_UNIDADES.map(
  (unidad) => ({
    valor: unidad.id,
    etiqueta:
      unidad.id === 'gpm' ? 'gpm (galón EE. UU.)' : unidad.etiqueta,
    factorM3d: unidad.factorM3d,
    nota: unidad.nota,
  }),
)

export function etiquetaUnidad(unidad: string): string {
  return UNIDADES_CAPTURA.find((info) => info.valor === unidad)?.etiqueta ?? unidad
}

export interface EstadoFisicoInfo {
  valor: '' | EstadoFisico
  etiqueta: string
}

export const ESTADOS_FISICOS: readonly EstadoFisicoInfo[] = [
  { valor: '', etiqueta: 'Sin especificar' },
  { valor: 'S', etiqueta: 'S — Sólido' },
  { valor: 'L', etiqueta: 'L — Líquido' },
  { valor: 'V', etiqueta: 'V — Vapor' },
]

export function etiquetaEstadoFisico(valor: string | null): string {
  if (!valor) return '—'
  return ESTADOS_FISICOS.find((estado) => estado.valor === valor)?.etiqueta ?? valor
}

/** Colores de insignia por categoría (solo UI; el color del BFD se define en P2). */
export const CLASE_BADGE_CATEGORIA: Record<number, string> = {
  1: 'border-brand-blue/30 bg-brand-blue/10 text-brand-blue',
  2: 'border-brand-turquoise/40 bg-brand-turquoise/10 text-cyan-800',
  3: 'border-brand-emerald/30 bg-brand-emerald/10 text-emerald-800',
  4: 'border-brand-charcoal/20 bg-brand-charcoal/5 text-brand-charcoal',
  5: 'border-amber-300 bg-amber-50 text-amber-800',
  6: 'border-rose-200 bg-rose-50 text-rose-700',
}

export const CLASE_BADGE_TIPO: Record<TipoCorriente, string> = {
  entrada_externa: 'border-brand-blue/30 bg-brand-blue/10 text-brand-blue',
  salida_bloque: 'border-slate-300 bg-slate-100 text-slate-700',
  salida_sistema: 'border-rose-200 bg-rose-50 text-rose-700',
  perdida_evap: 'border-sky-200 bg-sky-50 text-sky-700',
  retiro_lodos: 'border-amber-200 bg-amber-50 text-amber-800',
  recirculacion: 'border-violet-200 bg-violet-50 text-violet-700',
}
