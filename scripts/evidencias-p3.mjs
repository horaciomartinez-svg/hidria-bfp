#!/usr/bin/env node
/**
 * SnapFlowH2O — Evidencia P3: exportaciones y candado de los 3 ejemplos
 * =============================================================================
 * Genera la evidencia del reporte/dictamen P3 (API-P3 §1–§3, ADR-010):
 *   1. Levanta `wrangler pages dev dist` con D1 local migrada (0001–0003).
 *   2. Carga por API los 3 fixtures del Instructivo.
 *   3. Abre `/diagrama/:id`, comprueba paneles de balance/checklist, declara los
 *      puntos manuales 7 y 9 y descarga en `.tmp/evidencias-p3/`:
 *        ejemploN.png  (2112×1632, IHDR verificado)
 *        ejemploN.pdf  (%PDF, ≥2 páginas, control documental + tabla R-3)
 *        ejemploN.json (snapflowh2o-bfd-json v1.0 con checklist)
 *        paneles-ejemploN.png (captura de balance + checklist + exportación)
 *   4. Evidencia del candado (RB-BFP-15): capturas de
 *        candado-sin-responsable.png
 *        candado-balance-roto.png
 *        candado-manuales-sin-declarar.png
 *      con botones deshabilitados y el motivo visible.
 *   5. Valida todo y escribe `resumen.json`; exit code ≠0 si algo falla.
 *
 * El supervisor copia estos archivos a `reports/evidencias/P3-*`; NO se
 * commitean y el script no corre en CI.
 *
 * Uso:  npm run build   (requisito: dist/ con la UI P3)
 *       node scripts/evidencias-p3.mjs
 */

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

const PERSIST_DIR = '.wrangler/evidencias-p3-state';
const PUERTO = Number(process.env.BFP_EVIDENCIAS_P3_PORT ?? 8792);
const STARTUP_TIMEOUT_MS = Number(process.env.BFP_EVIDENCIAS_STARTUP_TIMEOUT_MS ?? 120_000);
const SALIDA = path.join(REPO_ROOT, '.tmp', 'evidencias-p3');
const BASE = `http://127.0.0.1:${PUERTO}`;
const ANCHO_PNG = 2112;
const ALTO_PNG = 1632;
const PUNTO_MANUAL = 'input[type="checkbox"]';

let servidor = null;
let navegador = null;
const proyectosCreados = [];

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

/** Crea un proyecto con BFD mínimo para los escenarios de candado. */
async function crearProyectoConBfd(api, opciones) {
  const {
    empresa,
    responsable = 'QA E3 Evidencias',
    frontera = 'De la toma de red a la descarga',
    caudalPerdida = 100,
  } = opciones;

  const proyectoResp = await api('/api/proyectos', {
    method: 'POST',
    body: {
      empresa,
      anio_base: 2026,
      periodo: '300 días de operación/año',
      unidad: 'm3/d',
      responsable,
      frontera_sistema: frontera,
    },
  });
  if (proyectoResp.status !== 201) {
    throw new Error(`POST proyecto → ${proyectoResp.status}: ${proyectoResp.texto}`);
  }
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
  if (capResp.status !== 201 || proResp.status !== 201) {
    throw new Error('No se pudieron crear los bloques del escenario de candado.');
  }
  const capId = capResp.json.bloque.id;
  const proId = proResp.json.bloque.id;

  const corrientes = [
    {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: capId,
      caudal: 100,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor de red municipal (evidencia)',
    },
    {
      tipo: 'salida_bloque',
      origen_bloque_id: capId,
      destino_bloque_id: proId,
      caudal: 100,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor interno (evidencia)',
    },
    {
      tipo: 'perdida_evap',
      origen_bloque_id: proId,
      destino_bloque_id: null,
      destino_texto: 'Evaporación',
      caudal: caudalPerdida,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Bitácora (evidencia)',
    },
  ];
  for (const corriente of corrientes) {
    const respuesta = await api(`/api/proyectos/${proyectoId}/corrientes`, {
      method: 'POST',
      body: corriente,
    });
    if (respuesta.status !== 201) {
      throw new Error(`POST corriente ${corriente.tipo} → ${respuesta.status}: ${respuesta.texto}`);
    }
  }
  return proyectoId;
}

/** Espera los paneles P3 y declara los manuales; devuelve estado observado. */
async function verificarYDeclarar(pagina) {
  const checklist = pagina.locator('section[aria-labelledby="checklist-titulo"]');
  await checklist.waitFor({ state: 'visible', timeout: 30_000 });
  await pagina.locator('section[aria-labelledby="balance-titulo"]').waitFor({ state: 'visible' });
  const puntos = await checklist.locator('ol > li').count();
  const casillas = checklist.locator(PUNTO_MANUAL);
  const manuales = await casillas.count();
  for (let indice = 0; indice < manuales; indice += 1) {
    await casillas.nth(indice).check();
  }
  const marcadas = await casillas.evaluateAll((nodos) =>
    nodos.filter((nodo) => nodo.checked).length,
  );
  const exportacion = pagina.locator('section[aria-labelledby="exportacion-titulo"]');
  await exportacion.getByText('Listo para exportar').waitFor({ state: 'visible', timeout: 30_000 });
  return { puntos, manuales, marcadas };
}

async function descargar(pagina, testid, destino) {
  const [descarga] = await Promise.all([
    pagina.waitForEvent('download', { timeout: 60_000 }),
    pagina.locator(`[data-testid="${testid}"]`).click(),
  ]);
  await descarga.saveAs(destino);
  return descarga.suggestedFilename();
}

async function principal() {
  assertDistConstruido();
  if (!(await puertoLibre(PUERTO))) {
    throw new Error(`el puerto ${PUERTO} está ocupado. Libera el puerto o define BFP_EVIDENCIAS_P3_PORT.`);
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
  pagina.on('console', (mensaje) => {
    if (mensaje.type() === 'error') logError(`[consola] ${mensaje.text()}`);
  });

  const api = crearApi(BASE);
  const resumen = { exportaciones: [], candado: [] };

  // --- Exportaciones de los 3 fixtures.
  for (const [indice, definicion] of FIXTURES.entries()) {
    const fixture = cargarFixture(definicion.archivo);
    const cargado = await cargarFixtureEnApi(api, fixture);
    proyectosCreados.push(cargado.proyecto.id);

    log(`verificando ${definicion.id} (${fixture.bloques.length} bloques, ${definicion.entradas_m3d} m³/d)...`);
    await pagina.goto(`${BASE}/diagrama/${cargado.proyecto.id}`);
    const { puntos, manuales, marcadas } = await verificarYDeclarar(pagina);

    const numero = indice + 1;
    const archivoPng = path.join(SALIDA, `ejemplo${numero}.png`);
    const archivoPdf = path.join(SALIDA, `ejemplo${numero}.pdf`);
    const archivoJson = path.join(SALIDA, `ejemplo${numero}.json`);
    const archivoBalance = path.join(SALIDA, `balance-ejemplo${numero}.png`);
    const archivoChecklist = path.join(SALIDA, `checklist-ejemplo${numero}.png`);

    // H-04: evidencia visual de ambos paneles; el del checklist incluye los
    // 10 puntos, los 2 manuales y las casillas ya marcadas (R-6).
    await pagina
      .locator('section[aria-labelledby="balance-titulo"]')
      .screenshot({ path: archivoBalance, animations: 'disabled' });
    await pagina
      .locator('section[aria-labelledby="checklist-titulo"]')
      .screenshot({ path: archivoChecklist, animations: 'disabled' });

    const nombrePng = await descargar(pagina, 'exportar-png', archivoPng);
    const nombrePdf = await descargar(pagina, 'exportar-pdf', archivoPdf);
    const nombreJson = await descargar(pagina, 'exportar-json', archivoJson);

    // Validaciones PNG (IHDR).
    const png = readFileSync(archivoPng);
    const { ancho, alto } = dimensionesPng(png);
    if (ancho !== ANCHO_PNG || alto !== ALTO_PNG) {
      throw new Error(`PNG de ${definicion.id} con ${ancho}×${alto}; se esperaban 2112×1632`);
    }

    // Validaciones PDF: cabecera, páginas, control/tabla y encabezados H-02.
    const pdf = readFileSync(archivoPdf);
    const pdfTexto = pdf.toString('latin1');
    const paginas = (pdfTexto.match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
    if (!pdfTexto.startsWith('%PDF')) throw new Error(`PDF de ${definicion.id} sin cabecera %PDF`);
    if (paginas < 2) throw new Error(`PDF de ${definicion.id} con ${paginas} página(s); se esperaban ≥2`);
    // H-02 con texto Latin-1 saneado; desde P4/H-08 el PDF incrusta DejaVu y
    // el texto va codificado (la validación fina la hace `validar-pdf-p3.py`).
    const pdfUnicode = pdfTexto.includes('DejaVuSans');
    if (!pdfUnicode) {
      if (!pdfTexto.includes('Control documental')) {
        throw new Error(`PDF de ${definicion.id} sin control documental RB-BFP-13`);
      }
      if (!pdfTexto.includes('Tabla de entradas y salidas por bloque')) {
        throw new Error(`PDF de ${definicion.id} sin tabla R-3 de entradas/salidas`);
      }
      if (!pdfTexto.includes('Delta m³/d') || !pdfTexto.includes('|Delta %|')) {
        throw new Error(`PDF de ${definicion.id} sin encabezados «Delta m³/d» / «|Delta %|» (H-02)`);
      }
    }

    // Validaciones JSON editable. P3 generó 1.0; desde P4 el endpoint
    // `/exportar` produce 1.1 (retrocompatible) y este script acepta ambos.
    const json = JSON.parse(readFileSync(archivoJson, 'utf8'));
    if (json.meta?.formato !== 'snapflowh2o-bfd-json') {
      throw new Error(`JSON de ${definicion.id} sin meta.formato esperado`);
    }
    if (!['1.0', '1.1'].includes(json.meta?.version_formato)) {
      throw new Error(`JSON de ${definicion.id} con version_formato inesperada`);
    }
    if (!json.meta?.control_documental?.responsable) {
      throw new Error(`JSON de ${definicion.id} sin control_documental.responsable`);
    }
    if (!Array.isArray(json.verificacion?.checklist) || json.verificacion.checklist.length !== 10) {
      throw new Error(`JSON de ${definicion.id} sin checklist de 10 puntos`);
    }
    if (json.verificacion.resumen_checklist?.pasa !== 8 || json.verificacion.resumen_checklist?.manual !== 2) {
      throw new Error(`JSON de ${definicion.id} con resumen_checklist inesperado`);
    }

    // Resumen del checklist tal como lo reporta la API (mismo que el panel).
    const verificacionApi = await api(`/api/proyectos/${cargado.proyecto.id}/verificar`, {
      method: 'POST',
    });
    if (verificacionApi.status !== 200) {
      throw new Error(`no se pudo reverificar ${definicion.id} para la evidencia (HTTP ${verificacionApi.status})`);
    }
    const estados = verificacionApi.json?.resumen_checklist ?? {};
    if (estados.pasa !== 8 || estados.falla !== 0 || estados.manual !== 2 || estados.no_aplica !== 0) {
      throw new Error(`resumen_checklist inesperado en ${definicion.id}: ${JSON.stringify(estados)}`);
    }
    if (puntos !== 10 || manuales !== 2 || marcadas !== 2) {
      throw new Error(
        `panel checklist de ${definicion.id} inesperado: ${puntos} puntos, ${manuales} manuales, ${marcadas} casillas marcadas`,
      );
    }

    resumen.exportaciones.push({
      id: definicion.id,
      proyecto_id: cargado.proyecto.id,
      bloques: fixture.bloques.length,
      corrientes: fixture.corrientes.length,
      checklist: {
        puntos,
        manuales,
        casillas_marcadas: marcadas,
        estados,
      },
      balance_panel: path.relative(REPO_ROOT, archivoBalance),
      checklist_panel: path.relative(REPO_ROOT, archivoChecklist),
      png: { archivo: path.relative(REPO_ROOT, archivoPng), nombre: nombrePng, px: `${ancho}×${alto}` },
      pdf: { archivo: path.relative(REPO_ROOT, archivoPdf), nombre: nombrePdf, paginas, bytes: pdf.length },
      json: {
        archivo: path.relative(REPO_ROOT, archivoJson),
        nombre: nombreJson,
        formato: json.meta.formato,
        checklist: json.verificacion.checklist.length,
      },
    });
    log(
      `  → ejemplo${numero}.png ${ancho}×${alto} · PDF ${paginas} páginas · JSON ${json.meta.formato} · ` +
        `checklist ${puntos} puntos (${estados.pasa} pasa / ${estados.manual} manual, ${marcadas} declaradas)`,
    );
  }

  // --- Candado: sin responsable.
  const sinResponsableId = await crearProyectoConBfd(api, {
    empresa: 'QA P3 Candado Sin Responsable',
    responsable: null,
  });
  await pagina.goto(`${BASE}/diagrama/${sinResponsableId}`);
  const exportacion = pagina.locator('section[aria-labelledby="exportacion-titulo"]');
  await exportacion.locator('[data-testid="candado-exportacion"]').waitFor({ state: 'visible' });
  const botonesSinResponsable = await pagina
    .locator('[data-testid^="exportar-"]')
    .evaluateAll((botones) => botones.map((boton) => boton.disabled));
  if (botonesSinResponsable.some((deshabilitado) => !deshabilitado)) {
    throw new Error('candado sin responsable: algún botón de exportación quedó habilitado');
  }
  const archivoSinResponsable = path.join(SALIDA, 'candado-sin-responsable.png');
  await exportacion.screenshot({ path: archivoSinResponsable, animations: 'disabled' });
  const textoSinResponsable = (await exportacion.textContent()) ?? '';
  if (!/responsable/i.test(textoSinResponsable)) {
    throw new Error('candado sin responsable: el motivo visible no menciona al responsable');
  }
  resumen.candado.push({
    caso: 'sin_responsable',
    archivo: path.relative(REPO_ROOT, archivoSinResponsable),
    botones_deshabilitados: true,
    motivo_visible: 'responsable',
  });

  // --- Candado: manuales sin declarar (proyecto válido con responsable).
  const manualesId = await crearProyectoConBfd(api, {
    empresa: 'QA P3 Candado Manuales Sin Declarar',
  });
  await pagina.goto(`${BASE}/diagrama/${manualesId}`);
  await pagina.locator('section[aria-labelledby="checklist-titulo"]').waitFor({ state: 'visible' });
  await pagina.locator('[data-testid="candado-exportacion"]').waitFor({ state: 'visible' });
  const botonesManuales = await pagina
    .locator('[data-testid^="exportar-"]')
    .evaluateAll((botones) => botones.map((boton) => boton.disabled));
  if (botonesManuales.some((deshabilitado) => !deshabilitado)) {
    throw new Error('candado manuales: algún botón quedó habilitado sin declarar');
  }
  const archivoManuales = path.join(SALIDA, 'candado-manuales-sin-declarar.png');
  await exportacion.screenshot({ path: archivoManuales, animations: 'disabled' });
  const textoManuales = (await exportacion.textContent()) ?? '';
  if (!/Declara los puntos manuales/.test(textoManuales)) {
    throw new Error('candado manuales: falta el mensaje de declaraciones pendientes');
  }
  resumen.candado.push({
    caso: 'manuales_sin_declarar',
    archivo: path.relative(REPO_ROOT, archivoManuales),
    botones_deshabilitados: true,
    motivo_visible: 'Declara los puntos manuales',
  });

  // --- Candado: balance roto.
  const balanceRotoId = await crearProyectoConBfd(api, {
    empresa: 'QA P3 Candado Balance Roto',
    caudalPerdida: 50,
  });
  await pagina.goto(`${BASE}/diagrama/${balanceRotoId}`);
  await pagina.locator('[data-testid="candado-exportacion"]').waitFor({ state: 'visible' });
  const botonesBalance = await pagina
    .locator('[data-testid^="exportar-"]')
    .evaluateAll((botones) => botones.map((boton) => boton.disabled));
  if (botonesBalance.some((deshabilitado) => !deshabilitado)) {
    throw new Error('candado balance roto: algún botón quedó habilitado');
  }
  const archivoBalance = path.join(SALIDA, 'candado-balance-roto.png');
  await exportacion.screenshot({ path: archivoBalance, animations: 'disabled' });
  const textoBalance = (await exportacion.textContent()) ?? '';
  if (!/válido|balance|incumplido/i.test(textoBalance)) {
    throw new Error('candado balance roto: el motivo visible no explica el balance inválido');
  }
  resumen.candado.push({
    caso: 'balance_roto',
    archivo: path.relative(REPO_ROOT, archivoBalance),
    botones_deshabilitados: true,
    motivo_visible: 'balance/válido',
  });

  writeFileSync(
    path.join(SALIDA, 'resumen.json'),
    JSON.stringify(resumen, null, 2),
    'utf8',
  );
  return resumen;
}

let codigoSalida = 1;
try {
  const resumen = await principal();
  log('evidencia P3 generada en .tmp/evidencias-p3/:');
  for (const exportacion of resumen.exportaciones) {
    log(
      `  ${exportacion.id}: ${exportacion.png.archivo} (${exportacion.png.px}) · ` +
        `${exportacion.pdf.archivo} (${exportacion.pdf.paginas} pág.) · ${exportacion.json.archivo}`,
    );
  }
  for (const candado of resumen.candado) {
    log(`  candado ${candado.caso}: ${candado.archivo}`);
  }
  codigoSalida = 0;
} catch (error) {
  logError(`error generando la evidencia P3: ${error?.stack ?? error?.message ?? error}`);
  codigoSalida = 1;
} finally {
  const api = crearApi(BASE);
  for (const proyectoId of proyectosCreados) {
    try {
      await api(`/api/proyectos/${proyectoId}`, { method: 'DELETE' });
    } catch {
      // Sin efecto: el estado local se recrea en cada corrida.
    }
  }
  await apagar();
}

process.exitCode = codigoSalida;
