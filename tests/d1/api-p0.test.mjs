/**
 * SnapFlowH2O — Pruebas de la API P0 (D1 emulado)
 * =============================================================================
 * Contrato vinculante : docs/00/API-P0.md
 * Plan de pruebas     : docs/00/Arquitectura_BFP_OHI.md §12 (T-BFP-01)
 * ADR                 : docs/00/ADR/ADR-005-estrategia-pruebas-p0.md
 *
 * Se ejecuta SIEMPRE a través del orquestador `scripts/test-d1.mjs`
 * (`npm run test:d1`), que:
 *   1. limpia `.wrangler/test-state` y aplica las migraciones locales,
 *   2. levanta `wrangler pages dev dist --persist-to .wrangler/test-state`,
 *   3. exporta BFP_TEST_BASE_URL (servidor abierto) y
 *      BFP_TEST_TOKEN_BASE_URL + BFP_TEST_TOKEN (servidor con Bearer).
 *
 * Runner: `node --test` (sin framework adicional). Los describes corren en
 * orden y cada uno provee y limpia su propio estado; ningún test depende de
 * que otro haya corrido antes.
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.BFP_TEST_BASE_URL;
const TOKEN_BASE = process.env.BFP_TEST_TOKEN_BASE_URL;
const TOKEN = process.env.BFP_TEST_TOKEN;

const REQUIRED_ENV = ['BFP_TEST_BASE_URL', 'BFP_TEST_TOKEN_BASE_URL', 'BFP_TEST_TOKEN'];
const faltantes = REQUIRED_ENV.filter((nombre) => !process.env[nombre]);
if (faltantes.length > 0) {
  throw new Error(
    `Faltan variables de entorno: ${faltantes.join(', ')}. ` +
      'Ejecuta las pruebas con "npm run test:d1" (orquestador scripts/test-d1.mjs).',
  );
}

// ---------------------------------------------------------------------------
// Utilidades HTTP
// ---------------------------------------------------------------------------

const FETCH_TIMEOUT_MS = 15_000;

function urlDe(ruta, base = BASE) {
  return new URL(ruta, base).toString();
}

/**
 * Petición JSON a la API. Nunca lanza por status; devuelve el cuerpo crudo y
 * el JSON parseado (null si el cuerpo no es JSON).
 */
async function api(ruta, { base = BASE, method = 'GET', body, headers = {} } = {}) {
  const init = {
    method,
    headers: { accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  };
  if (body !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(urlDe(ruta, base), init);
  const texto = await res.text();
  let json = null;
  if (texto) {
    try {
      json = JSON.parse(texto);
    } catch {
      json = null;
    }
  }
  return { status: res.status, headers: res.headers, texto, json };
}

function assertStatus(respuesta, esperado, etiqueta) {
  assert.equal(
    respuesta.status,
    esperado,
    `${etiqueta}: se esperaba HTTP ${esperado}, se obtuvo ${respuesta.status}. Cuerpo: ${respuesta.texto.slice(0, 500)}`,
  );
}

function assertErrorJson(respuesta, etiqueta) {
  assert.ok(
    respuesta.json && typeof respuesta.json.error === 'string' && respuesta.json.error.length > 0,
    `${etiqueta}: se esperaba el formato de error {"error":"<codigo>","mensaje":"<texto>"}. Cuerpo: ${respuesta.texto.slice(0, 500)}`,
  );
}

function assertNumeroCercano(valor, esperado, etiqueta, tolerancia = 1e-6) {
  assert.equal(typeof valor, 'number', `${etiqueta}: se esperaba un número, se obtuvo ${JSON.stringify(valor)}`);
  assert.ok(
    Math.abs(valor - esperado) <= tolerancia,
    `${etiqueta}: se esperaba ${esperado} (±${tolerancia}), se obtuvo ${valor}`,
  );
}

// ---------------------------------------------------------------------------
// Fixtures y limpieza (deterministas e idempotentes)
// ---------------------------------------------------------------------------

const EMPRESA_SMOKE = 'Industria Química Ejemplo';
const EMPRESA_VALIDACIONES = 'QA-P0 Validaciones';
const EMPRESA_AJENA = 'QA-P0 Proyecto Ajeno';
const EMPRESA_CASCADA = 'QA-P0 Cascada';
const EMPRESA_UNIDAD_NORMALIZADA = 'QA-P0 Unidad m³/d';

const EMPRESAS_FIXTURE = new Set([
  EMPRESA_SMOKE,
  EMPRESA_VALIDACIONES,
  EMPRESA_AJENA,
  EMPRESA_CASCADA,
  EMPRESA_UNIDAD_NORMALIZADA,
]);

async function listarProyectos(base = BASE) {
  const respuesta = await api('/api/proyectos', { base });
  if (respuesta.status !== 200) return [];
  return Array.isArray(respuesta.json?.proyectos) ? respuesta.json.proyectos : [];
}

/** Borra cualquier proyecto de fixture que haya quedado de una corrida anterior. */
async function limpiarFixtures(base = BASE) {
  const proyectos = await listarProyectos(base);
  for (const proyecto of proyectos) {
    if (proyecto && EMPRESAS_FIXTURE.has(proyecto.empresa)) {
      await api(`/api/proyectos/${proyecto.id}`, { base, method: 'DELETE' });
    }
  }
}

async function borrarProyectoSilencioso(id, base = BASE) {
  if (id === undefined || id === null) return;
  try {
    await api(`/api/proyectos/${id}`, { base, method: 'DELETE' });
  } catch {
    // La limpieza no debe enmascarar el resultado de los tests.
  }
}

function crearProyectoInput(empresa) {
  return {
    empresa,
    anio_base: 2026,
    periodo: '300 días',
    unidad: 'm3/d',
  };
}

async function crearProyecto(empresa, base = BASE) {
  const respuesta = await api('/api/proyectos', { base, method: 'POST', body: crearProyectoInput(empresa) });
  assertStatus(respuesta, 201, `POST /api/proyectos (${empresa})`);
  const proyecto = respuesta.json?.proyecto;
  assert.ok(proyecto && Number.isInteger(proyecto.id), `POST /api/proyectos (${empresa}): respuesta sin proyecto.id`);
  return proyecto;
}

async function crearBloque(proyectoId, input, base = BASE) {
  return api(`/api/proyectos/${proyectoId}/bloques`, { base, method: 'POST', body: input });
}

async function crearCorriente(proyectoId, input, base = BASE) {
  return api(`/api/proyectos/${proyectoId}/corrientes`, { base, method: 'POST', body: input });
}

// ---------------------------------------------------------------------------
// §4.1 — Health
// ---------------------------------------------------------------------------

describe('API-P0 §2 · GET /api/health', () => {
  test('responde 200 con la forma del contrato (app, db y auth)', async () => {
    const respuesta = await api('/api/health');
    assertStatus(respuesta, 200, 'GET /api/health');
    assert.equal(respuesta.json?.ok, true, 'health.ok debe ser true');
    assert.equal(respuesta.json?.app, 'SnapFlowH2O', 'health.app debe ser "SnapFlowH2O"');
    assert.equal(respuesta.json?.db, 'bfp-db', 'health.db debe ser "bfp-db" (binding D1)');
    assert.ok(
      ['abierto', 'bearer'].includes(respuesta.json?.auth),
      `health.auth debe ser "abierto" o "bearer", se obtuvo ${JSON.stringify(respuesta.json?.auth)}`,
    );
  });

  test('el servidor sin BFP_API_TOKEN reporta auth "abierto"', async () => {
    const respuesta = await api('/api/health');
    assertStatus(respuesta, 200, 'GET /api/health (servidor abierto)');
    assert.equal(respuesta.json?.auth, 'abierto', 'sin BFP_API_TOKEN todas las rutas deben ser abiertas');
  });

  test('GET /api/proyectos responde 200 con el arreglo "proyectos" ordenado por id', async () => {
    const respuesta = await api('/api/proyectos');
    assertStatus(respuesta, 200, 'GET /api/proyectos');
    assert.ok(Array.isArray(respuesta.json?.proyectos), 'la respuesta debe incluir el arreglo "proyectos"');
    const ids = respuesta.json.proyectos.map((proyecto) => proyecto.id);
    const ordenados = [...ids].sort((a, b) => a - b);
    assert.deepEqual(ids, ordenados, 'GET /api/proyectos debe devolver los proyectos en orden id asc');
  });
});

// ---------------------------------------------------------------------------
// §4 — Smoke test obligatorio
// ---------------------------------------------------------------------------

describe('API-P0 §4 · smoke obligatorio (proyecto, bloques, corrientes, persistencia)', () => {
  const estado = {
    proyectoId: null,
    respuestas: {},
    cap: null,
    alm: null,
    entrada: null,
    salida: null,
  };

  before(async () => {
    await limpiarFixtures();

    // 2) Proyecto "Industria Química Ejemplo" — 2026, "300 días", m3/d.
    const proyecto = await crearProyecto(EMPRESA_SMOKE);
    estado.proyectoId = proyecto.id;

    // 3) Bloques CAP-01 (cat 1) y ALM-01 (cat 2).
    const respuestaCap = await crearBloque(proyecto.id, {
      codigo: 'CAP-01',
      cat_bloque: 1,
      nombre_bloque: 'Captación de agua de red',
    });
    assertStatus(respuestaCap, 201, 'POST /api/proyectos/:id/bloques (CAP-01)');
    estado.cap = respuestaCap.json?.bloque;
    assert.ok(estado.cap?.id, 'respuesta sin bloque.id para CAP-01');

    const respuestaAlm = await crearBloque(proyecto.id, {
      codigo: 'ALM-01',
      cat_bloque: 2,
      nombre_bloque: 'Almacenamiento de agua cruda',
    });
    assertStatus(respuestaAlm, 201, 'POST /api/proyectos/:id/bloques (ALM-01)');
    estado.alm = respuestaAlm.json?.bloque;
    assert.ok(estado.alm?.id, 'respuesta sin bloque.id para ALM-01');

    // 4) Corriente de entrada externa: 10 l/s → 864 m3/d.
    // P1: un dato medido exige fuente_dato (R-5).
    const respuestaEntrada = await crearCorriente(proyecto.id, {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: estado.cap.id,
      caudal: 10,
      unidad: 'l/s',
      es_estimado: false,
      fuente_dato: 'Medidor de la toma de red municipal (P0)',
    });
    assertStatus(respuestaEntrada, 201, 'POST /api/proyectos/:id/corrientes (10 l/s)');
    estado.entrada = respuestaEntrada.json?.corriente;
    assert.ok(estado.entrada?.id, 'respuesta sin corriente.id para la entrada externa');

    // 4) Corriente de salida de bloque: 864 m3/d → 864 m3/d.
    const respuestaSalida = await crearCorriente(proyecto.id, {
      tipo: 'salida_bloque',
      origen_bloque_id: estado.cap.id,
      destino_bloque_id: estado.alm.id,
      caudal: 864,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor de salida de captación (P0)',
    });
    assertStatus(respuestaSalida, 201, 'POST /api/proyectos/:id/corrientes (864 m3/d)');
    estado.salida = respuestaSalida.json?.corriente;
    assert.ok(estado.salida?.id, 'respuesta sin corriente.id para la salida de bloque');
  });

  after(async () => {
    await borrarProyectoSilencioso(estado.proyectoId);
  });

  test('2. POST /api/proyectos crea el proyecto con los datos generales del contrato', async () => {
    // El proyecto se creó en el hook: se vuelve a leer para verificar la
    // forma persistida (GET /api/proyectos/:id).
    const respuesta = await api(`/api/proyectos/${estado.proyectoId}`);
    assertStatus(respuesta, 200, 'GET /api/proyectos/:id');
    const proyecto = respuesta.json?.proyecto;
    assert.ok(proyecto, 'la respuesta debe incluir "proyecto"');
    assert.equal(proyecto.id, estado.proyectoId);
    assert.equal(proyecto.empresa, EMPRESA_SMOKE);
    assert.equal(proyecto.anio_base, 2026);
    assert.equal(proyecto.periodo, '300 días');
    assert.equal(proyecto.unidad, 'm3/d', 'la unidad canónica del contrato es "m3/d"');
    assert.equal(
      proyecto.descripcion_proceso,
      'Diagrama de Bloques de Agua',
      'descripcion_proceso debe tener el default del contrato',
    );
  });

  test('3. POST /api/proyectos/:id/bloques crea CAP-01 (cat 1) y ALM-01 (cat 2)', async () => {
    assert.equal(estado.cap?.codigo, 'CAP-01');
    assert.equal(estado.cap?.cat_bloque, 1);
    assert.equal(estado.alm?.codigo, 'ALM-01');
    assert.equal(estado.alm?.cat_bloque, 2);

    const respuesta = await api(`/api/proyectos/${estado.proyectoId}/bloques`);
    assertStatus(respuesta, 200, 'GET /api/proyectos/:id/bloques');
    assert.ok(Array.isArray(respuesta.json?.bloques), 'la respuesta debe incluir "bloques"');
    assert.equal(respuesta.json.bloques.length, 2, 'deben persistir exactamente 2 bloques');
    const codigos = respuesta.json.bloques.map((bloque) => bloque.codigo).sort();
    assert.deepEqual(codigos, ['ALM-01', 'CAP-01']);
  });

  test('4a. 10 l/s se normaliza a caudal_m3d = 864 (1 l/s = 86.4 m³/d)', async () => {
    assert.equal(estado.entrada?.tipo, 'entrada_externa');
    assert.equal(estado.entrada?.caudal, 10);
    assert.equal(estado.entrada?.unidad, 'l/s');
    assertNumeroCercano(estado.entrada?.caudal_m3d, 864, 'entrada externa 10 l/s');
    assert.equal(estado.entrada?.origen_bloque_id, null);
    assert.equal(estado.entrada?.destino_bloque_id, estado.cap.id);
  });

  test('4b. 864 m3/d se conserva como caudal_m3d = 864', async () => {
    assert.equal(estado.salida?.tipo, 'salida_bloque');
    assert.equal(estado.salida?.caudal, 864);
    assert.equal(estado.salida?.unidad, 'm3/d');
    assertNumeroCercano(estado.salida?.caudal_m3d, 864, 'salida de bloque 864 m³/d');
    assert.equal(estado.salida?.origen_bloque_id, estado.cap.id);
    assert.equal(estado.salida?.destino_bloque_id, estado.alm.id);
  });

  test('5. GET /api/proyectos/:id persiste proyecto, 2 bloques y 2 corrientes normalizadas', async () => {
    const respuesta = await api(`/api/proyectos/${estado.proyectoId}`);
    assertStatus(respuesta, 200, 'GET /api/proyectos/:id');

    const { proyecto, bloques, corrientes } = respuesta.json ?? {};
    assert.ok(proyecto, 'la respuesta debe incluir "proyecto"');
    assert.equal(proyecto.id, estado.proyectoId);
    assert.equal(proyecto.empresa, EMPRESA_SMOKE);

    assert.ok(Array.isArray(bloques), 'la respuesta debe incluir el arreglo "bloques"');
    assert.equal(bloques.length, 2, 'deben persistir 2 bloques');
    const bloqueCap = bloques.find((bloque) => bloque.codigo === 'CAP-01');
    const bloqueAlm = bloques.find((bloque) => bloque.codigo === 'ALM-01');
    assert.ok(bloqueCap && bloqueAlm, 'deben persistir CAP-01 y ALM-01');

    assert.ok(Array.isArray(corrientes), 'la respuesta debe incluir el arreglo "corrientes"');
    assert.equal(corrientes.length, 2, 'deben persistir 2 corrientes');
    const corrienteEntrada = corrientes.find((corriente) => corriente.id === estado.entrada.id);
    const corrienteSalida = corrientes.find((corriente) => corriente.id === estado.salida.id);
    assert.ok(corrienteEntrada, 'la corriente de entrada externa debe persistir');
    assert.ok(corrienteSalida, 'la corriente de salida de bloque debe persistir');
    assertNumeroCercano(corrienteEntrada.caudal_m3d, 864, 'entrada persistida (GET)');
    assertNumeroCercano(corrienteSalida.caudal_m3d, 864, 'salida persistida (GET)');

    const respuestaCorrientes = await api(`/api/proyectos/${estado.proyectoId}/corrientes`);
    assertStatus(respuestaCorrientes, 200, 'GET /api/proyectos/:id/corrientes');
    assert.equal(respuestaCorrientes.json?.corrientes?.length, 2, 'GET ..corrientes debe devolver 2 corrientes');
  });
});

// ---------------------------------------------------------------------------
// Validaciones 400, 404 y borrado en cascada
// ---------------------------------------------------------------------------

describe('API-P0 §3 · validaciones (400), 404 y DELETE en cascada', () => {
  const estado = {
    proyectoId: null,
    bloqueId: null,
    proyectoAjenoId: null,
    bloqueAjenoId: null,
    proyectoCascadaId: null,
  };

  before(async () => {
    await limpiarFixtures();

    const proyecto = await crearProyecto(EMPRESA_VALIDACIONES);
    estado.proyectoId = proyecto.id;
    const respuestaBloque = await crearBloque(proyecto.id, {
      codigo: 'CAP-01',
      cat_bloque: 1,
      nombre_bloque: 'Captación principal',
    });
    assertStatus(respuestaBloque, 201, 'POST bloque (fixture validaciones)');
    estado.bloqueId = respuestaBloque.json?.bloque?.id;
    assert.ok(estado.bloqueId, 'fixture sin bloqueId');

    const proyectoAjeno = await crearProyecto(EMPRESA_AJENA);
    estado.proyectoAjenoId = proyectoAjeno.id;
    const respuestaBloqueAjeno = await crearBloque(proyectoAjeno.id, {
      codigo: 'ALM-01',
      cat_bloque: 2,
      nombre_bloque: 'Tanque de almacenamiento',
    });
    assertStatus(respuestaBloqueAjeno, 201, 'POST bloque (fixture proyecto ajeno)');
    estado.bloqueAjenoId = respuestaBloqueAjeno.json?.bloque?.id;
    assert.ok(estado.bloqueAjenoId, 'fixture sin bloqueAjenoId');
  });

  after(async () => {
    await borrarProyectoSilencioso(estado.proyectoId);
    await borrarProyectoSilencioso(estado.proyectoAjenoId);
    await borrarProyectoSilencioso(estado.proyectoCascadaId);
  });

  test('400 al crear proyecto con unidad fuera del catálogo', async () => {
    const respuesta = await api('/api/proyectos', {
      method: 'POST',
      body: { empresa: 'QA-P0 Unidad inválida', anio_base: 2026, periodo: '1 día', unidad: 'litros/mes' },
    });
    assertStatus(respuesta, 400, 'POST /api/proyectos (unidad inválida)');
    assertErrorJson(respuesta, 'validación de unidad');
  });

  test('400 al crear bloque con cat_bloque fuera de 1–6', async () => {
    const respuesta = await crearBloque(estado.proyectoId, {
      codigo: 'CAP-02',
      cat_bloque: 7,
      nombre_bloque: 'Categoría inválida',
    });
    assertStatus(respuesta, 400, 'POST bloque (cat_bloque 7)');
    assertErrorJson(respuesta, 'validación de cat_bloque');
  });

  test('400 si es_estimado es true sin metodo_estimacion', async () => {
    const respuesta = await crearCorriente(estado.proyectoId, {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Pozo profundo',
      destino_bloque_id: estado.bloqueId,
      caudal: 5,
      unidad: 'm3/d',
      es_estimado: true,
    });
    assertStatus(respuesta, 400, 'POST corriente (es_estimado sin método)');
    assertErrorJson(respuesta, 'validación de es_estimado/metodo_estimacion');
  });

  test('400 al referenciar un bloque de otro proyecto (ids ajenos)', async () => {
    const respuesta = await crearCorriente(estado.proyectoId, {
      tipo: 'salida_bloque',
      origen_bloque_id: estado.bloqueAjenoId,
      destino_bloque_id: estado.bloqueId,
      caudal: 5,
      unidad: 'm3/d',
      fuente_dato: 'Medidor de prueba (ids ajenos)',
    });
    assertStatus(respuesta, 400, 'POST corriente (bloque de otro proyecto)');
    assertErrorJson(respuesta, 'validación de ids del mismo proyecto');
  });

  test('404 al consultar un proyecto inexistente', async () => {
    const respuesta = await api('/api/proyectos/999999999');
    assertStatus(respuesta, 404, 'GET /api/proyectos/999999999');
    assertErrorJson(respuesta, 'proyecto inexistente');
  });

  test('DELETE /api/proyectos/:id elimina el proyecto y sus hijos (cascada) y luego da 404', async () => {
    const proyecto = await crearProyecto(EMPRESA_CASCADA);
    estado.proyectoCascadaId = proyecto.id;

    const respuestaBloque = await crearBloque(proyecto.id, {
      codigo: 'CAP-01',
      cat_bloque: 1,
      nombre_bloque: 'Captación temporal',
    });
    assertStatus(respuestaBloque, 201, 'POST bloque (fixture cascada)');
    const bloqueId = respuestaBloque.json?.bloque?.id;

    const respuestaCorriente = await crearCorriente(proyecto.id, {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: bloqueId,
      caudal: 1,
      unidad: 'm3/d',
      fuente_dato: 'Recibo de agua de prueba (cascada)',
    });
    assertStatus(respuestaCorriente, 201, 'POST corriente (fixture cascada)');

    const respuestaDelete = await api(`/api/proyectos/${proyecto.id}`, { method: 'DELETE' });
    assertStatus(respuestaDelete, 200, 'DELETE /api/proyectos/:id');
    assert.equal(respuestaDelete.json?.ok, true, 'DELETE debe responder {"ok":true,...}');
    assert.equal(respuestaDelete.json?.eliminado, proyecto.id, 'DELETE debe devolver el id eliminado');

    const respuestaGet = await api(`/api/proyectos/${proyecto.id}`);
    assertStatus(respuestaGet, 404, 'GET proyecto eliminado');

    // El contrato no fija el status de las rutas anidadas para un proyecto
    // inexistente: se acepta 404 o un 200 con arreglos vacíos (sin huérfanos).
    const respuestaBloques = await api(`/api/proyectos/${proyecto.id}/bloques`);
    if (respuestaBloques.status === 200) {
      assert.deepEqual(respuestaBloques.json?.bloques, [], 'no deben quedar bloques huérfanos');
    } else {
      assert.equal(respuestaBloques.status, 404, 'GET bloques de proyecto eliminado debe ser 404');
    }

    const respuestaCorrientes = await api(`/api/proyectos/${proyecto.id}/corrientes`);
    if (respuestaCorrientes.status === 200) {
      assert.deepEqual(respuestaCorrientes.json?.corrientes, [], 'no deben quedar corrientes huérfanas');
    } else {
      assert.equal(respuestaCorrientes.status, 404, 'GET corrientes de proyecto eliminado debe ser 404');
    }

    estado.proyectoCascadaId = null;
  });

  test('la unidad "m³/d" se normaliza a "m3/d" (catálogo del contrato)', async () => {
    const respuesta = await api('/api/proyectos', {
      method: 'POST',
      body: { empresa: EMPRESA_UNIDAD_NORMALIZADA, anio_base: 2026, periodo: '300 días', unidad: 'm³/d' },
    });
    assertStatus(respuesta, 201, 'POST /api/proyectos (unidad "m³/d")');
    try {
      assert.equal(respuesta.json?.proyecto?.unidad, 'm3/d', 'la unidad debe normalizarse a "m3/d"');
    } finally {
      await borrarProyectoSilencioso(respuesta.json?.proyecto?.id);
    }
  });
});

// ---------------------------------------------------------------------------
// Seguridad ligera: BFP_API_TOKEN exige Bearer
// ---------------------------------------------------------------------------

describe('API-P0 §1/§4.7 · autenticación Bearer con BFP_API_TOKEN', () => {
  const conToken = { Authorization: `Bearer ${TOKEN}` };

  test('sin Bearer responde 401 {"error":"no_autorizado"}', async () => {
    const respuesta = await api('/api/health', { base: TOKEN_BASE });
    assertStatus(respuesta, 401, 'GET /api/health sin Authorization');
    assert.equal(respuesta.json?.error, 'no_autorizado');
  });

  test('con Bearer válido responde 200 y auth "bearer"', async () => {
    const respuesta = await api('/api/health', { base: TOKEN_BASE, headers: conToken });
    assertStatus(respuesta, 200, 'GET /api/health con Bearer válido');
    assert.equal(respuesta.json?.ok, true);
    assert.equal(respuesta.json?.auth, 'bearer');
  });

  test('con Bearer inválido responde 401', async () => {
    const respuesta = await api('/api/health', {
      base: TOKEN_BASE,
      headers: { Authorization: 'Bearer token-invalido' },
    });
    assertStatus(respuesta, 401, 'GET /api/health con Bearer inválido');
    assert.equal(respuesta.json?.error, 'no_autorizado');
  });

  test('una ruta de datos (GET /api/proyectos) también exige Bearer', async () => {
    const sinToken = await api('/api/proyectos', { base: TOKEN_BASE });
    assertStatus(sinToken, 401, 'GET /api/proyectos sin Authorization');
    assert.equal(sinToken.json?.error, 'no_autorizado');

    const conBearer = await api('/api/proyectos', { base: TOKEN_BASE, headers: conToken });
    assertStatus(conBearer, 200, 'GET /api/proyectos con Bearer válido');
    assert.ok(Array.isArray(conBearer.json?.proyectos), 'la respuesta autenticada debe incluir "proyectos"');
  });
});
