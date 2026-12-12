/**
 * SnapFlowH2O — Pruebas D1/API de la fase P4 (final)
 * =============================================================================
 * Contratos vinculantes: docs/00/API-P4.md §1–§3 y ADR-011 §D3–D4.
 * Cubre:
 *   - presets reutilizables en `/api/disenos` (crear, listar, borrar),
 *   - `GET /api/proyectos/:id/exportar` en formato 1.1,
 *   - `POST /api/proyectos/importar` de 1.1 y 1.0 (preservación honesta,
 *     reconstrucción de contadores/histórico y idempotencia de dominio),
 *   - errores de importación sin dejar proyectos parciales,
 *   - regresión P0–P3.
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

import {
  crearApi,
  assertStatus,
  assertErrorJson,
  limpiarProyectosDeEmpresas,
  borrarProyectoSilencioso,
  listarProyectos,
} from '../support/api-client.mjs';
import { FIXTURES, cargarFixture, cargarFixtureEnApi } from '../support/fixtures.mjs';

const BASE = process.env.BFP_TEST_BASE_URL;
if (!BASE) {
  throw new Error('Falta BFP_TEST_BASE_URL. Ejecuta las pruebas con "npm run test:d1".');
}
const api = crearApi(BASE);

const EMPRESAS = [
  ...FIXTURES.map((fixture) => fixture.empresa),
  'QA-P4 Presets',
  'QA-P4 Exportar',
  'QA-P4 Importar',
  'QA-P4 Regresion',
];

const PARAMS_VINO = {
  color_linea: '#611232',
  estilo_cuadro: 'redondeado',
  fuente: 'Georgia',
  color_fuente: '#2E3A46',
  tamano_texto: 'auto',
};
const PARAMS_AZUL = {
  color_linea: '#0E4E8A',
  estilo_cuadro: 'recto',
  fuente: 'Arial',
  color_fuente: '#000000',
  tamano_texto: 'auto',
};

async function limpiar() {
  await limpiarProyectosDeEmpresas(api, EMPRESAS);
}

async function crearProyecto(empresa, overrides = {}) {
  const respuesta = await api('/api/proyectos', {
    method: 'POST',
    body: {
      empresa,
      anio_base: 2026,
      periodo: '300 días de operación/año',
      unidad: 'm3/d',
      responsable: 'QA P4',
      frontera_sistema: 'De la toma a la descarga',
      ...overrides,
    },
  });
  assertStatus(respuesta, 201, `POST proyecto (${empresa})`);
  return respuesta.json.proyecto;
}

function exportar(proyectoId) {
  return api(`/api/proyectos/${proyectoId}/exportar`);
}

function importar(cuerpo) {
  return api('/api/proyectos/importar', { method: 'POST', body: cuerpo });
}

function redondear(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return valor;
  return Math.round(valor * 1e6) / 1e6;
}

function ordenarJson(valor) {
  return JSON.stringify(valor, Object.keys(valor).sort());
}

/** Dominio comparable de una exportación: sin ids ni timestamps (API-P4 §3.2). */
function normalizarDominio(exportado) {
  const codigos = new Map((exportado.bloques ?? []).map((bloque) => [bloque.id, bloque.codigo]));
  const proyecto = { ...exportado.proyecto };
  delete proyecto.id;
  delete proyecto.created_at;
  delete proyecto.updated_at;
  const diseno = { ...(exportado.diseno ?? {}) };
  delete diseno.id;
  delete diseno.proyecto_id;
  delete diseno.nombre;
  delete diseno.created_at;
  delete diseno.updated_at;
  const bloques = (exportado.bloques ?? [])
    .map((bloque) => ({
      codigo: bloque.codigo,
      cat_bloque: bloque.cat_bloque,
      nombre_bloque: bloque.nombre_bloque,
      descripcion_bloque: bloque.descripcion_bloque ?? null,
      estado_fisico: bloque.estado_fisico ?? null,
      justificacion_balance: bloque.justificacion_balance ?? null,
    }))
    .sort((a, b) => (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0));
  const corrientes = (exportado.corrientes ?? [])
    .map((corriente) => ({
      tipo: corriente.tipo,
      origen_codigo: codigos.get(corriente.origen_bloque_id) ?? null,
      destino_codigo: codigos.get(corriente.destino_bloque_id) ?? null,
      origen_texto: corriente.origen_texto ?? null,
      destino_texto: corriente.destino_texto ?? null,
      caudal_m3d: redondear(corriente.caudal_m3d),
      unidad: corriente.unidad,
      es_estimado: corriente.es_estimado,
      metodo_estimacion: corriente.metodo_estimacion ?? null,
      fuente_dato: corriente.fuente_dato ?? null,
      estado_fisico: corriente.estado_fisico ?? null,
    }))
    .sort((a, b) => (ordenarJson(a) < ordenarJson(b) ? -1 : 1));
  const contadores = (exportado.contadores ?? [])
    .map((contador) => ({
      prefijo: contador.prefijo,
      ultimo_consecutivo: contador.ultimo_consecutivo,
    }))
    .sort((a, b) => (a.prefijo < b.prefijo ? -1 : 1));
  const historicos = (exportado.codigos_historicos ?? [])
    .map((historico) => historico.codigo)
    .sort();
  const verificacion = exportado.verificacion ?? {};
  const balance = verificacion.balance_global ?? {};
  return {
    proyecto,
    diseno,
    bloques,
    corrientes,
    contadores,
    codigos_historicos: historicos,
    verificacion: {
      valido: verificacion.valido,
      exportable: verificacion.exportable,
      resumen_checklist: verificacion.resumen_checklist,
      checklist: (verificacion.checklist ?? []).map((punto) => ({
        numero: punto.numero,
        clave: punto.clave,
        estado: punto.estado,
        automatico: punto.automatico,
      })),
      motivos: (verificacion.motivos_no_exportable ?? []).map((motivo) => motivo.codigo).sort(),
      balance_global: {
        entradas_m3d: redondear(balance.entradas_m3d),
        salidas_m3d: redondear(balance.salidas_m3d),
        delta_m3d: redondear(balance.delta_m3d),
        cierra: balance.cierra,
      },
    },
  };
}

function assertDominioIgual(real, esperado, etiqueta) {
  assert.deepEqual(normalizarDominio(real), normalizarDominio(esperado), etiqueta);
}

function clonar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

/** Añade filas a contadores/códigos históricos de un JSON 1.1. */
function conContadoresYHistorico(exportado) {
  const copia = clonar(exportado);
  copia.proyecto.version = 7;
  const cap = copia.contadores.find((contador) => contador.prefijo === 'CAP');
  assert.ok(cap, 'la exportación debe traer el contador CAP');
  cap.ultimo_consecutivo = 9;
  copia.codigos_historicos.push({ codigo: 'CAP-09', creado_en: '2026-01-02T03:04:05Z' });
  return copia;
}

// ---------------------------------------------------------------------------
// Presets — /api/disenos
// ---------------------------------------------------------------------------

describe('API-P4 §2 · presets de diseño (/api/disenos)', () => {
  const estado = { presetsCreados: [], proyecto: null };

  before(async () => {
    await limpiar();
    estado.proyecto = await crearProyecto('QA-P4 Presets');
  });

  after(async () => {
    for (const presetId of estado.presetsCreados) {
      await api(`/api/disenos/${presetId}`, { method: 'DELETE' });
    }
    await borrarProyectoSilencioso(api, estado.proyecto?.id);
  });

  test('GET /api/disenos devuelve la lista de presets (array)', async () => {
    const respuesta = await api('/api/disenos');
    assertStatus(respuesta, 200, 'GET /api/disenos');
    assert.ok(Array.isArray(respuesta.json?.disenos), 'la respuesta debe traer {disenos: []}');
    for (const diseno of respuesta.json.disenos) {
      assert.ok(Number.isInteger(diseno.id), 'preset con id inválido');
      assert.ok(typeof diseno.nombre === 'string' && diseno.nombre.length > 0);
      assert.equal(typeof diseno.parametros, 'object');
      assert.equal(typeof diseno.created_at, 'string');
      assert.equal(typeof diseno.updated_at, 'string');
    }
  });

  test('POST crea presets reutilizables (proyecto_id NULL) y GET los devuelve', async () => {
    for (const [nombre, parametros] of [
      ['QA P4 preset vino', PARAMS_VINO],
      ['QA P4 preset azul', PARAMS_AZUL],
    ]) {
      const respuesta = await api('/api/disenos', {
        method: 'POST',
        body: { nombre, parametros },
      });
      assertStatus(respuesta, 201, `POST /api/disenos (${nombre})`);
      const preset = respuesta.json.diseno;
      assert.ok(Number.isInteger(preset.id));
      assert.equal(preset.nombre, nombre);
      assert.deepEqual(preset.parametros, parametros);
      assert.ok(!('proyecto_id' in preset) || preset.proyecto_id === null, 'un preset debe tener proyecto_id NULL');
      estado.presetsCreados.push(preset.id);
    }

    const listado = await api('/api/disenos');
    assertStatus(listado, 200, 'GET /api/disenos');
    const ids = listado.json.disenos.map((diseno) => diseno.id);
    for (const presetId of estado.presetsCreados) {
      assert.ok(ids.includes(presetId), `el preset ${presetId} debe aparecer en GET /api/disenos`);
    }
    const creados = listado.json.disenos
      .filter((diseno) => estado.presetsCreados.includes(diseno.id))
      .sort((a, b) => a.id - b.id);
    assert.deepEqual(
      creados.map((diseno) => diseno.id),
      [...estado.presetsCreados].sort((a, b) => a - b),
      'los presets se listan en orden de id',
    );
  });

  test('POST rechaza nombre y parámetros inválidos', async () => {
    const casos = [
      { etiqueta: 'nombre vacío', body: { nombre: '   ', parametros: PARAMS_VINO } },
      { etiqueta: 'nombre >80', body: { nombre: 'x'.repeat(81), parametros: PARAMS_VINO } },
      {
        etiqueta: 'color de línea no hex',
        body: { nombre: 'QA P4 preset malo', parametros: { ...PARAMS_VINO, color_linea: 'rojo' } },
      },
      {
        etiqueta: 'fuente fuera de catálogo',
        body: { nombre: 'QA P4 preset malo', parametros: { ...PARAMS_VINO, fuente: 'Comic Sans' } },
      },
      {
        etiqueta: 'tamano_texto distinto de auto',
        body: { nombre: 'QA P4 preset malo', parametros: { ...PARAMS_VINO, tamano_texto: '12' } },
      },
    ];
    for (const caso of casos) {
      const respuesta = await api('/api/disenos', { method: 'POST', body: caso.body });
      assertStatus(respuesta, 400, `POST /api/disenos (${caso.etiqueta})`);
      assertErrorJson(respuesta, `POST /api/disenos (${caso.etiqueta})`);
    }
  });

  test('DELETE borra solo presets; 404 al repetir y nunca toca el diseño del proyecto', async () => {
    // API-P2 §1 sigue vinculante: PUT /diseno recibe el ParametrosDiseno plano.
    const put = await api(`/api/proyectos/${estado.proyecto.id}/diseno`, {
      method: 'PUT',
      body: PARAMS_VINO,
    });
    assertStatus(put, 200, 'PUT /diseno del proyecto');
    const getDiseno = await api(`/api/proyectos/${estado.proyecto.id}/diseno`);
    assertStatus(getDiseno, 200, 'GET /diseno del proyecto');
    assert.equal(getDiseno.json.guardado, true);
    assert.deepEqual(getDiseno.json.diseno, PARAMS_VINO);

    // /api/disenos/:id solo borra presets: un id inexistente da 404 y el
    // diseño del proyecto sigue intacto (no se expone su id por contrato P2).
    const borrarDisenoProyecto = await api('/api/disenos/999999', { method: 'DELETE' });
    assertStatus(borrarDisenoProyecto, 404, 'DELETE /api/disenos/:id inexistente');
    assertErrorJson(borrarDisenoProyecto, 'DELETE /api/disenos/:id inexistente');
    const trasIntento = await api(`/api/proyectos/${estado.proyecto.id}/diseno`);
    assertStatus(trasIntento, 200, 'GET /diseno tras intento de borrado');
    assert.equal(trasIntento.json.guardado, true, 'el diseño del proyecto debe conservarse');
    assert.deepEqual(trasIntento.json.diseno, PARAMS_VINO);

    const presetId = estado.presetsCreados.shift();
    assert.ok(presetId, 'debe existir un preset para borrar');
    const borrar = await api(`/api/disenos/${presetId}`, { method: 'DELETE' });
    assertStatus(borrar, 204, 'DELETE /api/disenos/:id');
    const repetido = await api(`/api/disenos/${presetId}`, { method: 'DELETE' });
    assertStatus(repetido, 404, 'DELETE repetido /api/disenos/:id');
    const listado = await api('/api/disenos');
    const ids = listado.json.disenos.map((diseno) => diseno.id);
    assert.ok(!ids.includes(presetId), 'el preset borrado no debe aparecer');
  });

  test('409/404 coherentes al borrar un preset inexistente', async () => {
    const respuesta = await api('/api/disenos/999999', { method: 'DELETE' });
    assert.ok([404, 400].includes(respuesta.status), `DELETE preset inexistente: HTTP ${respuesta.status}`);
    assertErrorJson(respuesta, 'DELETE preset inexistente');
  });
});

// ---------------------------------------------------------------------------
// Exportación 1.1 — GET /api/proyectos/:id/exportar
// ---------------------------------------------------------------------------

describe('API-P4 §3.1 · GET /api/proyectos/:id/exportar (formato 1.1)', () => {
  const estado = { fixture: null, cargado: null, exportado: null };

  before(async () => {
    await limpiar();
    estado.fixture = cargarFixture('ejemplo1-quimica.json');
    estado.cargado = await cargarFixtureEnApi(api, estado.fixture);
    const respuesta = await exportar(estado.cargado.proyectoId);
    assertStatus(respuesta, 200, 'GET /exportar inicial');
    estado.exportado = respuesta.json;
  });

  after(async () => {
    await borrarProyectoSilencioso(api, estado.cargado?.proyectoId);
  });

  test('devuelve el documento snapflowh2o-bfd-json 1.1 con control documental', () => {
    const exportado = estado.exportado;
    assert.equal(exportado.meta.formato, 'snapflowh2o-bfd-json');
    assert.equal(exportado.meta.version_formato, '1.1');
    assert.ok(!Number.isNaN(Date.parse(exportado.meta.generado_en)), 'generado_en debe ser ISO-8601');
    const control = exportado.meta.control_documental;
    assert.equal(control.empresa, estado.fixture.proyecto.empresa);
    assert.equal(control.anio_base, 2026);
    assert.equal(control.unidad, 'm³/d');
    assert.equal(control.version, 1);
    assert.equal(control.responsable, estado.fixture.proyecto.responsable);
  });

  test('incluye proyecto (con versión), bloques, corrientes y diseño', () => {
    const exportado = estado.exportado;
    assert.equal(exportado.proyecto.id, estado.cargado.proyectoId);
    assert.equal(exportado.proyecto.version, 1);
    assert.equal(exportado.proyecto.frontera_sistema, estado.fixture.proyecto.frontera_sistema);
    assert.equal(exportado.bloques.length, estado.fixture.bloques.length);
    assert.equal(exportado.corrientes.length, estado.fixture.corrientes.length);
    for (const corriente of exportado.corrientes) {
      assert.equal(typeof corriente.caudal_m3d, 'number');
      assert.equal(typeof corriente.es_estimado, 'boolean');
    }
    assert.deepEqual(exportado.diseno, {
      color_linea: '#000000',
      estilo_cuadro: 'recto',
      fuente: 'Arial',
      color_fuente: '#000000',
      tamano_texto: 'auto',
    });
  });

  test('contadores y códigos históricos reflejan el estado D1', () => {
    const { contadores, codigos_historicos: historicos, bloques } = estado.exportado;
    assert.ok(Array.isArray(contadores) && contadores.length > 0);
    const mapa = Object.fromEntries(contadores.map((contador) => [contador.prefijo, contador.ultimo_consecutivo]));
    for (const prefijo of ['CAP', 'ALM', 'PRE', 'PRO', 'TRA', 'EVA']) {
      const esperado = Math.max(
        0,
        ...bloques
          .filter((bloque) => bloque.codigo.startsWith(`${prefijo}-`))
          .map((bloque) => Number(bloque.codigo.split('-')[1])),
      );
      assert.equal(mapa[prefijo], esperado, `contador ${prefijo}`);
    }
    const codigos = new Set(bloques.map((bloque) => bloque.codigo));
    for (const historico of historicos) {
      assert.ok(codigos.has(historico.codigo), `el histórico ${historico.codigo} debe ser un código vivo del fixture`);
      assert.equal(typeof historico.creado_en, 'string');
    }
  });

  test('incluye la verificación completa con checklist y candado', () => {
    const verificacion = estado.exportado.verificacion;
    assert.equal(verificacion.valido, true);
    assert.equal(verificacion.exportable, true);
    assert.equal(verificacion.checklist.length, 10);
    assert.deepEqual(verificacion.resumen_checklist, { pasa: 8, falla: 0, manual: 2, no_aplica: 0 });
    assert.deepEqual(verificacion.motivos_no_exportable, []);
  });

  test('refleja el diseño guardado del proyecto', async () => {
    const put = await api(`/api/proyectos/${estado.cargado.proyectoId}/diseno`, {
      method: 'PUT',
      body: PARAMS_VINO,
    });
    assertStatus(put, 200, 'PUT /diseno');
    const respuesta = await exportar(estado.cargado.proyectoId);
    assertStatus(respuesta, 200, 'GET /exportar con diseño');
    assert.deepEqual(respuesta.json.diseno, PARAMS_VINO);
  });

  test('404 si el proyecto no existe', async () => {
    const respuesta = await exportar(999999);
    assertStatus(respuesta, 404, 'GET /exportar proyecto inexistente');
    assertErrorJson(respuesta, 'GET /exportar proyecto inexistente');
  });
});

// ---------------------------------------------------------------------------
// Importación — POST /api/proyectos/importar
// ---------------------------------------------------------------------------

describe('API-P4 §3.2 · importación 1.1 y 1.0', () => {
  const estado = { fixture: null, cargado: null, base: null, importados: [] };

  before(async () => {
    await limpiar();
    estado.fixture = cargarFixture('ejemplo1-quimica.json');
    estado.cargado = await cargarFixtureEnApi(api, estado.fixture);
    const respuesta = await exportar(estado.cargado.proyectoId);
    assertStatus(respuesta, 200, 'GET /exportar base');
    estado.base = respuesta.json;
  });

  after(async () => {
    for (const proyectoId of estado.importados) {
      await borrarProyectoSilencioso(api, proyectoId);
    }
    await borrarProyectoSilencioso(api, estado.cargado?.proyectoId);
  });

  test('importa 1.1: crea un proyecto nuevo con el dominio idéntico', async () => {
    const respuesta = await importar(estado.base);
    assertStatus(respuesta, 201, 'POST /importar 1.1');
    assert.ok(Number.isInteger(respuesta.json.proyecto?.id), 'la respuesta debe traer el proyecto creado');
    const nuevoId = respuesta.json.proyecto.id;
    estado.importados.push(nuevoId);
    assert.notEqual(nuevoId, estado.cargado.proyectoId, 'la importación debe crear un proyecto nuevo');

    const exportadoNuevo = await exportar(nuevoId);
    assertStatus(exportadoNuevo, 200, 'GET /exportar del importado');
    assertDominioIgual(exportadoNuevo.json, estado.base, 'el dominio importado debe ser idéntico al original');
    assert.notEqual(
      exportadoNuevo.json.bloques[0]?.id,
      estado.base.bloques[0]?.id,
      'los ids internos no se preservan',
    );
  });

  test('preserva versión, contadores y códigos históricos del JSON 1.1', async () => {
    const documento = conContadoresYHistorico(estado.base);
    const respuesta = await importar(documento);
    assertStatus(respuesta, 201, 'POST /importar 1.1 con versión/contadores');
    const nuevoId = respuesta.json.proyecto.id;
    estado.importados.push(nuevoId);
    assert.equal(respuesta.json.proyecto.version, 7, 'la versión del documento se preserva');

    const exportadoNuevo = await exportar(nuevoId);
    assertStatus(exportadoNuevo, 200, 'GET /exportar (preservación)');
    assert.equal(exportadoNuevo.json.proyecto.version, 7);
    const cap = exportadoNuevo.json.contadores.find((contador) => contador.prefijo === 'CAP');
    assert.equal(cap?.ultimo_consecutivo, 9, 'el contador CAP debe preservarse del documento');
    const historicos = exportadoNuevo.json.codigos_historicos.map((historico) => historico.codigo);
    assert.ok(historicos.includes('CAP-09'), 'el histórico del documento debe preservarse');
  });

  test('importa 1.0: reconstruye contadores e histórico sin contadores explícitos', async () => {
    const documento = clonar(estado.base);
    documento.meta.version_formato = '1.0';
    delete documento.contadores;
    delete documento.codigos_historicos;
    documento.proyecto.version = 5;

    const respuesta = await importar(documento);
    assertStatus(respuesta, 201, 'POST /importar 1.0');
    const nuevoId = respuesta.json.proyecto.id;
    estado.importados.push(nuevoId);

    const exportadoNuevo = await exportar(nuevoId);
    assertStatus(exportadoNuevo, 200, 'GET /exportar (1.0 importado)');
    assert.equal(exportadoNuevo.json.meta.version_formato, '1.1');
    assert.equal(exportadoNuevo.json.proyecto.version, 5, 'la versión sí se preserva en 1.0');

    // Contadores reconstruidos = máximo por prefijo de los códigos vivos.
    const esperados = {};
    for (const bloque of exportadoNuevo.json.bloques) {
      const [prefijo, consecutivo] = bloque.codigo.split('-');
      esperados[prefijo] = Math.max(esperados[prefijo] ?? 0, Number(consecutivo));
    }
    const reconstruidos = Object.fromEntries(
      exportadoNuevo.json.contadores.map((contador) => [contador.prefijo, contador.ultimo_consecutivo]),
    );
    assert.deepEqual(reconstruidos, esperados, '1.0 reconstruye contadores con MAX por prefijo');

    const historicos = new Set(exportadoNuevo.json.codigos_historicos.map((historico) => historico.codigo));
    for (const bloque of exportadoNuevo.json.bloques) {
      assert.ok(historicos.has(bloque.codigo), `el histórico reconstruido debe incluir ${bloque.codigo}`);
    }
  });

  test('doble importación del mismo JSON ⇒ dos proyectos con dominio idéntico', async () => {
    const primero = await importar(estado.base);
    assertStatus(primero, 201, 'POST /importar (1.ª)');
    const segundo = await importar(estado.base);
    assertStatus(segundo, 201, 'POST /importar (2.ª)');
    const idPrimero = primero.json.proyecto.id;
    const idSegundo = segundo.json.proyecto.id;
    estado.importados.push(idPrimero, idSegundo);
    assert.notEqual(idPrimero, idSegundo, 'cada importación crea un proyecto distinto');

    const [exportadoPrimero, exportadoSegundo] = await Promise.all([exportar(idPrimero), exportar(idSegundo)]);
    assertStatus(exportadoPrimero, 200, 'GET /exportar 1.º');
    assertStatus(exportadoSegundo, 200, 'GET /exportar 2.º');
    assertDominioIgual(exportadoSegundo.json, exportadoPrimero.json, 'el dominio de ambas importaciones coincide');
    assertDominioIgual(exportadoPrimero.json, estado.base, 'el dominio coincide con el original');
  });

  test('errores: formato, versión, códigos, caudal, FK y JSON malformado no crean proyectos', async () => {
    const antes = (await listarProyectos(api)).length;
    const casos = [];

    const formato = clonar(estado.base);
    formato.meta.formato = 'otro-formato';
    casos.push(['meta.formato inválido', formato]);

    const version = clonar(estado.base);
    version.meta.version_formato = '2.0';
    casos.push(['version_formato no soportada', version]);

    const codigo = clonar(estado.base);
    codigo.bloques[0].codigo = 'XX-01';
    codigo.corrientes = [];
    casos.push(['código de bloque inválido', codigo]);

    const caudal = clonar(estado.base);
    caudal.corrientes[0].caudal_m3d = 0;
    casos.push(['caudal 0', caudal]);

    const categoria = clonar(estado.base);
    categoria.bloques[0].cat_bloque = 7;
    casos.push(['categoría fuera de 1–6', categoria]);

    const fkRota = clonar(estado.base);
    fkRota.corrientes[0].destino_bloque_id = 999999;
    casos.push(['referencia a bloque inexistente', fkRota]);

    const duplicado = clonar(estado.base);
    duplicado.bloques[1].codigo = duplicado.bloques[0].codigo;
    casos.push(['código duplicado', duplicado]);

    for (const [etiqueta, documento] of casos) {
      const respuesta = await importar(documento);
      assertStatus(respuesta, 400, `POST /importar (${etiqueta})`);
      assertErrorJson(respuesta, `POST /importar (${etiqueta})`);
    }

    const malformado = await api('/api/proyectos/importar', {
      method: 'POST',
      rawBody: '{"meta": ',
    });
    assertStatus(malformado, 400, 'POST /importar (JSON malformado)');
    assertErrorJson(malformado, 'POST /importar (JSON malformado)');

    const despues = (await listarProyectos(api)).length;
    assert.equal(despues, antes, 'las importaciones inválidas no deben dejar proyectos parciales');
  });

  test('importar un documento sin bloques es válido (proyecto vacío) o 400 explicado', async () => {
    const documento = clonar(estado.base);
    documento.bloques = [];
    documento.corrientes = [];
    documento.contadores = [];
    documento.codigos_historicos = [];
    const respuesta = await importar(documento);
    if (respuesta.status === 201) {
      estado.importados.push(respuesta.json.proyecto.id);
      const exportado = await exportar(respuesta.json.proyecto.id);
      assertStatus(exportado, 200, 'GET /exportar proyecto vacío importado');
      assert.equal(exportado.json.bloques.length, 0);
    } else {
      assertStatus(respuesta, 400, 'POST /importar proyecto vacío');
      assertErrorJson(respuesta, 'POST /importar proyecto vacío');
    }
  });
});

// ---------------------------------------------------------------------------
// Regresión P0–P3
// ---------------------------------------------------------------------------

describe('API-P4 · P0–P3 intactas tras añadir presets/import/export', () => {
  before(async () => {
    await limpiar();
  });

  test('health, CRUD P0 y verificación P3 siguen respondiendo', async () => {
    const health = await api('/api/health');
    assertStatus(health, 200, 'GET /api/health');
    assert.equal(health.json.ok, true);

    const proyecto = await crearProyecto('QA-P4 Regresion');
    try {
      const cap = await api(`/api/proyectos/${proyecto.id}/bloques`, {
        method: 'POST',
        body: { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red municipal' },
      });
      assertStatus(cap, 201, 'POST bloque P0');
      const pro = await api(`/api/proyectos/${proyecto.id}/bloques`, {
        method: 'POST',
        body: { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' },
      });
      assertStatus(pro, 201, 'POST bloque P0');
      const corrientes = [
        {
          tipo: 'entrada_externa',
          origen_bloque_id: null,
          origen_texto: 'Red municipal',
          destino_bloque_id: cap.json.bloque.id,
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor de red',
        },
        {
          tipo: 'salida_bloque',
          origen_bloque_id: cap.json.bloque.id,
          destino_bloque_id: pro.json.bloque.id,
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor interno',
        },
        {
          tipo: 'perdida_evap',
          origen_bloque_id: pro.json.bloque.id,
          destino_bloque_id: null,
          destino_texto: 'Evaporación',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Bitácora',
        },
      ];
      for (const corriente of corrientes) {
        const respuesta = await api(`/api/proyectos/${proyecto.id}/corrientes`, {
          method: 'POST',
          body: corriente,
        });
        assertStatus(respuesta, 201, `POST corriente ${corriente.tipo}`);
      }

      const verificacion = await api(`/api/proyectos/${proyecto.id}/verificar`, { method: 'POST' });
      assertStatus(verificacion, 200, 'POST /verificar P3');
      assert.equal(verificacion.json.checklist.length, 10);
      assert.deepEqual(verificacion.json.resumen_checklist, { pasa: 8, falla: 0, manual: 2, no_aplica: 0 });
      assert.equal(verificacion.json.exportable, true);

      const diseno = await api(`/api/proyectos/${proyecto.id}/diseno`);
      assertStatus(diseno, 200, 'GET /diseno P2');
      assert.equal(diseno.json.guardado, false);
      assert.equal(diseno.json.diseno.fuente, 'Arial');

      const borrar = await api(`/api/proyectos/${proyecto.id}`, { method: 'DELETE' });
      assertStatus(borrar, 200, 'DELETE proyecto P0');
    } finally {
      await borrarProyectoSilencioso(api, proyecto.id);
    }
  });
});
