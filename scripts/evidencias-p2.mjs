#!/usr/bin/env node
/**
 * SnapFlowH2O — Evidencia visual P2 (SVG + PNG 2× de los 3 ejemplos)
 * =============================================================================
 * Genera la evidencia para el reporte/dictamen de P2 (ADR-009 §L6):
 *   1. Levanta `wrangler pages dev dist` con D1 local migrada (0001–0003).
 *   2. Carga por API los 3 fixtures del Instructivo (mismo JSON que tests/).
 *   3. Abre `/diagrama/:id` con el diseño por defecto y captura:
 *        .tmp/evidencias-p2/ejemploN.svg  (outerHTML del SVG)
 *        .tmp/evidencias-p2/ejemploN.png  (1056×816 CSS @ deviceScaleFactor 2
 *                                          = 2112×1632 px reales)
 *   4. Verifica las dimensiones del PNG y limpia los proyectos de prueba.
 *
 * El supervisor copia estos archivos a `reports/evidencias/`; este script NO
 * se ejecuta en CI ni commitea nada.
 *
 * Uso:  npm run build   (requisito: dist/ con la UI P2)
 *       node scripts/evidencias-p2.mjs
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

const PERSIST_DIR = '.wrangler/evidencias-state';
const PUERTO = Number(process.env.BFP_EVIDENCIAS_PORT ?? 8791);
const STARTUP_TIMEOUT_MS = Number(process.env.BFP_EVIDENCIAS_STARTUP_TIMEOUT_MS ?? 120_000);
const SALIDA = path.join(REPO_ROOT, '.tmp', 'evidencias-p2');
const BASE = `http://127.0.0.1:${PUERTO}`;
const ANCHO_LIENZO = 1056;
const ALTO_LIENZO = 816;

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

/** Cliente API mínimo para los helpers de fixtures. */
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

/** Lee las dimensiones de un PNG sin dependencias (cabecera IHDR). */
function dimensionesPng(archivo) {
  const datos = readFileSync(archivo);
  if (datos.length < 24 || datos.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error(`No es un PNG válido: ${archivo}`);
  }
  return { ancho: datos.readUInt32BE(16), alto: datos.readUInt32BE(20) };
}

/** Fuerza el tamaño CSS del SVG a 1056×816 para una captura 2× exacta. */
const ESTILO_LIENZO = `svg[data-testid="bfd-svg"] { width: ${ANCHO_LIENZO}px !important; height: ${ALTO_LIENZO}px !important; max-width: none !important; }`;

/**
 * Mide solapes reales con `getBBox` (coordenadas del viewBox, no CSS):
 * etiquetas de corriente contra bloques, contra otras etiquetas, contra la
 * banda de encabezado de columnas y fuera del lienzo. Es la comprobación de
 * legibilidad que el revisor coteja con las Figuras 2–4 del Instructivo.
 */
async function medirSolapes(pagina) {
  return pagina.evaluate(() => {
    const svg = document.querySelector('[data-testid="bfd-svg"]');
    if (!svg) {
      return { etiquetas: 0, etiquetaVsBloque: [], etiquetaVsEtiqueta: [], etiquetaVsBanda: [], fueraLienzo: [] };
    }
    const caja = (elemento) => {
      const b = elemento.getBBox();
      return { x: b.x, y: b.y, x2: b.x + b.width, y2: b.y + b.height };
    };
    const solapa = (a, b) =>
      Math.min(a.x2, b.x2) - Math.max(a.x, b.x) > 1 && Math.min(a.y2, b.y2) - Math.max(a.y, b.y) > 1;

    const bloques = [...svg.querySelectorAll('g[data-codigo] > rect')].map((rect) => ({
      codigo: rect.parentElement?.getAttribute('data-codigo') ?? '?',
      caja: caja(rect),
    }));
    const bandas = [...svg.querySelectorAll('g[data-testid="bfd-columnas"] rect')].map((rect) =>
      caja(rect),
    );
    const etiquetas = [...svg.querySelectorAll('g[data-tipo-corriente] text')].map((text) => ({
      tipo: text.parentElement?.getAttribute('data-tipo-corriente') ?? '?',
      id: text.parentElement?.getAttribute('data-corriente-id') ?? '?',
      texto: (text.textContent ?? '').trim().replace(/\s+/g, ' '),
      caja: caja(text),
    }));

    const etiquetaVsBloque = [];
    for (const etiqueta of etiquetas) {
      for (const bloque of bloques) {
        if (solapa(etiqueta.caja, bloque.caja)) {
          etiquetaVsBloque.push({ corriente: `${etiqueta.id} ${etiqueta.tipo}`, bloque: bloque.codigo });
        }
      }
    }
    const etiquetaVsEtiqueta = [];
    for (let i = 0; i < etiquetas.length; i += 1) {
      for (let j = i + 1; j < etiquetas.length; j += 1) {
        if (solapa(etiquetas[i].caja, etiquetas[j].caja)) {
          etiquetaVsEtiqueta.push({
            a: `${etiquetas[i].id} ${etiquetas[i].tipo}: ${etiquetas[i].texto}`,
            b: `${etiquetas[j].id} ${etiquetas[j].tipo}: ${etiquetas[j].texto}`,
          });
        }
      }
    }
    const etiquetaVsBanda = etiquetas
      .filter((etiqueta) => bandas.some((banda) => solapa(etiqueta.caja, banda)))
      .map((etiqueta) => `${etiqueta.id} ${etiqueta.tipo}: ${etiqueta.texto}`);
    const fueraLienzo = etiquetas
      .filter(
        (etiqueta) =>
          etiqueta.caja.x < -0.5 ||
          etiqueta.caja.x2 > 1056.5 ||
          etiqueta.caja.y < -0.5 ||
          etiqueta.caja.y2 > 816.5,
      )
      .map((etiqueta) => `${etiqueta.id} ${etiqueta.tipo}: ${etiqueta.texto}`);

    return { etiquetas: etiquetas.length, etiquetaVsBloque, etiquetaVsEtiqueta, etiquetaVsBanda, fueraLienzo };
  });
}

async function principal() {
  assertDistConstruido();
  if (!(await puertoLibre(PUERTO))) {
    throw new Error(
      `el puerto ${PUERTO} está ocupado. Libera el puerto o define BFP_EVIDENCIAS_PORT.`,
    );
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
    viewport: { width: 1280, height: 1000 },
    deviceScaleFactor: 2,
  });
  const pagina = await contexto.newPage();
  pagina.on('console', (mensaje) => {
    if (mensaje.type() === 'error') logError(`[consola diagrama] ${mensaje.text()}`);
  });

  const api = crearApi(BASE);
  const evidencias = [];

  for (const [indice, definicion] of FIXTURES.entries()) {
    const fixture = cargarFixture(definicion.archivo);
    const cargado = await cargarFixtureEnApi(api, fixture);
    proyectosCreados.push(cargado.proyecto.id);

    const respuestaDiseno = await api(`/api/proyectos/${cargado.proyecto.id}/diseno`);
    if (respuestaDiseno.status !== 200 || respuestaDiseno.json?.guardado !== false) {
      throw new Error(
        `el proyecto ${cargado.proyecto.id} no arranca con el diseño por defecto ` +
          `(GET /diseno → ${respuestaDiseno.status}, guardado=${respuestaDiseno.json?.guardado})`,
      );
    }

    log(`renderizando ${definicion.id} (${fixture.bloques.length} bloques)...`);
    await pagina.goto(`${BASE}/diagrama/${cargado.proyecto.id}`);
    const svg = pagina.locator('[data-testid="bfd-svg"]');
    await svg.waitFor({ state: 'visible', timeout: 30_000 });
    await pagina.addStyleTag({ content: ESTILO_LIENZO });
    await pagina.waitForFunction(() => document.fonts?.status === 'loaded').catch(() => undefined);
    // Pequeña espera para que React pinte las etiquetas del layout.
    await pagina.waitForTimeout(300);

    const numero = indice + 1;
    const svgTexto = await svg.evaluate((elemento) => elemento.outerHTML);
    const archivoSvg = path.join(SALIDA, `ejemplo${numero}.svg`);
    writeFileSync(
      archivoSvg,
      `<?xml version="1.0" encoding="UTF-8"?>\n${svgTexto}\n`,
      'utf8',
    );

    const archivoPng = path.join(SALIDA, `ejemplo${numero}.png`);
    await svg.screenshot({ path: archivoPng, animations: 'disabled' });
    const { ancho, alto } = dimensionesPng(archivoPng);
    if (ancho !== ANCHO_LIENZO * 2 || alto !== ALTO_LIENZO * 2) {
      throw new Error(
        `PNG de ${definicion.id} con dimensiones ${ancho}×${alto}; se esperaban 2112×1632`,
      );
    }

    // Comprobaciones mínimas de contenido en el SVG generado.
    const bloques = (svgTexto.match(/data-codigo=/g) ?? []).length;
    if (bloques < fixture.bloques.length) {
      throw new Error(
        `el SVG de ${definicion.id} tiene ${bloques} bloques con data-codigo; se esperaban ${fixture.bloques.length}`,
      );
    }
    if (!svgTexto.includes('m³/d')) {
      throw new Error(`el SVG de ${definicion.id} no rotula caudales en m³/d`);
    }

    // Verificación de legibilidad: solapes de etiquetas (bloques/etiquetas/banda).
    const solapes = await medirSolapes(pagina);
    const totalSolapes =
      solapes.etiquetaVsBloque.length +
      solapes.etiquetaVsEtiqueta.length +
      solapes.etiquetaVsBanda.length +
      solapes.fueraLienzo.length;
    if (totalSolapes > 0) {
      logError(
        `AVISO ${definicion.id}: ${solapes.etiquetaVsBloque.length} etiqueta↔bloque, ` +
          `${solapes.etiquetaVsEtiqueta.length} etiqueta↔etiqueta, ` +
          `${solapes.etiquetaVsBanda.length} etiqueta↔banda, ` +
          `${solapes.fueraLienzo.length} fuera del lienzo`,
      );
      for (const solape of solapes.etiquetaVsBloque) {
        logError(`  etiqueta ${solape.corriente} sobre el bloque ${solape.bloque}`);
      }
      for (const solape of solapes.etiquetaVsEtiqueta) {
        logError(`  [${solape.a}] ↔ [${solape.b}]`);
      }
    } else {
      log('  legibilidad: 0 solapes de etiquetas');
    }

    evidencias.push({
      id: definicion.id,
      bloque: numero,
      proyecto_id: cargado.proyecto.id,
      bloques: fixture.bloques.length,
      corrientes: fixture.corrientes.length,
      svg: path.relative(REPO_ROOT, archivoSvg),
      png: path.relative(REPO_ROOT, archivoPng),
      png_px: `${ancho}×${alto}`,
      solapes: {
        etiqueta_bloque: solapes.etiquetaVsBloque.length,
        etiqueta_etiqueta: solapes.etiquetaVsEtiqueta.length,
        etiqueta_banda: solapes.etiquetaVsBanda.length,
        fuera_lienzo: solapes.fueraLienzo.length,
      },
      detalle_solapes: solapes,
    });
    log(`  → ${path.relative(REPO_ROOT, archivoPng)} (${ancho}×${alto} px)`);
    log(`  → ${path.relative(REPO_ROOT, archivoSvg)} (${bloques} bloques)`);
  }

  writeFileSync(
    path.join(SALIDA, 'solapes.json'),
    JSON.stringify(
      evidencias.map((evidencia) => ({
        id: evidencia.id,
        solapes: evidencia.solapes,
        detalle: evidencia.detalle_solapes,
      })),
      null,
      2,
    ),
    'utf8',
  );

  return evidencias;
}

let codigoSalida = 1;
try {
  const evidencias = await principal();
  log('evidencia visual generada:');
  for (const evidencia of evidencias) {
    const solapes = evidencia.solapes;
    const total =
      solapes.etiqueta_bloque + solapes.etiqueta_etiqueta + solapes.etiqueta_banda + solapes.fuera_lienzo;
    log(
      `  ${evidencia.id}: ${evidencia.png} (${evidencia.png_px}) + ${evidencia.svg} · ` +
        `solapes=${total} (bloque ${solapes.etiqueta_bloque}, etiqueta ${solapes.etiqueta_etiqueta}, ` +
        `banda ${solapes.etiqueta_banda}, fuera ${solapes.fuera_lienzo})`,
    );
  }
  codigoSalida = 0;
} catch (error) {
  logError(`error generando la evidencia: ${error?.stack ?? error?.message ?? error}`);
  codigoSalida = 1;
} finally {
  // Limpieza de proyectos de prueba (antes de apagar, vía API).
  const api = crearApi(BASE);
  for (const proyectoId of proyectosCreados) {
    try {
      await api(`/api/proyectos/${proyectoId}`, { method: 'DELETE' });
    } catch {
      // Sin efecto: el estado local se vuelve a crear en cada corrida.
    }
  }
  await apagar();
}

process.exitCode = codigoSalida;
