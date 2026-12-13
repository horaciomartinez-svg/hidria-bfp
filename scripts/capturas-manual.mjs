#!/usr/bin/env node
/**
 * SnapFlowH2O — Capturas reales de la app para el Manual del Usuario v1.0.
 *
 * Levanta `wrangler pages dev` con D1 local limpia, carga el Ejemplo 1 del
 * Instructivo (industria química, 800 m³/d) y captura la UI final en español
 * para cada paso del manual. Las imágenes quedan en `.tmp/manual-capturas/`.
 *
 * Uso: node scripts/capturas-manual.mjs  (requiere `npm run build`)
 */

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { chromium } from 'playwright';

import {
  REPO_ROOT,
  log,
  assertDistConstruido,
  applyLocalMigrations,
  resetPersistDir,
  puertoLibre,
  startPagesDev,
  waitForHealth,
  killProcessTree,
} from './lib/local-server.mjs';
import { cargarFixture, cargarFixtureEnApi } from '../tests/support/fixtures.mjs';

const PERSIST_DIR = '.wrangler/manual-state';
const PUERTO = Number(process.env.BFP_MANUAL_PORT ?? 8796);
const BASE = `http://127.0.0.1:${PUERTO}`;
const SALIDA = path.join(REPO_ROOT, '.tmp', 'manual-capturas');
const VIEWPORT = { width: 1440, height: 1000 };

let servidor = null;
let navegador = null;

function crearApi(baseUrl) {
  return async (ruta, opciones = {}) => {
    const { method = 'GET', body } = opciones;
    const init = {
      method,
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    };
    if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const respuesta = await fetch(new URL(ruta, baseUrl).toString(), init);
    const texto = await respuesta.text();
    let json = null;
    if (texto) {
      try {
        json = JSON.parse(texto);
      } catch {
        json = null;
      }
    }
    return { status: respuesta.status, texto, json };
  };
}

async function capturar(pagina, nombre, opciones = {}) {
  const ruta = path.join(SALIDA, nombre);
  await pagina.screenshot({ path: ruta, animations: 'disabled', ...opciones });
  log(`  captura ${nombre}`);
  return ruta;
}

async function capturarLocator(pagina, selector, nombre) {
  const ruta = path.join(SALIDA, nombre);
  await pagina.locator(selector).screenshot({ path: ruta, animations: 'disabled' });
  log(`  captura ${nombre}`);
  return ruta;
}

async function apagar() {
  if (navegador) {
    try {
      await navegador.close();
    } catch {
      // Sin efecto.
    }
    navegador = null;
  }
  if (servidor) {
    await killProcessTree(servidor.child);
    servidor = null;
  }
}

async function principal() {
  assertDistConstruido();
  if (!(await puertoLibre(PUERTO))) throw new Error(`puerto ${PUERTO} ocupado`);
  rmSync(SALIDA, { recursive: true, force: true });
  mkdirSync(SALIDA, { recursive: true });

  log(`D1 local limpia en ${PERSIST_DIR}`);
  resetPersistDir(PERSIST_DIR);
  await applyLocalMigrations(PERSIST_DIR);

  log(`levantando app en ${BASE}`);
  servidor = startPagesDev({
    port: PUERTO,
    persistDir: PERSIST_DIR,
    bindings: [['BFP_API_TOKEN', '']],
    label: `[${PUERTO}]`,
  });
  await waitForHealth(PUERTO, { timeoutMs: 120_000, child: servidor.child, logs: servidor.logs });

  const api = crearApi(BASE);
  const fixture = cargarFixture('ejemplo1-quimica.json');
  const cargado = await cargarFixtureEnApi(api, fixture);
  const proyectoId = cargado.proyectoId;

  // Preset de empresa real para el capítulo de presets (se crea vía API).
  const preset = await api('/api/disenos', {
    method: 'POST',
    body: {
      nombre: 'Institucional Química',
      parametros: {
        color_linea: '#611232',
        estilo_cuadro: 'recto',
        fuente: 'Arial',
        color_fuente: '#2E3A46',
        tamano_texto: 'auto',
      },
    },
  });
  if (preset.status !== 201) throw new Error(`no se pudo crear el preset: ${preset.texto}`);

  navegador = await chromium.launch();
  const contexto = await navegador.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  const pagina = await contexto.newPage();
  const capturas = [];

  // 1. Acceso / PWA (dashboard con marca y estado de la app).
  await pagina.goto(`${BASE}/`);
  await pagina.getByText('SnapFlowH2O').first().waitFor({ state: 'visible' });
  capturas.push(await capturar(pagina, '01-acceso-pwa.png'));

  // 2. Crear proyecto: formulario con los datos del Ejemplo 1.
  await pagina.goto(`${BASE}/nuevo`);
  await pagina.locator('#empresa').fill('Industria Química Ejemplo');
  await pagina.locator('#planta').fill('Planta de resinas alquídicas y emulsiones acuosas');
  await pagina
    .locator('#descripcion_proceso')
    .fill('Diagrama de Bloques de Agua — industria química');
  await pagina.locator('#anio_base').fill('2026');
  await pagina.locator('#periodo').fill('300 días de operación/año');
  await pagina
    .locator('#frontera_sistema')
    .fill('De la toma de red municipal y el pozo profundo hasta la descarga al cuerpo receptor');
  await pagina.locator('#responsable').fill('Ingeniería de Procesos (ejemplo Instructivo)');
  capturas.push(await capturar(pagina, '02-crear-proyecto.png'));

  // 3. Captura de bloques (tabla con códigos autogenerados).
  await pagina.goto(`${BASE}/editar/${proyectoId}/bloques`);
  await pagina.locator('section[aria-labelledby="bloques-titulo"]').waitFor({ state: 'visible' });
  capturas.push(await capturar(pagina, '03-capturar-bloques.png'));

  // 4. Captura de corrientes (tipos, unidades y rótulos).
  await pagina.goto(`${BASE}/editar/${proyectoId}/corrientes`);
  await pagina.locator('section[aria-labelledby="corrientes-titulo"]').waitFor({ state: 'visible' });
  capturas.push(await capturar(pagina, '04-capturar-corrientes.png'));

  // 5. Personalizar diseño (controles, paleta institucional y presets).
  await pagina.goto(`${BASE}/personalizar/${proyectoId}`);
  await pagina.getByRole('heading', { name: 'Personalizar el BFD' }).waitFor({ state: 'visible' });
  capturas.push(await capturar(pagina, '05-personalizar-diseno.png'));
  capturas.push(
    await capturarLocator(pagina, '[data-testid="presets-empresa"]', '10-presets-empresa.png'),
  );

  // 6. Diagrama generado.
  await pagina.goto(`${BASE}/diagrama/${proyectoId}`);
  await pagina.locator('[data-testid="bfd-svg"]').waitFor({ state: 'visible' });
  capturas.push(await capturar(pagina, '06-diagrama.png'));

  // 7. Verificación: balance y checklist de 10 puntos.
  // Oculta la cabecera sticky para que las capturas de sección no la solapen.
  await pagina.evaluate(() => {
    const cabecera = document.querySelector('header')
    if (cabecera) cabecera.style.display = 'none'
  })
  await pagina.locator('section[aria-labelledby="balance-titulo"]').scrollIntoViewIfNeeded();
  capturas.push(
    await capturarLocator(pagina, 'section[aria-labelledby="balance-titulo"]', '07a-balance.png'),
  );
  await pagina.locator('section[aria-labelledby="checklist-titulo"]').scrollIntoViewIfNeeded();
  const checklist = pagina.locator('section[aria-labelledby="checklist-titulo"]');
  capturas.push(
    await capturarLocator(pagina, 'section[aria-labelledby="checklist-titulo"]', '07b-checklist.png'),
  );

  // Declarar los puntos manuales 7 y 9 y capturar la exportación habilitada.
  const casillas = checklist.locator('input[type="checkbox"]');
  const totalCasillas = await casillas.count();
  for (let indice = 0; indice < totalCasillas; indice += 1) await casillas.nth(indice).check();
  await pagina.getByText('Listo para exportar').waitFor({ state: 'visible', timeout: 30_000 });
  await pagina.locator('section[aria-labelledby="exportacion-titulo"]').scrollIntoViewIfNeeded();
  capturas.push(
    await capturarLocator(
      pagina,
      'section[aria-labelledby="exportacion-titulo"]',
      '08-exportar.png',
    ),
  );

  // 9. Importación JSON: dashboard con el botón real de importar y el archivo exportado.
  const exportado = await api(`/api/proyectos/${proyectoId}/exportar`);
  if (exportado.status !== 200) throw new Error(`exportar para importar: ${exportado.texto}`);
  const archivoJson = path.join(SALIDA, 'ejemplo1-exportado.json');
  writeFileSync(archivoJson, JSON.stringify(exportado.json, null, 2), 'utf8');
  await pagina.goto(`${BASE}/`);
  await pagina.getByText('SnapFlowH2O').first().waitFor({ state: 'visible' });
  capturas.push(await capturar(pagina, '09-importar-json.png'));

  await contexto.close();
  await navegador.close();
  navegador = null;

  writeFileSync(
    path.join(SALIDA, 'capturas.json'),
    JSON.stringify(
      {
        proyecto_id: proyectoId,
        fixture: 'ejemplo1-quimica.json',
        preset_id: preset.json?.diseno?.id ?? null,
        capturas: capturas.map((ruta) => path.relative(REPO_ROOT, ruta)),
      },
      null,
      2,
    ),
    'utf8',
  );
  log(`capturas listas en ${SALIDA}`);
}

principal()
  .catch((error) => {
    console.error(`[manual] ERROR: ${error?.stack ?? error}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await apagar();
  });
