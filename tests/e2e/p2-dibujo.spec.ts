/**
 * SnapFlowH2O — E2E P2: captura → personalizar → dibujo (SVG propio)
 * =============================================================================
 * ADR-009 §L5/L6 y API-P2 §3: con el fixture completo de química (800 m³/d,
 * 10 bloques) se navega del paso de corrientes a `/personalizar/:id`, se
 * cambia color de línea, estilo redondeado y fuente Georgia (vista previa en
 * vivo), se guarda y se abre `/diagrama/:id`: 10 bloques `[data-codigo]`,
 * etiquetas de caudal m³/d y externas, EVA al final, y el diseño persistido
 * tras recargar.
 *
 * También se cubre un proyecto sintético con recirculación (los ejemplos del
 * Instructivo no traen) para verificar el trazo discontinuo, y el render de
 * los 3 fixtures con el diseño por defecto.
 */

import { test, expect, type Page } from '@playwright/test';

import {
  FIXTURES,
  borrarProyecto,
  cargarFixture,
  cargarFixtureEnApi,
} from './support/fixtures';

/** Cambia el valor de un input type=color disparando input/change (React). */
async function fijarColor(pagina: Page, selector: string, valor: string): Promise<void> {
  await pagina.locator(selector).evaluate((elemento, nuevoValor) => {
    const input = elemento as HTMLInputElement;
    // React controla el input: se usa el setter nativo para que su value
    // tracker detecte el cambio y dispare onChange.
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, nuevoValor as string);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, valor);
}

const COLOR_LINEA = '#1fa97a';
const COLOR_FUENTE = '#2e3a46';

test.describe('P2 · captura → personalizar → dibujo', () => {
  test('química (800 m³/d, 10 bloques): personalización, guardado y persistencia', async ({
    page,
    request,
  }) => {
    const fixture = cargarFixture('ejemplo1-quimica.json');
    const { proyectoId } = await cargarFixtureEnApi(request, fixture);

    try {
      // Paso 3 · Corrientes → enlace al paso 4.
      await page.goto(`/editar/${proyectoId}/corrientes`);
      await expect(page.getByRole('heading', { name: 'Corrientes del BFD' })).toBeVisible();
      await page.getByRole('link', { name: /Continuar a personalizar/ }).click();
      // La UI enlaza por la ruta anidada (/editar/:id/personalizar); ambas
      // variantes están registradas en el router y renderizan la misma página.
      await expect(page).toHaveURL(/(?:\/editar\/\d+)?\/personalizar(?:\/\d+)?$/);
      await expect(page.getByRole('heading', { name: 'Personalizar el BFD' })).toBeVisible();
      await expect(page.getByText('Defaults / sin guardar')).toBeVisible();

      // Vista previa con el layout del fixture.
      const vistaPrevia = page.locator('section[aria-labelledby="vista-previa-titulo"]');
      const svgPrevio = vistaPrevia.locator('[data-testid="bfd-svg"]');
      await expect(svgPrevio).toBeVisible();
      await expect(vistaPrevia.locator('[data-codigo]')).toHaveCount(10);

      // Cambios de diseño.
      await fijarColor(page, '#diseno-color-linea', COLOR_LINEA);
      await page.locator('#diseno-estilo').selectOption('redondeado');
      await page.locator('#diseno-fuente').selectOption('Georgia');
      await fijarColor(page, '#diseno-color-fuente', COLOR_FUENTE);

      // La vista previa en vivo refleja color, estilo y fuente.
      const polilinea = vistaPrevia.locator('[data-tipo-corriente] polyline').first();
      await expect
        .poll(async () => (await polilinea.getAttribute('stroke'))?.toLowerCase())
        .toBe(COLOR_LINEA);
      const rectBloque = vistaPrevia.locator('[data-codigo] rect').first();
      await expect.poll(async () => Number(await rectBloque.getAttribute('rx'))).toBeGreaterThan(0);
      const textoBloque = vistaPrevia.locator('[data-codigo] text').first();
      await expect
        .poll(async () => await textoBloque.getAttribute('font-family'))
        .toContain('Georgia');

      // Guardar el diseño (PUT /diseno).
      await page.getByRole('button', { name: 'Guardar diseño', exact: true }).click();
      await expect(page.getByText(/Diseño guardado/)).toBeVisible();
      const controles = page.locator('section[aria-labelledby="controles-titulo"]');
      await expect(controles.getByText('Guardado', { exact: true })).toBeVisible();
      const guardadoApi = await request.get(`/api/proyectos/${proyectoId}/diseno`);
      expect(guardadoApi.ok()).toBe(true);
      const disenoGuardado = await guardadoApi.json();
      expect(disenoGuardado.guardado).toBe(true);
      expect(disenoGuardado.diseno.color_linea.toLowerCase()).toBe(COLOR_LINEA);
      expect(disenoGuardado.diseno.estilo_cuadro).toBe('redondeado');
      expect(disenoGuardado.diseno.fuente).toBe('Georgia');

      // Paso 5 · Diagrama.
      await page.getByRole('link', { name: /Ir al diagrama/ }).first().click();
      await expect(page).toHaveURL(new RegExp(`/diagrama/${proyectoId}$`));
      await expect(page.getByRole('heading', { name: 'Diagrama de Bloques de Agua' })).toBeVisible();
      const svg = page.locator('[data-testid="bfd-svg"]');
      await expect(svg).toBeVisible();

      // 10 bloques con data-codigo, EVA en la última columna.
      const bloques = svg.locator('[data-codigo]');
      await expect(bloques).toHaveCount(10);
      const codigos = await bloques.evaluateAll((elementos) =>
        elementos.map((elemento) => elemento.getAttribute('data-codigo')).sort(),
      );
      expect(codigos).toEqual(
        fixture.bloques.map((bloque) => String(bloque.codigo)).sort(),
      );
      const eva = svg.locator('[data-cat="6"]');
      await expect(eva).toHaveCount(2);
      const cajaPro01 = await svg.locator('[data-codigo="PRO-01"]').boundingBox();
      const cajaEva01 = await svg.locator('[data-codigo="EVA-01"]').boundingBox();
      expect(cajaPro01, 'PRO-01 debe existir').toBeTruthy();
      expect(cajaEva01, 'EVA-01 debe existir').toBeTruthy();
      expect(cajaEva01!.x).toBeGreaterThan(cajaPro01!.x);

      // Rótulos: caudales m³/d y textos externos R-7 (las etiquetas largas se
      // parten en líneas/tspans, por eso se comprueban por fragmentos).
      const contenido = (await svg.textContent()) ?? '';
      expect(contenido).toContain('m³/d');
      expect(contenido).toContain('Red municipal');
      expect(contenido).toContain('Producto');
      expect(contenido).toContain('incorporada');
      expect(contenido).toContain('96 m³/d');

      // El diseño guardado se aplica al SVG del documento.
      const rutas = svg.locator('[data-tipo-corriente] polyline');
      await expect.poll(async () => (await rutas.first().getAttribute('stroke'))?.toLowerCase()).toBe(
        COLOR_LINEA,
      );
      const rectDocumento = svg.locator('[data-codigo] rect').first();
      await expect.poll(async () => Number(await rectDocumento.getAttribute('rx'))).toBeGreaterThan(0);
      const textoDocumento = svg.locator('[data-codigo] text').first();
      await expect
        .poll(async () => await textoDocumento.getAttribute('font-family'))
        .toContain('Georgia');

      // Recargar mantiene el diseño (persistencia).
      await page.reload();
      await expect(svg).toBeVisible();
      await expect
        .poll(async () => (await svg.locator('[data-tipo-corriente] polyline').first().getAttribute('stroke'))?.toLowerCase())
        .toBe(COLOR_LINEA);
      const disenoRecargado = await (await request.get(`/api/proyectos/${proyectoId}/diseno`)).json();
      expect(disenoRecargado.guardado).toBe(true);
      expect(disenoRecargado.diseno.fuente).toBe('Georgia');
    } finally {
      await borrarProyecto(request, proyectoId);
    }
  });

  test('la recirculación se dibuja con línea discontinua ([data-tipo-corriente])', async ({
    page,
    request,
  }) => {
    // Proyecto sintético: los fixtures del Instructivo no traen recirculación.
    const proyecto = await request.post('/api/proyectos', {
      data: {
        empresa: 'QA E2E P2 Recirculacion',
        anio_base: 2026,
        periodo: '300 días',
        unidad: 'm3/d',
        responsable: 'QA E2E',
      },
    });
    expect(proyecto.ok()).toBe(true);
    const { proyecto: creado } = (await proyecto.json()) as { proyecto: { id: number } };
    const proyectoId = creado.id;

    try {
      const bloques = [
        { codigo: 'CAP-01', cat_bloque: 1, nombre_bloque: 'Toma de red municipal' },
        { codigo: 'PRO-01', cat_bloque: 4, nombre_bloque: 'Reactores de síntesis' },
        { codigo: 'TRA-01', cat_bloque: 5, nombre_bloque: 'PTAR de proceso' },
      ];
      const ids = new Map<string, number>();
      for (const bloque of bloques) {
        const respuesta = await request.post(`/api/proyectos/${proyectoId}/bloques`, { data: bloque });
        expect(respuesta.ok(), `POST bloque ${bloque.codigo}`).toBe(true);
        const cuerpo = await respuesta.json();
        ids.set(bloque.codigo, cuerpo.bloque.id);
      }
      const corrientes = [
        {
          tipo: 'entrada_externa',
          origen_bloque_id: null,
          destino_bloque_id: ids.get('CAP-01'),
          origen_texto: 'Red municipal',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor E2E',
        },
        {
          tipo: 'salida_bloque',
          origen_bloque_id: ids.get('CAP-01'),
          destino_bloque_id: ids.get('PRO-01'),
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor E2E',
        },
        {
          tipo: 'salida_bloque',
          origen_bloque_id: ids.get('PRO-01'),
          destino_bloque_id: ids.get('TRA-01'),
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor E2E',
        },
        {
          tipo: 'recirculacion',
          origen_bloque_id: ids.get('TRA-01'),
          destino_bloque_id: ids.get('PRO-01'),
          caudal: 20,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Medidor E2E',
        },
        {
          tipo: 'perdida_evap',
          origen_bloque_id: ids.get('PRO-01'),
          destino_bloque_id: null,
          destino_texto: 'Evaporación',
          caudal: 100,
          unidad: 'm3/d',
          es_estimado: false,
          fuente_dato: 'Bitácora E2E',
        },
      ];
      for (const corriente of corrientes) {
        const respuesta = await request.post(`/api/proyectos/${proyectoId}/corrientes`, {
          data: corriente,
        });
        expect(respuesta.ok(), `POST corriente ${corriente.tipo}`).toBe(true);
      }

      await page.goto(`/diagrama/${proyectoId}`);
      const svg = page.locator('[data-testid="bfd-svg"]');
      await expect(svg).toBeVisible();

      const recirculacion = svg.locator('[data-tipo-corriente="recirculacion"]');
      await expect(recirculacion).toHaveCount(1);
      await expect(recirculacion).toHaveAttribute('data-dashed', 'true');
      const dasharray = await recirculacion
        .locator('polyline')
        .first()
        .getAttribute('stroke-dasharray');
      expect(dasharray, 'la recirculación debe tener stroke-dasharray').toBeTruthy();
      expect(dasharray).not.toBe('none');
      // El resto de corrientes no es discontinuo.
      const otras = svg.locator('[data-tipo-corriente]:not([data-tipo-corriente="recirculacion"])');
      expect(await otras.count()).toBeGreaterThan(0);
      for (let indice = 0; indice < (await otras.count()); indice += 1) {
        await expect(otras.nth(indice)).toHaveAttribute('data-dashed', 'false');
      }
    } finally {
      await borrarProyecto(request, proyectoId);
    }
  });

  test('los 3 fixtures renderizan en /diagrama con el diseño por defecto', async ({ page, request }) => {
    for (const definicion of FIXTURES) {
      const fixture = cargarFixture(definicion.archivo);
      const { proyectoId } = await cargarFixtureEnApi(request, fixture);
      try {
        await page.goto(`/diagrama/${proyectoId}`);
        const svg = page.locator('[data-testid="bfd-svg"]');
        await expect(svg).toBeVisible();
        await expect(svg.locator('[data-codigo]')).toHaveCount(definicion.bloques);
        const contenido = (await svg.textContent()) ?? '';
        expect(contenido).toContain(definicion.caudalVisible);
        expect(contenido).toContain('Caudales en m³/d');
        // Diseño por defecto: líneas negras.
        const primeraRuta = svg.locator('[data-tipo-corriente] polyline').first();
        await expect
          .poll(async () => (await primeraRuta.getAttribute('stroke'))?.toLowerCase())
          .toBe('#000000');
      } finally {
        await borrarProyecto(request, proyectoId);
      }
    }
  });
});
