/**
 * Pruebas unitarias — bfpLayout (motor de dibujo del BFD, fase P2)
 * =============================================================================
 * Contrato: docs/00/API-P2.md §2 (interfaces y reglas geométricas) y
 * ADR-009 §L1/L2 (lienzo 1056×816, seis columnas, rutas ortogonales,
 * etiquetado R-7, texto automático ≥9 px, determinismo, personalización).
 *
 * El módulo es puro: se alimenta con las mismas entidades que bfpGraph
 * (`BloqueBFD`/`CorrienteBFD`) y devuelve geometría lista para pintar.
 */

import { describe, expect, it } from 'vitest';

import {
  DISENO_POR_DEFECTO,
  calcularLayout,
  detectarColisionesEtiquetas,
  disenoEfectivo,
  type LayoutBFD,
  type ParametrosDiseno,
  type ProyectoLayout,
} from '../../src/lib/bfpLayout';
import {
  bloqueDePrueba,
  corrienteDePrueba,
  fixtureAEntidades,
} from './helpers/entidades';

const FECHA_FIJA = '2026-12-12';
const NUMERO_CATEGORIA = new Set([1, 2, 3, 4, 5, 6]);

function proyectoLayout(de: ReturnType<typeof fixtureAEntidades>['proyecto']): ProyectoLayout {
  return {
    empresa: de.empresa,
    planta: de.planta,
    descripcion_proceso: de.descripcion_proceso,
    anio_base: de.anio_base,
    periodo: de.periodo,
    unidad: de.unidad,
    version: de.version,
    responsable: de.responsable,
  };
}

function layoutDeFixture(archivo: string, diseno?: Partial<ParametrosDiseno>): LayoutBFD {
  const entidades = fixtureAEntidades(archivo);
  return calcularLayout({
    proyecto: proyectoLayout(entidades.proyecto),
    bloques: entidades.bloques,
    corrientes: entidades.corrientes,
    diseno,
    fecha: FECHA_FIJA,
  });
}

const BLOQUES_EJ1 = fixtureAEntidades('ejemplo1-quimica.json');

function bloquesDe(layout: LayoutBFD) {
  return layout.bloques;
}

/** Segmentos de una polilínea y comprobación de ortogonalidad. */
function segmentosOrtogonales(puntos: Array<{ x: number; y: number }>): boolean {
  for (let indice = 1; indice < puntos.length; indice += 1) {
    const anterior = puntos[indice - 1];
    const actual = puntos[indice];
    const horizontal = Math.abs(anterior.y - actual.y) < 1e-9;
    const vertical = Math.abs(anterior.x - actual.x) < 1e-9;
    if (!horizontal && !vertical) return false;
  }
  return true;
}

function seSolapan(a: { x: number; y: number; ancho: number; alto: number }, b: typeof a): boolean {
  return (
    a.x < b.x + b.ancho &&
    b.x < a.x + a.ancho &&
    a.y < b.y + b.alto &&
    b.y < a.y + a.alto
  );
}

function columnaDe(layout: LayoutBFD, x: number): number {
  return layout.columnas.findIndex(
    (columna) => x >= columna.x - 1e-6 && x < columna.x + columna.ancho + 1e-6,
  );
}

describe('bfpLayout · lienzo, encabezado y columnas (API-P2 §2.1)', () => {
  it('el lienzo mide 1056 × 816 y conserva la proporción carta horizontal', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    expect(layout.ancho).toBe(1056);
    expect(layout.alto).toBe(816);
    expect(layout.ancho / layout.alto).toBeCloseTo(1056 / 816, 6);
  });

  it('el encabezado documental (RB-BFP-13) y el pie están completos', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    const { encabezado, pie } = layout;
    expect(encabezado.titulo).toBe(BLOQUES_EJ1.proyecto.descripcion_proceso);
    const meta = encabezado.lineasMeta.join(' | ');
    expect(meta).toContain(BLOQUES_EJ1.proyecto.empresa);
    expect(meta).toContain(String(BLOQUES_EJ1.proyecto.anio_base));
    expect(meta).toContain('m³/d');
    expect(meta).toMatch(/versi[oó]n|v1/i);
    expect(meta).toContain(BLOQUES_EJ1.proyecto.periodo);
    expect(meta).toContain('Ingeniería de Procesos');
    expect(pie).toBe('Caudales en m³/d');
    expect(encabezado.fontSize).toBeGreaterThanOrEqual(9);
  });

  it('el lienzo rotula siempre m³/d aunque la unidad de captura sea otra (R-1)', () => {
    const entidades = fixtureAEntidades('ejemplo1-quimica.json');
    const layout = calcularLayout({
      proyecto: { ...proyectoLayout(entidades.proyecto), unidad: 'l/s' },
      bloques: entidades.bloques,
      corrientes: entidades.corrientes,
      fecha: FECHA_FIJA,
    });
    expect(layout.pie).toBe('Caudales en m³/d');
    expect(layout.encabezado.lineasMeta.join(' | ')).toContain('m³/d');
  });

  it('hay seis columnas fijas, de izquierda a derecha y con anchos iguales', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    expect(layout.columnas).toHaveLength(6);
    expect(layout.columnas.map((columna) => columna.categoria)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(layout.columnas.map((columna) => columna.nombre)).toEqual([
      'Captación',
      'Almacenamiento',
      'Pretratamiento',
      'Proceso',
      'Tratamiento',
      'Evacuación',
    ]);
    expect(layout.columnas.map((columna) => columna.etiqueta)).toEqual([
      '1 · Captación',
      '2 · Almacenamiento',
      '3 · Pretratamiento',
      '4 · Proceso',
      '5 · Tratamiento',
      '6 · Evacuación',
    ]);
    const ancho = layout.columnas[0].ancho;
    for (const columna of layout.columnas) {
      expect(columna.ancho).toBeCloseTo(ancho, 6);
      expect(columna.x).toBeGreaterThanOrEqual(0);
      expect(columna.x + columna.ancho).toBeLessThanOrEqual(1056);
    }
    for (let indice = 1; indice < layout.columnas.length; indice += 1) {
      expect(layout.columnas[indice].x).toBeGreaterThan(layout.columnas[indice - 1].x);
    }
  });
});

describe('bfpLayout · bloques (posición, columnas, sin solapes)', () => {
  it('cada bloque cae en la columna de su categoría, dentro del lienzo', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    expect(bloquesDe(layout)).toHaveLength(10);
    for (const bloque of layout.bloques) {
      expect(bloque.x).toBeGreaterThanOrEqual(0);
      expect(bloque.y).toBeGreaterThanOrEqual(0);
      expect(bloque.x + bloque.ancho).toBeLessThanOrEqual(1056);
      expect(bloque.y + bloque.alto).toBeLessThanOrEqual(816);
      expect(columnaDe(layout, bloque.x + bloque.ancho / 2)).toBe(bloque.cat_bloque - 1);
      expect(bloque.fontSize).toBeGreaterThanOrEqual(9);
      expect(Array.isArray(bloque.nombreLineas)).toBe(true);
      expect(bloque.nombreLineas.length).toBeGreaterThan(0);
    }
  });

  it('los bloques EVA quedan en la columna 6 (Evacuación)', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    const eva = layout.bloques.filter((bloque) => bloque.cat_bloque === 6);
    expect(eva.map((bloque) => bloque.codigo).sort()).toEqual(['EVA-01', 'EVA-02']);
    for (const bloque of eva) {
      expect(columnaDe(layout, bloque.x)).toBe(5);
    }
  });

  it('ningún par de bloques se solapa y el orden vertical es por código dentro de la columna', () => {
    for (const archivo of ['ejemplo1-quimica.json', 'ejemplo2-maquiladora.json', 'ejemplo3-central.json']) {
      const layout = layoutDeFixture(archivo);
      for (let i = 0; i < layout.bloques.length; i += 1) {
        for (let j = i + 1; j < layout.bloques.length; j += 1) {
          expect(seSolapan(layout.bloques[i], layout.bloques[j]), `solape en ${archivo}`).toBe(false);
        }
      }
      for (const categoria of [1, 2, 3, 4, 5, 6]) {
        const columna = layout.bloques.filter((bloque) => bloque.cat_bloque === categoria);
        const codigos = columna.map((bloque) => bloque.codigo);
        expect(codigos).toEqual([...codigos].sort());
        const ys = columna.map((bloque) => bloque.y);
        expect(ys).toEqual([...ys].sort((a, b) => a - b));
      }
    }
  });

  it('los tres fixtures producen 10/11/10 bloques sin solapes y texto legible', () => {
    const ejemplos = [
      { archivo: 'ejemplo1-quimica.json', bloques: 10 },
      { archivo: 'ejemplo2-maquiladora.json', bloques: 11 },
      { archivo: 'ejemplo3-central.json', bloques: 10 },
    ];
    for (const ejemplo of ejemplos) {
      const layout = layoutDeFixture(ejemplo.archivo);
      expect(layout.bloques).toHaveLength(ejemplo.bloques);
      expect(layout.bloques.every((bloque) => bloque.fontSize >= 9)).toBe(true);
      expect(layout.bloques.every((bloque) => bloque.fontSize <= 20)).toBe(true);
    }
  });
});

describe('bfpLayout · corrientes: rutas ortogonales por tipo (API-P2 §2.1)', () => {
  it('cada corriente tiene al menos 2 puntos y todos los segmentos son ortogonales', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    expect(layout.corrientes).toHaveLength(19);
    for (const corriente of layout.corrientes) {
      expect(Array.isArray(corriente.puntos)).toBe(true);
      expect(corriente.puntos.length).toBeGreaterThanOrEqual(2);
      expect(segmentosOrtogonales(corriente.puntos), `corriente ${corriente.id} no ortogonal`).toBe(true);
      for (const punto of corriente.puntos) {
        expect(punto.x).toBeGreaterThanOrEqual(0);
        expect(punto.x).toBeLessThanOrEqual(1056);
        expect(punto.y).toBeGreaterThanOrEqual(0);
        expect(punto.y).toBeLessThanOrEqual(816);
      }
    }
  });

  it('entrada_externa: del borde izquierdo al borde izquierdo del bloque destino', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    const entrada = layout.corrientes.find((corriente) => corriente.tipo === 'entrada_externa');
    expect(entrada).toBeTruthy();
    const destino = layout.bloques.find((bloque) => bloque.codigo === 'CAP-01')!;
    const puntos = entrada!.puntos;
    expect(puntos[0].x).toBeLessThan(destino.x);
    expect(puntos[puntos.length - 1].x).toBeCloseTo(destino.x, 6);
    expect(puntos[puntos.length - 1].y).toBeGreaterThanOrEqual(destino.y);
    expect(puntos[puntos.length - 1].y).toBeLessThanOrEqual(destino.y + destino.alto);
    // El último segmento entra horizontalmente al bloque.
    const penultimo = puntos[puntos.length - 2];
    expect(penultimo.y).toBeCloseTo(puntos[puntos.length - 1].y, 6);
  });

  it('salida_bloque: sale por el borde derecho del origen y entra por el izquierdo del destino', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    const corrientes = fixtureAEntidades('ejemplo1-quimica.json').corrientes;
    const salida = corrientes.find(
      (corriente) => corriente.tipo === 'salida_bloque' && corriente.caudal === 620,
    )!;
    const ruta = layout.corrientes.find((corriente) => corriente.id === salida.id)!;
    const origen = layout.bloques.find((bloque) => bloque.codigo === 'CAP-01')!;
    const destino = layout.bloques.find((bloque) => bloque.codigo === 'ALM-01')!;
    expect(ruta.puntos[0].x).toBeCloseTo(origen.x + origen.ancho, 6);
    expect(ruta.puntos[ruta.puntos.length - 1].x).toBeCloseTo(destino.x, 6);
    expect(ruta.puntos[0].y).toBeGreaterThanOrEqual(origen.y);
    expect(ruta.puntos[0].y).toBeLessThanOrEqual(origen.y + origen.alto);
  });

  it('salida_sistema termina en el borde derecho del lienzo (dejando espacio para la flecha)', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    const salidas = layout.corrientes.filter((corriente) => corriente.tipo === 'salida_sistema');
    expect(salidas.length).toBeGreaterThanOrEqual(2);
    for (const salida of salidas) {
      const fin = salida.puntos[salida.puntos.length - 1];
      // El contrato pide el borde derecho; la implementación reserva ~12 px
      // para el marcador de flecha (dentro del margen de 24 px).
      expect(fin.x).toBeGreaterThanOrEqual(1044);
      expect(fin.x).toBeLessThanOrEqual(1056);
      const penultimo = salida.puntos[salida.puntos.length - 2];
      expect(penultimo.y).toBeCloseTo(fin.y, 6);
    }
  });

  it('perdida_evap va hacia arriba y retiro_lodos hacia abajo', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    const entidades = fixtureAEntidades('ejemplo1-quimica.json');
    const bloquePorId = new Map(entidades.bloques.map((bloque) => [bloque.id, bloque]));

    for (const corriente of layout.corrientes) {
      if (corriente.tipo !== 'perdida_evap' && corriente.tipo !== 'retiro_lodos') continue;
      const original = entidades.corrientes.find((candidata) => candidata.id === corriente.id);
      expect(original, `corriente ${corriente.id} sin original`).toBeTruthy();
      const origenId = original!.origen_bloque_id;
      expect(origenId).not.toBeNull();
      const bloque = layout.bloques.find(
        (candidato) => candidato.codigo === bloquePorId.get(origenId!)?.codigo,
      );
      expect(bloque, 'bloque de origen del layout').toBeTruthy();
      const inicio = corriente.puntos[0];
      const fin = corriente.puntos[corriente.puntos.length - 1];
      if (corriente.tipo === 'perdida_evap') {
        expect(inicio.y).toBeCloseTo(bloque!.y, 6);
        expect(fin.y).toBeLessThan(inicio.y);
      } else {
        expect(inicio.y).toBeCloseTo(bloque!.y + bloque!.alto, 6);
        expect(fin.y).toBeGreaterThan(inicio.y);
      }
    }
  });

  it('solo la recirculación se dibuja discontinua (dashed) y lleva su rótulo', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    for (const corriente of layout.corrientes) {
      expect(corriente.dashed).toBe(corriente.tipo === 'recirculacion');
    }
  });

  it('una recirculación sintética se dibuja discontinua y rotulada (RB-BFP-9)', () => {
    const proyecto: ProyectoLayout = {
      empresa: 'QA Layout',
      planta: null,
      descripcion_proceso: 'Diagrama de Bloques de Agua',
      anio_base: 2026,
      periodo: '300 días',
      unidad: 'm3/d',
      version: 1,
      responsable: 'QA Layout',
    };
    const bloques = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma de red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores de síntesis'),
      bloqueDePrueba(3, 'TRA-01', 5, 'PTAR de proceso'),
    ];
    const corrientes = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 100, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 100 }),
      corrienteDePrueba({ id: 3, tipo: 'salida_bloque', origen: 2, destino: 3, caudal: 100 }),
      corrienteDePrueba({ id: 4, tipo: 'recirculacion', origen: 3, destino: 2, caudal: 20 }),
      corrienteDePrueba({ id: 5, tipo: 'perdida_evap', origen: 2, caudal: 100, destinoTexto: 'Evaporación' }),
    ];
    const layout = calcularLayout({ proyecto, bloques, corrientes, fecha: FECHA_FIJA });
    const recirculacion = layout.corrientes.find((corriente) => corriente.tipo === 'recirculacion');
    expect(recirculacion).toBeTruthy();
    expect(recirculacion!.dashed).toBe(true);
    expect(recirculacion!.etiqueta.texto).toMatch(/recirculaci[oó]n|re[úu]so/i);
    expect(recirculacion!.etiqueta.texto).toContain('20 m³/d');
    expect(layout.corrientes.filter((corriente) => corriente.tipo !== 'recirculacion').every((c) => !c.dashed)).toBe(true);
  });
});

describe('bfpLayout · etiquetas (caudal m³/d y rótulos R-7)', () => {
  it('cada etiqueta contiene el caudal formateado en m³/d', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    for (const corriente of layout.corrientes) {
      expect(corriente.etiqueta.texto).toContain('m³/d');
      expect(corriente.etiqueta.texto).toMatch(/\d/);
      expect(corriente.etiqueta.fontSize).toBeGreaterThanOrEqual(9);
    }
    // El agua incorporada al producto (96 m³/d) es una etiqueta de 96 m³/d.
    expect(layout.corrientes.some((corriente) => corriente.etiqueta.texto.startsWith('96 m³/d'))).toBe(true);
  });

  it('entradas externas incluyen su procedencia y salidas externas su destino (R-7)', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    const entrada = layout.corrientes.find(
      (corriente) => corriente.tipo === 'entrada_externa' && corriente.etiqueta.texto.startsWith('620 m³/d'),
    );
    expect(entrada, 'falta la entrada de 620 m³/d').toBeTruthy();
    expect(entrada!.etiqueta.texto).toContain('Red municipal');

    const salida = layout.corrientes.find(
      (corriente) => corriente.tipo === 'salida_sistema' && corriente.etiqueta.texto.startsWith('342 m³/d'),
    );
    expect(salida, 'falta la salida de 342 m³/d').toBeTruthy();
    expect(salida!.etiqueta.texto).toContain('Descarga al cuerpo receptor');

    const lodos = layout.corrientes.find((corriente) => corriente.tipo === 'retiro_lodos');
    expect(lodos!.etiqueta.texto).toContain('Retiro a confinamiento autorizado');
  });

  it('las etiquetas quedan dentro del lienzo', () => {
    for (const archivo of ['ejemplo1-quimica.json', 'ejemplo2-maquiladora.json', 'ejemplo3-central.json']) {
      const layout = layoutDeFixture(archivo);
      for (const corriente of layout.corrientes) {
        expect(corriente.etiqueta.x).toBeGreaterThanOrEqual(0);
        expect(corriente.etiqueta.x).toBeLessThanOrEqual(1056);
        expect(corriente.etiqueta.y).toBeGreaterThanOrEqual(0);
        expect(corriente.etiqueta.y).toBeLessThanOrEqual(816);
        expect(['start', 'middle', 'end']).toContain(corriente.etiqueta.anchor);
      }
    }
  });
});

describe('bfpLayout · determinismo y texto automático (RB-BFP-16/19)', () => {
  it('la misma entrada produce exactamente el mismo layout', () => {
    const primera = layoutDeFixture('ejemplo1-quimica.json');
    const segunda = layoutDeFixture('ejemplo1-quimica.json');
    expect(JSON.stringify(segunda)).toBe(JSON.stringify(primera));
  });

  it('el tamaño de texto es automático, ≥ 9 px y se mantiene legible con los 3 fixtures', () => {
    const tamanos = new Set<number>();
    for (const archivo of ['ejemplo1-quimica.json', 'ejemplo2-maquiladora.json', 'ejemplo3-central.json']) {
      const layout = layoutDeFixture(archivo);
      for (const bloque of layout.bloques) {
        expect(Number.isFinite(bloque.fontSize)).toBe(true);
        expect(bloque.fontSize).toBeGreaterThanOrEqual(9);
        tamanos.add(bloque.fontSize);
      }
    }
    expect(tamanos.size).toBeGreaterThanOrEqual(1);
  });
});

describe('bfpLayout · personalización del diseño (DA-BFP-10/RB-BFP-18)', () => {
  it('disenoEfectivo devuelve los defaults exactos cuando no hay parcial', () => {
    expect(disenoEfectivo()).toEqual(DISENO_POR_DEFECTO);
    expect(DISENO_POR_DEFECTO).toEqual({
      color_linea: '#000000',
      estilo_cuadro: 'recto',
      fuente: 'Arial',
      color_fuente: '#000000',
      tamano_texto: 'auto',
    });
    expect(disenoEfectivo({ color_linea: '#1FA97A' })).toEqual({
      ...DISENO_POR_DEFECTO,
      color_linea: '#1FA97A',
    });
  });

  it('por defecto: líneas negras, cuadros rectos, Arial y texto negro', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');
    expect(layout.diseno).toEqual(DISENO_POR_DEFECTO);
    expect(layout.encabezado.fontFamily).toBe('Arial');
    expect(layout.encabezado.colorTexto).toBe('#000000');
    expect(layout.corrientes.every((corriente) => corriente.color === '#000000')).toBe(true);
    expect(layout.bloques.every((bloque) => bloque.rx === 0 && bloque.sombra === false)).toBe(true);
  });

  it('cambiar color de línea afecta a todas las corrientes', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json', { color_linea: '#1FA97A' });
    expect(layout.corrientes.every((corriente) => corriente.color === '#1FA97A')).toBe(true);
    expect(layout.diseno.color_linea).toBe('#1FA97A');
  });

  it('el estilo redondeado aplica rx > 0 sin sombra', () => {
    const redondeado = layoutDeFixture('ejemplo1-quimica.json', { estilo_cuadro: 'redondeado' });
    expect(redondeado.bloques.every((bloque) => bloque.rx > 0 && bloque.sombra === false)).toBe(true);
  });

  it('el estilo sombra activa la sombra de los bloques', () => {
    const sombra = layoutDeFixture('ejemplo1-quimica.json', { estilo_cuadro: 'sombra' });
    expect(sombra.bloques.every((bloque) => bloque.sombra === true)).toBe(true);
  });

  it('fuente y color de fuente se aplican al encabezado y a los bloques', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json', {
      fuente: 'Georgia',
      color_fuente: '#2E3A46',
    });
    expect(layout.encabezado.fontFamily).toBe('Georgia');
    expect(layout.encabezado.colorTexto).toBe('#2E3A46');
    expect(layout.diseno.fuente).toBe('Georgia');
    expect(layout.diseno.color_fuente).toBe('#2E3A46');
  });

  it('la información obligatoria se conserva con cualquier diseño (RB-BFP-17)', () => {
    const personalizado = layoutDeFixture('ejemplo1-quimica.json', {
      color_linea: '#1FA97A',
      estilo_cuadro: 'redondeado',
      fuente: 'Georgia',
      color_fuente: '#2E3A46',
    });
    expect(personalizado.bloques).toHaveLength(10);
    expect(personalizado.columnas).toHaveLength(6);
    for (const bloque of personalizado.bloques) {
      expect(bloque.codigo).toMatch(/^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$/);
      expect(NUMERO_CATEGORIA.has(bloque.cat_bloque)).toBe(true);
    }
    for (const corriente of personalizado.corrientes) {
      expect(corriente.etiqueta.texto).toContain('m³/d');
    }
  });
});

describe('bfpLayout · legibilidad: sin colisiones de etiquetas (RB-BFP-19)', () => {
  it('los 3 fixtures: 0 solapes y 0 cruces etiqueta↔línea (margen 3, margenLinea 2.5)', () => {
    for (const archivo of ['ejemplo1-quimica.json', 'ejemplo2-maquiladora.json', 'ejemplo3-central.json']) {
      const layout = layoutDeFixture(archivo);
      const colisiones = detectarColisionesEtiquetas(layout, 3, 2.5);
      const porTipo = (tipo: string) => colisiones.filter((colision) => colision.tipo === tipo);
      expect(
        porTipo('etiqueta-bloque'),
        `${archivo} etiqueta↔bloque: ${JSON.stringify(porTipo('etiqueta-bloque').slice(0, 5))}`,
      ).toEqual([]);
      expect(
        porTipo('etiqueta-etiqueta'),
        `${archivo} etiqueta↔etiqueta: ${JSON.stringify(porTipo('etiqueta-etiqueta').slice(0, 5))}`,
      ).toEqual([]);
      expect(
        porTipo('etiqueta-linea'),
        `${archivo} etiqueta↔línea: ${JSON.stringify(porTipo('etiqueta-linea').slice(0, 5))}`,
      ).toEqual([]);
    }
  });

  it('asociación correcta en los 3 fixtures: propia ≤ 16 px y estrictamente menor que cualquier ajena', () => {
    for (const archivo of ['ejemplo1-quimica.json', 'ejemplo2-maquiladora.json', 'ejemplo3-central.json']) {
      const layout = layoutDeFixture(archivo);
      const malAsociadas = detectarColisionesEtiquetas(layout, 3, 1.5).filter(
        (colision) => colision.tipo === 'asociacion',
      );
      expect(
        malAsociadas,
        `${archivo} mal asociadas: ${JSON.stringify(malAsociadas.slice(0, 5))}`,
      ).toEqual([]);
    }
  });

  it('un fan-out (1 origen→5) y un fan-in EVA (3 entradas) sin colisiones de etiquetas', () => {
    const proyecto: ProyectoLayout = {
      empresa: 'QA Layout fan-out/fan-in',
      planta: null,
      descripcion_proceso: 'Diagrama de Bloques de Agua',
      anio_base: 2026,
      periodo: '300 días',
      unidad: 'm3/d',
      version: 1,
      responsable: 'QA Layout',
    };

    // Fan-out: CAP-01 alimenta 5 procesos y todo converge en TRA-01 → EVA-01.
    const bloquesFanOut = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma de red municipal'),
      bloqueDePrueba(2, 'PRO-01', 4, 'Reactores de síntesis'),
      bloqueDePrueba(3, 'PRO-02', 4, 'Torres de enfriamiento'),
      bloqueDePrueba(4, 'PRO-03', 4, 'Servicios generales'),
      bloqueDePrueba(5, 'PRO-04', 4, 'Sala de calderas'),
      bloqueDePrueba(6, 'PRO-05', 4, 'Lavado de piezas'),
      bloqueDePrueba(7, 'TRA-01', 5, 'PTAR de proceso'),
      bloqueDePrueba(8, 'EVA-01', 6, 'Descarga cuerpo receptor'),
    ];
    const corrientesFanOut = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 500, origenTexto: 'Red municipal' }),
      ...[2, 3, 4, 5, 6].map((destino) =>
        corrienteDePrueba({ id: destino, tipo: 'salida_bloque', origen: 1, destino, caudal: 100 }),
      ),
      corrienteDePrueba({ id: 7, tipo: 'salida_bloque', origen: 2, destino: 7, caudal: 100 }),
      corrienteDePrueba({ id: 8, tipo: 'salida_bloque', origen: 3, destino: 7, caudal: 100 }),
      corrienteDePrueba({ id: 9, tipo: 'salida_bloque', origen: 4, destino: 7, caudal: 100 }),
      corrienteDePrueba({ id: 10, tipo: 'salida_bloque', origen: 5, destino: 7, caudal: 100 }),
      corrienteDePrueba({ id: 11, tipo: 'salida_bloque', origen: 6, destino: 7, caudal: 100 }),
      corrienteDePrueba({ id: 12, tipo: 'salida_bloque', origen: 7, destino: 8, caudal: 500 }),
      corrienteDePrueba({ id: 13, tipo: 'salida_sistema', origen: 8, caudal: 500, destinoTexto: 'Descarga al cuerpo receptor' }),
    ];
    const fanOut = calcularLayout({ proyecto, bloques: bloquesFanOut, corrientes: corrientesFanOut, fecha: FECHA_FIJA });
    expect(
      detectarColisionesEtiquetas(fanOut, 3, 2.5),
      JSON.stringify(detectarColisionesEtiquetas(fanOut, 3, 2.5).slice(0, 5)),
    ).toEqual([]);

    // Fan-in: 3 entradas a EVA-01 (PRE-01, TRA-01 y PRO-01) y fan-out de PRE-01.
    const bloquesFanIn = [
      bloqueDePrueba(1, 'CAP-01', 1, 'Toma de red municipal'),
      bloqueDePrueba(2, 'PRE-01', 3, 'Filtración y suavizado'),
      bloqueDePrueba(3, 'PRO-01', 4, 'Reactores de síntesis'),
      bloqueDePrueba(4, 'TRA-01', 5, 'PTAR de proceso'),
      bloqueDePrueba(5, 'EVA-01', 6, 'Descarga cuerpo receptor'),
    ];
    const corrientesFanIn = [
      corrienteDePrueba({ id: 1, tipo: 'entrada_externa', destino: 1, caudal: 300, origenTexto: 'Red municipal' }),
      corrienteDePrueba({ id: 2, tipo: 'salida_bloque', origen: 1, destino: 2, caudal: 300 }),
      corrienteDePrueba({ id: 3, tipo: 'salida_bloque', origen: 2, destino: 3, caudal: 150 }),
      corrienteDePrueba({ id: 4, tipo: 'salida_bloque', origen: 2, destino: 5, caudal: 50 }),
      corrienteDePrueba({ id: 5, tipo: 'salida_bloque', origen: 3, destino: 4, caudal: 100 }),
      corrienteDePrueba({ id: 6, tipo: 'perdida_evap', origen: 3, caudal: 50, destinoTexto: 'Evaporación' }),
      corrienteDePrueba({ id: 7, tipo: 'salida_bloque', origen: 4, destino: 5, caudal: 100 }),
      corrienteDePrueba({ id: 8, tipo: 'salida_sistema', origen: 5, caudal: 150, destinoTexto: 'Descarga al cuerpo receptor' }),
    ];
    const fanIn = calcularLayout({ proyecto, bloques: bloquesFanIn, corrientes: corrientesFanIn, fecha: FECHA_FIJA });
    expect(
      detectarColisionesEtiquetas(fanIn, 3, 2.5),
      JSON.stringify(detectarColisionesEtiquetas(fanIn, 3, 2.5).slice(0, 5)),
    ).toEqual([]);
  });

  it('la detección sí reporta solapes y cruces forzados (control positivo)', () => {
    const layout = layoutDeFixture('ejemplo1-quimica.json');

    // Solape etiqueta↔bloque forzado.
    const forzadoBloque: LayoutBFD = JSON.parse(JSON.stringify(layout));
    const etiquetaBloque = forzadoBloque.corrientes[0].etiqueta;
    etiquetaBloque.x = forzadoBloque.bloques[0].x + 2;
    etiquetaBloque.y = forzadoBloque.bloques[0].y + 2;
    expect(
      detectarColisionesEtiquetas(forzadoBloque, 0).some((colision) => colision.tipo === 'etiqueta-bloque'),
    ).toBe(true);

    // Etiqueta↔línea forzado: la etiqueta se coloca sobre un segmento propio.
    const forzadoLinea: LayoutBFD = JSON.parse(JSON.stringify(layout));
    const corrienteLinea = forzadoLinea.corrientes.find((corriente) => corriente.puntos.length >= 2);
    expect(corrienteLinea).toBeTruthy();
    const punto = corrienteLinea!.puntos[0];
    corrienteLinea!.etiqueta.x = punto.x;
    corrienteLinea!.etiqueta.y = punto.y;
    expect(
      detectarColisionesEtiquetas(forzadoLinea, 0, 2).some((colision) => colision.tipo === 'etiqueta-linea'),
    ).toBe(true);

    // Asociación forzada: la etiqueta se aleja de su línea y se pega a otra.
    const forzadoAsociacion: LayoutBFD = JSON.parse(JSON.stringify(layout));
    const etiquetaAsociacion = forzadoAsociacion.corrientes[0].etiqueta;
    const corrienteAjena = forzadoAsociacion.corrientes[forzadoAsociacion.corrientes.length - 1];
    const puntoAjeno = corrienteAjena.puntos[corrienteAjena.puntos.length - 1];
    etiquetaAsociacion.x = puntoAjeno.x - 5;
    etiquetaAsociacion.y = puntoAjeno.y - 5;
    expect(
      detectarColisionesEtiquetas(forzadoAsociacion, 0, 0).some(
        (colision) => colision.tipo === 'asociacion',
      ),
    ).toBe(true);
  });
});
