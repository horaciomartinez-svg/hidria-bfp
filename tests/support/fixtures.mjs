/**
 * Fixtures del Instructivo SRHDS — carga y validación independiente
 * =============================================================================
 * Los tres ejemplos normativos (`docs/00/Instructivo-BFD-SRHDS.pdf` §5–§7,
 * Tablas 3–5) se guardan como JSON en `tests/fixtures/` con:
 *   { meta, proyecto, bloques, corrientes }
 * y se cargan por API en los tests D1 (`tests/d1/*.mjs`) y E2E
 * (`tests/e2e/*.ts`).
 *
 * Regla de oro: NO se corrigen ni inventan cifras del Instructivo. Este módulo
 * verifica aritméticamente cada fixture (cierre por bloque + balance global)
 * para que un error de transcripción falle ruidosamente antes de tocar la API.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Directorio de fixtures resuelto desde este archivo. */
export const DIR_FIXTURES = fileURLToPath(new URL('../fixtures/', import.meta.url));

/** Fixtures normativos de P1 (orden de la Tabla 3, 4 y 5 del Instructivo). */
export const FIXTURES = Object.freeze([
  {
    archivo: 'ejemplo1-quimica.json',
    id: 'ejemplo1-quimica',
    empresa: 'Industria Química Ejemplo',
    bloques: 10,
    corrientes: 19,
    entradas_m3d: 800,
  },
  {
    archivo: 'ejemplo2-maquiladora.json',
    id: 'ejemplo2-maquiladora',
    empresa: 'Maquiladora de Autopartes Ejemplo',
    bloques: 11,
    corrientes: 21,
    entradas_m3d: 640,
  },
  {
    archivo: 'ejemplo3-central.json',
    id: 'ejemplo3-central',
    empresa: 'Central Termoeléctrica Ejemplo',
    bloques: 10,
    corrientes: 18,
    entradas_m3d: 9850,
  },
]);

const PREFIJOS = new Map([
  [1, 'CAP'],
  [2, 'ALM'],
  [3, 'PRE'],
  [4, 'PRO'],
  [5, 'TRA'],
  [6, 'EVA'],
]);
const REGEX_CODIGO = /^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$/;
const REGEX_PRODUCTO = /producto|incorporad[oa]s?/i;
const TIPOS = new Set([
  'entrada_externa',
  'salida_bloque',
  'salida_sistema',
  'perdida_evap',
  'retiro_lodos',
  'recirculacion',
]);

/** Lee un fixture por nombre de archivo (p. ej. 'ejemplo1-quimica.json'). */
export function cargarFixture(archivo) {
  const ruta = fileURLToPath(new URL(`../fixtures/${archivo}`, import.meta.url));
  return JSON.parse(readFileSync(ruta, 'utf8'));
}

/** Carga los tres fixtures normativos. */
export function cargarTodosLosFixtures() {
  return FIXTURES.map((definicion) => ({
    ...definicion,
    fixture: cargarFixture(definicion.archivo),
  }));
}

/**
 * Valida la integridad interna de un fixture: formato, referencias, tipos,
 * rótulos, fuente_dato y —lo esencial— que cada bloque y el global cierren
 * exacto en m³/d (los datos del Instructivo).
 *
 * @returns {{ errores: string[], balances: Map<string, {codigo: string, entradas: number, salidas: number}>, global: {entradas: number, salidas: number} }}
 */
export function validarFixture(fixture) {
  const errores = [];
  const bloques = Array.isArray(fixture.bloques) ? fixture.bloques : [];
  const corrientes = Array.isArray(fixture.corrientes) ? fixture.corrientes : [];

  if (!fixture.proyecto || typeof fixture.proyecto !== 'object') errores.push('falta "proyecto"');
  if (!fixture.meta || typeof fixture.meta !== 'object') errores.push('falta "meta"');

  // Proyecto: m³/d como unidad del documento y datos generales completos.
  if (fixture.proyecto?.unidad !== 'm3/d') {
    errores.push(`proyecto.unidad debe ser "m3/d" (es ${JSON.stringify(fixture.proyecto?.unidad)})`);
  }
  for (const campo of ['empresa', 'periodo', 'anio_base']) {
    if (fixture.proyecto?.[campo] === undefined || fixture.proyecto?.[campo] === null || fixture.proyecto?.[campo] === '') {
      errores.push(`proyecto.${campo} es obligatorio`);
    }
  }

  // Bloques: código único, formato, prefijo coherente con categoría.
  const porCodigo = new Map();
  for (const bloque of bloques) {
    const codigo = bloque?.codigo;
    if (typeof codigo !== 'string' || !REGEX_CODIGO.test(codigo)) {
      errores.push(`bloque con código inválido: ${JSON.stringify(codigo)}`);
      continue;
    }
    if (porCodigo.has(codigo)) errores.push(`código de bloque duplicado: ${codigo}`);
    porCodigo.set(codigo, bloque);
    const prefijoEsperado = PREFIJOS.get(bloque.cat_bloque);
    if (!prefijoEsperado) {
      errores.push(`${codigo}: cat_bloque fuera de 1–6 (${JSON.stringify(bloque.cat_bloque)})`);
    } else if (!codigo.startsWith(`${prefijoEsperado}-`)) {
      errores.push(`${codigo}: el prefijo no corresponde a la categoría ${bloque.cat_bloque} (${prefijoEsperado})`);
    }
    if (typeof bloque.nombre_bloque !== 'string' || bloque.nombre_bloque.trim().length < 2) {
      errores.push(`${codigo}: nombre_bloque inválido`);
    }
  }

  if (fixture.meta?.num_bloques !== undefined && bloques.length !== fixture.meta.num_bloques) {
    errores.push(`meta.num_bloques=${fixture.meta.num_bloques} pero hay ${bloques.length}`);
  }
  if (fixture.meta?.num_corrientes !== undefined && corrientes.length !== fixture.meta.num_corrientes) {
    errores.push(`meta.num_corrientes=${fixture.meta.num_corrientes} pero hay ${corrientes.length}`);
  }

  // Corrientes: tipos, referencias, caudales, rótulos y fuente del dato.
  const entradasPorBloque = new Map();
  const salidasPorBloque = new Map();
  let entradasGlobal = 0;
  let salidasGlobal = 0;

  const suma = (mapa, codigo, caudal) => mapa.set(codigo, (mapa.get(codigo) ?? 0) + caudal);

  corrientes.forEach((corriente, indice) => {
    const etiqueta = `corriente[${indice}]`;
    if (!TIPOS.has(corriente?.tipo)) {
      errores.push(`${etiqueta}: tipo inválido ${JSON.stringify(corriente?.tipo)}`);
      return;
    }
    const caudal = corriente.caudal;
    if (typeof caudal !== 'number' || !Number.isFinite(caudal) || caudal <= 0) {
      errores.push(`${etiqueta}: caudal debe ser > 0 (${JSON.stringify(caudal)})`);
    }
    if (corriente.unidad !== 'm3/d') {
      errores.push(`${etiqueta}: unidad debe ser "m3/d" (${JSON.stringify(corriente.unidad)})`);
    }
    if (corriente.es_estimado === false) {
      if (typeof corriente.fuente_dato !== 'string' || corriente.fuente_dato.trim() === '') {
        errores.push(`${etiqueta}: dato medido sin fuente_dato (R-5)`);
      }
    }
    if (corriente.es_estimado === true && (!corriente.metodo_estimacion || String(corriente.metodo_estimacion).trim() === '')) {
      errores.push(`${etiqueta}: es_estimado=true sin metodo_estimacion (RB-BFP-7)`);
    }

    const origen = corriente.origen_bloque ?? null;
    const destino = corriente.destino_bloque ?? null;
    if (origen !== null && !porCodigo.has(origen)) errores.push(`${etiqueta}: origen_bloque inexistente ${origen}`);
    if (destino !== null && !porCodigo.has(destino)) errores.push(`${etiqueta}: destino_bloque inexistente ${destino}`);
    if (origen !== null && destino !== null && !porCodigo.has(origen)) return;

    const origenBloque = origen === null ? null : porCodigo.get(origen);
    const destinoBloque = destino === null ? null : porCodigo.get(destino);

    // Coherencia por tipo (A-01/A-02, R-7).
    const origenTexto = typeof corriente.origen_texto === 'string' ? corriente.origen_texto.trim() : '';
    const destinoTexto = typeof corriente.destino_texto === 'string' ? corriente.destino_texto.trim() : '';
    switch (corriente.tipo) {
      case 'entrada_externa':
        if (origen !== null) errores.push(`${etiqueta}: entrada_externa no debe tener origen_bloque`);
        if (destinoBloque === null) errores.push(`${etiqueta}: entrada_externa requiere destino_bloque`);
        if (origenTexto === '') errores.push(`${etiqueta}: entrada_externa requiere origen_texto (R-7)`);
        entradasGlobal += Number(caudal) || 0;
        break;
      case 'salida_bloque':
        if (origenBloque === null || destinoBloque === null) {
          errores.push(`${etiqueta}: salida_bloque requiere origen y destino`);
        }
        break;
      case 'recirculacion':
        if (origenBloque === null || destinoBloque === null) {
          errores.push(`${etiqueta}: recirculacion requiere origen y destino`);
        }
        break;
      case 'salida_sistema':
        if (origenBloque === null) errores.push(`${etiqueta}: salida_sistema requiere origen_bloque`);
        if (destino !== null) errores.push(`${etiqueta}: salida_sistema no debe tener destino_bloque`);
        if (destinoTexto === '') errores.push(`${etiqueta}: salida_sistema requiere destino_texto (R-7)`);
        if (origenBloque && origenBloque.cat_bloque !== 6 && !REGEX_PRODUCTO.test(destinoTexto)) {
          errores.push(
            `${etiqueta}: salida_sistema desde categoría ${origenBloque.cat_bloque} sin declarar producto/agua incorporada (ADR-007 D5)`,
          );
        }
        salidasGlobal += Number(caudal) || 0;
        break;
      case 'perdida_evap':
        if (origenBloque === null) errores.push(`${etiqueta}: perdida_evap requiere origen_bloque`);
        if (destino !== null) errores.push(`${etiqueta}: perdida_evap no debe tener destino_bloque`);
        if (destinoTexto === '') errores.push(`${etiqueta}: perdida_evap requiere destino_texto (R-7)`);
        salidasGlobal += Number(caudal) || 0;
        break;
      case 'retiro_lodos':
        if (origenBloque === null) errores.push(`${etiqueta}: retiro_lodos requiere origen_bloque`);
        if (origenBloque && origenBloque.cat_bloque !== 6) {
          errores.push(`${etiqueta}: retiro_lodos solo desde categoría 6 (EVA)`);
        }
        if (destino !== null) errores.push(`${etiqueta}: retiro_lodos no debe tener destino_bloque`);
        if (destinoTexto === '') errores.push(`${etiqueta}: retiro_lodos requiere destino_texto (R-7)`);
        salidasGlobal += Number(caudal) || 0;
        break;
      default:
        break;
    }

    if (origen !== null) suma(salidasPorBloque, origen, Number(caudal) || 0);
    if (destino !== null) suma(entradasPorBloque, destino, Number(caudal) || 0);
  });

  // Cierre por bloque: entradas = salidas (Δ = 0 en los ejemplos normativos).
  const balances = new Map();
  for (const codigo of porCodigo.keys()) {
    const entradas = entradasPorBloque.get(codigo) ?? 0;
    const salidas = salidasPorBloque.get(codigo) ?? 0;
    balances.set(codigo, { codigo, entradas, salidas });
    if (Math.abs(entradas - salidas) > 1e-9) {
      errores.push(`${codigo}: no cierra (entradas ${entradas} ≠ salidas ${salidas})`);
    }
    if (entradas === 0) errores.push(`${codigo}: sin entradas declaradas (RB-BFP-5)`);
    if (salidas === 0) errores.push(`${codigo}: sin salidas declaradas (RB-BFP-5)`);
  }

  // Balance global del documento (Instructivo): entradas = salidas externas.
  if (Math.abs(entradasGlobal - salidasGlobal) > 1e-9) {
    errores.push(`balance global no cierra (entradas ${entradasGlobal} ≠ salidas ${salidasGlobal})`);
  }
  if (fixture.meta?.entradas_m3d !== undefined && Math.abs(entradasGlobal - fixture.meta.entradas_m3d) > 1e-9) {
    errores.push(`meta.entradas_m3d=${fixture.meta.entradas_m3d} pero el fixture suma ${entradasGlobal}`);
  }
  if (fixture.meta?.salidas_m3d !== undefined && Math.abs(salidasGlobal - fixture.meta.salidas_m3d) > 1e-9) {
    errores.push(`meta.salidas_m3d=${fixture.meta.salidas_m3d} pero el fixture suma ${salidasGlobal}`);
  }

  return { errores, balances, global: { entradas: entradasGlobal, salidas: salidasGlobal } };
}

/**
 * Carga un fixture completo por la API: proyecto → bloques (código explícito)
 * → corrientes (traduce códigos a ids). Devuelve las entidades creadas para
 * que el test limpie con DELETE del proyecto.
 *
 * @param {(ruta: string, opciones?: object) => Promise<{status: number, json: any, texto: string}>} api
 * @param {object} fixture
 */
export async function cargarFixtureEnApi(api, fixture) {
  const respuestaProyecto = await api('/api/proyectos', { method: 'POST', body: fixture.proyecto });
  if (respuestaProyecto.status !== 201) {
    throw new Error(`POST proyecto (${fixture.meta?.id}): HTTP ${respuestaProyecto.status} ${respuestaProyecto.texto}`);
  }
  const proyecto = respuestaProyecto.json?.proyecto;
  if (!proyecto?.id) throw new Error('POST proyecto sin proyecto.id');

  const idsPorCodigo = new Map();
  for (const bloque of fixture.bloques) {
    const respuesta = await api(`/api/proyectos/${proyecto.id}/bloques`, { method: 'POST', body: bloque });
    if (respuesta.status !== 201) {
      throw new Error(`POST bloque ${bloque.codigo}: HTTP ${respuesta.status} ${respuesta.texto}`);
    }
    idsPorCodigo.set(bloque.codigo, respuesta.json?.bloque?.id);
  }

  const creadas = [];
  for (const [indice, corriente] of fixture.corrientes.entries()) {
    const { origen_bloque: origenCodigo, destino_bloque: destinoCodigo, ...resto } = corriente;
    const cuerpo = {
      ...resto,
      origen_bloque_id: origenCodigo === null || origenCodigo === undefined ? null : idsPorCodigo.get(origenCodigo),
      destino_bloque_id: destinoCodigo === null || destinoCodigo === undefined ? null : idsPorCodigo.get(destinoCodigo),
    };
    const respuesta = await api(`/api/proyectos/${proyecto.id}/corrientes`, { method: 'POST', body: cuerpo });
    if (respuesta.status !== 201) {
      throw new Error(`POST corriente[${indice}] (${corriente.tipo}): HTTP ${respuesta.status} ${respuesta.texto}`);
    }
    creadas.push(respuesta.json?.corriente);
  }

  return { proyecto, proyectoId: proyecto.id, bloques: idsPorCodigo, corrientes: creadas };
}
