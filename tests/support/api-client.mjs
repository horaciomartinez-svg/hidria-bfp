/**
 * Cliente HTTP compartido por las suites D1 (`tests/d1/*.test.mjs`).
 * =============================================================================
 * Las pruebas hablan con la API real (`wrangler pages dev` + D1 local) y
 * verifican el contrato, nunca detalles internos de D1.
 */

import assert from 'node:assert/strict';

const TIMEOUT_MS = 15_000;

/**
 * Crea un cliente `api(ruta, opciones)` contra `baseUrl`.
 * Nunca lanza por status HTTP: devuelve `{status, json, texto, headers}`.
 */
export function crearApi(baseUrl) {
  if (typeof baseUrl !== 'string' || baseUrl === '') {
    throw new Error('crearApi requiere la URL base de la API (BFP_TEST_BASE_URL).');
  }
  return async function api(ruta, opciones = {}) {
    const { method = 'GET', body, rawBody, headers = {}, base = baseUrl } = opciones;
    const init = {
      method,
      headers: { accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    };
    if (rawBody !== undefined) {
      // Cuerpo crudo para probar JSON malformado (no se serializa).
      init.headers['content-type'] = init.headers['content-type'] ?? 'application/json';
      init.body = rawBody;
    } else if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const respuesta = await fetch(new URL(ruta, base).toString(), init);
    const texto = await respuesta.text();
    let json = null;
    if (texto) {
      try {
        json = JSON.parse(texto);
      } catch {
        json = null;
      }
    }
    return { status: respuesta.status, headers: respuesta.headers, texto, json };
  };
}

export function assertStatus(respuesta, esperado, etiqueta) {
  assert.equal(
    respuesta.status,
    esperado,
    `${etiqueta}: se esperaba HTTP ${esperado}, se obtuvo ${respuesta.status}. Cuerpo: ${respuesta.texto.slice(0, 600)}`,
  );
}

export function assertErrorJson(respuesta, etiqueta) {
  assert.ok(
    respuesta.json && typeof respuesta.json.error === 'string' && respuesta.json.error.length > 0,
    `${etiqueta}: se esperaba el formato de error {"error":"<codigo>","mensaje":"<texto>"}. Cuerpo: ${respuesta.texto.slice(0, 600)}`,
  );
}

export function assertNumeroCercano(valor, esperado, etiqueta, tolerancia = 1e-6) {
  assert.equal(typeof valor, 'number', `${etiqueta}: se esperaba un número, se obtuvo ${JSON.stringify(valor)}`);
  assert.ok(
    Math.abs(valor - esperado) <= tolerancia,
    `${etiqueta}: se esperaba ${esperado} (±${tolerancia}), se obtuvo ${valor}`,
  );
}

export async function listarProyectos(api) {
  const respuesta = await api('/api/proyectos');
  if (respuesta.status !== 200) return [];
  return Array.isArray(respuesta.json?.proyectos) ? respuesta.json.proyectos : [];
}

/** Borra todos los proyectos cuya `empresa` esté en el conjunto dado (limpieza idempotente). */
export async function limpiarProyectosDeEmpresas(api, empresas) {
  const buscadas = new Set(Array.isArray(empresas) ? empresas : [empresas]);
  for (const proyecto of await listarProyectos(api)) {
    if (proyecto && buscadas.has(proyecto.empresa)) {
      await api(`/api/proyectos/${proyecto.id}`, { method: 'DELETE' });
    }
  }
}

export async function borrarProyectoSilencioso(api, id) {
  if (id === undefined || id === null) return;
  try {
    await api(`/api/proyectos/${id}`, { method: 'DELETE' });
  } catch {
    // La limpieza no debe enmascarar el resultado de los tests.
  }
}
