/**
 * SnapFlowH2O — Pruebas de la API P1 (D1 emulado)
 * =============================================================================
 * Contrato vinculante: docs/00/API-P1.md (extiende API-P0 sin romperlo).
 * ADR: ADR-007 (datos/API P1), ADR-008 (verificación), ADR-005 §P1.
 *
 * Se ejecuta a través de `scripts/test-d1.mjs` (`npm run test:d1`), que:
 *  - aplica 0001 + 0002 sobre `.wrangler/test-state`,
 *  - vuelca el esquema D1 a BFP_TEST_SCHEMA_FILE (evidencia de la migración),
 *  - levanta los servidores y pasa BFP_TEST_BASE_URL / token de prueba.
 *
 * Runner: `node --test` (sin framework). Cada describe crea y limpia su
 * propio proyecto; los archivos corren en serie (--test-concurrency=1).
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  crearApi,
  assertStatus,
  assertErrorJson,
  assertNumeroCercano,
  limpiarProyectosDeEmpresas,
  borrarProyectoSilencioso,
} from '../support/api-client.mjs';
import {
  FIXTURES,
  cargarFixture,
  cargarFixtureEnApi,
} from '../support/fixtures.mjs';

const BASE = process.env.BFP_TEST_BASE_URL;
const ARCHIVO_ESQUEMA = process.env.BFP_TEST_SCHEMA_FILE;
if (!BASE) {
  throw new Error(
    'Falta BFP_TEST_BASE_URL. Ejecuta las pruebas con "npm run test:d1" (scripts/test-d1.mjs).',
  );
}

const api = crearApi(BASE);

// Empresas de fixture de esta suite + las de los ejemplos del Instructivo.
const EMPRESAS_INSTRUCTIVO = FIXTURES.map((fixture) => fixture.empresa);
const EMPRESAS_P1 = [
  'QA-P1 Contadores',
  'QA-P1 Cascada',
  'QA-P1 Bloques',
  'QA-P1 Corrientes',
  'QA-P1 Validaciones',
] ;
const EMPRESAS_VERIFICAR = [
  'QA-P1 Verificar',
  'QA-P1 Balance',
  'QA-P1 Recirculacion',
  'QA-P1 Exportable',
];
const TODAS_LAS_EMPRESAS = [
  ...EMPRESAS_INSTRUCTIVO,
  ...EMPRESAS_P1,
  ...EMPRESAS_VERIFICAR,
];

async function limpiar() {
  await limpiarProyectosDeEmpresas(api, TODAS_LAS_EMPRESAS);
}

// ---------------------------------------------------------------------------
// Constructores de entidades vía API
// ---------------------------------------------------------------------------

const PROYECTO_BASE = {
  anio_base: 2026,
  periodo: '300 días',
  unidad: 'm3/d',
  responsable: 'QA P1 (responsable de prueba)',
};

async function crearProyecto(empresa, overrides = {}) {
  const respuesta = await api('/api/proyectos', {
    method: 'POST',
    body: { empresa, ...PROYECTO_BASE, ...overrides },
  });
  assertStatus(respuesta, 201, `POST /api/proyectos (${empresa})`);
  const proyecto = respuesta.json?.proyecto;
  assert.ok(proyecto?.id, `POST proyecto (${empresa}) sin proyecto.id`);
  return proyecto;
}

/** POST bloque sin exigir 201 (para probar advirtiendo/errores). */
function postBloque(proyectoId, input) {
  return api(`/api/proyectos/${proyectoId}/bloques`, { method: 'POST', body: input });
}

function putBloque(proyectoId, codigo, input) {
  return api(`/api/proyectos/${proyectoId}/bloques/${encodeURIComponent(codigo)}`, {
    method: 'PUT',
    body: input,
  });
}

function deleteBloque(proyectoId, codigo) {
  return api(`/api/proyectos/${proyectoId}/bloques/${encodeURIComponent(codigo)}`, {
    method: 'DELETE',
  });
}

async function crearBloque(proyectoId, input) {
  const respuesta = await postBloque(proyectoId, input);
  assertStatus(respuesta, 201, `POST bloque ${input.codigo ?? '(autogenerado)'}`);
  return respuesta.json?.bloque;
}

function postCorriente(proyectoId, input) {
  return api(`/api/proyectos/${proyectoId}/corrientes`, { method: 'POST', body: input });
}

function putCorriente(proyectoId, corrienteId, input) {
  return api(`/api/proyectos/${proyectoId}/corrientes/${corrienteId}`, {
    method: 'PUT',
    body: input,
  });
}

function deleteCorriente(proyectoId, corrienteId) {
  return api(`/api/proyectos/${proyectoId}/corrientes/${corrienteId}`, { method: 'DELETE' });
}

async function crearCorriente(proyectoId, input) {
  const respuesta = await postCorriente(proyectoId, input);
  assertStatus(respuesta, 201, `POST corriente ${input.tipo}`);
  return respuesta.json?.corriente;
}

function verificar(proyectoId) {
  return api(`/api/proyectos/${proyectoId}/verificar`, { method: 'POST' });
}

function corpusMinimo() {
  return {
    entrada: (destinoId, caudal = 100, extra = {}) => ({
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: destinoId,
      caudal,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor de red municipal (P1)',
      ...extra,
    }),
    interna: (origenId, destinoId, caudal) => ({
      tipo: 'salida_bloque',
      origen_bloque_id: origenId,
      destino_bloque_id: destinoId,
      caudal,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor interno (P1)',
    }),
    perdida: (origenId, caudal, destinoTexto = 'Evaporación') => ({
      tipo: 'perdida_evap',
      origen_bloque_id: origenId,
      destino_bloque_id: null,
      destino_texto: destinoTexto,
      caudal,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Bitácora de operación (P1)',
    }),
    salidaSistema: (origenId, caudal, destinoTexto) => ({
      tipo: 'salida_sistema',
      origen_bloque_id: origenId,
      destino_bloque_id: null,
      destino_texto: destinoTexto,
      caudal,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor de descarga (P1)',
    }),
    retiroLodos: (origenId, caudal, destinoTexto = 'Retiro a confinamiento autorizado') => ({
      tipo: 'retiro_lodos',
      origen_bloque_id: origenId,
      destino_bloque_id: null,
      destino_texto: destinoTexto,
      caudal,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Bitácora de retiro de lodos (P1)',
    }),
    recirculacion: (origenId, destinoId, caudal) => ({
      tipo: 'recirculacion',
      origen_bloque_id: origenId,
      destino_bloque_id: destinoId,
      caudal,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor de recirculación (P1)',
    }),
  };
}

// ---------------------------------------------------------------------------
// Migración 0002 (esquema volcado por scripts/test-d1.mjs)
// ---------------------------------------------------------------------------

describe('API-P1 · migración 0002 (esquema D1)', () => {
  let esquema = null;

  before(() => {
    assert.ok(
      ARCHIVO_ESQUEMA,
      'Falta BFP_TEST_SCHEMA_FILE; ejecuta con "npm run test:d1" para volcar el esquema D1.',
    );
    esquema = JSON.parse(readFileSync(ARCHIVO_ESQUEMA, 'utf8'));
  });

  test('aplica 0001 y 0002 (sin migraciones pendientes)', () => {
    assert.ok(Array.isArray(esquema.migraciones), 'el volcado debe incluir "migraciones"');
    assert.ok(
      esquema.migraciones.includes('0001_init.sql'),
      `falta 0001_init.sql (${esquema.migraciones.join(', ')})`,
    );
    assert.ok(
      esquema.migraciones.includes('0002_contadores_y_fuente_dato.sql'),
      `falta 0002_contadores_y_fuente_dato.sql (${esquema.migraciones.join(', ')})`,
    );
  });

  test('bfp_corrientes incorpora la columna fuente_dato (R-5)', () => {
    const columna = esquema.columnas_corrientes.find((campo) => campo.name === 'fuente_dato');
    assert.ok(columna, 'bfp_corrientes debe tener la columna fuente_dato');
    assert.equal(columna.type, 'TEXT');
  });

  test('existen las tablas bfp_contadores_codigo y bfp_codigos_historicos', () => {
    assert.ok(esquema.tablas.includes('bfp_contadores_codigo'), 'falta bfp_contadores_codigo');
    assert.ok(esquema.tablas.includes('bfp_codigos_historicos'), 'falta bfp_codigos_historicos');
    const nombres = (columnas) => columnas.map((campo) => campo.name);
    assert.deepEqual(nombres(esquema.columnas_contadores).sort(), [
      'prefijo',
      'proyecto_id',
      'ultimo_consecutivo',
    ]);
    assert.deepEqual(nombres(esquema.columnas_historicos).sort(), [
      'codigo',
      'creado_en',
      'proyecto_id',
    ]);
  });

  test('las tablas de P1 mantienen las columnas clave de P0', () => {
    const nombresCorrientes = esquema.columnas_corrientes.map((campo) => campo.name);
    for (const columna of ['caudal', 'unidad', 'caudal_m3d', 'tipo', 'es_estimado']) {
      assert.ok(nombresCorrientes.includes(columna), `falta bfp_corrientes.${columna}`);
    }
    assert.ok(esquema.tablas.includes('bfp_proyectos'));
    assert.ok(esquema.tablas.includes('bfp_bloques'));
    assert.ok(esquema.tablas.includes('bfp_corrientes'));
  });
});

// ---------------------------------------------------------------------------
// Contadores persistentes y no reutilización (R-9 / A-14)
// ---------------------------------------------------------------------------

describe('API-P1 §3.3 · contadores persistentes y no reutilización', () => {
  const estado = { proyectoId: null, proyectoBId: null };

  before(async () => {
    await limpiar();
    const proyecto = await crearProyecto('QA-P1 Contadores');
    estado.proyectoId = proyecto.id;
  });

  after(async () => {
    await borrarProyectoSilencioso(api, estado.proyectoId);
    await borrarProyectoSilencioso(api, estado.proyectoBId);
  });

  test('autogenera CAP-01 cuando el cuerpo omite el código', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      cat_bloque: 1,
      nombre_bloque: 'Toma de red municipal',
    });
    assertStatus(respuesta, 201, 'POST bloque autogenerado (CAP)');
    assert.equal(respuesta.json?.bloque?.codigo, 'CAP-01');
    assert.ok(Array.isArray(respuesta.json?.advertencias), 'la respuesta debe incluir "advertencias"');
  });

  test('autogenera el consecutivo por categoría (PRO-01, PRO-02, PRO-03)', async () => {
    const codigos = [];
    for (const nombre of ['Reactores de síntesis', 'Torres de enfriamiento', 'Servicios generales']) {
      const respuesta = await postBloque(estado.proyectoId, { cat_bloque: 4, nombre_bloque: nombre });
      assertStatus(respuesta, 201, `POST bloque PRO (${nombre})`);
      codigos.push(respuesta.json?.bloque?.codigo);
    }
    assert.deepEqual(codigos, ['PRO-01', 'PRO-02', 'PRO-03']);
  });

  test('el contador no retrocede al borrar un bloque: PRO-02 borrado → siguiente PRO-04', async () => {
    const respuestaDelete = await deleteBloque(estado.proyectoId, 'PRO-02');
    assertStatus(respuestaDelete, 200, 'DELETE bloque PRO-02');
    assert.equal(respuestaDelete.json?.ok, true);
    assert.equal(respuestaDelete.json?.eliminado, 'PRO-02');

    const respuesta = await postBloque(estado.proyectoId, {
      cat_bloque: 4,
      nombre_bloque: 'Laboratorio de proceso',
    });
    assertStatus(respuesta, 201, 'POST bloque PRO autogenerado tras borrado');
    assert.equal(respuesta.json?.bloque?.codigo, 'PRO-04', 'no debe reutilizar PRO-02');
  });

  test('un código histórico no se puede reutilizar explícitamente (400)', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      codigo: 'PRO-02',
      cat_bloque: 4,
      nombre_bloque: 'Bloque recuperado',
    });
    assertStatus(respuesta, 400, 'POST bloque con código histórico PRO-02');
    assertErrorJson(respuesta, 'código histórico');
  });

  test('el autogenerado continúa después del histórico (PRO-05)', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      cat_bloque: 4,
      nombre_bloque: 'Sala de bombas',
    });
    assertStatus(respuesta, 201, 'POST bloque PRO siguiente');
    assert.equal(respuesta.json?.bloque?.codigo, 'PRO-05');
  });

  test('un código explícito nuevo avanza el contador (PRO-07 → siguiente PRO-08)', async () => {
    const explicito = await postBloque(estado.proyectoId, {
      codigo: 'PRO-07',
      cat_bloque: 4,
      nombre_bloque: 'Área de servicios',
    });
    assertStatus(explicito, 201, 'POST bloque explícito PRO-07');
    const siguiente = await postBloque(estado.proyectoId, {
      cat_bloque: 4,
      nombre_bloque: 'Área de calderas',
    });
    assertStatus(siguiente, 201, 'POST bloque PRO autogenerado después de PRO-07');
    assert.equal(siguiente.json?.bloque?.codigo, 'PRO-08');
  });

  test('rechaza un código explícito duplicado de un bloque vivo (400)', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      codigo: 'PRO-01',
      cat_bloque: 4,
      nombre_bloque: 'Proceso duplicado',
    });
    assertStatus(respuesta, 400, 'POST bloque duplicado PRO-01');
    assertErrorJson(respuesta, 'código duplicado vivo');
  });

  test('rechaza un código explícito con prefijo incoherente (400)', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      codigo: 'ALM-01',
      cat_bloque: 1,
      nombre_bloque: 'Captación mal codificada',
    });
    assertStatus(respuesta, 400, 'POST bloque con prefijo incoherente');
    assertErrorJson(respuesta, 'prefijo incoherente');
  });

  test('rechaza un código con formato inválido (400)', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      codigo: 'PRO-1',
      cat_bloque: 4,
      nombre_bloque: 'Código de un dígito',
    });
    assertStatus(respuesta, 400, 'POST bloque con código PRO-1');
    assertErrorJson(respuesta, 'formato de código');
  });

  test('rechaza el consecutivo -00 (400): el contador empieza en 01', async () => {
    for (const codigo of ['PRO-00', 'CAP-00']) {
      const respuesta = await postBloque(estado.proyectoId, {
        codigo,
        cat_bloque: codigo.startsWith('PRO') ? 4 : 1,
        nombre_bloque: 'Consecutivo cero inválido',
      });
      assertStatus(respuesta, 400, `POST bloque con consecutivo -00 (${codigo})`);
      assertErrorJson(respuesta, 'consecutivo -00');
    }
  });

  test('los contadores son por proyecto: otro proyecto vuelve a CAP-01', async () => {
    const proyectoB = await crearProyecto('QA-P1 Contadores');
    estado.proyectoBId = proyectoB.id;
    const respuesta = await postBloque(proyectoB.id, {
      cat_bloque: 1,
      nombre_bloque: 'Toma independiente',
    });
    assertStatus(respuesta, 201, 'POST bloque autogenerado en proyecto B');
    assert.equal(respuesta.json?.bloque?.codigo, 'CAP-01');
  });
});

// ---------------------------------------------------------------------------
// PUT de bloques: campos mutables e inmutabilidad de código/categoría
// ---------------------------------------------------------------------------

describe('API-P1 §3.2 · PUT /bloques/:codigo', () => {
  const estado = { proyectoId: null };

  before(async () => {
    await limpiar();
    const proyecto = await crearProyecto('QA-P1 Bloques');
    estado.proyectoId = proyecto.id;
    await crearBloque(proyecto.id, {
      codigo: 'CAP-01',
      cat_bloque: 1,
      nombre_bloque: 'Toma de red municipal',
    });
  });

  after(async () => {
    await borrarProyectoSilencioso(api, estado.proyectoId);
  });

  test('actualiza nombre, descripción y justificación (200, advertencias)', async () => {
    const respuesta = await putBloque(estado.proyectoId, 'CAP-01', {
      nombre_bloque: 'Toma superficial de red',
      descripcion_bloque: 'Dos bombas de 50 L/s',
      justificacion_balance: 'Diferencia de medición aceptada (2 m³/d).',
    });
    assertStatus(respuesta, 200, 'PUT bloque CAP-01');
    assert.equal(respuesta.json?.bloque?.nombre_bloque, 'Toma superficial de red');
    assert.equal(respuesta.json?.bloque?.descripcion_bloque, 'Dos bombas de 50 L/s');
    assert.equal(respuesta.json?.bloque?.justificacion_balance, 'Diferencia de medición aceptada (2 m³/d).');
    assert.ok(Array.isArray(respuesta.json?.advertencias));
  });

  test('un cuerpo vacío devuelve el bloque sin cambios (200)', async () => {
    const respuesta = await putBloque(estado.proyectoId, 'CAP-01', {});
    assertStatus(respuesta, 200, 'PUT bloque vacío');
    assert.equal(respuesta.json?.bloque?.codigo, 'CAP-01');
    assert.equal(respuesta.json?.bloque?.nombre_bloque, 'Toma superficial de red');
  });

  test('rechaza cambiar el código (400, inmutable)', async () => {
    const respuesta = await putBloque(estado.proyectoId, 'CAP-01', { codigo: 'CAP-02' });
    assertStatus(respuesta, 400, 'PUT bloque con código distinto');
    assertErrorJson(respuesta, 'código inmutable');
  });

  test('rechaza cambiar la categoría (400, inmutable)', async () => {
    const respuesta = await putBloque(estado.proyectoId, 'CAP-01', { cat_bloque: 2 });
    assertStatus(respuesta, 400, 'PUT bloque con categoría distinta');
    assertErrorJson(respuesta, 'categoría inmutable');
  });

  test('404 si el bloque no existe', async () => {
    const respuesta = await putBloque(estado.proyectoId, 'PRE-01', { nombre_bloque: 'No existe' });
    assertStatus(respuesta, 404, 'PUT bloque inexistente');
    assertErrorJson(respuesta, 'bloque inexistente');
  });
});

// ---------------------------------------------------------------------------
// DELETE de bloque: cascada de corrientes + histórico
// ---------------------------------------------------------------------------

describe('API-P1 §3.4 · DELETE /bloques/:codigo (cascada e histórico)', () => {
  const estado = { proyectoId: null, proyectoAjenoId: null };

  before(async () => {
    await limpiar();
    const proyecto = await crearProyecto('QA-P1 Cascada');
    estado.proyectoId = proyecto.id;
    const cap = await crearBloque(proyecto.id, {
      codigo: 'CAP-01',
      cat_bloque: 1,
      nombre_bloque: 'Toma de red municipal',
    });
    const pro = await crearBloque(proyecto.id, {
      codigo: 'PRO-01',
      cat_bloque: 4,
      nombre_bloque: 'Reactores de síntesis',
    });
    const c = corpusMinimo();
    await crearCorriente(proyecto.id, c.entrada(cap.id, 100));
    await crearCorriente(proyecto.id, c.interna(cap.id, pro.id, 100));
    await crearCorriente(proyecto.id, c.perdida(pro.id, 100));

    const ajeno = await crearProyecto('QA-P1 Cascada');
    estado.proyectoAjenoId = ajeno.id;
    await crearBloque(ajeno.id, { codigo: 'CAP-02', cat_bloque: 1, nombre_bloque: 'Toma ajena' });
  });

  after(async () => {
    await borrarProyectoSilencioso(api, estado.proyectoId);
    await borrarProyectoSilencioso(api, estado.proyectoAjenoId);
  });

  test('elimina el bloque, sus corrientes (origen o destino) y las cuenta', async () => {
    const respuesta = await deleteBloque(estado.proyectoId, 'PRO-01');
    assertStatus(respuesta, 200, 'DELETE bloque PRO-01');
    assert.equal(respuesta.json?.ok, true);
    assert.equal(respuesta.json?.eliminado, 'PRO-01');
    assert.equal(respuesta.json?.corrientes_eliminadas, 2, 'CAP→PRO y pérdida de PRO');

    const bloques = await api(`/api/proyectos/${estado.proyectoId}/bloques`);
    assertStatus(bloques, 200, 'GET bloques tras DELETE');
    assert.deepEqual(bloques.json.bloques.map((bloque) => bloque.codigo), ['CAP-01']);

    const corrientes = await api(`/api/proyectos/${estado.proyectoId}/corrientes`);
    assertStatus(corrientes, 200, 'GET corrientes tras DELETE');
    assert.equal(corrientes.json?.corrientes?.length, 1, 'solo queda la entrada externa de CAP-01');
  });

  test('el código eliminado queda en el histórico y no se reutiliza (400)', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      codigo: 'PRO-01',
      cat_bloque: 4,
      nombre_bloque: 'Proceso reutilizado',
    });
    assertStatus(respuesta, 400, 'POST bloque con código histórico');
    assertErrorJson(respuesta, 'histórico');
  });

  test('404 al borrar dos veces el mismo bloque', async () => {
    const respuesta = await deleteBloque(estado.proyectoId, 'PRO-01');
    assertStatus(respuesta, 404, 'DELETE bloque ya eliminado');
    assertErrorJson(respuesta, 'bloque inexistente');
  });

  test('404 al borrar un bloque de otro proyecto por ruta ajena', async () => {
    const respuesta = await deleteBloque(estado.proyectoId, 'CAP-02');
    assertStatus(respuesta, 404, 'DELETE bloque de otro proyecto');
    assertErrorJson(respuesta, 'bloque ajeno');
  });
});

// ---------------------------------------------------------------------------
// PUT/DELETE de corrientes
// ---------------------------------------------------------------------------

describe('API-P1 §4.1 · PUT/DELETE /corrientes/:id', () => {
  const estado = { proyectoId: null, corrienteId: null };

  before(async () => {
    await limpiar();
    const proyecto = await crearProyecto('QA-P1 Corrientes');
    estado.proyectoId = proyecto.id;
    const cap = await crearBloque(proyecto.id, {
      codigo: 'CAP-01',
      cat_bloque: 1,
      nombre_bloque: 'Toma de red municipal',
    });
    const corriente = await crearCorriente(proyecto.id, {
      ...corpusMinimo().entrada(cap.id, 10, { unidad: 'l/s' }),
    });
    estado.corrienteId = corriente.id;
  });

  after(async () => {
    await borrarProyectoSilencioso(api, estado.proyectoId);
  });

  test('actualiza caudal/unidad y recalcula caudal_m3d (10→20 l/s ⇒ 1728)', async () => {
    const actual = await api(`/api/proyectos/${estado.proyectoId}`);
    assertStatus(actual, 200, 'GET proyecto');
    const cap = actual.json.bloques.find((bloque) => bloque.codigo === 'CAP-01');
    const respuesta = await putCorriente(estado.proyectoId, estado.corrienteId, {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: cap.id,
      caudal: 20,
      unidad: 'l/s',
      es_estimado: false,
      fuente_dato: 'Medidor de red municipal (actualizado)',
    });
    assertStatus(respuesta, 200, 'PUT corriente');
    assertNumeroCercano(respuesta.json?.corriente?.caudal_m3d, 1728, 'PUT 20 l/s');
    assert.equal(respuesta.json?.corriente?.unidad, 'l/s');
    assert.ok(Array.isArray(respuesta.json?.advertencias));
  });

  test('revalida el cuerpo completo: es_estimado sin método → 400', async () => {
    const actual = await api(`/api/proyectos/${estado.proyectoId}`);
    const cap = actual.json.bloques.find((bloque) => bloque.codigo === 'CAP-01');
    const respuesta = await putCorriente(estado.proyectoId, estado.corrienteId, {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: cap.id,
      caudal: 10,
      unidad: 'l/s',
      es_estimado: true,
    });
    assertStatus(respuesta, 400, 'PUT corriente es_estimado sin método');
    assertErrorJson(respuesta, 'metodo_estimacion');
  });

  test('404 si la corriente no existe', async () => {
    const respuesta = await putCorriente(estado.proyectoId, 999999, {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: 1,
      caudal: 1,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor',
    });
    assertStatus(respuesta, 404, 'PUT corriente inexistente');
    assertErrorJson(respuesta, 'corriente inexistente');
  });

  test('DELETE elimina la corriente y la quita del GET', async () => {
    const respuesta = await deleteCorriente(estado.proyectoId, estado.corrienteId);
    assertStatus(respuesta, 200, 'DELETE corriente');
    assert.equal(respuesta.json?.ok, true);
    assert.equal(respuesta.json?.eliminado, estado.corrienteId);
    const corrientes = await api(`/api/proyectos/${estado.proyectoId}/corrientes`);
    assertStatus(corrientes, 200, 'GET corrientes');
    assert.equal(corrientes.json?.corrientes?.length, 0);
  });

  test('404 al borrar dos veces la misma corriente', async () => {
    const respuesta = await deleteCorriente(estado.proyectoId, estado.corrienteId);
    assertStatus(respuesta, 404, 'DELETE corriente ya eliminada');
    assertErrorJson(respuesta, 'corriente inexistente');
  });
});

// ---------------------------------------------------------------------------
// Validaciones P1 del Instructivo en corrientes y bloques
// ---------------------------------------------------------------------------

describe('API-P1 §4 · validaciones de corrientes del Instructivo', () => {
  const estado = { proyectoId: null, capId: null, proId: null, evaId: null };

  before(async () => {
    await limpiar();
    const proyecto = await crearProyecto('QA-P1 Validaciones');
    estado.proyectoId = proyecto.id;
    estado.capId = (
      await crearBloque(proyecto.id, { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red' })
    ).id;
    estado.proId = (
      await crearBloque(proyecto.id, { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' })
    ).id;
    estado.evaId = (
      await crearBloque(proyecto.id, { codigo: 'EVA-01', cat_bloque: 6, nombre_bloque: 'Descarga cuerpo receptor' })
    ).id;
  });

  after(async () => {
    await borrarProyectoSilencioso(api, estado.proyectoId);
  });

  const base = (extra = {}) => ({
    tipo: 'entrada_externa',
    origen_bloque_id: null,
    origen_texto: 'Red municipal',
    destino_bloque_id: estado.capId,
    caudal: 100,
    unidad: 'm3/d',
    es_estimado: false,
    fuente_dato: 'Medidor de red municipal (P1)',
    ...extra,
  });

  test('caudal 0 es rechazado (A-13/RB-BFP-5)', async () => {
    const respuesta = await postCorriente(estado.proyectoId, base({ caudal: 0 }));
    assertStatus(respuesta, 400, 'POST corriente caudal 0');
    assertErrorJson(respuesta, 'caudal > 0');
  });

  test('caudal negativo es rechazado', async () => {
    const respuesta = await postCorriente(estado.proyectoId, base({ caudal: -5 }));
    assertStatus(respuesta, 400, 'POST corriente caudal negativo');
    assertErrorJson(respuesta, 'caudal negativo');
  });

  test('un dato medido exige fuente_dato (R-5)', async () => {
    const respuesta = await postCorriente(
      estado.proyectoId,
      base({ fuente_dato: undefined, es_estimado: false }),
    );
    assertStatus(respuesta, 400, 'POST corriente medido sin fuente_dato');
    assertErrorJson(respuesta, 'fuente_dato');
  });

  test('es_estimado=true exige metodo_estimacion (RB-BFP-7)', async () => {
    const respuesta = await postCorriente(
      estado.proyectoId,
      base({ es_estimado: true, metodo_estimacion: null, fuente_dato: null }),
    );
    assertStatus(respuesta, 400, 'POST corriente estimada sin método');
    assertErrorJson(respuesta, 'metodo_estimacion');
  });

  test('un caudal estimado con método es aceptado y fuente_dato queda opcional', async () => {
    const respuesta = await postCorriente(
      estado.proyectoId,
      base({
        es_estimado: true,
        metodo_estimacion: 'Horas de bombeo × caudal de placa',
        fuente_dato: null,
      }),
    );
    assertStatus(respuesta, 201, 'POST corriente estimada');
    assert.equal(respuesta.json?.corriente?.fuente_dato, null);
    assert.equal(respuesta.json?.corriente?.metodo_estimacion, 'Horas de bombeo × caudal de placa');
  });

  test('entrada_externa sin origen_texto es rechazada (R-7)', async () => {
    const respuesta = await postCorriente(estado.proyectoId, base({ origen_texto: null }));
    assertStatus(respuesta, 400, 'POST entrada externa sin rótulo');
    assertErrorJson(respuesta, 'origen_texto');
  });

  test('salida_sistema desde EVA exige destino_texto y es aceptada', async () => {
    const respuesta = await postCorriente(
      estado.proyectoId,
      base({
        tipo: 'salida_sistema',
        origen_bloque_id: estado.evaId,
        destino_bloque_id: null,
        origen_texto: null,
        destino_texto: 'Descarga al cuerpo receptor',
      }),
    );
    assertStatus(respuesta, 201, 'POST salida_sistema desde EVA');
  });

  test('salida_sistema desde categoría ≠ 6 sin producto es rechazada (A-02)', async () => {
    const respuesta = await postCorriente(
      estado.proyectoId,
      base({
        tipo: 'salida_sistema',
        origen_bloque_id: estado.proId,
        destino_bloque_id: null,
        origen_texto: null,
        destino_texto: 'Descarga al drenaje',
      }),
    );
    assertStatus(respuesta, 400, 'POST salida_sistema desde PRO sin producto');
    assertErrorJson(respuesta, 'salida_sistema fuera de EVA');
  });

  test('salida_sistema desde PRO con «agua incorporada» es aceptada (ADR-007 D5)', async () => {
    const respuesta = await postCorriente(
      estado.proyectoId,
      base({
        tipo: 'salida_sistema',
        origen_bloque_id: estado.proId,
        destino_bloque_id: null,
        origen_texto: null,
        destino_texto: 'Producto — agua incorporada',
      }),
    );
    assertStatus(respuesta, 201, 'POST salida_sistema producto (excepción D5)');
  });

  test('retiro_lodos desde EVA es aceptado; desde PRO es rechazado', async () => {
    const desdeEva = await postCorriente(
      estado.proyectoId,
      base({
        tipo: 'retiro_lodos',
        origen_bloque_id: estado.evaId,
        destino_bloque_id: null,
        origen_texto: null,
        destino_texto: 'Retiro a confinamiento autorizado',
      }),
    );
    assertStatus(desdeEva, 201, 'POST retiro_lodos desde EVA');

    const desdePro = await postCorriente(
      estado.proyectoId,
      base({
        tipo: 'retiro_lodos',
        origen_bloque_id: estado.proId,
        destino_bloque_id: null,
        origen_texto: null,
        destino_texto: 'Retiro a confinamiento autorizado',
      }),
    );
    assertStatus(desdePro, 400, 'POST retiro_lodos desde PRO');
    assertErrorJson(desdePro, 'retiro_lodos fuera de EVA');
  });

  test('perdida_evap desde cualquier bloque: aceptada con rótulo, rechazada sin él', async () => {
    const conRotulo = await postCorriente(
      estado.proyectoId,
      base({
        tipo: 'perdida_evap',
        origen_bloque_id: estado.proId,
        destino_bloque_id: null,
        origen_texto: null,
        destino_texto: 'Evaporación y arrastre',
      }),
    );
    assertStatus(conRotulo, 201, 'POST perdida_evap con destino_texto');

    const sinRotulo = await postCorriente(
      estado.proyectoId,
      base({
        tipo: 'perdida_evap',
        origen_bloque_id: estado.proId,
        destino_bloque_id: null,
        origen_texto: null,
        destino_texto: null,
      }),
    );
    assertStatus(sinRotulo, 400, 'POST perdida_evap sin destino_texto');
    assertErrorJson(sinRotulo, 'destino_texto');
  });

  test('entrada externa a categoría ≠ 1 devuelve advertencia A-08 (no 400)', async () => {
    const respuesta = await postCorriente(
      estado.proyectoId,
      base({ destino_bloque_id: estado.proId }),
    );
    assertStatus(respuesta, 201, 'POST entrada externa a PRO');
    assert.ok(
      respuesta.json?.advertencias?.some((advertencia) => advertencia.codigo === 'A-08'),
      `se esperaba advertencia A-08: ${JSON.stringify(respuesta.json?.advertencias)}`,
    );
  });

  test('un nombre de bloque de una palabra produce advertencia I-01 (no 400)', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      cat_bloque: 6,
      nombre_bloque: 'PTAR',
    });
    assertStatus(respuesta, 201, 'POST bloque con nombre de una palabra');
    assert.ok(
      respuesta.json?.advertencias?.some((advertencia) => advertencia.codigo === 'I-01'),
      `se esperaba advertencia I-01: ${JSON.stringify(respuesta.json?.advertencias)}`,
    );
  });

  test('estado_fisico fuera de S/L/V es rechazado', async () => {
    const respuesta = await postBloque(estado.proyectoId, {
      cat_bloque: 5,
      nombre_bloque: 'PTAR de purgas',
      estado_fisico: 'X',
    });
    assertStatus(respuesta, 400, 'POST bloque con estado_fisico inválido');
    assertErrorJson(respuesta, 'estado_fisico');
  });

  test('recirculación con origen = destino es aceptada', async () => {
    const respuesta = await postCorriente(estado.proyectoId, {
      tipo: 'recirculacion',
      origen_bloque_id: estado.proId,
      destino_bloque_id: estado.proId,
      caudal: 10,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor de recirculación (P1)',
    });
    assertStatus(respuesta, 201, 'POST recirculación self-loop');
    assert.equal(respuesta.json?.corriente?.tipo, 'recirculacion');
  });
});

// ---------------------------------------------------------------------------
// Verificación P1: los tres fixtures del Instructivo
// ---------------------------------------------------------------------------

describe('API-P1 §5/§7 · verificar los tres fixtures del Instructivo', () => {
  before(async () => {
    await limpiar();
  });

  after(async () => {
    await limpiar();
  });

  const EJEMPLOS = [
    {
      archivo: 'ejemplo1-quimica.json',
      bloques: 10,
      entradas: 800,
      columnas: { 1: ['CAP-01', 'CAP-02'], 5: ['TRA-01'], 6: ['EVA-01', 'EVA-02'] },
    },
    { archivo: 'ejemplo2-maquiladora.json', bloques: 11, entradas: 640 },
    { archivo: 'ejemplo3-central.json', bloques: 10, entradas: 9850 },
  ];

  for (const ejemplo of EJEMPLOS) {
    test(`fixture ${ejemplo.archivo}: verificar válido, balance cerrado y Δ=0 por bloque`, async () => {
      const fixture = cargarFixture(ejemplo.archivo);
      let proyectoId = null;
      try {
        const cargado = await cargarFixtureEnApi(api, fixture);
        proyectoId = cargado.proyecto.id;

        const respuesta = await verificar(proyectoId);
        assertStatus(respuesta, 200, `POST verificar (${ejemplo.archivo})`);
        const verificacion = respuesta.json ?? {};

        assert.equal(verificacion.valido, true, `${ejemplo.archivo} debe ser válido`);
        assert.equal(
          verificacion.hallazgos?.filter((hallazgo) => hallazgo.severidad === 'error').length,
          0,
          `${ejemplo.archivo} no debe tener hallazgos de error`,
        );
        assert.equal(verificacion.bloques?.length, ejemplo.bloques);
        assert.ok(
          verificacion.bloques.every(
            (bloque) => bloque.estado === 'ok' && Math.abs(bloque.delta_m3d) < 1e-6,
          ),
          'todos los bloques deben cerrar exacto (Δ = 0)',
        );
        assert.equal(verificacion.balance_global?.entradas_m3d, ejemplo.entradas);
        assert.equal(verificacion.balance_global?.salidas_m3d, ejemplo.entradas);
        assert.equal(verificacion.balance_global?.cierra, true);
        assert.equal(verificacion.balance_global?.delta_m3d, 0);
        assert.equal(verificacion.grafo?.columnas?.length, 6);

        // El grafo siempre trae las seis columnas canónicas.
        assert.deepEqual(
          verificacion.grafo.columnas.map((columna) => columna.categoria),
          [1, 2, 3, 4, 5, 6],
        );
        if (ejemplo.columnas) {
          for (const [categoria, codigos] of Object.entries(ejemplo.columnas)) {
            const columna = verificacion.grafo.columnas.find(
              (candidata) => candidata.categoria === Number(categoria),
            );
            assert.deepEqual(columna?.bloques, codigos);
          }
        }
      } finally {
        await borrarProyectoSilencioso(api, proyectoId);
      }
    });
  }

  test('verificar un proyecto inexistente devuelve 404', async () => {
    const respuesta = await verificar(999999999);
    assertStatus(respuesta, 404, 'POST verificar proyecto inexistente');
    assertErrorJson(respuesta, 'proyecto inexistente');
  });
});

// ---------------------------------------------------------------------------
// Verificación P1: balance roto / justificado / recirculación / exportable
// ---------------------------------------------------------------------------

describe('API-P1 §5.2 · balance roto, justificado, recirculación y exportable', () => {
  before(async () => {
    await limpiar();
  });

  after(async () => {
    await limpiar();
  });

  async function crearEscenario(empresa, bloques, corrientes, overridesProyecto = {}) {
    const proyecto = await crearProyecto(empresa, overridesProyecto);
    const ids = new Map();
    for (const bloque of bloques) {
      const creado = await crearBloque(proyecto.id, bloque);
      ids.set(bloque.codigo, creado.id);
    }
    for (const corriente of corrientes) {
      const { origen_codigo: origenCodigo, destino_codigo: destinoCodigo, ...resto } = corriente;
      await crearCorriente(proyecto.id, {
        ...resto,
        origen_bloque_id: origenCodigo ? ids.get(origenCodigo) : null,
        destino_bloque_id: destinoCodigo ? ids.get(destinoCodigo) : null,
      });
    }
    return { proyecto, ids };
  }

  test('Δ% ≥ 5 deja el bloque incumplido y el BFD no válido (RB-BFP-6)', async () => {
    const { proyecto } = await crearEscenario(
      'QA-P1 Balance',
      [
        { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red' },
        { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' },
      ],
      [
        {
          tipo: 'entrada_externa',
          origen_codigo: null,
          destino_codigo: 'CAP-01',
          origen_texto: 'Red municipal',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor de red',
        },
        {
          tipo: 'salida_bloque',
          origen_codigo: 'CAP-01',
          destino_codigo: 'PRO-01',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor interno',
        },
        {
          tipo: 'perdida_evap',
          origen_codigo: 'PRO-01',
          destino_codigo: null,
          destino_texto: 'Evaporación',
          caudal: 50,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Bitácora',
        },
      ],
    );
    try {
      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'POST verificar balance roto');
      const verificacion = respuesta.json;
      const pro = verificacion.bloques.find((bloque) => bloque.codigo === 'PRO-01');
      assert.equal(pro.estado, 'incumplido');
      assert.ok(Math.abs(pro.delta_pct - 50) < 1e-6);
      assert.equal(verificacion.valido, false);
      assert.ok(verificacion.hallazgos.some((hallazgo) => hallazgo.codigo === 'RB-BFP-6'));
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });

  test('Δ% < 5 sin justificación es incumplido', async () => {
    const { proyecto } = await crearEscenario(
      'QA-P1 Balance',
      [
        { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red' },
        { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' },
      ],
      [
        {
          tipo: 'entrada_externa',
          origen_codigo: null,
          destino_codigo: 'CAP-01',
          origen_texto: 'Red municipal',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor de red',
        },
        {
          tipo: 'salida_bloque',
          origen_codigo: 'CAP-01',
          destino_codigo: 'PRO-01',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor interno',
        },
        {
          tipo: 'perdida_evap',
          origen_codigo: 'PRO-01',
          destino_codigo: null,
          destino_texto: 'Evaporación',
          caudal: 98,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Bitácora',
        },
      ],
    );
    try {
      const respuesta = await verificar(proyecto.id);
      const pro = respuesta.json.bloques.find((bloque) => bloque.codigo === 'PRO-01');
      assert.equal(pro.estado, 'incumplido');
      assert.ok(pro.delta_pct > 0 && pro.delta_pct < 5);
      assert.equal(respuesta.json.valido, false);
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });

  test('Δ% < 5 con justificacion_balance en ambos bloques → justificado y válido', async () => {
    // CAP entrega 100 y recibe 98 (Δ = -2) y PRO recibe 100 y entrega 98
    // (Δ = +2): el global sí cierra (98 = 98) y ambos bloques se justifican.
    const { proyecto } = await crearEscenario(
      'QA-P1 Balance',
      [
        {
          codigo: 'CAP-01',
          cat_bloque: 1,
          nombre_bloque: 'Toma de red',
          justificacion_balance: 'Diferencia de medición aceptada (2 m³/d).',
        },
        {
          codigo: 'PRO-01',
          cat_bloque: 4,
          nombre_bloque: 'Reactores de síntesis',
          justificacion_balance: 'Purga no medida en línea (2 m³/d).',
        },
      ],
      [
        {
          tipo: 'entrada_externa',
          origen_codigo: null,
          destino_codigo: 'CAP-01',
          origen_texto: 'Red municipal',
          caudal: 98,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor de red',
        },
        {
          tipo: 'salida_bloque',
          origen_codigo: 'CAP-01',
          destino_codigo: 'PRO-01',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor interno',
        },
        {
          tipo: 'perdida_evap',
          origen_codigo: 'PRO-01',
          destino_codigo: null,
          destino_texto: 'Evaporación',
          caudal: 98,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Bitácora',
        },
      ],
    );
    try {
      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'POST verificar balance justificado');
      const verificacion = respuesta.json;
      assert.equal(
        verificacion.bloques.find((bloque) => bloque.codigo === 'CAP-01').estado,
        'justificado',
      );
      assert.equal(
        verificacion.bloques.find((bloque) => bloque.codigo === 'PRO-01').estado,
        'justificado',
      );
      assert.equal(verificacion.balance_global.cierra, true);
      assert.equal(verificacion.valido, true);
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });

  test('la recirculación no se duplica en el balance global ni en el de bloque', async () => {
    const { proyecto } = await crearEscenario(
      'QA-P1 Recirculacion',
      [
        { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red' },
        { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' },
        { codigo: 'TRA-01', cat_bloque: 5, nombre_bloque: 'PTAR de proceso' },
        { codigo: 'EVA-01', cat_bloque: 6, nombre_bloque: 'Descarga cuerpo receptor' },
      ],
      [
        {
          tipo: 'entrada_externa',
          origen_codigo: null,
          destino_codigo: 'CAP-01',
          origen_texto: 'Red municipal',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor de red',
        },
        {
          tipo: 'salida_bloque',
          origen_codigo: 'CAP-01',
          destino_codigo: 'PRO-01',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor interno',
        },
        {
          tipo: 'salida_bloque',
          origen_codigo: 'PRO-01',
          destino_codigo: 'TRA-01',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor interno',
        },
        {
          tipo: 'perdida_evap',
          origen_codigo: 'PRO-01',
          destino_codigo: null,
          destino_texto: 'Evaporación y arrastre',
          caudal: 20,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Bitácora',
        },
        {
          tipo: 'recirculacion',
          origen_codigo: 'TRA-01',
          destino_codigo: 'PRO-01',
          caudal: 20,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor de recirculación',
        },
        {
          tipo: 'salida_bloque',
          origen_codigo: 'TRA-01',
          destino_codigo: 'EVA-01',
          caudal: 80,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor interno',
        },
        {
          tipo: 'salida_sistema',
          origen_codigo: 'EVA-01',
          destino_codigo: null,
          destino_texto: 'Descarga al cuerpo receptor',
          caudal: 80,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor de descarga',
        },
      ],
    );
    try {
      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'POST verificar recirculación');
      const verificacion = respuesta.json;
      assert.equal(verificacion.balance_global.entradas_m3d, 100);
      assert.equal(verificacion.balance_global.salidas_m3d, 100);
      assert.equal(verificacion.balance_global.cierra, true);
      const pro = verificacion.bloques.find((bloque) => bloque.codigo === 'PRO-01');
      assert.equal(pro.entradas_m3d, 120, '100 de CAP + 20 de recirculación (una vez)');
      assert.equal(pro.salidas_m3d, 120, '100 a TRA + 20 de pérdida');
      assert.equal(pro.estado, 'ok');
      assert.equal(verificacion.valido, true);
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });

  test('sin responsable: valido=true pero exportable=false (R-4)', async () => {
    const { proyecto } = await crearEscenario(
      'QA-P1 Exportable',
      [
        { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red' },
        { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' },
      ],
      [
        {
          tipo: 'entrada_externa',
          origen_codigo: null,
          destino_codigo: 'CAP-01',
          origen_texto: 'Red municipal',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor de red',
        },
        {
          tipo: 'salida_bloque',
          origen_codigo: 'CAP-01',
          destino_codigo: 'PRO-01',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor interno',
        },
        {
          tipo: 'perdida_evap',
          origen_codigo: 'PRO-01',
          destino_codigo: null,
          destino_texto: 'Evaporación',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Bitácora',
        },
      ],
      { responsable: null },
    );
    try {
      const respuesta = await verificar(proyecto.id);
      assertStatus(respuesta, 200, 'POST verificar sin responsable');
      assert.equal(respuesta.json.valido, true);
      assert.equal(respuesta.json.exportable, false, 'sin responsable no es exportable');
      assert.ok(
        respuesta.json.advertencias.some(
          (advertencia) => advertencia.codigo === 'RB-BFP-13' || /responsable/i.test(advertencia.mensaje),
        ),
        'debe advertir que falta el responsable',
      );
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });
});
