/**
 * Pruebas unitarias — bfpUnits (catálogo de unidades y normalización a m³/d)
 * =============================================================================
 * Contrato: docs/00/API-P1.md §4.2 (caudal y unidad) y DA-BFP-6 / RB-BFP-4:
 *   m3/d = caudal × factor (1 / 86.4 / 24 / 5.45099296896), redondeo a 6
 *   decimales; 1 L/s = 86.4 m³/d exacto.
 * ADR: docs/00/ADR/ADR-005-estrategia-pruebas-p0.md §P1.
 */

import { describe, expect, it } from 'vitest';

import {
  CATALOGO_UNIDADES,
  DECIMALES_CAUDAL_M3D,
  FACTORES_A_M3D,
  UNIDAD_CANONICA,
  UNIDADES_CAUDAL,
  caudalAM3d,
  convertirAM3d,
  esCaudalValido,
  esUnidadCaudalValida,
  esUnidadValida,
  normalizarCaudal,
  normalizarUnidad,
  redondear6,
} from '../../src/lib/bfpUnits';

describe('bfpUnits · catálogo de unidades (DA-BFP-6 / RB-BFP-4)', () => {
  it('la unidad canónica es m3/d y el redondeo contractual es de 6 decimales', () => {
    expect(UNIDAD_CANONICA).toBe('m3/d');
    expect(DECIMALES_CAUDAL_M3D).toBe(6);
  });

  it('expone las cuatro unidades del contrato en orden, con m3/d primero', () => {
    expect(UNIDADES_CAUDAL).toEqual(['m3/d', 'l/s', 'm3/h', 'gpm']);
    expect(CATALOGO_UNIDADES).toHaveLength(4);
    expect(CATALOGO_UNIDADES[0].id).toBe('m3/d');
    expect(CATALOGO_UNIDADES.map((unidad) => unidad.id)).toEqual([...UNIDADES_CAUDAL]);
  });

  it('publica los factores exactos del contrato', () => {
    expect(FACTORES_A_M3D['m3/d']).toBe(1);
    expect(FACTORES_A_M3D['l/s']).toBe(86.4);
    expect(FACTORES_A_M3D['m3/h']).toBe(24);
    expect(FACTORES_A_M3D.gpm).toBe(5.45099296896);
  });
});

describe('bfpUnits · normalización de unidades', () => {
  it('normaliza m³/d (superíndice) a m3/d', () => {
    expect(normalizarUnidad('m³/d')).toBe('m3/d');
    expect(normalizarUnidad(' M³/D ')).toBe('m3/d');
  });

  it('tolera mayúsculas y espacios en l/s, m3/h y gpm', () => {
    expect(normalizarUnidad('L/S')).toBe('l/s');
    expect(normalizarUnidad(' m3/H ')).toBe('m3/h');
    expect(normalizarUnidad('GPM')).toBe('gpm');
  });

  it('devuelve null para unidades fuera del catálogo o valores no string', () => {
    expect(normalizarUnidad('litros/mes')).toBeNull();
    expect(normalizarUnidad('')).toBeNull();
    expect(normalizarUnidad('m3/min')).toBeNull();
    expect(normalizarUnidad(null)).toBeNull();
    expect(normalizarUnidad(undefined)).toBeNull();
    expect(normalizarUnidad(86.4)).toBeNull();
  });

  it('esUnidadCaudalValida y esUnidadValida coinciden', () => {
    expect(esUnidadCaudalValida('l/s')).toBe(true);
    expect(esUnidadCaudalValida('m³/d')).toBe(true);
    expect(esUnidadCaudalValida('barriles/día')).toBe(false);
    expect(esUnidadValida).toBe(esUnidadCaudalValida);
  });
});

describe('bfpUnits · conversión a m³/d (contrato API-P1 §4.2)', () => {
  it('1 L/s = 86.4 m³/d y 10 L/s = 864 m³/d (exacto)', () => {
    expect(convertirAM3d(1, 'l/s')).toBe(86.4);
    expect(convertirAM3d(10, 'l/s')).toBe(864);
  });

  it('m³/d se conserva y m³/h usa factor 24', () => {
    expect(convertirAM3d(864, 'm3/d')).toBe(864);
    expect(convertirAM3d(9850, 'm3/d')).toBe(9850);
    expect(convertirAM3d(1, 'm3/h')).toBe(24);
    expect(convertirAM3d(12.5, 'm3/h')).toBe(300);
  });

  it('gpm usa el factor del galón estadounidense y redondea a 6 decimales', () => {
    expect(convertirAM3d(1, 'gpm')).toBe(5.450993);
    expect(convertirAM3d(100, 'gpm')).toBe(545.099297);
    expect(convertirAM3d(0, 'gpm')).toBe(0);
  });

  it('acepta la unidad con superíndice y devuelve el mismo resultado', () => {
    expect(convertirAM3d(10, 'm³/d')).toBe(10);
    expect(convertirAM3d(10, 'L/s')).toBe(864);
  });

  it('devuelve null si la unidad o el caudal no son válidos', () => {
    expect(convertirAM3d(10, 'litros/mes')).toBeNull();
    expect(convertirAM3d(Number.NaN, 'm3/d')).toBeNull();
    expect(convertirAM3d(Number.POSITIVE_INFINITY, 'l/s')).toBeNull();
    expect(caudalAM3d(10, 'l/s')).toBe(864);
  });

  it('redondear6 corrige el arrastre binario de la multiplicación', () => {
    expect(redondear6(864.0000000000001)).toBe(864);
    expect(redondear6(1.23456789)).toBe(1.234568);
    expect(redondear6(0)).toBe(0);
    expect(redondear6(-1.23456789)).toBe(-1.234568);
  });

  it('normalizarCaudal devuelve caudal y caudal_m3d consistentes', () => {
    const normalizado = normalizarCaudal(10, 'l/s');
    expect(normalizado?.caudal).toBe(10);
    expect(normalizado?.unidad).toBe('l/s');
    expect(normalizado?.caudal_m3d).toBe(864);
  });
});

describe('bfpUnits · validación de caudales', () => {
  it('acepta números finitos no negativos', () => {
    expect(esCaudalValido(0)).toBe(true);
    expect(esCaudalValido(0.5)).toBe(true);
    expect(esCaudalValido(9850)).toBe(true);
  });

  it('rechaza negativos, NaN, infinitos y no numéricos', () => {
    expect(esCaudalValido(-1)).toBe(false);
    expect(esCaudalValido(Number.NaN)).toBe(false);
    expect(esCaudalValido(Number.POSITIVE_INFINITY)).toBe(false);
    expect(esCaudalValido('10')).toBe(false);
    expect(esCaudalValido(null)).toBe(false);
  });
});
