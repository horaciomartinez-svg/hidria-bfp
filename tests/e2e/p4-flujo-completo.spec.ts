/**
 * SnapFlowH2O — E2E P4: flujo completo del usuario (cierre v1.0)
 * =============================================================================
 * Captura (fixture del Instructivo cargado por API, ya validada en P1) →
 * personalizar con la paleta institucional → diagrama → verificación completa
 * (checklist §8.1) → declarar los manuales 7 y 9 → exportar PNG/PDF/JSON.
 *
 * El PDF debe incluir DejaVu Sans incrustada (H-08) y el JSON debe ser
 * `snapflowh2o-bfd-json` 1.1 con contadores e histórico; la extracción Unicode
 * fina del PDF (Δ/acentos) se valida con pypdf en la evidencia P4.
 */

import { readFileSync } from 'node:fs';

import { test, expect, type Download } from '@playwright/test';

import { borrarProyecto, cargarFixture, cargarFixtureEnApi } from './support/fixtures';

const NOMBRE_BASE = 'Industria_Quimica_Ejemplo_BFD_2026_v1';

async function bufferDeDescarga(descarga: Download): Promise<Buffer> {
  const ruta = await descarga.path();
  expect(ruta, 'la descarga debe tener ruta temporal').toBeTruthy();
  return readFileSync(ruta!);
}

test.describe('P4 · flujo completo captura → exportación', () => {
  test('personalizar con paleta institucional, verificar, declarar y exportar PNG/PDF/JSON 1.1', async ({
    page,
    request,
  }) => {
    const fixture = cargarFixture('ejemplo1-quimica.json');
    const { proyectoId } = await cargarFixtureEnApi(request, fixture);

    try {
      // --- Personalizar: acento institucional vino y guardado.
      await page.goto(`/personalizar/${proyectoId}`);
      await expect(page.getByRole('heading', { name: 'Parámetros del diseño' })).toBeVisible();
      await page.locator('[data-testid="paleta-Vino institucional"]').click();
      await expect(page.locator('#diseno-color-linea')).toHaveValue('#611232');
      await page.getByRole('button', { name: 'Guardar diseño', exact: true }).click();
      await expect(page.getByText('Guardado', { exact: true }).first()).toBeVisible({ timeout: 20_000 });

      // --- Diagrama: el diseño guardado se aplica y la verificación P3 está lista.
      await page.goto(`/diagrama/${proyectoId}`);
      const svg = page.locator('[data-testid="bfd-svg"]');
      await expect(svg).toBeVisible();
      await expect(page.getByText('BFD válido')).toBeVisible();
      const checklist = page.locator('section[aria-labelledby="checklist-titulo"]');
      await expect(checklist.getByText(/Checklist de verificación/)).toBeVisible();
      await expect(checklist.locator('ol > li')).toHaveCount(10);
      await expect(checklist.getByText('Pasa 8')).toBeVisible();
      await expect(checklist.getByText('Manual 2')).toBeVisible();

      // El color institucional se refleja en las líneas del SVG (diseño guardado).
      const rutas = svg.locator('[data-tipo-corriente] polyline');
      await expect
        .poll(async () => (await rutas.first().getAttribute('stroke'))?.toLowerCase())
        .toBe('#611232');

      // --- Declarar los manuales 7 y 9 habilita exportar sin cambiar su estado.
      const casillas = checklist.locator('input[type="checkbox"]');
      await expect(casillas).toHaveCount(2);
      await casillas.nth(0).check();
      await casillas.nth(1).check();
      const exportacion = page.locator('section[aria-labelledby="exportacion-titulo"]');
      await expect(exportacion.getByText('Listo para exportar')).toBeVisible();
      await expect(checklist.getByText('Manual 2')).toBeVisible();

      // --- PNG 2112×1632.
      const [descargaPng] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="exportar-png"]').click(),
      ]);
      expect(descargaPng.suggestedFilename()).toBe(`${NOMBRE_BASE}.png`);
      const png = await bufferDeDescarga(descargaPng);
      expect(png.readUInt32BE(16)).toBe(2112);
      expect(png.readUInt32BE(20)).toBe(1632);

      // --- PDF con DejaVu Sans incrustada (H-08) y ≥2 páginas.
      const [descargaPdf] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="exportar-pdf"]').click(),
      ]);
      expect(descargaPdf.suggestedFilename()).toBe(`${NOMBRE_BASE}.pdf`);
      const pdf = await bufferDeDescarga(descargaPdf);
      const pdfTexto = pdf.toString('latin1');
      expect(pdfTexto.startsWith('%PDF')).toBe(true);
      expect(pdf.length).toBeGreaterThan(300_000); // fuente incrustada
      expect(pdf.length).toBeLessThan(3 * 1024 * 1024);
      expect(pdfTexto).toMatch(/DejaVuSans/);
      expect(pdfTexto).toMatch(/\/ToUnicode/);
      const paginas = (pdfTexto.match(/\/Type\s*\/Page(?!s)/g) ?? []).length;
      expect(paginas).toBeGreaterThanOrEqual(2);

      // --- JSON editable 1.1 con contadores e histórico (API-P4 §3.1).
      const [descargaJson] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-testid="exportar-json"]').click(),
      ]);
      expect(descargaJson.suggestedFilename()).toBe(`${NOMBRE_BASE}.json`);
      const json = JSON.parse((await bufferDeDescarga(descargaJson)).toString('utf8'));
      expect(json.meta.formato).toBe('snapflowh2o-bfd-json');
      expect(json.meta.version_formato).toBe('1.1');
      expect(json.meta.control_documental).toMatchObject({
        empresa: 'Industria Química Ejemplo',
        anio_base: 2026,
        unidad: 'm³/d',
        version: 1,
        responsable: fixture.proyecto.responsable,
      });
      expect(json.proyecto.id).toBe(proyectoId);
      expect(json.diseno.color_linea).toBe('#611232');
      expect(json.bloques).toHaveLength(10);
      expect(json.corrientes).toHaveLength(19);
      expect(Array.isArray(json.contadores)).toBe(true);
      expect(json.contadores.length).toBeGreaterThan(0);
      const cap = json.contadores.find((contador: any) => contador.prefijo === 'CAP');
      expect(cap?.ultimo_consecutivo).toBe(2);
      expect(Array.isArray(json.codigos_historicos)).toBe(true);
      expect(json.codigos_historicos.map((historico: any) => historico.codigo)).toContain('CAP-01');
      expect(json.verificacion.checklist).toHaveLength(10);
      expect(json.verificacion.resumen_checklist).toEqual({
        pasa: 8,
        falla: 0,
        manual: 2,
        no_aplica: 0,
      });
      expect(json.verificacion.exportable).toBe(true);

      // Tras recargar, el diseño institucional persiste (P2 + P4).
      await page.reload();
      await expect(svg).toBeVisible();
      await expect
        .poll(async () => (await svg.locator('[data-tipo-corriente] polyline').first().getAttribute('stroke'))?.toLowerCase())
        .toBe('#611232');
    } finally {
      await borrarProyecto(request, proyectoId);
    }
  });
});
