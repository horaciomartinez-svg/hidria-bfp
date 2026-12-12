/**
 * Soporte E2E — carga de fixtures del Instructivo vía API
 * =============================================================================
 * Los escenarios de P1 `tests/e2e/p1-captura.spec.ts` cargan los mismos JSON
 * que las pruebas D1 (`tests/fixtures/*.json`) usando el contexto `request` de
 * Playwright y después verifican la UI. Así los datos del Instructivo son
 * únicos (sin duplicar cifras) y la UI se prueba con ellos.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { APIRequestContext } from '@playwright/test';

export interface FixtureCorriente {
  tipo: string;
  origen_bloque: string | null;
  destino_bloque: string | null;
  origen_texto: string | null;
  destino_texto: string | null;
  caudal: number;
  unidad: string;
  es_estimado: boolean;
  metodo_estimacion: string | null;
  fuente_dato: string | null;
}

export interface Fixture {
  meta: {
    id: string;
    titulo: string;
    entradas_m3d: number;
    salidas_m3d: number;
    num_bloques: number;
    num_corrientes: number;
  };
  proyecto: Record<string, unknown>;
  bloques: Array<Record<string, unknown>>;
  corrientes: FixtureCorriente[];
}

export interface FixtureDefinicion {
  archivo: string;
  id: string;
  bloques: number;
  corrientes: number;
  entradas: number;
  /** Texto en m³/d que la UI debe mostrar (formato es-MX). */
  caudalVisible: string;
}

/** Fixtures normativos con los conteos de las Tablas 3–5 del Instructivo. */
export const FIXTURES: readonly FixtureDefinicion[] = [
  {
    archivo: 'ejemplo1-quimica.json',
    id: 'ejemplo1-quimica',
    bloques: 10,
    corrientes: 19,
    entradas: 800,
    caudalVisible: '800 m³/d',
  },
  {
    archivo: 'ejemplo2-maquiladora.json',
    id: 'ejemplo2-maquiladora',
    bloques: 11,
    corrientes: 21,
    entradas: 640,
    caudalVisible: '640 m³/d',
  },
  {
    archivo: 'ejemplo3-central.json',
    id: 'ejemplo3-central',
    bloques: 10,
    corrientes: 18,
    entradas: 9850,
    caudalVisible: '9,850 m³/d',
  },
];

export function cargarFixture(archivo: string): Fixture {
  const ruta = path.join(process.cwd(), 'tests', 'fixtures', archivo);
  return JSON.parse(readFileSync(ruta, 'utf8')) as Fixture;
}

/**
 * Carga un fixture completo por la API (proyecto → bloques → corrientes) y
 * devuelve el id del proyecto para poder limpiarlo al final del test.
 */
export async function cargarFixtureEnApi(
  request: APIRequestContext,
  fixture: Fixture,
): Promise<{ proyectoId: number }> {
  const respuestaProyecto = await request.post('/api/proyectos', { data: fixture.proyecto });
  if (!respuestaProyecto.ok()) {
    throw new Error(
      `POST /api/proyectos (${fixture.meta.id}) → HTTP ${respuestaProyecto.status()}: ${await respuestaProyecto.text()}`,
    );
  }
  const { proyecto } = (await respuestaProyecto.json()) as { proyecto: { id: number } };

  const idsPorCodigo = new Map<string, number>();
  for (const bloque of fixture.bloques) {
    const respuesta = await request.post(`/api/proyectos/${proyecto.id}/bloques`, { data: bloque });
    if (!respuesta.ok()) {
      throw new Error(
        `POST bloque ${String(bloque.codigo)} → HTTP ${respuesta.status()}: ${await respuesta.text()}`,
      );
    }
    const cuerpo = (await respuesta.json()) as { bloque: { id: number; codigo: string } };
    idsPorCodigo.set(cuerpo.bloque.codigo, cuerpo.bloque.id);
  }

  for (const corriente of fixture.corrientes) {
    const {
      origen_bloque: origenCodigo,
      destino_bloque: destinoCodigo,
      ...resto
    } = corriente;
    const respuesta = await request.post(`/api/proyectos/${proyecto.id}/corrientes`, {
      data: {
        ...resto,
        origen_bloque_id: origenCodigo === null ? null : idsPorCodigo.get(origenCodigo),
        destino_bloque_id: destinoCodigo === null ? null : idsPorCodigo.get(destinoCodigo),
      },
    });
    if (!respuesta.ok()) {
      throw new Error(
        `POST corriente (${corriente.tipo}) → HTTP ${respuesta.status()}: ${await respuesta.text()}`,
      );
    }
  }

  return { proyectoId: proyecto.id };
}

/** Borra el proyecto de prueba (cascada) sin fallar si ya no existe. */
export async function borrarProyecto(request: APIRequestContext, proyectoId: number | null): Promise<void> {
  if (proyectoId === null) return;
  await request.delete(`/api/proyectos/${proyectoId}`).catch(() => undefined);
}
