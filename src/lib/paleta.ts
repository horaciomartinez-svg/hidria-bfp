/**
 * Paleta definitiva P4 (ADR-011 D2). Módulo puro y único origen de los colores
 * de marca, institucionales y de categoría del BFD.
 *
 * Contraste (WCAG 2.1): texto negro sobre cada `fill` ≥ 4.5:1; blanco sobre la
 * banda institucional ≥ 4.5:1 (verificado por test unitario P4).
 */

export interface PaletaCategoria {
  readonly fill: string
  readonly stroke: string
}

export const MARCA = Object.freeze({
  azulOceano: '#0E4E8A',
  turquesaAgua: '#23B5D3',
  esmeralda: '#1FA97A',
  antracita: '#2E3A46',
})

export const INSTITUCIONAL = Object.freeze({
  vino: '#611232',
  fondo: '#F7F4F5',
})

/** Colores institucionales sugeridos en Personalizar (RB-BFP-18 sigue neutro). */
export const ACENTOS_INSTITUCIONALES = Object.freeze([
  { nombre: 'Vino institucional', color_linea: '#611232', color_fuente: '#611232' },
  { nombre: 'Azul océano', color_linea: '#0E4E8A', color_fuente: '#2E3A46' },
  { nombre: 'Antracita', color_linea: '#2E3A46', color_fuente: '#2E3A46' },
])

export const PALETA_CATEGORIA: Readonly<Record<number, PaletaCategoria>> =
  Object.freeze({
    1: { fill: '#F6EAF0', stroke: '#611232' },
    2: { fill: '#E8F2FA', stroke: '#0E4E8A' },
    3: { fill: '#E6F6FA', stroke: '#0F6E7E' },
    4: { fill: '#EAF8F1', stroke: '#157A58' },
    5: { fill: '#FFF4E5', stroke: '#8A5300' },
    6: { fill: '#EEF1F4', stroke: '#2E3A46' },
  })

export const COLOR_BANDA_COLUMNA = INSTITUCIONAL.vino

/** Ratio de contraste WCAG entre dos colores `#rrggbb`. */
export function ratioContraste(colorA: string, colorB: string): number {
  const luminancia = (hex: string): number => {
    const valor = hex.replace('#', '')
    const canales = [0, 2, 4].map((inicio) => parseInt(valor.slice(inicio, inicio + 2), 16) / 255)
    const lineal = canales.map((canal) =>
      canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4,
    )
    return 0.2126 * (lineal[0] ?? 0) + 0.7152 * (lineal[1] ?? 0) + 0.0722 * (lineal[2] ?? 0)
  }
  const a = luminancia(colorA)
  const b = luminancia(colorB)
  const claro = Math.max(a, b)
  const oscuro = Math.min(a, b)
  return (claro + 0.05) / (oscuro + 0.05)
}
