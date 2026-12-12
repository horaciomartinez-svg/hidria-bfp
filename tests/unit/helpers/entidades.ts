/**
 * Helpers de pruebas unitarias: convierten los fixtures del Instructivo a las
 * entidades de `src/lib/api.ts` (filas tal como las devuelve la API/D1) y
 * permiten armar escenarios ad-hoc de balance.
 */

import { readFileSync } from 'node:fs';

import type { Bloque, Corriente, Proyecto, TipoCorriente } from '../../../src/lib/api';
import { convertirAM3d, type UnidadCaudal } from '../../../src/lib/bfpUnits';

export interface FixtureCrudo {
  meta: { id: string; entradas_m3d: number; num_bloques: number; num_corrientes: number };
  proyecto: {
    empresa: string;
    planta: string | null;
    descripcion_proceso: string;
    anio_base: number;
    periodo: string;
    unidad: string;
    frontera_sistema: string | null;
    responsable: string | null;
  };
  bloques: Array<{
    codigo: string;
    cat_bloque: number;
    nombre_bloque: string;
    descripcion_bloque: string | null;
    estado_fisico: string | null;
  }>;
  corrientes: Array<{
    tipo: TipoCorriente;
    origen_bloque: string | null;
    destino_bloque: string | null;
    origen_texto: string | null;
    destino_texto: string | null;
    caudal: number;
    unidad: string;
    es_estimado: boolean;
    metodo_estimacion: string | null;
    fuente_dato: string | null;
  }>;
}

/** Lee un fixture de `tests/fixtures/` como objeto crudo. */
export function leerFixture(archivo: string): FixtureCrudo {
  const ruta = new URL(`../../fixtures/${archivo}`, import.meta.url);
  return JSON.parse(readFileSync(ruta, 'utf8')) as FixtureCrudo;
}

/** Proyecto de prueba con los valores por defecto del contrato. */
export function proyectoDePrueba(overrides: Partial<Proyecto> = {}): Proyecto {
  return {
    id: 1,
    empresa: 'Planta de prueba QA',
    planta: null,
    descripcion_proceso: 'Diagrama de Bloques de Agua',
    anio_base: 2026,
    periodo: '300 días',
    unidad: 'm3/d',
    frontera_sistema: null,
    responsable: 'QA (responsable de prueba)',
    version: 1,
    created_at: '2026-01-01 00:00:00',
    updated_at: '2026-01-01 00:00:00',
    ...overrides,
  };
}

/** Bloque de prueba (fila de D1). */
export function bloqueDePrueba(
  id: number,
  codigo: string,
  catBloque: number,
  nombre: string,
  overrides: Partial<Bloque> = {},
): Bloque {
  return {
    id,
    proyecto_id: 1,
    codigo,
    cat_bloque: catBloque,
    nombre_bloque: nombre,
    descripcion_bloque: null,
    estado_fisico: null,
    justificacion_balance: null,
    ...overrides,
  };
}

export interface CorrienteDePrueba {
  id?: number;
  tipo: TipoCorriente;
  origen?: number | null;
  destino?: number | null;
  caudal: number;
  unidad?: UnidadCaudal;
  origenTexto?: string | null;
  destinoTexto?: string | null;
  esEstimado?: boolean;
  metodoEstimacion?: string | null;
  fuenteDato?: string | null;
  estadoFisico?: string | null;
}

/** Corriente de prueba (fila de D1) con `caudal_m3d` normalizado. */
export function corrienteDePrueba(corriente: CorrienteDePrueba): Corriente {
  const unidad = corriente.unidad ?? 'm3/d';
  const caudalM3d = convertirAM3d(corriente.caudal, unidad) ?? corriente.caudal;
  return {
    id: corriente.id ?? 1,
    proyecto_id: 1,
    tipo: corriente.tipo,
    origen_bloque_id: corriente.origen ?? null,
    origen_texto: corriente.origenTexto ?? null,
    destino_bloque_id: corriente.destino ?? null,
    destino_texto: corriente.destinoTexto ?? null,
    caudal: corriente.caudal,
    unidad,
    caudal_m3d: caudalM3d,
    es_estimado: corriente.esEstimado === true,
    metodo_estimacion: corriente.metodoEstimacion ?? null,
    fuente_dato: corriente.fuenteDato ?? (corriente.esEstimado === true ? null : 'Bitácora QA'),
    estado_fisico: corriente.estadoFisico ?? null,
  };
}

/** Convierte un fixture crudo en entidades API (ids numéricos y caudal_m3d). */
export function fixtureAEntidades(archivo: string): {
  proyecto: Proyecto;
  bloques: Bloque[];
  corrientes: Corriente[];
} {
  const crudo = leerFixture(archivo);
  const proyecto = proyectoDePrueba({
    empresa: crudo.proyecto.empresa,
    planta: crudo.proyecto.planta,
    descripcion_proceso: crudo.proyecto.descripcion_proceso,
    anio_base: crudo.proyecto.anio_base,
    periodo: crudo.proyecto.periodo,
    unidad: crudo.proyecto.unidad as UnidadCaudal,
    frontera_sistema: crudo.proyecto.frontera_sistema,
    responsable: crudo.proyecto.responsable,
  });

  const idsPorCodigo = new Map<string, number>();
  const bloques = crudo.bloques.map((bloque, indice) => {
    const id = indice + 1;
    idsPorCodigo.set(bloque.codigo, id);
    return bloqueDePrueba(id, bloque.codigo, bloque.cat_bloque, bloque.nombre_bloque, {
      descripcion_bloque: bloque.descripcion_bloque,
      estado_fisico: bloque.estado_fisico,
    });
  });

  const corrientes = crudo.corrientes.map((corriente, indice) =>
    corrienteDePrueba({
      id: indice + 1,
      tipo: corriente.tipo,
      origen:
        corriente.origen_bloque === null ? null : (idsPorCodigo.get(corriente.origen_bloque) ?? null),
      destino:
        corriente.destino_bloque === null
          ? null
          : (idsPorCodigo.get(corriente.destino_bloque) ?? null),
      caudal: corriente.caudal,
      unidad: corriente.unidad as UnidadCaudal,
      origenTexto: corriente.origen_texto,
      destinoTexto: corriente.destino_texto,
      esEstimado: corriente.es_estimado,
      metodoEstimacion: corriente.metodo_estimacion,
      fuenteDato: corriente.fuente_dato,
    }),
  );

  return { proyecto, bloques, corrientes };
}
