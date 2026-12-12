/**
 * Pruebas unitarias — bfpGraph (grafo de 6 columnas + verificación/balance P1)
 * =============================================================================
 * Contrato: docs/00/API-P1.md §3.3, §4.3–§4.4 y §5 (respuesta de /verificar);
 * ADR-007 §D2/D4/D5/D7 y ADR-008 §G1.
 *
 * El módulo es puro: recibe filas de D1 (mismas entidades que src/lib/api.ts)
 * y devuelve el grafo y la verificación. Aquí se prueban las reglas de
 * negocio sin Worker: columnas, balance ok/justificado/incumplido, Δ%,
 * excepción producto, EVA, recirculación, rutas A-03 y advertencias.
 */

import { describe, expect, it } from 'vitest';

import { construirGrafo, validarBFD } from '../../src/lib/bfpGraph';
import {
  bloqueDePrueba,
  corrienteDePrueba,
  fixtureAEntidades,
  proyectoDePrueba,
} from './helpers/entidades';

const NOMBRES_COLUMNAS = [
  'Captación',
  'Almacenamiento',
  'Pretratamiento',
  'Proceso',
  'Tratamiento',
  'Evacuación',
];

/** Verifica el Ej1 del Instructivo cargado como entidades API. */
const EJ1 = fixtureAEntidades('ejemplo1-quimica.json');

function balanceDe(verificacion: ReturnType<typeof validarBFD>, codigo: string) {
  const balance = verificacion.bloques.find((bloque) => bloque.codigo === codigo);
  expect(balance, `no hay balance para el bloque ${codigo}`).toBeTruthy();
  return balance!;
}

function codigosDeColumna(grafo: ReturnType<typeof construirGrafo>, categoria: number): string[] {
  return grafo.columnas.find((columna) => columna.categoria === categoria)?.bloques ?? [];
}

describe('bfpGraph · construirGrafo (6 columnas fijas)', () => {
  it('siempre devuelve las seis columnas canónicas en orden', () => {
    const grafo = construirGrafo(EJ1.bloques);
    expect(grafo.columnas.map((columna) => columna.categoria)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(grafo.columnas.map((columna) => columna.nombre)).toEqual(NOMBRES_COLUMNAS);
    for (const columna of grafo.columnas) {
      expect(Array.isArray(columna.bloques)).toBe(true);
    }
  });

  it('coloca cada bloque en la columna de su categoría y ordena por código', () => {
    const bloques = [
      bloqueDePrueba(2, 'PRO-02', 4, 'Torres de enfriamiento'),
      bloqueDePrueba(5, 'CAP-02', 1, 'Pozo profundo'),
      bloqueDePrueba(3, 'PRE-01', 3, 'Filtración'),
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(4, 'PRO-01', 4, 'Reactores'),
      bloqueDePrueba(6, 'ALM-01', 2, 'Cisterna'),
    ];
    const grafo = construirGrafo(bloques);
    expect(codigosDeColumna(grafo, 1)).toEqual(['CAP-01', 'CAP-02']);
    expect(codigosDeColumna(grafo, 2)).toEqual(['ALM-01']);
    expect(codigosDeColumna(grafo, 3)).toEqual(['PRE-01']);
    expect(codigosDeColumna(grafo, 4)).toEqual(['PRO-01', 'PRO-02']);
    expect(codigosDeColumna(grafo, 5)).toEqual([]);
    expect(codigosDeColumna(grafo, 6)).toEqual([]);
  });

  it('los nodos reflejan columna, orden y categoría de cada bloque', () => {
    const grafo = construirGrafo(EJ1.bloques);
    expect(grafo.nodos).toHaveLength(EJ1.bloques.length);
    const nodoCap01 = grafo.nodos.find((nodo) => nodo.codigo === 'CAP-01');
    const nodoPro02 = grafo.nodos.find((nodo) => nodo.codigo === 'PRO-02');
    expect(nodoCap01).toMatchObject({ cat_bloque: 1, columna: 1, orden: 0 });
    expect(nodoPro02).toMatchObject({ cat_bloque: 4, columna: 4, orden: 1 });
  });

  it('sin bloques devuelve las seis columnas vacías', () => {
    const grafo = construirGrafo([]);
    expect(grafo.columnas).toHaveLength(6);
    expect(grafo.columnas.every((columna) => columna.bloques.length === 0)).toBe(true);
    expect(grafo.nodos).toEqual([]);
  });
});

describe('bfpGraph · validarBFD sobre los tres ejemplos del Instructivo', () => {
  it('Ejemplo 1 (química): 800 m³/d, 10 bloques, todo ok y válido/exportable', () => {
    const verificacion = validarBFD(EJ1.proyecto, EJ1.bloques, EJ1.corrientes);
    expect(verificacion.valido).toBe(true);
    expect(verificacion.exportable).toBe(true);
    expect(verificacion.bloques).toHaveLength(10);
    expect(verificacion.bloques.every((bloque) => bloque.estado === 'ok')).toBe(true);
    expect(verificacion.balance_global).toMatchObject({
      entradas_m3d: 800,
      salidas_m3d: 800,
      delta_m3d: 0,
      cierra: true,
    });
    expect(verificacion.hallazgos.filter((hallazgo) => hallazgo.severidad === 'error')).toEqual([]);
  });

  it('Ejemplo 1: el agua incorporada al producto (96 m³/d de PRO-01) es salida válida', () => {
    const verificacion = validarBFD(EJ1.proyecto, EJ1.bloques, EJ1.corrientes);
    const pro01 = balanceDe(verificacion, 'PRO-01');
    expect(pro01.entradas_m3d).toBe(300);
    expect(pro01.salidas_m3d).toBe(300);
    expect(pro01.estado).toBe('ok');
  });

  it('Ejemplo 2 (maquiladora): 640 m³/d, 11 bloques y balance cerrado', () => {
    const ej2 = fixtureAEntidades('ejemplo2-maquiladora.json');
    const verificacion = validarBFD(ej2.proyecto, ej2.bloques, ej2.corrientes);
    expect(verificacion.valido).toBe(true);
    expect(verificacion.bloques).toHaveLength(11);
    expect(verificacion.bloques.every((bloque) => bloque.estado === 'ok')).toBe(true);
    expect(verificacion.balance_global.entradas_m3d).toBe(640);
    expect(verificacion.balance_global.salidas_m3d).toBe(640);
    expect(verificacion.balance_global.cierra).toBe(true);
  });

  it('Ejemplo 3 (central): 9,850 m³/d; venteos y vapor cuentan como pérdidas', () => {
    const ej3 = fixtureAEntidades('ejemplo3-central.json');
    const verificacion = validarBFD(ej3.proyecto, ej3.bloques, ej3.corrientes);
    expect(verificacion.valido).toBe(true);
    expect(verificacion.bloques).toHaveLength(10);
    expect(verificacion.balance_global.entradas_m3d).toBe(9850);
    expect(verificacion.balance_global.salidas_m3d).toBe(9850);
    expect(verificacion.balance_global.cierra).toBe(true);
    const pro02 = balanceDe(verificacion, 'PRO-02');
    expect(pro02.entradas_m3d).toBe(224);
    expect(pro02.salidas_m3d).toBe(224);
    expect(pro02.estado).toBe('ok');
    const eva02 = balanceDe(verificacion, 'EVA-02');
    expect(eva02.entradas_m3d).toBe(376);
    expect(eva02.estado).toBe('ok');
  });

  it('Ejemplo 1: el grafo respeta las columnas de categoría', () => {
    const verificacion = validarBFD(EJ1.proyecto, EJ1.bloques, EJ1.corrientes);
    const grafo = verificacion.grafo;
    expect(grafo.columnas.map((columna) => columna.categoria)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(codigosDeColumna(grafo, 1)).toEqual(['CAP-01', 'CAP-02']);
    expect(codigosDeColumna(grafo, 3)).toEqual(['PRE-01']);
    expect(codigosDeColumna(grafo, 4)).toEqual(['PRO-01', 'PRO-02', 'PRO-03']);
    expect(codigosDeColumna(grafo, 5)).toEqual(['TRA-01']);
    expect(codigosDeColumna(grafo, 6)).toEqual(['EVA-01', 'EVA-02']);
    const tra01 = grafo.nodos.find((nodo) => nodo.codigo === 'TRA-01');
    expect(tra01).toMatchObject({ cat_bloque: 5, columna: 5, orden: 0 });
  });
});

describe('bfpGraph · balance por bloque (API-P1 §5.2)', () => {
  it('Δ = 0 deja el bloque en estado ok', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'perdida_evap', origen: 2, caudal: 100, destinoTexto: 'Evaporación' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(balanceDe(verificacion, 'PRO-01')).toMatchObject({
      entradas_m3d: 100,
      salidas_m3d: 100,
      delta_m3d: 0,
      delta_pct: 0,
      estado: 'ok',
    });
    expect(verificacion.valido).toBe(true);
  });

  it('0 < Δ% < 5 con justificacion_balance deja el bloque justificado', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal', {
        justificacion_balance: 'Diferencia de medición entre medidor de entrada y bombeo (2 m³/d).',
      }),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores', {
        justificacion_balance: 'Purga no medida en línea (2 m³/d).',
      }),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 98, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'perdida_evap', origen: 2, caudal: 98, destinoTexto: 'Evaporación' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(balanceDe(verificacion, 'CAP-01').estado).toBe('justificado');
    expect(balanceDe(verificacion, 'PRO-01').estado).toBe('justificado');
    expect(verificacion.balance_global.cierra).toBe(true);
    expect(verificacion.valido).toBe(true);
  });

  it('0 < Δ% < 5 sin justificación es incumplido y aporta RB-BFP-6', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 98, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'perdida_evap', origen: 2, caudal: 98, destinoTexto: 'Evaporación' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(balanceDe(verificacion, 'PRO-01').estado).toBe('incumplido');
    expect(verificacion.valido).toBe(false);
    expect(verificacion.hallazgos.some((hallazgo) => hallazgo.codigo === 'RB-BFP-6')).toBe(true);
  });

  it('Δ% = 5 es incumplido (umbral ≥ 5)', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'perdida_evap', origen: 2, caudal: 95, destinoTexto: 'Evaporación' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    const pro01 = balanceDe(verificacion, 'PRO-01');
    expect(pro01.delta_pct).toBeCloseTo(5, 6);
    expect(pro01.estado).toBe('incumplido');
    expect(verificacion.valido).toBe(false);
  });

  it('un bloque sin entradas es incumplido (RB-BFP-5)', () => {
    const bloques = [bloqueDePrueba(1, 'PRO-01', 4, 'Reactores')];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'perdida_evap', origen: 1, caudal: 10, destinoTexto: 'Evaporación' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    const pro01 = balanceDe(verificacion, 'PRO-01');
    expect(pro01.entradas_m3d).toBe(0);
    expect(pro01.estado).toBe('incumplido');
    expect(verificacion.valido).toBe(false);
    expect(verificacion.hallazgos.some((hallazgo) => hallazgo.codigo === 'RB-BFP-5')).toBe(true);
  });
});

describe('bfpGraph · reglas de corrientes (A-01/A-02/A-03, R-7, ADR-007 D5)', () => {
  it('acepta salida_sistema desde un bloque de proceso si declara producto/agua incorporada', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({
        id: 3,
        tipo: 'salida_sistema',
        origen: 2,
        caudal: 100,
        destinoTexto: 'Producto — agua incorporada',
      }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(verificacion.valido).toBe(true);
    expect(verificacion.hallazgos.filter((hallazgo) => hallazgo.severidad === 'error')).toEqual([]);
    expect(verificacion.balance_global.salidas_m3d).toBe(100);
  });

  it('rechaza salida_sistema desde categoría ≠ 6 sin excepción de producto', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({
        id: 3,
        tipo: 'salida_sistema',
        origen: 2,
        caudal: 100,
        destinoTexto: 'Descarga al drenaje',
      }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(verificacion.valido).toBe(false);
    expect(verificacion.hallazgos.some((hallazgo) => hallazgo.severidad === 'error')).toBe(true);
  });

  it('rechaza retiro_lodos desde categoría ≠ 6', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'retiro_lodos', origen: 2, caudal: 100, destinoTexto: 'Retiro a confinamiento' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(verificacion.valido).toBe(false);
    expect(verificacion.hallazgos.some((hallazgo) => hallazgo.severidad === 'error')).toBe(true);
  });

  it('una corriente externa sin rótulo de origen es hallazgo R-7', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: null }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'perdida_evap', origen: 2, caudal: 100, destinoTexto: 'Evaporación' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(verificacion.valido).toBe(false);
    expect(verificacion.hallazgos.some((hallazgo) => hallazgo.codigo === 'R-7')).toBe(true);
  });

  it('un circuito cerrado que no termina en EVA ni en la atmósfera es error A-03', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRE-01', 3, 'Pretratamiento'),
      bloqueDePrueba(3, 'PRO-01', 4, 'Reactores'),
      bloqueDePrueba(4, 'TRA-01', 5, 'PTAR'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 3, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'salida_bloque', origen: 3, destino: 4, caudal: 100 }),
      corrienteDePrueba({ id: 4, tipo: 'salida_bloque', origen: 4, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 5, tipo: 'salida_bloque', origen: 2, destino: 3, caudal: 100 }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(verificacion.valido).toBe(false);
    const errorA03 = verificacion.hallazgos.some(
      (hallazgo) =>
        hallazgo.severidad === 'error' &&
        (hallazgo.codigo === 'RB-BFP-8' ||
          hallazgo.codigo === 'RB-BFP-11' ||
          /EVA|atmósfera|atmosfera/i.test(hallazgo.mensaje)),
    );
    expect(errorA03, 'debe reportar que el camino no termina en EVA o salida atmosférica').toBe(true);
  });
});

describe('bfpGraph · recirculación (RB-BFP-9)', () => {
  it('la recirculación se cuenta una vez por bloque y no duplica el balance global', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
      bloqueDePrueba(3, 'TRA-01', 5, 'PTAR'),
      bloqueDePrueba(4, 'EVA-01', 6, 'Descarga'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'salida_bloque', origen: 2, destino: 3, caudal: 100 }),
      corrienteDePrueba({ id: 4, tipo: 'perdida_evap', origen: 2, caudal: 20, destinoTexto: 'Evaporación' }),
      corrienteDePrueba({ id: 5, tipo: 'recirculacion', origen: 3, destino: 2, caudal: 20 }),
      corrienteDePrueba({ id: 6, tipo: 'salida_bloque', origen: 3, destino: 4, caudal: 80 }),
      corrienteDePrueba({ id: 7, tipo: 'salida_sistema', origen: 4, caudal: 80, destinoTexto: 'Descarga al cuerpo receptor' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);

    // Balance global: la recirculación de 20 no es entrada nueva del sistema.
    expect(verificacion.balance_global).toMatchObject({ entradas_m3d: 100, salidas_m3d: 100, cierra: true });
    // Por bloque se cuenta una sola vez: PRO-01 recibe 100 + 20 y entrega 100 + 20.
    expect(balanceDe(verificacion, 'PRO-01')).toMatchObject({ entradas_m3d: 120, salidas_m3d: 120, estado: 'ok' });
    expect(balanceDe(verificacion, 'TRA-01')).toMatchObject({ entradas_m3d: 100, salidas_m3d: 100, estado: 'ok' });
  });
});

describe('bfpGraph · advertencias no bloqueantes y exportable (R-4/R-8)', () => {
  it('un nombre de una sola palabra produce advertencia I-01, no error', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'TRA-01', 5, 'PTAR'),
      bloqueDePrueba(3, 'EVA-01', 6, 'Descarga cuerpo receptor'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'salida_bloque', origen: 2, destino: 3, caudal: 100 }),
      corrienteDePrueba({ id: 4, tipo: 'retiro_lodos', origen: 3, caudal: 100, destinoTexto: 'Retiro a confinamiento' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(verificacion.valido).toBe(true);
    expect(verificacion.advertencias.some((advertencia) => advertencia.codigo === 'I-01')).toBe(true);
  });

  it('una entrada externa a una categoría distinta de 1 produce advertencia A-08', () => {
    const bloques = [bloqueDePrueba(1, 'PRO-01', 4, 'Reactores')];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'perdida_evap', origen: 1, caudal: 100, destinoTexto: 'Evaporación' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba(), bloques, corrientes);
    expect(verificacion.valido).toBe(true);
    expect(verificacion.advertencias.some((advertencia) => advertencia.codigo === 'A-08')).toBe(true);
  });

  it('sin responsable el BFD es válido pero no exportable (R-4)', () => {
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'perdida_evap', origen: 2, caudal: 100, destinoTexto: 'Evaporación' }),
    ];
    const verificacion = validarBFD(proyectoDePrueba({ responsable: null }), bloques, corrientes);
    expect(verificacion.valido).toBe(true);
    expect(verificacion.exportable).toBe(false);
    expect(
      verificacion.advertencias.some(
        (advertencia) => advertencia.codigo === 'RB-BFP-13' || /responsable/i.test(advertencia.mensaje),
      ),
    ).toBe(true);
  });
});
