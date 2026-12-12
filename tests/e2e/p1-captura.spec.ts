/**
 * SnapFlowH2O — E2E P1: captura y validación con los 3 ejemplos del Instructivo
 * =============================================================================
 * ADR-008 §G4: los tres fixtures (`tests/fixtures/*.json`, cifras exactas de
 * las Tablas 3–5) se cargan por API y luego se verifica la UI:
 *   - tablas de bloques y corrientes con sus conteos,
 *   - caudales normalizados a m³/d visibles,
 *   - panel «Validación del BFD» con balance global, por bloque y `BFD válido`.
 * Además, un escenario de captura manual por UI (proyecto → bloque → corrientes).
 *
 * El servidor (D1 local migrada) lo levanta `playwright.config.ts` mediante
 * `scripts/serve-local.mjs`; el smoke de P0 sigue en `smoke.spec.ts`.
 */

import { test, expect } from '@playwright/test';

import { FIXTURES, borrarProyecto, cargarFixture, cargarFixtureEnApi } from './support/fixtures';

test.describe('P1 · los tres ejemplos del Instructivo en la UI', () => {
  for (const definicion of FIXTURES) {
    test(`${definicion.id}: tablas, caudales m³/d y validación del BFD`, async ({ page, request }) => {
      const fixture = cargarFixture(definicion.archivo);
      const { proyectoId } = await cargarFixtureEnApi(request, fixture);

      try {
        // Paso 2 · Bloques: todas las filas del ejemplo.
        await page.goto(`/editar/${proyectoId}/bloques`);
        await expect(page.getByRole('heading', { name: 'Bloques del BFD' })).toBeVisible();
        const seccionBloques = page.locator('section[aria-labelledby="bloques-titulo"]');
        await expect(seccionBloques.locator('table.tabla-datos tbody tr')).toHaveCount(definicion.bloques);
        await expect(seccionBloques).toContainText(String(fixture.bloques[0].codigo));
        await expect(seccionBloques).toContainText(String(fixture.bloques[0].nombre_bloque));

        // Paso 3 · Corrientes: filas y caudal canónico m³/d visible.
        await page.goto(`/editar/${proyectoId}/corrientes`);
        await expect(page.getByRole('heading', { name: 'Corrientes del BFD' })).toBeVisible();
        const seccionCorrientes = page.locator('section[aria-labelledby="corrientes-titulo"]');
        await expect(seccionCorrientes.locator('table.tabla-datos tbody tr')).toHaveCount(
          definicion.corrientes,
        );
        await expect(seccionCorrientes).toContainText(definicion.caudalVisible);
        await expect(seccionCorrientes).toContainText('m³/d');

        // Panel Validación: se auto-ejecuta al cargar la pantalla con datos.
        const panel = page.locator('section[aria-labelledby="validacion-titulo"]');
        await expect(panel).toBeVisible();
        await expect(panel.getByText(/BFD válido/)).toBeVisible({ timeout: 30_000 });
        await expect(panel).toContainText('Balance global');
        await expect(panel.getByText('Balance por bloque').first()).toBeVisible();
        await expect(panel.locator('table.tabla-datos tbody tr')).toHaveCount(definicion.bloques);
        // El balance global del ejemplo (entradas = salidas).
        await expect(panel.getByText(definicion.caudalVisible).first()).toBeVisible();
        // Δ global = 0 y ¿cierra? = Sí.
        await expect(panel.getByText('Sí', { exact: true }).first()).toBeVisible();
      } finally {
        await borrarProyecto(request, proyectoId);
      }
    });
  }
});

test.describe('P1 · captura manual por UI', () => {
  test('crear proyecto, agregar bloque y corrientes, y validar el BFD', async ({ page, request }) => {
    let proyectoId: number | null = null;

    try {
      // Paso 1 · Datos generales (formulario de alta).
      await page.goto('/nuevo');
      await page.locator('#empresa').fill('QA E2E UI SnapFlowH2O');
      await page.locator('#anio_base').fill('2026');
      await page.locator('#periodo').fill('300 días');
      await page.locator('#responsable').fill('QA E2E');
      // H-01 P3: sin frontera_sistema el checklist falla el punto 1 y el BFD
      // deja de ser exportable aunque el grafo sea válido; el formulario P1
      // ya captura el campo, así que el flujo completo lo declara.
      await page.locator('#frontera_sistema').fill('De la toma de red municipal a la evaporación');
      await page.getByRole('button', { name: 'Guardar y continuar a bloques' }).click();

      await expect(page).toHaveURL(/\/editar\/\d+\/bloques$/);
      const coincidencia = /\/editar\/(\d+)\/bloques/.exec(page.url());
      expect(coincidencia, 'la URL debe incluir el id del proyecto creado').toBeTruthy();
      proyectoId = Number(coincidencia![1]);

      // Paso 2 · Alta de bloque (código autogenerado CAP-01).
      await expect(page.getByRole('heading', { name: 'Bloques del BFD' })).toBeVisible();
      await page.getByRole('button', { name: '+ Agregar bloque' }).click();
      await page.locator('#nuevo-bloque-categoria').selectOption('1');
      await page.locator('#nuevo-bloque-nombre').fill('Toma de red municipal');
      await page.getByRole('button', { name: 'Guardar bloque' }).click();
      const seccionBloques = page.locator('section[aria-labelledby="bloques-titulo"]');
      await expect(seccionBloques).toContainText('CAP-01');

      // El id real del bloque se consulta a la API para los selects del paso 3.
      const respuestaBloques = await request.get(`/api/proyectos/${proyectoId}/bloques`);
      expect(respuestaBloques.ok()).toBe(true);
      const { bloques } = (await respuestaBloques.json()) as { bloques: Array<{ id: number; codigo: string }> };
      const bloqueCap = bloques.find((bloque) => bloque.codigo === 'CAP-01');
      expect(bloqueCap, 'la API debe devolver el bloque CAP-01').toBeTruthy();

      // Paso 3 · Corrientes: entrada externa de 100 m³/d.
      await page.getByRole('link', { name: /Continuar a corrientes/ }).click();
      await expect(page.getByRole('heading', { name: 'Corrientes del BFD' })).toBeVisible();
      const seccionCorrientes = page.locator('section[aria-labelledby="corrientes-titulo"]');

      await page.getByRole('button', { name: '+ Agregar corriente' }).click();
      await page.locator('#nueva-tipo').selectOption('entrada_externa');
      await page.locator('#nueva-destino-bloque').selectOption(String(bloqueCap!.id));
      await page.locator('#nueva-origen-texto').fill('Red municipal');
      await page.locator('#nueva-caudal').fill('100');
      await page.locator('#nueva-fuente').fill('Medidor de red municipal (E2E)');
      await page.getByRole('button', { name: 'Guardar corriente' }).click();
      await expect(seccionCorrientes.locator('table.tabla-datos tbody tr')).toHaveCount(1);
      await expect(seccionCorrientes.locator('table.tabla-datos')).toContainText('100 m³/d');
      await expect(seccionCorrientes.locator('table.tabla-datos')).toContainText('Medido');

      // Segunda corriente: pérdida por evaporación de 100 m³/d (cierra CAP-01).
      await page.getByRole('button', { name: '+ Agregar corriente' }).click();
      await page.locator('#nueva-tipo').selectOption('perdida_evap');
      await page.locator('#nueva-origen-bloque').selectOption(String(bloqueCap!.id));
      await page.locator('#nueva-destino-texto').fill('Evaporación');
      await page.locator('#nueva-caudal').fill('100');
      await page.locator('#nueva-fuente').fill('Bitácora de operación (E2E)');
      await page.getByRole('button', { name: 'Guardar corriente' }).click();
      await expect(seccionCorrientes.locator('table.tabla-datos tbody tr')).toHaveCount(2);

      // El panel de validación recalcula y el BFD queda válido y exportable.
      const panel = page.locator('section[aria-labelledby="validacion-titulo"]');
      await expect(panel.getByText(/BFD válido/)).toBeVisible({ timeout: 30_000 });
      await expect(panel.getByText(/Exportable en P1/)).toBeVisible();
      await expect(panel.locator('table.tabla-datos tbody tr')).toHaveCount(1);
    } finally {
      await borrarProyecto(request, proyectoId);
    }
  });
});
