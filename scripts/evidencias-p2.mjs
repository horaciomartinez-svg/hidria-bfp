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
/** Fallos de legibilidad (solapes/cruces/mala asociación) acumulados. */
let fallosLegibilidad = 0;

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
/** Margen de detección de cruces etiqueta↔línea (H-01). */
const MARGEN_LINEAS = 2.5;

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

/**
 * Mide con `getPointAtLength` si alguna etiqueta es atravesada por una línea
 * de corriente (propia o ajena) y la asociación etiqueta↔corriente por
 * `data-corriente-id` (H-01/H-02 del dictamen P2): distancia de la etiqueta a
 * su propia polilínea ≤ 16 px y menor que a cualquier polilínea ajena.
 */
async function medirLineasYAsociacion(pagina, margen = MARGEN_LINEAS) {
  return pagina.evaluate((margenEvaluado) => {
    const raiz = document.querySelector('[data-testid="bfd-svg"]');
    if (!raiz) return { etiquetas: 0, etiquetaVsLinea: [], malAsociadas: [] };

    const corrientes = [...raiz.querySelectorAll('g[data-tipo-corriente]')].map((grupo) => {
      const id = grupo.getAttribute('data-corriente-id') ?? '?';
      const poly = grupo.querySelector('polyline');
      const muestras = [];
      if (poly) {
        const largo = poly.getTotalLength();
        const paso = 2;
        for (let distancia = 0; distancia <= largo; distancia += paso) {
          const punto = poly.getPointAtLength(distancia);
          muestras.push({ x: punto.x, y: punto.y });
        }
      }
      const textos = [...grupo.querySelectorAll('text')].map((text) => {
        const b = text.getBBox();
        return {
          texto: (text.textContent ?? '').trim().replace(/\s+/g, ' '),
          x: b.x,
          y: b.y,
          x2: b.x + b.width,
          y2: b.y + b.height,
        };
      });
      return { id, tipo: grupo.getAttribute('data-tipo-corriente') ?? '?', muestras, textos };
    });

    const dentro = (punto, caja, margenCaja) =>
      punto.x >= caja.x - margenCaja &&
      punto.x <= caja.x2 + margenCaja &&
      punto.y >= caja.y - margenCaja &&
      punto.y <= caja.y2 + margenCaja;
    const distancia = (punto, caja) => {
      const dx = Math.max(caja.x - punto.x, 0, punto.x - caja.x2);
      const dy = Math.max(caja.y - punto.y, 0, punto.y - caja.y2);
      return Math.hypot(dx, dy);
    };

    const etiquetaVsLinea = [];
    for (const corriente of corrientes) {
      for (const text of corriente.textos) {
        const cruzadaPor = corrientes
          .filter((otra) => otra.muestras.some((muestra) => dentro(muestra, text, margenEvaluado)))
          .map((otra) => otra.id);
        if (cruzadaPor.length > 0) {
          etiquetaVsLinea.push({
            etiqueta: text.texto,
            corriente: corriente.id,
            cruzadaPor,
            propia: cruzadaPor.includes(corriente.id),
          });
        }
      }
    }

    const malAsociadas = [];
    for (const corriente of corrientes) {
      for (const text of corriente.textos) {
        const propia = corriente.muestras.length
          ? Math.min(...corriente.muestras.map((muestra) => distancia(muestra, text)))
          : Number.POSITIVE_INFINITY;
        let ajena = Number.POSITIVE_INFINITY;
        let idAjena = null;
        for (const otra of corrientes) {
          if (otra.id === corriente.id) continue;
          for (const muestra of otra.muestras) {
            const d = distancia(muestra, text);
            if (d < ajena) {
              ajena = d;
              idAjena = otra.id;
            }
          }
        }
        if (propia > 16 || propia >= ajena) {
          malAsociadas.push({
            etiqueta: text.texto,
            corriente: corriente.id,
            distanciaPropia: Number.isFinite(propia) ? Math.round(propia * 10) / 10 : null,
            distanciaAjena: Number.isFinite(ajena) ? Math.round(ajena * 10) / 10 : null,
            corrienteAjena: idAjena,
          });
        }
      }
    }

    return {
      etiquetas: corrientes.reduce((total, corriente) => total + corriente.textos.length, 0),
      etiquetaVsLinea,
      malAsociadas,
    };
  }, margen);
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
      fallosLegibilidad += totalSolapes;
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

    // H-01/H-02: etiquetas atravesadas por líneas y asociación etiqueta↔corriente.
    const lineas = await medirLineasYAsociacion(pagina, MARGEN_LINEAS);
    if (lineas.etiquetaVsLinea.length > 0 || lineas.malAsociadas.length > 0) {
      fallosLegibilidad += lineas.etiquetaVsLinea.length + lineas.malAsociadas.length;
      logError(
        `AVISO ${definicion.id}: ${lineas.etiquetaVsLinea.length} etiqueta↔línea, ` +
          `${lineas.malAsociadas.length} mal asociadas (margen ${MARGEN_LINEAS} px)`,
      );
      for (const cruce of lineas.etiquetaVsLinea) {
        logError(
          `  etiqueta "${cruce.etiqueta}" (corriente ${cruce.corriente}) atravesada por ` +
            `${cruce.propia ? 'su propia línea' : 'línea ajena'} (${cruce.cruzadaPor.join(', ')})`,
        );
      }
      for (const mala of lineas.malAsociadas) {
        logError(
          `  etiqueta "${mala.etiqueta}" (propia ${mala.distanciaPropia} px, ` +
            `ajena ${mala.distanciaAjena} px de ${mala.corrienteAjena})`,
        );
      }
    } else {
      log(
        `  asociación: 0 cruces etiqueta↔línea, 0 mal asociadas ` +
          `(margen ${MARGEN_LINEAS} px, ${lineas.etiquetas} etiquetas)`,
      );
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
        etiqueta_linea: lineas.etiquetaVsLinea.length,
        mal_asociadas: lineas.malAsociadas.length,
      },
      detalle_solapes: {
        ...solapes,
        margen_lineas: MARGEN_LINEAS,
        etiquetaVsLinea: lineas.etiquetaVsLinea,
        malAsociadas: lineas.malAsociadas,
      },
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
        `banda ${solapes.etiqueta_banda}, fuera ${solapes.fuera_lienzo}) · ` +
        `etiqueta↔línea=${solapes.etiqueta_linea} · mal_asociadas=${solapes.mal_asociadas}`,
    );
  }
  if (fallosLegibilidad > 0) {
    logError(
      `LEGIBILIDAD: ${fallosLegibilidad} fallo(s) (H-01/H-02); se exige 0 cruces y 0 mal asociadas.`,
    );
    codigoSalida = 1;
  } else {
    log('LEGIBILIDAD: 0 solapes, 0 cruces etiqueta↔línea y 0 mal asociadas (H-01/H-02).');
    codigoSalida = 0;
  }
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
