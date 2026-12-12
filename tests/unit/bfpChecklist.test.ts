/**
 * Pruebas unitarias — bfpChecklist (verificación §8.1 del Instructivo, P3)
 * =============================================================================
 * Contrato: docs/00/API-P3.md §1 y ADR-010 §C1–C2.
 * Puntos oficiales: Tabla 6 del Instructivo SRHDS §8.1 (10 puntos, sin reordenar).
 *
 * El módulo es puro: recibe el proyecto y las filas de bloques/corrientes (API)
 * más la verificación de `bfpGraph` y devuelve los 10 puntos con estado,
 * criterio, automatización y detalle verificable.
 */

import { describe, expect, it } from 'vitest';

import {
  ESTADOS_CHECKLIST,
  evaluarChecklist,
  motivosNoExportable,
  type PuntoChecklist,
} from '../../src/lib/bfpChecklist';
import { validarBFD } from '../../src/lib/bfpGraph';
import { fixtureAEntidades } from './helpers/entidades';

const TITULOS_OFICIALES = [
  'Frontera del sistema',
  'Categorías',
  'Código y nombre',
  'Entradas y salidas',
  'Unidad y periodo',
  'Cierre por bloque',
  'Pérdidas y consumos',
  'Trazabilidad del dato',
  'Correspondencia documental',
  'Control documental',
];

const ESTADOS_ESPERADOS = [
  'pasa',
  'pasa',
  'pasa',
  'pasa',
  'pasa',
  'pasa',
  'manual',
  'pasa',
  'manual',
  'pasa',
];

const AUTOMATICOS_ESPERADOS = [true, true, true, true, true, true, false, true, false, true];

function estado(entidades: ReturnType<typeof fixtureAEntidades>) {
  const verificacion = validarBFD(
    entidades.proyecto,
    entidades.bloques,
    entidades.corrientes,
  );
  const checklist = evaluarChecklist(
    entidades.proyecto,
    entidades.bloques,
    entidades.corrientes,
    verificacion,
  );
  return { ...entidades, verificacion, checklist };
}

function fixture(archivo: string) {
  return estado(fixtureAEntidades(archivo));
}

function punto(checklist: PuntoChecklist[], numero: number): PuntoChecklist {
  const encontrado = checklist.find((candidato) => candidato.numero === numero);
  expect(encontrado, `falta el punto ${numero} del checklist`).toBeTruthy();
  return encontrado!;
}

/** Copia mutable de un fixture para inyectar casos de fallo. */
function copiaModificable(archivo: string) {
  const entidades = fixtureAEntidades(archivo);
  const proyecto = { ...entidades.proyecto };
  const bloques = entidades.bloques.map((bloque) => ({ ...bloque }));
  const corrientes = entidades.corrientes.map((corriente) => ({ ...corriente }));
  return { proyecto, bloques, corrientes };
}

function evaluar(proyecto: any, bloques: any[], corrientes: any[]) {
  const verificacion = validarBFD(proyecto, bloques, corrientes);
  const checklist = evaluarChecklist(proyecto, bloques, corrientes, verificacion);
  return { verificacion, checklist };
}

describe('bfpChecklist · los 10 puntos del Instructivo §8.1', () => {
  it('expone exactamente los 10 puntos oficiales, en orden y con criterio', () => {
    const { checklist } = fixture('ejemplo1-quimica.json');
    expect(checklist).toHaveLength(10);
    expect(checklist.map((candidato) => candidato.numero)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(checklist.map((candidato) => candidato.punto)).toEqual(TITULOS_OFICIALES);
    for (const candidato of checklist) {
      expect(candidato.criterio.trim().length, `punto ${candidato.numero} sin criterio`).toBeGreaterThan(10);
      expect(candidato.detalle.trim().length, `punto ${candidato.numero} sin detalle`).toBeGreaterThan(0);
      expect(ESTADOS_CHECKLIST).toContain(candidato.estado);
      expect(typeof candidato.automatico).toBe('boolean');
    }
    expect(checklist.map((candidato) => candidato.automatico)).toEqual(AUTOMATICOS_ESPERADOS);
    // Los puntos manuales 7 y 9 no son verdes automáticos (R-6).
    expect(punto(checklist, 7).estado).toBe('manual');
    expect(punto(checklist, 9).estado).toBe('manual');
    expect(punto(checklist, 7).automatico).toBe(false);
    expect(punto(checklist, 9).automatico).toBe(false);
  });

  it('acepta el estado no_aplica en el contrato (aunque P3 no lo emita)', () => {
    expect(ESTADOS_CHECKLIST).toEqual(['pasa', 'falla', 'manual', 'no_aplica']);
  });
});

describe('bfpChecklist · estados esperados de los 3 fixtures del Instructivo', () => {
  for (const archivo of [
    'ejemplo1-quimica.json',
    'ejemplo2-maquiladora.json',
    'ejemplo3-central.json',
  ]) {
    it(`${archivo}: [pasa,pasa,pasa,pasa,pasa,pasa,manual,pasa,manual,pasa]`, () => {
      const { checklist } = fixture(archivo);
      expect(checklist.map((candidato) => candidato.estado)).toEqual(ESTADOS_ESPERADOS);
      const resumen = {
        pasa: checklist.filter((candidato) => candidato.estado === 'pasa').length,
        falla: checklist.filter((candidato) => candidato.estado === 'falla').length,
        manual: checklist.filter((candidato) => candidato.estado === 'manual').length,
        no_aplica: checklist.filter((candidato) => candidato.estado === 'no_aplica').length,
      };
      expect(resumen).toEqual({ pasa: 8, falla: 0, manual: 2, no_aplica: 0 });
    });
  }

  it('el punto 3 justifica I-01 como aviso (nombres de 1 palabra), no como falla', () => {
    const { checklist } = fixture('ejemplo1-quimica.json');
    const codigoNombre = punto(checklist, 3);
    expect(codigoNombre.estado).toBe('pasa');
    expect(codigoNombre.detalle).toMatch(/I-01|palabra|2[–-]5/i);
  });

  it('los detalles dicen el alcance real: exhaustividad declarativa y PDF/editable al exportar', () => {
    // Ajuste de honestidad ratificado (ADR-010/API-P3): el modelo solo conoce
    // lo capturado, no puede afirmar «todas las corrientes/salidas».
    for (const archivo of [
      'ejemplo1-quimica.json',
      'ejemplo2-maquiladora.json',
      'ejemplo3-central.json',
    ]) {
      const { checklist } = fixture(archivo);
      const frontera = punto(checklist, 1);
      expect(frontera.detalle).toMatch(/declarad|alcance|captur|rotulad|modelo/i);
      expect(frontera.detalle).not.toMatch(/todas las corrientes externas/i);

      const entradasSalidas = punto(checklist, 4);
      expect(entradasSalidas.detalle).toMatch(/declarad|alcance|captur|modelo|registrad/i);
      expect(entradasSalidas.detalle).not.toMatch(/todas las salidas/i);

      const control = punto(checklist, 10);
      expect(control.detalle).toMatch(/export|PDF|editable/i);

      // 7 y 9 son declarativos: siguen `manual`; marcar la casilla en la UI
      // solo habilita la exportación, no convierte el punto en verde (R-6).
      expect(punto(checklist, 7).estado).toBe('manual');
      expect(punto(checklist, 9).estado).toBe('manual');
    }
  });
});

describe('bfpChecklist · casos de fallo y motivos', () => {
  it('sin frontera_sistema el punto 1 falla (pero el grafo sigue válido)', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    proyecto.frontera_sistema = null;
    const { verificacion, checklist } = evaluar(proyecto, bloques, corrientes);
    expect(punto(checklist, 1).estado).toBe('falla');
    expect(verificacion.valido).toBe(true);
    expect(motivosNoExportable(proyecto, verificacion, checklist)).toContainEqual(
      expect.objectContaining({ codigo: 'checklist_falla' }),
    );
  });

  it('sin entrada_externa ni salida externa el punto 1 falla', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    const filtradas = corrientes.filter(
      (corriente) =>
        corriente.tipo !== 'entrada_externa' &&
        corriente.tipo !== 'salida_sistema' &&
        corriente.tipo !== 'perdida_evap' &&
        corriente.tipo !== 'retiro_lodos',
    );
    const { checklist } = evaluar(proyecto, bloques, filtradas);
    expect(punto(checklist, 1).estado).toBe('falla');
  });

  it('un bloque sin entrada/salida hace fallar el punto 4 (RB-BFP-5)', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    const cap02 = bloques.find((bloque) => bloque.codigo === 'CAP-02')!;
    const sinCap02 = corrientes.filter(
      (corriente) =>
        corriente.origen_bloque_id !== cap02.id && corriente.destino_bloque_id !== cap02.id,
    );
    const { checklist } = evaluar(proyecto, bloques, sinCap02);
    expect(punto(checklist, 4).estado).toBe('falla');
  });

  it('un balance incumplido hace fallar el punto 6 y bloquea exportar por balance_incumplido', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    const perdida = corrientes.find(
      (corriente) => corriente.tipo === 'perdida_evap' && corriente.caudal_m3d >= 100,
    )!;
    perdida.caudal_m3d = 10; // rompe el balance del bloque (Δ% ≥ 5)
    const { verificacion, checklist } = evaluar(proyecto, bloques, corrientes);
    expect(verificacion.valido).toBe(false);
    expect(punto(checklist, 6).estado).toBe('falla');
    const motivos = motivosNoExportable(proyecto, verificacion, checklist);
    expect(motivos.some((motivo) => motivo.codigo === 'balance_incumplido')).toBe(true);
  });

  it('un caudal medido sin fuente_dato hace fallar el punto 8 (R-5)', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    corrientes[0].fuente_dato = null;
    const { checklist } = evaluar(proyecto, bloques, corrientes);
    expect(punto(checklist, 8).estado).toBe('falla');
  });

  it('un caudal estimado sin metodo_estimacion hace fallar el punto 8 (R-5/RB-BFP-7)', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    corrientes[0].es_estimado = true;
    corrientes[0].metodo_estimacion = null;
    const { checklist } = evaluar(proyecto, bloques, corrientes);
    expect(punto(checklist, 8).estado).toBe('falla');
  });

  it('sin responsable el punto 10 falla, el grafo conserva valido y motivo sin_responsable', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    proyecto.responsable = null;
    const { verificacion, checklist } = evaluar(proyecto, bloques, corrientes);
    expect(verificacion.valido).toBe(true);
    expect(verificacion.exportable).toBe(false);
    expect(punto(checklist, 10).estado).toBe('falla');
    const motivos = motivosNoExportable(proyecto, verificacion, checklist);
    expect(motivos.some((motivo) => motivo.codigo === 'sin_responsable')).toBe(true);
  });

  it('una categoría fuera de 1–6 hace fallar el punto 2', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    bloques[0].cat_bloque = 7;
    const { checklist } = evaluar(proyecto, bloques, corrientes);
    expect(punto(checklist, 2).estado).toBe('falla');
  });

  it('un código duplicado hace fallar el punto 3', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    bloques[1].codigo = bloques[0].codigo;
    const { checklist } = evaluar(proyecto, bloques, corrientes);
    expect(punto(checklist, 3).estado).toBe('falla');
  });

  it('nombre de una sola palabra es aviso I-01: el punto 3 pasa, no falla', () => {
    const { proyecto, bloques, corrientes } = copiaModificable('ejemplo1-quimica.json');
    bloques[0].nombre_bloque = 'PTAR';
    const { checklist } = evaluar(proyecto, bloques, corrientes);
    expect(punto(checklist, 3).estado).toBe('pasa');
    expect(punto(checklist, 3).detalle).toMatch(/I-01|palabra/i);
  });

  it('los 3 fixtures con responsable no tienen motivos de bloqueo', () => {
    for (const archivo of [
      'ejemplo1-quimica.json',
      'ejemplo2-maquiladora.json',
      'ejemplo3-central.json',
    ]) {
      const { proyecto, verificacion, checklist } = fixture(archivo);
      expect(verificacion.exportable).toBe(true);
      expect(motivosNoExportable(proyecto, verificacion, checklist)).toEqual([]);
    }
  });

  it('un proyecto vacío no es exportable y aporta motivos', () => {
    const proyecto = {
      ...copiaModificable('ejemplo1-quimica.json').proyecto,
      responsable: 'QA',
      frontera_sistema: null,
    };
    const { verificacion, checklist } = evaluar(proyecto, [], []);
    expect(verificacion.valido).toBe(false);
    const motivos = motivosNoExportable(proyecto, verificacion, checklist);
    expect(motivos.length).toBeGreaterThan(0);
    expect(punto(checklist, 4).estado).toBe('pasa'); // sin bloques no hay bloque incompleto
    expect(punto(checklist, 1).estado).toBe('falla');
  });
});
