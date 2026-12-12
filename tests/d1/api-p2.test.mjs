/**
 * SnapFlowH2O — Pruebas D1/API de la fase P2: diseño personalizado
 * =============================================================================
 * Contrato vinculante: docs/00/API-P2.md §1 (GET/PUT /api/proyectos/:id/diseno).
 * ADR-009 §L3 (persistencia JSON, upsert, un diseño por proyecto).
 *
 * Se ejecuta con `npm run test:d1` (scripts/test-d1.mjs), que aplica 0001+0002
 * y vuelca el esquema D1; /diseno usa la tabla `bfp_disenos` de la migración 0003.
 */

import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  crearApi,
  assertStatus,
  assertErrorJson,
  limpiarProyectosDeEmpresas,
  borrarProyectoSilencioso,
} from '../support/api-client.mjs';

const BASE = process.env.BFP_TEST_BASE_URL;
const ARCHIVO_ESQUEMA = process.env.BFP_TEST_SCHEMA_FILE;
if (!BASE) {
  throw new Error(
    'Falta BFP_TEST_BASE_URL. Ejecuta las pruebas con "npm run test:d1" (scripts/test-d1.mjs).',
  );
}

const api = crearApi(BASE);

const EMPRESAS = ['QA-P2 Diseno A', 'QA-P2 Diseno B', 'QA-P2 Diseno C'];

/** Defaults neutros del contrato API-P2 §1 (DA-BFP-10/RB-BFP-18). */
const DISENO_POR_DEFECTO = {
  color_linea: '#000000',
  estilo_cuadro: 'recto',
  fuente: 'Arial',
  color_fuente: '#000000',
  tamano_texto: 'auto',
};

const DISENO_PERSONALIZADO = {
  color_linea: '#1FA97A',
  estilo_cuadro: 'redondeado',
  fuente: 'Georgia',
  color_fuente: '#2E3A46',
  tamano_texto: 'auto',
};

async function limpiar() {
  await limpiarProyectosDeEmpresas(api, EMPRESAS);
}

async function crearProyecto(empresa) {
  const respuesta = await api('/api/proyectos', {
    method: 'POST',
    body: {
      empresa,
      anio_base: 2026,
      periodo: '300 días',
      unidad: 'm3/d',
      responsable: 'QA P2 (responsable de prueba)',
    },
  });
  assertStatus(respuesta, 201, `POST /api/proyectos (${empresa})`);
  return respuesta.json.proyecto;
}

function getDiseno(proyectoId) {
  return api(`/api/proyectos/${proyectoId}/diseno`);
}

function putDiseno(proyectoId, cuerpo) {
  return api(`/api/proyectos/${proyectoId}/diseno`, { method: 'PUT', body: cuerpo });
}

describe('API-P2 · migración 0003 (esquema D1 de bfp_disenos)', () => {
  test('aplica 0003 y 0004: bfp_disenos con nombre, proyecto_id nullable, parametros JSON y timestamps', () => {
    assert.ok(
      ARCHIVO_ESQUEMA,
      'Falta BFP_TEST_SCHEMA_FILE; ejecuta con "npm run test:d1" para volcar el esquema D1.',
    );
    const esquema = JSON.parse(readFileSync(ARCHIVO_ESQUEMA, 'utf8'));
    assert.ok(
      esquema.migraciones.some((nombre) => nombre.startsWith('0003')),
      `falta la migración 0003 (${esquema.migraciones.join(', ')})`,
    );
    // P4 (migración 0004) reconstruye bfp_disenos para presets: 0003 sigue aplicada.
    assert.ok(
      esquema.migraciones.some((nombre) => nombre.startsWith('0004')),
      `falta la migración 0004 (${esquema.migraciones.join(', ')})`,
    );
    assert.ok(esquema.tablas.includes('bfp_disenos'), 'falta la tabla bfp_disenos');
    const nombres = (esquema.columnas_disenos ?? []).map((campo) => campo.name).sort();
    assert.deepEqual(nombres, [
      'created_at',
      'id',
      'nombre',
      'parametros',
      'proyecto_id',
      'updated_at',
    ]);
    const parametros = (esquema.columnas_disenos ?? []).find((campo) => campo.name === 'parametros');
    assert.equal(parametros?.type, 'TEXT');
    const proyectoId = (esquema.columnas_disenos ?? []).find((campo) => campo.name === 'proyecto_id');
    assert.equal(proyectoId?.notnull, 0, 'proyecto_id debe ser NULL para los presets (0004)');
    const nombre = (esquema.columnas_disenos ?? []).find((campo) => campo.name === 'nombre');
    assert.equal(nombre?.notnull, 1, 'nombre es obligatorio (default para diseños de proyecto)');
  });
});

describe('API-P2 §1 · GET/PUT /api/proyectos/:id/diseno', () => {
  const estado = { proyectoA: null, proyectoB: null, proyectoC: null };

  before(async () => {
    await limpiar();
    estado.proyectoA = await crearProyecto('QA-P2 Diseno A');
    estado.proyectoB = await crearProyecto('QA-P2 Diseno B');
    estado.proyectoC = await crearProyecto('QA-P2 Diseno C');
  });

  after(async () => {
    await borrarProyectoSilencioso(api, estado.proyectoA?.id);
    await borrarProyectoSilencioso(api, estado.proyectoB?.id);
    await borrarProyectoSilencioso(api, estado.proyectoC?.id);
  });

  test('GET devuelve los defaults neutros con guardado:false si no hay diseño', async () => {
    const respuesta = await getDiseno(estado.proyectoA.id);
    assertStatus(respuesta, 200, 'GET /diseno (sin fila)');
    assert.equal(respuesta.json?.guardado, false);
    assert.deepEqual(respuesta.json?.diseno, DISENO_POR_DEFECTO);
  });

  test('los defaults son exactamente negro/recto/Arial/negro/auto (RB-BFP-18)', async () => {
    const respuesta = await getDiseno(estado.proyectoB.id);
    assertStatus(respuesta, 200, 'GET /diseno (defaults)');
    assert.equal(respuesta.json.diseno.color_linea, '#000000');
    assert.equal(respuesta.json.diseno.estilo_cuadro, 'recto');
    assert.equal(respuesta.json.diseno.fuente, 'Arial');
    assert.equal(respuesta.json.diseno.color_fuente, '#000000');
    assert.equal(respuesta.json.diseno.tamano_texto, 'auto');
  });

  test('PUT válido persiste el diseño completo (guardado:true, actualizado_en)', async () => {
    const respuesta = await putDiseno(estado.proyectoA.id, DISENO_PERSONALIZADO);
    assertStatus(respuesta, 200, 'PUT /diseno válido');
    assert.equal(respuesta.json?.guardado, true);
    assert.deepEqual(respuesta.json?.diseno, DISENO_PERSONALIZADO);
    assert.equal(typeof respuesta.json?.actualizado_en, 'string');
    assert.ok(respuesta.json.actualizado_en.length > 0, 'actualizado_en no debe estar vacío');
  });

  test('GET tras PUT devuelve el diseño guardado (guardado:true)', async () => {
    const respuesta = await getDiseno(estado.proyectoA.id);
    assertStatus(respuesta, 200, 'GET /diseno tras PUT');
    assert.equal(respuesta.json?.guardado, true);
    assert.deepEqual(respuesta.json?.diseno, DISENO_PERSONALIZADO);
  });

  test('el PUT hace upsert: una segunda actualización reemplaza el diseño', async () => {
    const otro = {
      color_linea: '#0E4E8A',
      estilo_cuadro: 'sombra',
      fuente: 'Helvetica',
      color_fuente: '#2E3A46',
      tamano_texto: 'auto',
    };
    const respuesta = await putDiseno(estado.proyectoA.id, otro);
    assertStatus(respuesta, 200, 'PUT /diseno (upsert)');
    assert.equal(respuesta.json?.guardado, true);
    assert.deepEqual(respuesta.json?.diseno, otro);

    const lectura = await getDiseno(estado.proyectoA.id);
    assertStatus(lectura, 200, 'GET /diseno (upsert)');
    assert.deepEqual(lectura.json?.diseno, otro);
  });

  test('cada proyecto tiene su propio diseño (aislamiento)', async () => {
    const a = await getDiseno(estado.proyectoA.id);
    const b = await getDiseno(estado.proyectoB.id);
    assertStatus(a, 200, 'GET /diseno A');
    assertStatus(b, 200, 'GET /diseno B');
    assert.equal(a.json.guardado, true);
    assert.equal(b.json.guardado, false);
    assert.equal(b.json.diseno.estilo_cuadro, 'recto');

    const guardadoB = await putDiseno(estado.proyectoB.id, {
      ...DISENO_PERSONALIZADO,
      color_linea: '#23B5D3',
    });
    assertStatus(guardadoB, 200, 'PUT /diseno B');
    const bTras = await getDiseno(estado.proyectoB.id);
    assert.equal(bTras.json.diseno.color_linea, '#23B5D3');
    // El diseño de A no cambia al guardar el de B.
    const aTras = await getDiseno(estado.proyectoA.id);
    assert.notEqual(aTras.json.diseno.color_linea, '#23B5D3');
  });

  test('400 si color_linea no es un hex #RRGGBB', async () => {
    const respuesta = await putDiseno(estado.proyectoC.id, {
      ...DISENO_PERSONALIZADO,
      color_linea: '#12345',
    });
    assertStatus(respuesta, 400, 'PUT /diseno color_linea inválido');
    assertErrorJson(respuesta, 'hex de color_linea');
  });

  test('400 si color_fuente no es un hex #RRGGBB', async () => {
    const respuesta = await putDiseno(estado.proyectoC.id, {
      ...DISENO_PERSONALIZADO,
      color_fuente: 'rojo',
    });
    assertStatus(respuesta, 400, 'PUT /diseno color_fuente inválido');
    assertErrorJson(respuesta, 'hex de color_fuente');
  });

  test('400 si estilo_cuadro no está en el catálogo', async () => {
    const respuesta = await putDiseno(estado.proyectoC.id, {
      ...DISENO_PERSONALIZADO,
      estilo_cuadro: 'punteado',
    });
    assertStatus(respuesta, 400, 'PUT /diseno estilo inválido');
    assertErrorJson(respuesta, 'estilo_cuadro');
  });

  test('400 si la fuente no está en el catálogo', async () => {
    const respuesta = await putDiseno(estado.proyectoC.id, {
      ...DISENO_PERSONALIZADO,
      fuente: 'Comic Sans MS',
    });
    assertStatus(respuesta, 400, 'PUT /diseno fuente inválida');
    assertErrorJson(respuesta, 'fuente');
  });

  test('400 si tamano_texto no es "auto"', async () => {
    const respuesta = await putDiseno(estado.proyectoC.id, {
      ...DISENO_PERSONALIZADO,
      tamano_texto: '12',
    });
    assertStatus(respuesta, 400, 'PUT /diseno tamano_texto inválido');
    assertErrorJson(respuesta, 'tamano_texto');
  });

  test('400 si el cuerpo incluye campos extra (no hay actualización parcial)', async () => {
    const respuesta = await putDiseno(estado.proyectoC.id, {
      ...DISENO_PERSONALIZADO,
      sombra: true,
    });
    assertStatus(respuesta, 400, 'PUT /diseno con campo extra');
    assertErrorJson(respuesta, 'campo extra');
  });

  test('400 si falta algún campo obligatorio del diseño', async () => {
    const incompleto = { ...DISENO_PERSONALIZADO };
    delete incompleto.color_fuente;
    const respuesta = await putDiseno(estado.proyectoC.id, incompleto);
    assertStatus(respuesta, 400, 'PUT /diseno incompleto');
    assertErrorJson(respuesta, 'cuerpo incompleto');
  });

  test('400 si el cuerpo no es JSON válido', async () => {
    const respuesta = await api(`/api/proyectos/${estado.proyectoC.id}/diseno`, {
      method: 'PUT',
      rawBody: '{ "color_linea": ',
    });
    assertStatus(respuesta, 400, 'PUT /diseno JSON inválido');
    assertErrorJson(respuesta, 'JSON inválido');
  });

  test('404 si el proyecto no existe (GET y PUT)', async () => {
    const get = await getDiseno(999999999);
    assertStatus(get, 404, 'GET /diseno proyecto inexistente');
    assertErrorJson(get, 'proyecto inexistente');

    const put = await putDiseno(999999999, DISENO_PERSONALIZADO);
    assertStatus(put, 404, 'PUT /diseno proyecto inexistente');
    assertErrorJson(put, 'proyecto inexistente');
  });

  test('405 para métodos no permitidos (POST, DELETE, PATCH)', async () => {
    for (const method of ['POST', 'DELETE', 'PATCH']) {
      const respuesta = await api(`/api/proyectos/${estado.proyectoC.id}/diseno`, {
        method,
        body: DISENO_PERSONALIZADO,
      });
      assertStatus(respuesta, 405, `${method} /diseno`);
      assertErrorJson(respuesta, `405 ${method}`);
      const allow = respuesta.headers.get('allow') ?? '';
      assert.ok(
        allow.includes('GET') && allow.includes('PUT'),
        `la cabecera Allow debe listar GET y PUT (se obtuvo ${JSON.stringify(allow)})`,
      );
    }
  });
});
