/**
 * SnapFlowH2O — E2E P3: verificación completa, candado y exportación
 * =============================================================================
 * Contrato: docs/00/API-P3.md §1–§3 y ADR-010 §C1–C4.
 * Con el fixture de química (800 m³/d, 10 bloques):
 *   - BalancePanel y ChecklistPanel (10 puntos, 2 manuales, 8 pasa),
 *   - declaraciones manuales 7 y 9 (su estado sigue siendo «Manual», R-6),
 *   - descargas PNG 2112×1632, PDF (%PDF, ≥2 páginas, tabla R-3) y JSON
 *     editable (meta/control_documental/proyecto/bloques/corrientes/checklist),
 *   - candado: sin responsable, balance roto y manuales sin declarar.
 *
 * Requiere `dist/` construido (CI hace build antes) y D1 local migrada, que
 * levanta `playwright.config.ts` vía `scripts/serve-local.mjs`.
 */

import { readFileSync } from 'node:fs';

import { test, expect, type APIRequestContext, type Download, type Page } from '@playwright/test';

import { borrarProyecto, cargarFixture, cargarFixtureEnApi } from './support/fixtures';

const ANCHO_PNG = 2112;
const ALTO_PNG = 1632;
const NOMBRE_BASE = 'Industria_Quimica_Ejemplo_BFD_2026_v1';

/** Lee el buffer descargado por Playwright (`download.path()` es async). */
async function bufferDeDescarga(descarga: Download): Promise<Buffer> {
  const ruta = await descarga.path();
  expect(ruta, 'la descarga debe tener una ruta temporal').toBeTruthy();
  return readFileSync(ruta!);
}

function dimensionesPng(buffer: Buffer): { ancho: number; alto: number } {
  expect(buffer.length, 'PNG vacío').toBeGreaterThan(24);
  expect(buffer.toString('ascii', 1, 4)).toBe('PNG');
  return { ancho: buffer.readUInt32BE(16), alto: buffer.readUInt32BE(20) };
}

/** Sección del panel de exportación. */
function seccionExportacion(pagina: Page) {
  return pagina.locator('section[aria-labelledby="exportacion-titulo"]');
}

function seccionChecklist(pagina: Page) {
  return pagina.locator('section[aria-labelledby="checklist-titulo"]');
}

function seccionBalance(pagina: Page) {
  return pagina.locator('section[aria-labelledby="balance-titulo"]');
}

/** Crea un proyecto sencillo por API con su BFD (para los casos de candado). */
async function crearProyectoConBfd(
  request: APIRequestContext,
  opciones: {
    empresa: string;
    responsable?: string | null;
    frontera?: string | null;
    caudalPerdida?: number;
  },
): Promise<number> {
  const {
    empresa,
    responsable = 'QA E2E P3',
    frontera = 'De la toma de red a la descarga',
    caudalPerdida = 100,
  } = opciones;

  const proyectoResp = await request.post('/api/proyectos', {
    data: {
      empresa,
      anio_base: 2026,
      periodo: '300 días de operación/año',
      unidad: 'm3/d',
      responsable,
      frontera_sistema: frontera,
    },
  });
  expect(proyectoResp.ok()).toBe(true);
  const { proyecto } = (await proyectoResp.json()) as { proyecto: { id: number } };

  const capResp = await request.post(`/api/proyectos/${proyecto.id}/bloques`, {
    data: { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red municipal' },
  });
  expect(capResp.ok()).toBe(true);
  const { bloque: cap } = (await capResp.json()) as { bloque: { id: number } };

  const proResp = await request.post(`/api/proyectos/${proyecto.id}/bloques`, {
    data: { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' },
  });
  expect(proResp.ok()).toBe(true);
  const { bloque: pro } = (await proResp.json()) as { bloque: { id: number } };

  const corrientes = [
    {
      tipo: 'entrada_externa',
      origen_bloque_id: null,
      origen_texto: 'Red municipal',
      destino_bloque_id: cap.id,
      caudal: 100,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor de red municipal (E2E)',
    },
    {
      tipo: 'salida_bloque',
      origen_bloque_id: cap.id,
      destino_bloque_id: pro.id,
      caudal: 100,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Medidor interno (E2E)',
    },
    {
      tipo: 'perdida_evap',
      origen_bloque_id: pro.id,
      destino_bloque_id: null,
      destino_texto: 'Evaporación',
      caudal: caudalPerdida,
      unidad: 'm3/d',
      es_estimado: false,
      fuente_dato: 'Bitácora (E2E)',
    },
  ];
  for (const corriente of corrientes) {
    const respuesta = await request.post(`/api/proyectos/${proyecto.id}/corrientes`, {
      data: corriente,
    });
    expect(respuesta.ok(), `POST ${corriente.tipo}`).toBe(true);
  }
  return proyecto.id;
}

test.describe('P3 · verificación, candado y exportación', () => {
  test('química: paneles, declaraciones manuales y descargas PNG/PDF/JSON', async ({
    page,
    request,
  }) => {
    const fixture = cargarFixture('ejemplo1-quimica.json');
    const { proyectoId } = await cargarFixtureEnApi(request, fixture);

    try {
      await page.goto(`/diagrama/${proyectoId}`);
      await expect(page.getByRole('heading', { name: 'Diagrama de Bloques de Agua' })).toBeVisible();

      // BalancePanel: global cerrado y una fila por bloque.
      const balance = seccionBalance(page);
      await expect(balance).toBeVisible();
      await expect(balance.getByText('Balance hídrico por bloque')).toBeVisible();
      await expect(balance.getByText('Balance global cerrado')).toBeVisible();
      await expect(balance.locator('table tbody tr')).toHaveCount(10);

      // ChecklistPanel: 10 puntos, resumen 8 pasa / 2 manual / 0 falla.
      const checklist = seccionChecklist(page);
      await expect(checklist).toBeVisible();
      await expect(checklist.getByText(/Checklist de verificación/)).toBeVisible();
      await expect(checklist.locator('ol > li')).toHaveCount(10);
      await expect(checklist.getByText('Pasa 8')).toBeVisible();
      await expect(checklist.getByText('Manual 2')).toBeVisible();
      await expect(checklist.getByText('Falla 0')).toBeVisible();
      await expect(checklist.getByText('No aplica 0')).toBeVisible();

      // Candado antes de declarar los manuales.
      const exportacion = seccionExportacion(page);
      await expect(exportacion.getByText('Faltan requisitos')).toBeVisible();
      await expect(exportacion.locator('[data-testid="candado-exportacion"]')).toBeVisible();
      await expect(exportacion.locator('[data-testid="candado-exportacion"]')).toContainText(
        /Declara los puntos manuales 7 y 9/,
      );
      for (const formato of ['png', 'pdf', 'json']) {
        await expect(page.locator(`[data-testid="exportar-${formato}"]`)).toBeDisabled();
      }

      // Declarar los dos puntos manuales habilita la exportación, pero su
      // estado sigue siendo «Manual» (R-6).
      const casillas = checklist.locator('input[type="checkbox"]');
      await expect(casillas).toHaveCount(2);
      await casillas.nth(0).check();
      await casillas.nth(1).check();
      await expect(exportacion.getByText('Listo para exportar')).toBeVisible();
      // El badge de estado global está fuera de la sección de exportación.
      await expect(page.getByText('Exportación habilitada')).toBeVisible();
      for (const formato of ['png', 'pdf', 'json']) {
        await expect(page.locator(`[data-testid="exportar-${formato}"]`)).toBeEnabled();
      }
      await expect(checklist.getByText('Manual 2')).toBeVisible();
      const itemManual7 = checklist.locator('ol > li').nth(6);
      await expect(itemManual7).toContainText('Manual');

      // --- PNG 2112×1632 con nombre contractual.
      const [descargaPng] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="exportar-png"]').click(),
      ]);
      expect(descargaPng.suggestedFilename()).toBe(`${NOMBRE_BASE}.png`);
      const png = await bufferDeDescarga(descargaPng);
      expect(dimensionesPng(png)).toEqual({ ancho: ANCHO_PNG, alto: ALTO_PNG });

      // --- PDF: cabecera, ≥2 páginas y tabla R-3/control documental.
      const [descargaPdf] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="exportar-pdf"]').click(),
      ]);
      expect(descargaPdf.suggestedFilename()).toBe(`${NOMBRE_BASE}.pdf`);
      const pdf = await bufferDeDescarga(descargaPdf);
      expect(pdf.length).toBeGreaterThan(10_000);
      const pdfTexto = pdf.toString('latin1');
      expect(pdfTexto.startsWith('%PDF')).toBe(true);
      const paginas = (pdfTexto.match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
      expect(paginas, 'el PDF debe tener página 1 (BFD) + tabla(s) por bloque').toBeGreaterThanOrEqual(2);
      if (pdfTexto.includes('DejaVuSans')) {
        // P4/H-08: fuente Unicode incrustada; el texto va codificado y la
        // validación fina (Δ/acentos/control) la hace pypdf en la evidencia.
        expect(pdfTexto).toMatch(/\/ToUnicode/);
      } else {
        // P3/H-02: texto Latin-1 saneado legible en el buffer.
        expect(pdfTexto).toContain('Control documental');
        expect(pdfTexto).toContain('Tabla de entradas y salidas por bloque');
      }

      // --- JSON editable con control documental y checklist.
      const [descargaJson] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="exportar-json"]').click(),
      ]);
      expect(descargaJson.suggestedFilename()).toBe(`${NOMBRE_BASE}.json`);
      const json = JSON.parse((await bufferDeDescarga(descargaJson)).toString('utf8'));
      expect(json.meta.formato).toBe('snapflowh2o-bfd-json');
      // P4 (API-P4 §3.1): con `GET /exportar` disponible el JSON es 1.1. El
      // fallback honesto 1.0 solo aplica si el endpoint fallara (no en este flujo).
      expect(json.meta.version_formato).toBe('1.1');
      expect(typeof json.meta.generado_en).toBe('string');
      expect(json.meta.control_documental).toMatchObject({
        empresa: 'Industria Química Ejemplo',
        anio_base: 2026,
        unidad: 'm³/d',
        version: 1,
        responsable: fixture.proyecto.responsable,
      });
      expect(json.meta.control_documental.titulo.length).toBeGreaterThan(0);
      expect(json.meta.control_documental.periodo.length).toBeGreaterThan(0);
      expect(json.meta.control_documental.fecha.length).toBeGreaterThan(0);
      expect(json.proyecto.id).toBe(proyectoId);
      expect(json.diseno).toEqual({
        color_linea: '#000000',
        estilo_cuadro: 'recto',
        fuente: 'Arial',
        color_fuente: '#000000',
        tamano_texto: 'auto',
      });
      expect(json.bloques).toHaveLength(10);
      expect(json.corrientes).toHaveLength(19);
      expect(json.verificacion.checklist).toHaveLength(10);
      expect(json.verificacion.resumen_checklist).toEqual({
        pasa: 8,
        falla: 0,
        manual: 2,
        no_aplica: 0,
      });
      expect(json.verificacion.exportable).toBe(true);
    } finally {
      await borrarProyecto(request, proyectoId);
    }
  });

  test('candado: sin responsable los botones están deshabilitados con motivo', async ({
    page,
    request,
  }) => {
    const proyectoId = await crearProyectoConBfd(request, {
      empresa: 'QA E3 Candado Responsable',
      responsable: null,
    });
    try {
      await page.goto(`/diagrama/${proyectoId}`);
      const exportacion = seccionExportacion(page);
      await expect(exportacion.getByText('Faltan requisitos')).toBeVisible();
      await expect(page.locator('[data-testid="candado-exportacion"]')).toContainText(
        /responsable/i,
      );
      for (const formato of ['png', 'pdf', 'json']) {
        await expect(page.locator(`[data-testid="exportar-${formato}"]`)).toBeDisabled();
      }
    } finally {
      await borrarProyecto(request, proyectoId);
    }
  });

  test('candado: balance roto invalida el BFD y bloquea la exportación', async ({
    page,
    request,
  }) => {
    const proyectoId = await crearProyectoConBfd(request, {
      empresa: 'QA E3 Candado Balance',
      caudalPerdida: 50, // Δ = 50% en PRO-01 (≥ 5%) y global no cierra
    });
    try {
      await page.goto(`/diagrama/${proyectoId}`);
      await expect(page.getByText('BFD no válido')).toBeVisible();
      const exportacion = seccionExportacion(page);
      await expect(exportacion.getByText('Faltan requisitos')).toBeVisible();
      for (const formato of ['png', 'pdf', 'json']) {
        await expect(page.locator(`[data-testid="exportar-${formato}"]`)).toBeDisabled();
      }
      const candado = page.locator('[data-testid="candado-exportacion"]');
      await expect(candado).toContainText(/válido|balance|incumplido/i);
      // Checklist: el punto 6 (cierre por bloque) falla.
      const checklist = seccionChecklist(page);
      await expect(checklist.getByText('Falla 1')).toBeVisible();
    } finally {
      await borrarProyecto(request, proyectoId);
    }
  });

  test('H-01 candado: checklist-only falla bloquea exportar aunque el grafo sea válido y se declaren los manuales', async ({
    page,
    request,
  }) => {
    // Grafo válido y balance cerrado, con responsable, pero sin frontera_sistema:
    // el checklist P3 falla el punto 1 y `exportable` debe ser false (H-01).
    const proyectoId = await crearProyectoConBfd(request, {
      empresa: 'QA E3 Candado Checklist',
      responsable: 'QA E3 Checklist',
      frontera: null,
    });
    try {
      await page.goto(`/diagrama/${proyectoId}`);
      // El grafo sigue siendo válido…
      await expect(page.getByText('BFD válido')).toBeVisible();
      const checklist = seccionChecklist(page);
      await expect(checklist.getByText('Falla 1')).toBeVisible();
      // …pero el candado está cerrado antes y después de declarar los manuales.
      const exportacion = seccionExportacion(page);
      await expect(exportacion.getByText('Faltan requisitos')).toBeVisible();
      for (const formato of ['png', 'pdf', 'json']) {
        await expect(page.locator(`[data-testid="exportar-${formato}"]`)).toBeDisabled();
      }
      await expect(page.locator('[data-testid="candado-exportacion"]')).toContainText(
        /checklist|frontera/i,
      );

      const casillas = checklist.locator('input[type="checkbox"]');
      await expect(casillas).toHaveCount(2);
      await casillas.nth(0).check();
      await casillas.nth(1).check();
      await expect(exportacion.getByText('Faltan requisitos')).toBeVisible();
      for (const formato of ['png', 'pdf', 'json']) {
        await expect(page.locator(`[data-testid="exportar-${formato}"]`)).toBeDisabled();
      }
      // No se debe iniciar ninguna descarga (el botón deshabilitado no dispara).
      await page
        .locator('[data-testid="exportar-png"]')
        .evaluate((boton) => (boton as HTMLButtonElement).click());
      const descarga = page.waitForEvent('download', { timeout: 1500 }).catch(() => null);
      expect(await descarga).toBeNull();
      await expect(page.locator('[data-testid="candado-exportacion"]')).toBeVisible();
    } finally {
      await borrarProyecto(request, proyectoId);
    }
  });
});
