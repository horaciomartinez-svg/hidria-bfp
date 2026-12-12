/**
 * Pruebas unitarias — PWA final P4 (manifiesto, service worker y assets)
 * =============================================================================
 * ADR-011 D1 / API-P4 §4. La app debe ser instalable (manifiesto con
 * name/short_name, display standalone, iconos 192/512 any+maskable, scope/id/
 * start_url) y funcionar offline tras la primera carga (SW propio v3 con
 * precache del shell, assets hasheados y fuentes; navegación con fallback a `/`;
 * `/api/*` nunca cacheado).
 *
 * Comprobaciones estáticas sobre `public/` y, si existe el build, sobre
 * `dist/sw-assets.json`. El comportamiento real (registro, control y offline)
 * se prueba en `tests/e2e/p4-pwa.spec.ts` y la evidencia P4.
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const RAIZ = process.cwd();
const PUBLIC = path.join(RAIZ, 'public');
const DIST = path.join(RAIZ, 'dist');

const HEX = /^#[0-9A-Fa-f]{6}$/;

function leer(relativa: string): string {
  return readFileSync(path.join(PUBLIC, relativa), 'utf8');
}

function json(relativa: string): any {
  return JSON.parse(leer(relativa));
}

function dimensionesPng(ruta: string): { ancho: number; alto: number } {
  const buffer = readFileSync(ruta);
  expect(buffer.toString('ascii', 1, 4)).toBe('PNG');
  return { ancho: buffer.readUInt32BE(16), alto: buffer.readUInt32BE(20) };
}

describe('PWA P4 · manifiesto instalable', () => {
  const manifiesto = json('manifest.webmanifest');

  it('declara identidad SnapFlowH2O, idioma, standalone y ámbito raíz', () => {
    expect(manifiesto.name).toContain('SnapFlowH2O');
    expect(manifiesto.short_name).toBe('SnapFlowH2O');
    expect(manifiesto.lang).toBe('es');
    expect(manifiesto.display).toBe('standalone');
    expect(manifiesto.id).toBe('/');
    expect(manifiesto.scope).toBe('/');
    expect(manifiesto.start_url).toBe('/');
    expect(manifiesto.orientation).toBe('landscape-primary');
    expect(Array.isArray(manifiesto.categories)).toBe(true);
    expect(manifiesto.categories.length).toBeGreaterThan(0);
  });

  it('usa la paleta institucional P4 en tema y fondo', () => {
    expect(manifiesto.theme_color).toBe('#611232');
    expect(manifiesto.background_color).toBe('#F7F4F5');
    expect(manifiesto.theme_color).toMatch(HEX);
    expect(manifiesto.background_color).toMatch(HEX);
  });

  it('incluye iconos 192/512 any y maskable con archivos reales del tamaño declarado', () => {
    const iconos: Array<{ src: string; sizes: string; type: string; purpose: string }> =
      manifiesto.icons ?? [];
    for (const tamano of ['192x192', '512x512']) {
      for (const proposito of ['any', 'maskable']) {
        const icono = iconos.find(
          (candidato) => candidato.sizes === tamano && candidato.purpose === proposito,
        );
        expect(icono, `falta icono ${tamano} ${proposito}`).toBeTruthy();
        expect(icono!.type).toBe('image/png');
        expect(icono!.src.startsWith('/icons/')).toBe(true);
        const ruta = path.join(PUBLIC, icono!.src.replace(/^\//, ''));
        expect(existsSync(ruta), `no existe ${icono!.src}`).toBe(true);
        const lado = Number(tamano.split('x')[0]);
        expect(dimensionesPng(ruta)).toEqual({ ancho: lado, alto: lado });
      }
    }
  });

  it('index.html enlaza el manifiesto y mantiene la meta de tema/marca', () => {
    const html = readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
    expect(html).toMatch(/<link[^>]+rel="manifest"[^>]+href="\/manifest\.webmanifest"/i);
    expect(html).toMatch(/<meta[^>]+name="theme-color"[^>]+content="#611232"/i);
    expect(html).toMatch(/apple-touch-icon/i);
    expect(html).toMatch(/SnapFlowH2O/);
  });
});

describe('PWA P4 · service worker v3 (precache, navegación y API sin caché)', () => {
  const sw = leer('sw.js');

  it('usa una versión de caché explícita v3', () => {
    expect(sw).toMatch(/CACHE_NAME\s*=\s*['"]snapflowh2o-v3['"]/);
  });

  it('precachea el shell, sw-assets.json y las fuentes DejaVu', () => {
    expect(sw).toContain("'/sw-assets.json'");
    expect(sw).toMatch(/sw-assets/);
    expect(sw).toMatch(/\/fonts\/DejaVuSans(-Bold)?\.ttf/);
    expect(sw).toMatch(/\/manifest\.webmanifest/);
    expect(sw).toMatch(/skipWaiting/);
    expect(sw).toMatch(/clients\.claim/);
  });

  it('la navegación usa red primero con fallback a / y /api/* queda fuera de caché', () => {
    expect(sw).toMatch(/ENTRADA_APP\s*=\s*['"]\/['"]/);
    expect(sw).toMatch(/mode\s*===\s*['"]navigate['"]/);
    expect(sw).toMatch(/fetch\(request\)/);
    expect(sw).toMatch(/caches\.match\(ENTRADA_APP\)/);
    expect(sw).toMatch(/url\.pathname\.startsWith\(['"]\/api\/['"]\)/);
  });

  it('las fuentes DejaVu están en public/fonts con su licencia', () => {
    for (const archivo of ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf', 'LICENSE_DEJAVU.txt']) {
      expect(existsSync(path.join(PUBLIC, 'fonts', archivo)), `falta public/fonts/${archivo}`).toBe(
        true,
      );
    }
    const ttf = readFileSync(path.join(PUBLIC, 'fonts', 'DejaVuSans.ttf'));
    expect(ttf.length).toBeGreaterThan(100_000);
  });
});

describe('PWA P4 · sw-assets.json generado por el build', () => {
  const ruta = path.join(DIST, 'sw-assets.json');
  const existe = existsSync(ruta);

  it.skipIf(!existe)('lista los assets hasheados del bundle (index-*.js/css)', () => {
    const contenido = JSON.parse(readFileSync(ruta, 'utf8'));
    const assets: string[] = Array.isArray(contenido)
      ? contenido
      : (contenido.assets ?? contenido.assets_hasheados ?? []);
    expect(Array.isArray(assets)).toBe(true);
    expect(assets.length).toBeGreaterThan(0);
    const planos = assets.map((asset) => String(asset));
    expect(planos.some((asset) => /\/assets\/index-[\w-]+\.js$/.test(asset))).toBe(true);
    expect(planos.some((asset) => /\/assets\/index-[\w-]+\.css$/.test(asset))).toBe(true);
  });

  it('el código fuente de Vite genera sw-assets.json (garantía sin build)', () => {
    const vite = readFileSync(path.join(RAIZ, 'vite.config.ts'), 'utf8');
    expect(vite).toMatch(/sw-assets\.json/);
  });
});
