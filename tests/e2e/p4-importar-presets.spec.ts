/**
 * SnapFlowH2O — E2E P4: importación del JSON editable (formato 1.1)
 * =============================================================================
 * ADR-011 D4 / API-P4 §3.2. La UI de la lista de proyectos ofrece «Importar
 * JSON»: se sube un JSON 1.1 exportado por la app y debe crear un proyecto
 * nuevo (nunca sobrescribir), navegar a su diagrama y mostrar los datos.
 * Un archivo inválido debe mostrar un aviso claro sin crear proyecto.
 *
 * Los presets de empresa se cubren en este mismo spec en cuanto la UI de alta
 * expone el selector de «Diseño inicial» (dev-frontend lo está cerrando).
 */

import { test, expect } from '@playwright/test';

import { borrarProyecto, cargarFixture, cargarFixtureEnApi } from './support/fixtures';

test.describe('P4 · importar JSON editable', () => {
  test('sube un JSON 1.1 exportado, crea un proyecto nuevo y abre su diagrama', async ({
    page,
    request,
  }) => {
    const fixture = cargarFixture('ejemplo1-quimica.json');
    const origen = await cargarFixtureEnApi(request, fixture);
    let importadoId: number | null = null;

    try {
      const exportado = await request.get(`/api/proyectos/${origen.proyectoId}/exportar`);
      expect(exportado.ok()).toBe(true);
      const documento = await exportado.json();
      expect(documento.meta.version_formato).toBe('1.1');

      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Proyectos BFD', exact: true })).toBeVisible();
      await page
        .locator('[data-testid="importar-json-input"]')
        .setInputFiles({
          name: 'bfd-quimica.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(documento), 'utf8'),
        });

      await expect(page).toHaveURL(/\/diagrama\/\d+$/, { timeout: 30_000 });
      const coincidencia = /\/diagrama\/(\d+)$/.exec(page.url());
      expect(coincidencia, 'la URL debe incluir el id importado').toBeTruthy();
      importadoId = Number(coincidencia![1]);
      expect(importadoId).not.toBe(origen.proyectoId);

      await expect(page.getByText('BFD válido')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText('10 bloques · 19 corrientes')).toBeVisible();
      await expect(page.locator('[data-testid="bfd-svg"]')).toBeVisible();

      // El proyecto importado conserva el dominio y es re-exportable en 1.1.
      const reexportado = await request.get(`/api/proyectos/${importadoId}/exportar`);
      expect(reexportado.ok()).toBe(true);
      const nuevo = await reexportado.json();
      expect(nuevo.proyecto.empresa).toBe(documento.proyecto.empresa);
      expect(nuevo.proyecto.version).toBe(documento.proyecto.version);
      expect(nuevo.bloques).toHaveLength(documento.bloques.length);
      expect(nuevo.corrientes).toHaveLength(documento.corrientes.length);
      expect(nuevo.verificacion.checklist).toHaveLength(10);
    } finally {
      if (importadoId !== null) await borrarProyecto(request, importadoId);
      await borrarProyecto(request, origen.proyectoId);
    }
  });

  test('un archivo que no es un BFD SnapFlowH2O muestra error y no crea proyecto', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Proyectos BFD', exact: true })).toBeVisible();
    await page.locator('[data-testid="importar-json-input"]').setInputFiles({
      name: 'no-es-bfd.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ hola: 'mundo' }), 'utf8'),
    });
    const aviso = page.locator('[data-testid="importar-json-aviso"]');
    await expect(aviso).toBeVisible({ timeout: 15_000 });
    await expect(aviso).toContainText(/No se pudo importar|formato|BFD/i);
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('P4 · presets de empresa (diseño inicial)', () => {
  test('crear en Personalizar, aplicar a un proyecto nuevo como default, persistir y eliminar', async ({
    page,
    request,
  }) => {
    const fixture = cargarFixture('ejemplo1-quimica.json');
    const base = await cargarFixtureEnApi(request, fixture);
    const NOMBRE_PRESET = 'QA P4 preset institucional';
    let nuevoId: number | null = null;
    let presetId: number | null = null;

    try {
      // 1) Crear el preset desde Personalizar con el acento institucional vino.
      await page.goto(`/personalizar/${base.proyectoId}`);
      const panel = page.locator('[data-testid="presets-empresa"]');
      await expect(panel).toBeVisible({ timeout: 20_000 });
      await page.locator('[data-testid="paleta-Vino institucional"]').click();
      await expect(page.locator('#diseno-color-linea')).toHaveValue('#611232');
      await page.locator('[data-testid="preset-nombre"]').fill(NOMBRE_PRESET);
      await page.locator('[data-testid="guardar-preset"]').click();
      await expect(page.locator('[data-testid="preset-mensaje"]')).toContainText(NOMBRE_PRESET, {
        timeout: 20_000,
      });

      const listado = await request.get('/api/disenos');
      expect(listado.ok()).toBe(true);
      const preset = (await listado.json()).disenos.find(
        (candidato: { nombre: string }) => candidato.nombre === NOMBRE_PRESET,
      );
      expect(preset, 'el preset creado debe existir en GET /api/disenos').toBeTruthy();
      presetId = preset.id;
      expect(preset.parametros.color_linea).toBe('#611232');
      await expect(page.locator(`[data-testid="aplicar-preset-${presetId}"]`)).toBeVisible();

      // 2) Aplicar el preset al proyecto actual y guardarlo (UI + API).
      await page.locator(`[data-testid="aplicar-preset-${presetId}"]`).click();
      await expect(page.locator('[data-testid="preset-mensaje"]')).toContainText(
        /aplicado a la vista previa/i,
      );
      await page.getByRole('button', { name: 'Guardar diseño', exact: true }).click();
      await expect(page.getByText('Guardado', { exact: true }).first()).toBeVisible({ timeout: 20_000 });
      const disenoBase = await request.get(`/api/proyectos/${base.proyectoId}/diseno`);
      expect(disenoBase.ok()).toBe(true);
      expect((await disenoBase.json()).diseno.color_linea).toBe('#611232');

      // 3) Proyecto nuevo con el preset como «Diseño inicial».
      await page.goto('/nuevo');
      await page.locator('#empresa').fill('QA E2E P4 Presets');
      await page.locator('#anio_base').fill('2026');
      await page.locator('#periodo').fill('300 días');
      await page.locator('#responsable').fill('QA E2E P4');
      await page.locator('#frontera_sistema').fill('De la toma a la descarga');
      await page.locator('[data-testid="preset-inicial"]').selectOption(String(presetId));
      await page.getByRole('button', { name: 'Guardar y continuar a bloques' }).click();
      await expect(page).toHaveURL(/\/editar\/\d+\/bloques$/);
      const coincidencia = /\/editar\/(\d+)\/bloques/.exec(page.url());
      expect(coincidencia).toBeTruthy();
      nuevoId = Number(coincidencia![1]);

      const disenoNuevo = await request.get(`/api/proyectos/${nuevoId}/diseno`);
      expect(disenoNuevo.ok()).toBe(true);
      const guardado = await disenoNuevo.json();
      expect(guardado.guardado, 'el preset debe persistirse como diseño inicial').toBe(true);
      expect(guardado.diseno.color_linea).toBe('#611232');
      expect(guardado.diseno.fuente).toBe(preset.parametros.fuente);

      // 4) Eliminar el preset desde Personalizar y comprobar que desaparece.
      await page.goto(`/personalizar/${base.proyectoId}`);
      await page.locator(`[data-testid="eliminar-preset-${presetId}"]`).click();
      await expect(page.locator('[data-testid="preset-mensaje"]')).toContainText(/eliminado/i, {
        timeout: 20_000,
      });
      const restantes = await (await request.get('/api/disenos')).json();
      expect(restantes.disenos.some((candidato: { id: number }) => candidato.id === presetId)).toBe(false);
      presetId = null;
    } finally {
      if (presetId !== null) await request.delete(`/api/disenos/${presetId}`);
      if (nuevoId !== null) await borrarProyecto(request, nuevoId);
      await borrarProyecto(request, base.proyectoId);
    }
  });
});
