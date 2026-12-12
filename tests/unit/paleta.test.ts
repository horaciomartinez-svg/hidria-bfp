/**
 * Pruebas unitarias — Paleta final P4 (ADR-011 D2, API-P4 §5)
 * =============================================================================
 * La paleta es fija (RB-BFP-17), se comparte con el layout y la personalización,
 * y el contraste de texto debe cumplir WCAG 2.1 AA (≥ 4.5:1).
 */

import { describe, expect, it } from 'vitest';

import {
  ACENTOS_INSTITUCIONALES,
  COLOR_BANDA_COLUMNA,
  INSTITUCIONAL,
  MARCA,
  PALETA_CATEGORIA,
  ratioContraste,
  type PaletaCategoria,
} from '../../src/lib/paleta';
import {
  COLOR_BANDA_COLUMNA as BANDA_DESDE_LAYOUT,
  PALETA_CATEGORIA as PALETA_DESDE_LAYOUT,
} from '../../src/lib/bfpLayout';

const PALETA_OFICIAL: Record<number, PaletaCategoria> = {
  1: { fill: '#F6EAF0', stroke: '#611232' }, // Captación (vino institucional)
  2: { fill: '#E8F2FA', stroke: '#0E4E8A' }, // Almacenamiento (azul océano)
  3: { fill: '#E6F6FA', stroke: '#0F6E7E' }, // Pretratamiento (petróleo)
  4: { fill: '#EAF8F1', stroke: '#157A58' }, // Proceso (esmeralda)
  5: { fill: '#FFF4E5', stroke: '#8A5300' }, // Tratamiento (ámbar)
  6: { fill: '#EEF1F4', stroke: '#2E3A46' }, // Evacuación (antracita)
};

const HEX = /^#[0-9A-Fa-f]{6}$/;

describe('paleta P4 · valores institucionales y de marca', () => {
  it('la marca SnapFlowH2O conserva los cuatro colores DA-BFP-9', () => {
    expect(MARCA).toEqual({
      azulOceano: '#0E4E8A',
      turquesaAgua: '#23B5D3',
      esmeralda: '#1FA97A',
      antracita: '#2E3A46',
    });
    for (const color of Object.values(MARCA)) expect(color).toMatch(HEX);
  });

  it('el acento institucional SRHDS es el vino #611232 y la banda usa ese color', () => {
    expect(INSTITUCIONAL.vino).toBe('#611232');
    expect(INSTITUCIONAL.fondo).toBe('#F7F4F5');
    expect(COLOR_BANDA_COLUMNA).toBe('#611232');
    expect(ACENTOS_INSTITUCIONALES.length).toBeGreaterThan(0);
    expect(ACENTOS_INSTITUCIONALES.some((acento) => acento.color_linea === '#611232')).toBe(true);
    for (const acento of ACENTOS_INSTITUCIONALES) {
      expect(acento.nombre.trim().length).toBeGreaterThan(0);
      expect(acento.color_linea).toMatch(HEX);
      expect(acento.color_fuente).toMatch(HEX);
    }
  });
});

describe('paleta P4 · categorías definitivas (RB-BFP-17)', () => {
  it('define exactamente las 6 categorías con relleno y borde oficiales', () => {
    expect(Object.keys(PALETA_CATEGORIA).map(Number).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(PALETA_CATEGORIA).toEqual(PALETA_OFICIAL);
  });

  it('bfpLayout usa y re-exporta la misma paleta (sin copias divergentes)', () => {
    expect(PALETA_DESDE_LAYOUT).toEqual(PALETA_OFICIAL);
    expect(BANDA_DESDE_LAYOUT).toBe(COLOR_BANDA_COLUMNA);
  });
});

describe('paleta P4 · contraste WCAG 2.1 AA (≥ 4.5:1)', () => {
  it('el texto negro sobre el relleno de cada categoría cumple ≥ 4.5', () => {
    for (const [categoria, paleta] of Object.entries(PALETA_OFICIAL)) {
      const ratio = ratioContraste('#000000', paleta.fill);
      expect(ratio, `categoría ${categoria}: negro sobre ${paleta.fill}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('el blanco sobre la banda institucional cumple ≥ 4.5', () => {
    const ratio = ratioContraste('#FFFFFF', COLOR_BANDA_COLUMNA);
    expect(ratio, 'blanco sobre la banda #611232').toBeGreaterThanOrEqual(4.5);
  });

  it('el blanco sobre el borde/acento de cada categoría también es legible', () => {
    for (const [categoria, paleta] of Object.entries(PALETA_OFICIAL)) {
      const ratio = ratioContraste('#FFFFFF', paleta.stroke);
      expect(ratio, `categoría ${categoria}: blanco sobre ${paleta.stroke}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('ratioContraste sigue la fórmula WCAG (casos de referencia)', () => {
    expect(ratioContraste('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(ratioContraste('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(ratioContraste('#0E4E8A', '#0E4E8A')).toBeCloseTo(1, 5);
    // Simetría: el orden de los colores no altera el ratio.
    expect(ratioContraste('#000000', '#F6EAF0')).toBeCloseTo(
      ratioContraste('#F6EAF0', '#000000'),
      10,
    );
  });

  it('el fondo institucional no se usa como texto sobre blanco (no aplica a párrafos)', () => {
    // Guarda de regresión: si alguien cambia el vino por un tono claro, el
    // contraste con blanco caería por debajo de 4.5 y fallaría la banda.
    expect(ratioContraste('#FFFFFF', INSTITUCIONAL.fondo)).toBeLessThan(4.5);
  });
});
