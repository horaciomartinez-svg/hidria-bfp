/**
 * SnapFlowH2O — Pruebas D1/API de la fase P3: verificación completa y candado
 * =============================================================================
 * Contrato vinculante: docs/00/API-P3.md §1 y ADR-010 §C1–C2.
 * La respuesta P1/P2 de `/verificar` se conserva y se añaden:
 *   - checklist de 10 puntos (estado, criterio, automático, detalle),
 *   - resumen_checklist {pasa,falla,manual,no_aplica},
 *   - motivos_no_exportable [{codigo,mensaje}].
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import {
  crearApi,
  assertStatus,
  limpiarProyectosDeEmpresas,
  borrarProyectoSilencioso,
} from '../support/api-client.mjs';
import { FIXTURES, cargarFixture, cargarFixtureEnApi } from '../support/fixtures.mjs';

const BASE = process.env.BFP_TEST_BASE_URL;
if (!BASE) {
  throw new Error('Falta BFP_TEST_BASE_URL. Ejecuta las pruebas con "npm run test:d1".');
}

const api = crearApi(BASE);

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
const AUTOMATICOS = [true, true, true, true, true, true, false, true, false, true];
const CODIGOS_MOTIVO = new Set([
  'sin_responsable',
  'balance_incumplido',
  'hallazgos_error',
  'sin_datos',
  'checklist_falla',
]);

const EMPRESAS = [...FIXTURES.map((fixture) => fixture.empresa), 'QA-P3 Checklist', 'QA-P3 Candado'];

async function limpiar() {
  await limpiarProyectosDeEmpresas(api, EMPRESAS);
}

function verificar(proyectoId) {
  return api(`/api/proyectos/${proyectoId}/verificar`, { method: 'POST' });
}

async function crearProyecto(empresa, overrides = {}) {
  const respuesta = await api('/api/proyectos', {
    method: 'POST',
    body: {
      empresa,
      anio_base: 2026,
      periodo: '300 días de operación/año',
      unidad: 'm3/d',
      responsable: 'QA P3 (responsable de prueba)',
      ...overrides,
    },
  });
  assertStatus(respuesta, 201, `POST proyecto (${empresa})`);
  return respuesta.json.proyecto;
}

async function crearBloque(proyectoId, input) {
  const respuesta = await api(`/api/proyectos/${proyectoId}/bloques`, { method: 'POST', body: input });
  assertStatus(respuesta, 201, `POST bloque ${input.codigo}`);
  return respuesta.json.bloque;
}

async function crearCorriente(proyectoId, input) {
  const respuesta = await api(`/api/proyectos/${proyectoId}/corrientes`, { method: 'POST', body: input });
  assertStatus(respuesta, 201, `POST corriente ${input.tipo}`);
  return respuesta.json.corriente;
}

function assertChecklist(valor, etiqueta) {
  assert.ok(Array.isArray(valor), `${etiqueta}: falta el arreglo checklist`);
  assert.equal(valor.length, 10, `${etiqueta}: el checklist debe tener 10 puntos`);
  assert.deepEqual(valor.map((punto) => punto.numero), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(valor.map((punto) => punto.punto), TITULOS_OFICIALES);
  for (const punto of valor) {
    assert.ok(['pasa', 'falla', 'manual', 'no_aplica'].includes(punto.estado), `${etiqueta}: estado inválido en punto ${punto.numero}`);
    assert.equal(typeof punto.criterio, 'string', `${etiqueta}: falta criterio en punto ${punto.numero}`);
    assert.ok(punto.criterio.length > 10, `${etiqueta}: criterio vacío en punto ${punto.numero}`);
    assert.equal(typeof punto.detalle, 'string', `${etiqueta}: falta detalle en punto ${punto.numero}`);
    assert.ok(punto.detalle.length > 0, `${etiqueta}: detalle vacío en punto ${punto.numero}`);
    assert.equal(typeof punto.automatico, 'boolean', `${etiqueta}: automatico inválido en punto ${punto.numero}`);
    assert.equal(typeof punto.clave, 'string', `${etiqueta}: falta clave en punto ${punto.numero}`);
  }
}

after(async () => {
  await limpiar();
});

// ---------------------------------------------------------------------------
// Los 3 fixtures del Instructivo con el checklist completo
// ---------------------------------------------------------------------------

describe('API-P3 §1 · /verificar con checklist en los 3 fixtures', () => {
  before(async () => {
    await limpiar();
  });

  for (const definicion of FIXTURES) {
    test(`${definicion.id}: checklist [pasa×6, manual, pasa, manual, pasa] y resumen 8/0/2/0`, async () => {
      const fixture = cargarFixture(definicion.archivo);
      const { proyectoId } = await cargarFixtureEnApi(api, fixture);
      try {
        const respuesta = await verificar(proyectoId);
        assertStatus(respuesta, 200, `POST verificar (${definicion.id})`);
        const cuerpo = respuesta.json;

        // La respuesta P1/P2 se conserva.
        assert.equal(cuerpo.valido, true, `${definicion.id}: debe ser válido`);
        assert.equal(cuerpo.exportable, true, `${definicion.id}: debe ser exportable (responsable presente)`);
        assert.equal(cuerpo.balance_global?.cierra, true);
        assert.ok(Array.isArray(cuerpo.bloques) && cuerpo.bloques.length >= definicion.bloques);
        assert.ok(Array.isArray(cuerpo.hallazgos));
        assert.ok(Array.isArray(cuerpo.advertencias));
        assert.equal(cuerpo.grafo?.columnas?.length, 6);

        // Checklist completo y estados esperados.
        assertChecklist(cuerpo.checklist, definicion.id);
        assert.deepEqual(cuerpo.checklist.map((punto) => punto.estado), ESTADOS_ESPERADOS);
        assert.deepEqual(cuerpo.checklist.map((punto) => punto.automatico), AUTOMATICOS);
        assert.deepEqual(cuerpo.resumen_checklist, { pasa: 8, falla: 0, manual: 2, no_aplica: 0 });
        assert.deepEqual(cuerpo.motivos_no_exportable, []);
      } finally {
        await borrarProyectoSilencioso(api, proyectoId);
      }
    });
  }

  test('el punto 3 justifica I-01 como aviso y el punto 7 muestra conteos', async () => {
    const fixture = cargarFixture('ejemplo1-quimica.json');
    const { proyectoId } = await cargarFixtureEnApi(api, fixture);
    try {
      const respuesta = await verificar(proyectoId);
      assertStatus(respuesta, 200, 'POST verificar');
      const punto3 = respuesta.json.checklist.find((punto) => punto.numero === 3);
      assert.equal(punto3.estado, 'pasa');
      assert.match(punto3.detalle, /I-01|palabra|2[–-]5/i);
      const punto7 = respuesta.json.checklist.find((punto) => punto.numero === 7);
      assert.equal(punto7.estado, 'manual');
      assert.ok(punto7.detalle.length > 0);
    } finally {
      await borrarProyectoSilencioso(api, proyectoId);
    }
  });

  test('los detalles declaran el alcance real (no prometen exhaustividad absoluta) y PDF/editable al exportar', async () => {
    const fixture = cargarFixture('ejemplo1-quimica.json');
    const { proyectoId } = await cargarFixtureEnApi(api, fixture);
    try {
      const respuesta = await verificar(proyectoId);
      assertStatus(respuesta, 200, 'POST verificar');
      const porNumero = (numero) => respuesta.json.checklist.find((punto) => punto.numero === numero);

      const frontera = porNumero(1);
      assert.match(frontera.detalle, /declarad|alcance|captur|rotulad|modelo/i);
      assert.doesNotMatch(frontera.detalle, /todas las corrientes externas/i);

      const entradasSalidas = porNumero(4);
      assert.match(entradasSalidas.detalle, /declarad|alcance|captur|modelo|registrad/i);
      assert.doesNotMatch(entradasSalidas.detalle, /todas las salidas/i);

      const control = porNumero(10);
      assert.match(control.detalle, /export|PDF|editable/i);

      // Los puntos manuales nunca se convierten en `pasa` por declaración.
      assert.equal(porNumero(7).estado, 'manual');
      assert.equal(porNumero(9).estado, 'manual');
    } finally {
      await borrarProyectoSilencioso(api, proyectoId);
    }
  });
});

// ---------------------------------------------------------------------------
// Proyecto pequeño: casos de fallo y candado
// ---------------------------------------------------------------------------

describe('API-P3 §1.2 · candado de exportación y motivos', () => {
  before(async () => {
    await limpiar();
  });

  test('sin responsable: valido=true, exportable=false y motivo sin_responsable', async () => {
    const proyecto = await crearProyecto('QA-P3 Candado', { responsable: null, frontera_sistema: 'De la toma a la descarga' });
    try {
      const cap = await crearBloque(proyecto.id, { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red municipal' });
      const pro = await crearBloque(proyecto.id, { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' });
      await crearCorriente(proyecto.id, {
        tipo: 'entrada_externa', origen_bloque_id: null, origen_texto: 'Red municipal',
        destino_bloque_id: cap.id, caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Medidor de red',
      });
      await crearCorriente(proyecto.id, {
        tipo: 'salida_bloque', origen_bloque_id: cap.id, destino_bloque_id: pro.id,
        caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Medidor interno',
      });
      await crearCorriente(proyecto.id, {
        tipo: 'perdida_evap', origen_bloque_id: pro.id, destino_bloque_id: null,
        destino_texto: 'Evaporación', caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Bitácora',
      });

      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'verificar sin responsable');
      assert.equal(respuesta.json.valido, true);
      assert.equal(respuesta.json.exportable, false);
      assert.equal(respuesta.json.checklist.find((punto) => punto.numero === 10).estado, 'falla');
      const motivos = respuesta.json.motivos_no_exportable;
      assert.ok(Array.isArray(motivos) && motivos.length > 0);
      for (const motivo of motivos) {
        assert.equal(typeof motivo.codigo, 'string');
        assert.equal(typeof motivo.mensaje, 'string');
        assert.ok(CODIGOS_MOTIVO.has(motivo.codigo), `código de motivo inesperado: ${motivo.codigo}`);
      }
      assert.ok(motivos.some((motivo) => motivo.codigo === 'sin_responsable'));
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });

  test('balance roto: valido=false, exportable=false, punto 6 falla y motivo balance_incumplido', async () => {
    const proyecto = await crearProyecto('QA-P3 Candado', { frontera_sistema: 'De la toma a la descarga' });
    try {
      const cap = await crearBloque(proyecto.id, { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red municipal' });
      const pro = await crearBloque(proyecto.id, { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' });
      await crearCorriente(proyecto.id, {
        tipo: 'entrada_externa', origen_bloque_id: null, origen_texto: 'Red municipal',
        destino_bloque_id: cap.id, caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Medidor de red',
      });
      await crearCorriente(proyecto.id, {
        tipo: 'salida_bloque', origen_bloque_id: cap.id, destino_bloque_id: pro.id,
        caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Medidor interno',
      });
      await crearCorriente(proyecto.id, {
        tipo: 'perdida_evap', origen_bloque_id: pro.id, destino_bloque_id: null,
        destino_texto: 'Evaporación', caudal: 50, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Bitácora',
      });

      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'verificar balance roto');
      assert.equal(respuesta.json.valido, false);
      assert.equal(respuesta.json.exportable, false);
      assert.equal(respuesta.json.checklist.find((punto) => punto.numero === 6).estado, 'falla');
      const motivos = respuesta.json.motivos_no_exportable;
      assert.ok(motivos.some((motivo) => motivo.codigo === 'balance_incumplido'));
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });

  test('H-01 checklist-only falla (sin frontera): grafo válido pero exportable=false y motivo checklist_falla', async () => {
    const proyecto = await crearProyecto('QA-P3 Checklist', { frontera_sistema: null });
    try {
      const cap = await crearBloque(proyecto.id, { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red municipal' });
      const pro = await crearBloque(proyecto.id, { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' });
      await crearCorriente(proyecto.id, {
        tipo: 'entrada_externa', origen_bloque_id: null, origen_texto: 'Red municipal',
        destino_bloque_id: cap.id, caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Medidor de red',
      });
      await crearCorriente(proyecto.id, {
        tipo: 'salida_bloque', origen_bloque_id: cap.id, destino_bloque_id: pro.id,
        caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Medidor interno',
      });
      await crearCorriente(proyecto.id, {
        tipo: 'perdida_evap', origen_bloque_id: pro.id, destino_bloque_id: null,
        destino_texto: 'Evaporación', caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Bitácora',
      });

      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'verificar sin frontera');
      // El grafo sigue siendo válido; el candado P3 lo cierra el checklist.
      assert.equal(respuesta.json.valido, true);
      assert.equal(respuesta.json.exportable, false);
      assert.equal(respuesta.json.checklist.find((punto) => punto.numero === 1).estado, 'falla');
      assert.equal(respuesta.json.checklist.find((punto) => punto.numero === 10).estado, 'pasa');
      const motivos = respuesta.json.motivos_no_exportable;
      assert.ok(motivos.some((motivo) => motivo.codigo === 'checklist_falla'));
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });

  test('un proyecto vacío responde con checklist completo y no exportable', async () => {
    const proyecto = await crearProyecto('QA-P3 Checklist', { frontera_sistema: null });
    try {
      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'verificar proyecto vacío');
      assertChecklist(respuesta.json.checklist, 'proyecto vacío');
      assert.equal(respuesta.json.exportable, false);
      assert.ok(respuesta.json.motivos_no_exportable.length > 0);
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });

  test('la respuesta P1/P2 sigue intacta (grafo, bloques, balance y hallazgos)', async () => {
    const proyecto = await crearProyecto('QA-P3 Checklist', { frontera_sistema: 'De la toma a la descarga' });
    try {
      const cap = await crearBloque(proyecto.id, { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red municipal' });
      const pro = await crearBloque(proyecto.id, { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' });
      await crearCorriente(proyecto.id, {
        tipo: 'entrada_externa', origen_bloque_id: null, origen_texto: 'Red municipal',
        destino_bloque_id: cap.id, caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Medidor de red',
      });
      await crearCorriente(proyecto.id, {
        tipo: 'salida_bloque', origen_bloque_id: cap.id, destino_bloque_id: pro.id,
        caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Medidor interno',
      });
      await crearCorriente(proyecto.id, {
        tipo: 'perdida_evap', origen_bloque_id: pro.id, destino_bloque_id: null,
        destino_texto: 'Evaporación', caudal: 100, unidad: 'm3/d', es_estimado: false, fuente_dato: 'Bitácora',
      });

      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'verificar P1/P2');
      assert.equal(respuesta.json.grafo.columnas.length, 6);
      assert.equal(respuesta.json.bloques.length, 2);
      assert.equal(respuesta.json.balance_global.entradas_m3d, 100);
      assert.equal(respuesta.json.balance_global.salidas_m3d, 100);
      assert.equal(respuesta.json.balance_global.cierra, true);
      assert.ok(Array.isArray(respuesta.json.hallazgos));
      assert.ok(Array.isArray(respuesta.json.advertencias));
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });
});
