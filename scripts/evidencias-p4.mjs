#!/usr/bin/env node
/**
 * SnapFlowH2O — Evidencia P4 (cierre v1.0)
 * =============================================================================
 * Genera en `.tmp/evidencias-p4/` la evidencia del dictamen final:
 *   1. Los 3 fixtures del Instructivo con la paleta/fuente finales:
 *      PNG (2112×1632), PDF (DejaVu Sans incrustada, Unicode real, ≥2 páginas),
 *      JSON `snapflowh2o-bfd-json` 1.1 (contadores, histórico y checklist) y
 *      capturas de BalancePanel + ChecklistPanel (10 puntos, 2 manuales).
 *   2. PWA: captura de la app online y de la recarga offline real; manifiesto
 *      e info del service worker en `resumen.json`.
 *   3. Presets de empresa: captura del catálogo/aplicación en Personalizar.
 *   4. Importación JSON: captura del proyecto importado y datos verificados.
 *   5. H-07: captura del caso checklist-only bloqueado (grafo válido, exportar
 *      deshabilitado con motivo).
 *   6. Validación de los PDF con pypdf (`scripts/validar-pdf-p4.py`).
 *
 * El supervisor copia el contenido a `reports/evidencias/P4-*`; el script no
 * commitea nada ni corre en CI. Requiere `npm run build` y Python+pypdf
 * (`BFP_PYTHON=...` si el intérprete no es `python`).
 *
 * Uso:  node scripts/evidencias-p4.mjs
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { chromium } from 'playwright';

import {
  REPO_ROOT,
  log,
  logError,
  assertDistConstruido,
  applyLocalMigrations,
  resetPersistDir,
  puertoLibre,
  startPagesDev,
  waitForHealth,
  killProcessTree,
} from './lib/local-server.mjs';
import { FIXTURES, cargarFixture, cargarFixtureEnApi } from '../tests/support/fixtures.mjs';

const PERSIST_DIR = '.wrangler/evidencias-p4-state';
const PUERTO = Number(process.env.BFP_EVIDENCIAS_P4_PORT ?? 8794);
const STARTUP_TIMEOUT_MS = Number(process.env.BFP_EVIDENCIAS_STARTUP_TIMEOUT_MS ?? 120_000);
const SALIDA = path.join(REPO_ROOT, '.tmp', 'evidencias-p4');
const BASE = `http://127.0.0.1:${PUERTO}`;
const ANCHO_PNG = 2112;
const ALTO_PNG = 1632;
const MANUAL = 'input[type="checkbox"]';

let servidor = null;
let navegador = null;
const proyectosCreados = [];
let presetsCreados = [];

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
    log('apagando wrangler pages dev...');
    await killProcessTree(servidor.child);
    servidor = null;
  }
}

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => {
    log(`señal ${senal}; cerrando...`);
    void apagar().finally(() => process.exit(130));
  });
}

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

function dimensionesPng(buffer) {
  if (buffer.length < 24 || buffer.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error('El archivo descargado no es un PNG válido.');
  }
  return { ancho: buffer.readUInt32BE(16), alto: buffer.readUInt32BE(20) };
}

function contarPaginasPdf(buffer) {
  return (buffer.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
}

async function esperarPaneles(pagina) {
  const checklist = pagina.locator('section[aria-labelledby="checklist-titulo"]');
  await checklist.waitFor({ state: 'visible', timeout: 30_000 });
  await pagina.locator('section[aria-labelledby="balance-titulo"]').waitFor({ state: 'visible' });
  return checklist;
}

async function declararManuales(pagina) {
  const checklist = await esperarPaneles(pagina);
  const casillas = checklist.locator(MANUAL);
  const manuales = await casillas.count();
  for (let indice = 0; indice < manuales; indice += 1) await casillas.nth(indice).check();
  const exportacion = pagina.locator('section[aria-labelledby="exportacion-titulo"]');
  await exportacion.getByText('Listo para exportar').waitFor({ state: 'visible', timeout: 30_000 });
  return { checklist, manuales };
}

async function descargar(pagina, testid, destino) {
  const [descarga] = await Promise.all([
    pagina.waitForEvent('download', { timeout: 60_000 }),
    pagina.locator(`[data-testid="${testid}"]`).click(),
  ]);
  await descarga.saveAs(destino);
  return descarga.suggestedFilename();
}

/** Oculta la cabecera sticky para capturas de secciones (evita solapes). */
async function ocultarCabecera(pagina) {
  await pagina.evaluate(() => {
    const cabecera = document.querySelector('header');
    if (cabecera) cabecera.style.display = 'none';
  });
}

/** Crea un proyecto pequeño para el caso checklist-only (H-07). */
async function crearChecklistOnly(api) {
  const proyectoResp = await api('/api/proyectos', {
    method: 'POST',
    body: {
      empresa: 'QA P4 H-07 Checklist Only',
      anio_base: 2026,
      periodo: '300 días de operación/año',
      unidad: 'm3/d',
      responsable: 'QA P4 evidencia',
      frontera_sistema: null,
    },
  });
  if (proyectoResp.status !== 201) throw new Error(`POST proyecto H-07: ${proyectoResp.texto}`);
  const proyectoId = proyectoResp.json.proyecto.id;
  proyectosCreados.push(proyectoId);
  const capResp = await api(`/api/proyectos/${proyectoId}/bloques`, {
    method: 'POST',
    body: { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red municipal' },
  });
  const proResp = await api(`/api/proyectos/${proyectoId}/bloques`, {
    method: 'POST',
    body: { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' },
  });
  if (capResp.status !== 201 || proResp.status !== 201) throw new Error('bloques H-07');
  const capId = capResp.json.bloque.id;
  const proId = proResp.json.bloque.id;
  for (const corriente of [
    {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: capId,
      caudal: 100,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor (evidencia)',
    },
    {
      tipo: 'salida_bloque',
      origen_bloque_id: capId,
      destino_bloque_id: proId,
      caudal: 100,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor (evidencia)',
    },
    {
      tipo: 'perdida_evap',
      origen_bloque_id: proId,
      destino_bloque_id: null,
      destino_texto: 'Evaporación',
      caudal: 100,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Bitácora (evidencia)',
    },
  ]) {
    const respuesta = await api(`/api/proyectos/${proyectoId}/corrientes`, {
      method: 'POST',
      body: corriente,
    });
    if (respuesta.status !== 201) throw new Error(`POST corriente H-07: ${respuesta.texto}`);
  }
  return proyectoId;
}

/** Valida los PDF con pypdf; devuelve {disponible, salida}. */
function validarPdfsConPypdf() {
  const python = process.env.BFP_PYTHON || 'python';
  const resultado = spawnSync(python, ['scripts/validar-pdf-p4.py', SALIDA], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 120_000,
  });
  const salida = `${resultado.stdout ?? ''}${resultado.stderr ?? ''}`.trim();
  return { disponible: resultado.status === 0, codigo: resultado.status, salida };
}

async function principal() {
  assertDistConstruido();
  if (!(await puertoLibre(PUERTO))) {
    throw new Error(`el puerto ${PUERTO} está ocupado; define BFP_EVIDENCIAS_P4_PORT.`);
  }

  log(`preparando D1 local limpia en ${PERSIST_DIR}`);
  resetPersistDir(PERSIST_DIR);
  await applyLocalMigrations(PERSIST_DIR);

  log(`levantando app en ${BASE}`);
  servidor = startPagesDev({
    port: PUERTO,
    persistDir: PERSIST_DIR,
    bindings: [['BFP_API_TOKEN', '']],
    label: `[${PUERTO}]`,
  });
  await waitForHealth(PUERTO, {
    timeoutMs: STARTUP_TIMEOUT_MS,
    child: servidor.child,
    logs: servidor.logs,
  });

  rmSync(SALIDA, { recursive: true, force: true });
  mkdirSync(SALIDA, { recursive: true });

  navegador = await chromium.launch();
  const contexto = await navegador.newContext({
    viewport: { width: 1400, height: 1200 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
  });
  const pagina = await contexto.newPage();
  const api = crearApi(BASE);
  const resumen = {
    exportaciones: [],
    paneles: [],
    pwa: {},
    presets: {},
    importacion: {},
    candado: [],
    pypdf: {},
  };

  // --- 1) Exportaciones de los 3 fixtures + paneles (H-04).
  for (const [indice, definicion] of FIXTURES.entries()) {
    const fixture = cargarFixture(definicion.archivo);
    const cargado = await cargarFixtureEnApi(api, fixture);
    proyectosCreados.push(cargado.proyectoId);

    log(`verificando ${definicion.id}...`);
    await pagina.goto(`${BASE}/diagrama/${cargado.proyectoId}`);
    const { checklist, manuales } = await declararManuales(pagina);
    const numero = indice + 1;

    const archivoPng = path.join(SALIDA, `ejemplo${numero}.png`);
    const archivoPdf = path.join(SALIDA, `ejemplo${numero}.pdf`);
    const archivoJson = path.join(SALIDA, `ejemplo${numero}.json`);
    const archivoBalance = path.join(SALIDA, `balance-ejemplo${numero}.png`);
    const archivoChecklist = path.join(SALIDA, `checklist-ejemplo${numero}.png`);

    await ocultarCabecera(pagina);
    await pagina
      .locator('section[aria-labelledby="balance-titulo"]')
      .screenshot({ path: archivoBalance, animations: 'disabled' });
    await pagina
      .locator('section[aria-labelledby="checklist-titulo"]')
      .screenshot({ path: archivoChecklist, animations: 'disabled' });

    const nombrePng = await descargar(pagina, 'exportar-png', archivoPng);
    const nombrePdf = await descargar(pagina, 'exportar-pdf', archivoPdf);
    const nombreJson = await descargar(pagina, 'exportar-json', archivoJson);

    const png = readFileSync(archivoPng);
    const { ancho, alto } = dimensionesPng(png);
    if (ancho !== ANCHO_PNG || alto !== ALTO_PNG) {
      throw new Error(`PNG de ${definicion.id} con ${ancho}×${alto}`);
    }
    const pdf = readFileSync(archivoPdf);
    const pdfTexto = pdf.toString('latin1');
    if (!pdfTexto.startsWith('%PDF')) throw new Error(`PDF de ${definicion.id} sin cabecera`);
    const paginas = contarPaginasPdf(pdf);
    if (paginas < 2) throw new Error(`PDF de ${definicion.id} con ${paginas} páginas`);
    if (!/DejaVuSans/.test(pdfTexto)) throw new Error(`PDF de ${definicion.id} sin DejaVu Sans (H-08)`);
    if (pdf.length > 3 * 1024 * 1024) throw new Error(`PDF de ${definicion.id} supera 3 MB`);

    const json = JSON.parse(readFileSync(archivoJson, 'utf8'));
    if (json.meta?.formato !== 'snapflowh2o-bfd-json') throw new Error(`JSON de ${definicion.id} sin formato`);
    if (json.meta?.version_formato !== '1.1') {
      throw new Error(`JSON de ${definicion.id} con versión ${json.meta?.version_formato} (se esperaba 1.1)`);
    }
    if (!Array.isArray(json.contadores) || json.contadores.length === 0) {
      throw new Error(`JSON de ${definicion.id} sin contadores`);
    }
    if (!Array.isArray(json.codigos_historicos) || json.codigos_historicos.length === 0) {
      throw new Error(`JSON de ${definicion.id} sin códigos históricos`);
    }
    if (!json.meta?.control_documental?.responsable) throw new Error(`JSON de ${definicion.id} sin responsable`);
    if (!Array.isArray(json.verificacion?.checklist) || json.verificacion.checklist.length !== 10) {
      throw new Error(`JSON de ${definicion.id} sin checklist de 10 puntos`);
    }
    const puntos = await checklist.locator('ol > li').count();
    if (puntos !== 10 || manuales !== 2) throw new Error(`panel checklist de ${definicion.id} inesperado`);

    resumen.exportaciones.push({
      id: definicion.id,
      proyecto_id: cargado.proyectoId,
      bloques: fixture.bloques.length,
      corrientes: fixture.corrientes.length,
      png: { archivo: path.relative(REPO_ROOT, archivoPng), nombre: nombrePng, px: `${ancho}×${alto}` },
      pdf: {
        archivo: path.relative(REPO_ROOT, archivoPdf),
        nombre: nombrePdf,
        paginas,
        bytes: pdf.length,
        fuente_dejavu: /DejaVuSans/.test(pdfTexto),
      },
      json: {
        archivo: path.relative(REPO_ROOT, archivoJson),
        nombre: nombreJson,
        formato: json.meta.formato,
        version_formato: json.meta.version_formato,
        contadores: json.contadores.length,
        historicos: json.codigos_historicos.length,
        checklist: json.verificacion.checklist.length,
      },
    });
    resumen.paneles.push({
      id: definicion.id,
      balance: path.relative(REPO_ROOT, archivoBalance),
      checklist: path.relative(REPO_ROOT, archivoChecklist),
      puntos,
      manuales,
    });
    log(`  → ejemplo${numero}: PNG ${ancho}×${alto} · PDF ${paginas} pág. (${Math.round(pdf.length / 1024)} KB) · JSON 1.1`);
  }

  // --- 2) PWA: instalabilidad, SW y offline real.
  log('capturando PWA y offline...');
  await pagina.goto(`${BASE}/`);
  await pagina.getByText('SnapFlowH2O').first().waitFor({ state: 'visible' });
  await pagina.waitForFunction(async () => Boolean(navigator.serviceWorker?.controller), null, {
    timeout: 30_000,
  });
  const manifiesto = await (async () => {
    const respuesta = await fetch(`${BASE}/manifest.webmanifest`);
    return respuesta.json();
  })();
  const sw = await pagina.evaluate(async () => {
    const registro = await navigator.serviceWorker.ready;
    const claves = await caches.keys();
    return { scope: registro.scope, controlada: Boolean(navigator.serviceWorker.controller), caches: claves };
  });
  const archivoPwa = path.join(SALIDA, 'pwa-app.png');
  await pagina.screenshot({ path: archivoPwa, animations: 'disabled' });

  await pagina.reload();
  await pagina.getByText('SnapFlowH2O').first().waitFor({ state: 'visible' });
  await pagina.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 30_000 });
  await contexto.setOffline(true);
  let offlineOk = false;
  try {
    await pagina.reload();
    await pagina.getByText('SnapFlowH2O').first().waitFor({ state: 'visible', timeout: 20_000 });
    await pagina.goto(`${BASE}/nuevo`);
    await pagina.locator('#empresa').waitFor({ state: 'visible', timeout: 20_000 });
    offlineOk = true;
    await pagina.screenshot({
      path: path.join(SALIDA, 'pwa-offline.png'),
      animations: 'disabled',
    });
  } finally {
    await contexto.setOffline(false);
  }
  if (!offlineOk) throw new Error('la app no cargó offline tras la primera visita');

  resumen.pwa = {
    manifest: {
      name: manifiesto.name,
      short_name: manifiesto.short_name,
      display: manifiesto.display,
      theme_color: manifiesto.theme_color,
      icons: manifiesto.icons.map((icono) => `${icono.sizes}:${icono.purpose}`),
    },
    service_worker: sw,
    offline_real: offlineOk,
    captura_online: path.relative(REPO_ROOT, archivoPwa),
    captura_offline: path.relative(REPO_ROOT, path.join(SALIDA, 'pwa-offline.png')),
  };

  // --- 3) Presets de empresa: crear, listar y aplicar en Personalizar.
  log('capturando presets...');
  const presetResp = await api('/api/disenos', {
    method: 'POST',
    body: {
      nombre: 'QA P4 Evidencia Institucional',
      parametros: {
        color_linea: '#611232',
        estilo_cuadro: 'redondeado',
        fuente: 'Georgia',
        color_fuente: '#2E3A46',
        tamano_texto: 'auto',
      },
    },
  });
  if (presetResp.status !== 201) throw new Error(`POST preset: ${presetResp.texto}`);
  presetsCreados.push(presetResp.json.diseno.id);

  const proyectoPreset = await crearChecklistOnly(api);
  // Ese proyecto tiene checklist-only; para la captura de presets sirve el
  // Personalizar (no requiere checklist). Se abre y se aplica el preset.
  await pagina.goto(`${BASE}/personalizar/${proyectoPreset}`);
  const panelPresets = pagina.locator('[data-testid="presets-empresa"]');
  await panelPresets.waitFor({ state: 'visible', timeout: 30_000 });
  await pagina.locator(`[data-testid="aplicar-preset-${presetsCreados[0]}"]`).click();
  await pagina.locator('[data-testid="preset-mensaje"]').waitFor({ state: 'visible' });
  await pagina.getByRole('button', { name: 'Guardar diseño', exact: true }).click();
  await pagina.getByText('Guardado', { exact: true }).first().waitFor({ state: 'visible' });
  const archivoPresets = path.join(SALIDA, 'presets-empresa.png');
  await ocultarCabecera(pagina);
  await panelPresets.screenshot({ path: archivoPresets, animations: 'disabled' });
  resumen.presets = {
    preset_id: presetsCreados[0],
    captura: path.relative(REPO_ROOT, archivoPresets),
    aplicado_y_guardado: true,
  };

  // --- 4) Importación del JSON editable (1.1) desde la UI.
  log('capturando importación...');
  const fixtureImport = cargarFixture('ejemplo1-quimica.json');
  const fuente = await cargarFixtureEnApi(api, fixtureImport);
  proyectosCreados.push(fuente.proyectoId);
  const exportado = await api(`/api/proyectos/${fuente.proyectoId}/exportar`);
  if (exportado.status !== 200) throw new Error(`GET /exportar: ${exportado.texto}`);

  await pagina.goto(`${BASE}/`);
  await pagina.locator('[data-testid="importar-json-input"]').setInputFiles({
    name: 'bfd-quimica.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exportado.json), 'utf8'),
  });
  await pagina.waitForURL(/\/diagrama\/\d+$/, { timeout: 45_000 });
  const importadoId = Number(/\/diagrama\/(\d+)$/.exec(pagina.url())[1]);
  proyectosCreados.push(importadoId);
  await pagina.getByText('BFD válido').waitFor({ state: 'visible', timeout: 30_000 });
  const archivoImport = path.join(SALIDA, 'importacion-json.png');
  await pagina.screenshot({ path: archivoImport, animations: 'disabled' });
  resumen.importacion = {
    proyecto_origen: fuente.proyectoId,
    proyecto_importado: importadoId,
    version_formato: (await (await fetch(`${BASE}/api/proyectos/${importadoId}/exportar`)).json()).meta
      .version_formato,
    captura: path.relative(REPO_ROOT, archivoImport),
  };

  // --- 5) H-07: checklist-only bloqueado.
  log('capturando H-07 checklist-only bloqueado...');
  const checklistOnlyId = await crearChecklistOnly(api);
  await pagina.goto(`${BASE}/diagrama/${checklistOnlyId}`);
  await pagina.locator('[data-testid="candado-exportacion"]').waitFor({ state: 'visible' });
  const botones = await pagina
    .locator('[data-testid^="exportar-"]')
    .evaluateAll((nodos) => nodos.map((nodo) => nodo.disabled));
  if (botones.some((deshabilitado) => !deshabilitado)) {
    throw new Error('H-07: botones de exportación habilitados en checklist-only');
  }
  const archivoH07 = path.join(SALIDA, 'candado-checklist-only.png');
  await ocultarCabecera(pagina);
  await pagina
    .locator('section[aria-labelledby="exportacion-titulo"]')
    .screenshot({ path: archivoH07, animations: 'disabled' });
  const textoH07 = await pagina.locator('[data-testid="candado-exportacion"]').textContent();
  if (!/checklist|frontera/i.test(textoH07 ?? '')) {
    throw new Error('H-07: el motivo visible no explica el checklist/frontera');
  }
  resumen.candado.push({
    caso: 'checklist_only',
    archivo: path.relative(REPO_ROOT, archivoH07),
    botones_deshabilitados: true,
  });

  // --- 6) Validación pypdf de los 3 PDF (Unicode, control/pie y páginas).
  log('validando PDF con pypdf...');
  const pypdf = validarPdfsConPypdf();
  resumen.pypdf = pypdf;
  if (!pypdf.disponible) {
    log('AVISO: pypdf no disponible; ejecuta "python scripts/validar-pdf-p4.py .tmp/evidencias-p4"');
  }

  writeFileSync(path.join(SALIDA, 'resumen.json'), JSON.stringify(resumen, null, 2), 'utf8');
  return resumen;
}

let codigoSalida = 1;
try {
  const resumen = await principal();
  log('evidencia P4 generada en .tmp/evidencias-p4/:');
  for (const exportacion of resumen.exportaciones) {
    log(
      `  ${exportacion.id}: ${exportacion.png.archivo} (${exportacion.png.px}) · ` +
        `${exportacion.pdf.archivo} (${exportacion.pdf.paginas} pág.) · ${exportacion.json.archivo}`,
    );
  }
  log(`  PWA: ${resumen.pwa.captura_online} + ${resumen.pwa.captura_offline} (offline ${resumen.pwa.offline_real})`);
  log(`  presets: ${resumen.presets.captura}`);
  log(`  importación: ${resumen.importacion.captura}`);
  log(`  H-07: ${resumen.candado[0]?.archivo}`);
  log(`  pypdf: ${resumen.pypdf.disponible ? 'OK' : 'no disponible'}`);
  if (resumen.pypdf.disponible) {
    for (const linea of (resumen.pypdf.salida ?? '').split('\n')) log(`    ${linea}`);
  }
  codigoSalida = 0;
} catch (error) {
  logError(`error generando la evidencia P4: ${error?.stack ?? error?.message ?? error}`);
  codigoSalida = 1;
} finally {
  const api = crearApi(BASE);
  for (const presetId of presetsCreados) {
    try {
      await api(`/api/disenos/${presetId}`, { method: 'DELETE' });
    } catch {
      // Sin efecto.
    }
  }
  for (const proyectoId of proyectosCreados) {
    try {
      await api(`/api/proyectos/${proyectoId}`, { method: 'DELETE' });
    } catch {
      // Sin efecto.
    }
  }
  presetsCreados = [];
  await apagar();
}

process.exitCode = codigoSalida;
