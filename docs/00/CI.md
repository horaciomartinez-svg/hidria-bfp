# CI — GitHub Actions (SnapFlowH2O / BFD MD-OHI)

**Ámbito:** fases P0–P4 (final) · **Workflow:** `.github/workflows/ci.yml`
**Requisito vinculante:** el ruleset `proteccion-main` exige **exactamente** los check
contexts `build`, `lint`, `d1-tests` y `e2e`. Los `jobs` del workflow se llaman
literalmente así (id y `name`); renombrarlos bloquea la fusión a `main`.

## 1. Disparadores y controles

| Elemento | Valor |
|---|---|
| Triggers | `push` en **todas** las ramas (`branches: ["**"]`) y `pull_request`; además `workflow_dispatch` para relanzar a mano |
| Permisos | `contents: read` (sin escritura; el CI no commitea ni publica nada) |
| Concurrencia | `ci-${{ github.workflow }}-${{ github.ref }}`, cancela ejecuciones previas del mismo ref |
| Runner | `ubuntu-latest` (4 jobs) |
| Node | 22 (`actions/setup-node@v4`, `cache: npm`) |

No intervienen secretos: ni `GITHUB_TOKEN` con permisos de escritura, ni
`CLOUDFLARE_*`, ni Supabase/HIDRIA. D1 se usa **emulado en local** (ver §4).

## 2. Jobs

| Job (contexto requerido) | Pasos | Timeout |
|---|---|---|
| `build` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` (tsc app + tsc node + **`tsc -p tsconfig.functions.json`** + vite, que además emite `dist/sw-assets.json`) | 10 min |
| `lint` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run lint` | 10 min |
| `d1-tests` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → diagnóstico → `npm run test:d1` (node:test, P0–P4) → `npm run test:unit` (Vitest) | 25 min |
| `e2e` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e` → subir `playwright-report/` y `test-results/` como artefacto si falla | **30 min** (P2; P3/P4 no lo requieren) |

Los cuatro jobs son independientes (sin `needs`): cada contexto requerido se publica
en paralelo sobre el mismo commit. `d1-tests` y `e2e` repiten `npm ci` y
`npm run build` a propósito, para que cada check sea autocontenido y reproducible.

El job `d1-tests` agrupa la suite de contrato D1/API (`npm run test:d1`, `node:test`
con `wrangler pages dev` sobre D1 local) y los tests unitarios puros
(`npm run test:unit`, Vitest con `environment: node`). Se mantiene dentro del mismo
job para no añadir un quinto check context (el ruleset exige exactamente cuatro).

### Cobertura P2/P3/P4 sin tocar los 4 contextos

El descubrimiento de pruebas es automático, así que P2, P3 y P4 no requirieron pasos
nuevos:

| Check | Descubrimiento | P2 | P3 | P4 |
|---|---|---|---|---|
| `build` | `tsconfig.functions.json` cubre `functions/**` y libs puras de `src/lib/**`; `tsconfig.json` cubre `src/`; Vite emite `sw-assets.json` | `bfpLayout`, `DiagramCanvas` | `bfpChecklist`, paneles y cliente de exportación | `paleta.ts`, PWA/import/presets de UI; `dist/sw-assets.json` con assets hasheados |
| `d1-tests` | `scripts/test-d1.mjs` ejecuta **todos** los `tests/d1/*.test.mjs` ordenados; Vitest usa `include: tests/unit/**/*.test.ts` | `api-p2`, `bfpLayout.test` | `api-p3`, `bfpChecklist.test` | `api-p4` (presets/import/export), `paleta.test`, `manifest-pwa.test` |
| `e2e` | `playwright.config.ts` con `testDir: tests/e2e` | `p2-dibujo.spec` | `p3-exportar.spec` | `p4-flujo-completo`, `p4-importar-presets`, `p4-pwa` (offline real) |

Timeouts: `e2e` quedó en **30 min** desde P2; P3 y P4 no lo suben (el tope permitido
era 35 min y no hace falta). La suite completa P4 en modo CI tarda **~54 s** (21
tests). Los nombres e ids de los jobs no cambian.

## 3. Type-check de `functions/` y pureza de los módulos compartidos (H-04)

- `tsconfig.functions.json` cubre `functions/**/*.ts` y `src/lib/**/*.ts` con
  `target/lib ES2022`, `module: ESNext`, `moduleResolution: bundler`, `strict`,
  `noEmit`, `isolatedModules`, `verbatimModuleSyntax`, `skipLibCheck` y
  `types: ["@cloudflare/workers-types"]`; **sin** `DOM` (tipos de Worker/Pages, no de
  navegador).
- `dev-frontend` añade `tsc -p tsconfig.functions.json` al script `build`; por tanto el
  job `build` publica el contexto `build` y a la vez type-checkea las Functions y
  `src/lib/**`. Local: `npx tsc -p tsconfig.functions.json`.
- **Excepción P3/P4 documentada:** `tsconfig.functions.json` excluye
  `src/lib/exportarBfd.ts`. Es el módulo **cliente** de exportación (DOM:
  `document`, `window`, `URL.createObjectURL`, `XMLSerializer`, `SVGSVGElement`,
  `canvas`; además carga `jsPDF` con `import()` dinámico) y no forma parte del runtime
  Worker. Sin el `exclude`, el job `build` fallaba con 16 errores TS por incluir un
  archivo DOM en un config sin lib DOM. El archivo **sí** se type-checkea en el mismo
  `npm run build` con `tsc -p tsconfig.json` (config de la app, con DOM), así que
  H-04 sigue cubriendo `functions/**` + libs puras y no se pierde cobertura.
- **Módulos puros** (`bfpUnits`, `bfpGraph`, `bfpLayout`, `bfpChecklist`, `paleta`) no
  usan DOM, Node, Cloudflare ni React. Se verifica por grep y queda forzado por dos
  vías del CI: (a) `tsconfig.functions.json` no incluye `DOM`; (b) los tests unitarios
  corren con Vitest `environment: node` (sin jsdom) e importan los módulos directamente.
- Si el type-check falla por código de `functions/` o `src/lib/`, el job `build` se pone
  rojo: el error se reporta al supervisor y lo corrige el dueño del código (nunca se
  «ablanda» el tsconfig).

## 4. D1 local sin secretos

- `npm run test:d1` prepara un estado limpio en `.wrangler/`, aplica las migraciones
  (`0001_init.sql`, `0002_contadores_y_fuente_dato.sql`, `0003_disenos.sql`,
  `0004_presets_disenos.sql`) con
  `npx wrangler d1 migrations apply bfp-db --local --persist-to …`, levanta
  `npx wrangler pages dev dist --persist-to …` y ejecuta las suites de los contratos
  `docs/00/API-P0.md` … `API-P4.md` contra `http://127.0.0.1:<puerto>`.
- **P4 añade la migración 0004** (presets en `bfp_disenos`), que reconstruye esa tabla
  conservando los diseños; **0001–0003 no se tocan** y `wrangler.toml` no cambia. No hay
  R2 ni almacenamiento nuevo.
- `npm run test:unit` (Vitest) no toca D1 ni red: solo módulos puros (`bfpUnits`,
  `bfpGraph`, `bfpLayout`, `bfpChecklist`, `paleta`) y parseo estático del manifiesto
  (`manifest-pwa.test`).
- `npm run test:e2e` usa Playwright con `webServer` propio (mismo esquema local), los
  fixtures del Instructivo cargados por API, el render SVG de P2, las descargas
  PNG/PDF/JSON de P3 y la PWA/offline de P4.
- El binding `DB` apunta a `bfp-db`; en modo `--local` wrangler/miniflare emula D1 en
  disco y **no** contacta la cuenta de Cloudflare ni requiere credenciales. El
  `database_id` literal de `wrangler.toml` es público y exigido por Pages (enmienda
  ADR-001, 2026-12-12); `account_id` y tokens siguen fuera del repo.
- El runner necesita el `dist/` construido por el paso `npm run build`
  (por eso `d1-tests` y `e2e` lo ejecutan antes).

## 5. PWA y offline dentro del CI

- `vite build` ejecuta el plugin propio `snapflowh2o-sw-assets`, que emite
  `dist/sw-assets.json` (`{version: 3, generado_en, assets}`) con los assets hasheados
  del build (CSS y chunks JS de aplicación). **Excluye a propósito** los chunks de
  exportación bajo demanda (`jspdf`, `html2canvas`, `purify`) para no penalizar la
  primera instalación; el resto sí se precachea.
- `public/sw.js` v3 (`CACHE_NAME = 'snapflowh2o-v3'`): precachea el shell, el
  manifiesto, iconos/logos, fuentes DejaVu y los assets de `sw-assets.json`;
  navegación network-first con fallback a `/` cacheado; estáticos
  stale-while-revalidate; `/api/*` nunca se cachea.
- Verificación en el job `e2e`: `tests/e2e/p4-pwa.spec.ts` comprueba manifiesto
  definitivo (nombre, `display`, `scope`, iconos 192/512 any+maskable con dimensiones
  reales), SW registrado/controlando, precache del shell y **offline real** con
  `context.setOffline(true)` (recarga de `/` y ruta SPA profunda `/nuevo`), y que
  `/api/health` **no** se sirve de caché offline.
- Playwright headless (Chromium, el mismo que instala CI) soporta `context.setOffline`
  y el evento `download` de las exportaciones: verificado localmente ejecutando la
  suite con `CI=true`, que replica el comportamiento del job (`reuseExistingServer`
  desactivado, reintentos 1, reporter CI).
- No se sube nada a R2 ni a un almacenamiento externo: la PWA usa solo Cache Storage
  del navegador; las escrituras API no se encolan (fuera de v1.0, declarado).

## 6. Reproducir el CI en local

```powershell
npm ci
npm run build                              # incluye tsc -p tsconfig.functions.json y dist/sw-assets.json
npx tsc -p tsconfig.functions.json         # solo el type-check de Functions/libs puras
npm run lint
npm run test:unit
npm run test:d1
npx playwright install --with-deps chromium   # una vez; en Windows sin --with-deps basta con chromium
npm run test:e2e
# Reproducir el job e2e tal cual (sin reutilizar servidores, reintentos de CI):
$env:CI='true'; npm run test:e2e; Remove-Item Env:\CI
```

Validación estática del workflow (opcional, sin añadir dependencias al repo):

```powershell
# actionlint: descargar el binario de https://github.com/rhysd/actionlint/releases
actionlint -no-color .github/workflows/ci.yml
```

### Evidencias locales (NO corren en CI)

```powershell
npm run build
node scripts/evidencias-p2.mjs   # P2: .tmp/evidencias-p2/ejemploN.svg + ejemploN.png (2112×1632)
node scripts/evidencias-p3.mjs   # P3: .tmp/evidencias-p3/ (PNG/PDF/JSON, paneles, candado-*.png)
node scripts/evidencias-p4.mjs   # P4: .tmp/evidencias-p4/ (flujo completo, PWA/offline, presets,
                                 #     importación, H-07 checklist-only, PDF Unicode) + resumen.json
python scripts/validar-pdf-p4.py # P4: valida PDF/PNG/JSON de las muestras con pypdf/IHDR
```

- Requieren Chromium de Playwright instalado y `dist/` construido; levantan
  `wrangler pages dev` con D1 local (`.wrangler/evidencias-p*-state`) y no necesitan
  credenciales.
- El supervisor copia los artefactos a `reports/evidencias/` (P2/P3 y `P4-*`) para el
  reporte y el dictamen final.
- **No forman parte del CI** (ni como paso ni como artefacto): son lentos, escriben en
  `.tmp/` (gitignored) y su objetivo es la revisión humana, no bloquear el merge.

## 7. Verificación local

- **2026-12-11 (P0):** `actionlint 1.7.12` y PyYAML 6.0.4 → 0 errores; scripts
  `build`/`lint`/`test:d1`/`test:e2e` coincidentes con `package.json`.
- **2026-12-12 (P1):** workflow revalidado tras añadir `npm run test:unit` y subir
  `d1-tests` a 25 min; `npm ci --dry-run` → exit 0 (el `peerOptional` de
  `@cloudflare/workers-utils` hacia `vitest ^4||^5` no bloquea con vitest 3.x).
- **2026-12-12 (P2):** `e2e` a 30 min; build/lint/unit (69)/d1 (89) en verde.
- **2026-12-12 (P3):** build/lint/unit (89)/d1 (99)/e2e (13) en verde; jsPDF MIT;
  sin cambios de datos.
- **2026-12-12 (P4, final):** workflow revalidado con PyYAML 6.0.4 y
  `actionlint 1.7.12` → 0 errores; exactamente `build`, `lint`, `d1-tests`, `e2e`,
  sin jobs ni secretos nuevos; timeouts 10/10/25/30. Verificación local de la rama P4:
  - `npm run build` → exit 0. Chunk principal ~313 kB (gzip ~95 kB); `jsPDF` (~391 kB)
    y `html2canvas` (~202 kB) quedan en chunks lazy. Se emite `dist/sw-assets.json`
    (version 3, 2 assets hasheados de la app; los chunks lazy **no** se precachean) y
    `dist/` contiene `sw.js` v3, manifiesto definitivo y `fonts/` DejaVu con su
    licencia.
  - `npm run lint` → exit 0.
  - `npm run test:unit` → **108 tests verdes** (6 archivos: `manifest-pwa` 10,
    `bfpUnits` 16, `paleta` 9, `bfpGraph` 23, `bfpChecklist` 19, `bfpLayout` 31).
  - `npm run test:d1` → **117 tests / 20 suites en verde** (incluye `api-p4.test.mjs`
    de presets, exportación 1.1 e importación; migración 0004 aplicada en local).
  - `npm run test:e2e` **con `CI=true`** (réplica del job) → **21 tests en verde en
    54.3 s**, incluidos `p4-pwa` (offline con `context.setOffline`), `p4-*`
    (presets/importación) y las descargas PNG/PDF/JSON. Muy por debajo de 30 min.
  - **Licencias:** DejaVu Sans con `public/fonts/LICENSE_DEJAVU.txt` (Bitstream Vera
    + cambios en dominio público, permisiva); `jspdf@4.2.1` MIT; todas las
    dependencias directas son MIT, Apache-2.0 o «MIT OR Apache-2.0» (sin copyleft, sin
    dependencias nuevas en P4).
  - **Datos:** migraciones 0001–0004 (0004 nueva de presets; 0001–0003 intactas);
    `wrangler.toml` sin cambios; `functions/` añade presets/import/export y mantiene
    el CRUD y `/verificar` de fases anteriores.
- El binario de actionlint se descarga fuera del repo (`.tmp/`, gitignored): no se
  añade dependencia al proyecto.

## 8. Propiedad de los scripts y riesgos

- Los scripts npm (`build`, `lint`, `test:d1`, `test:e2e`, `test:unit`) los define
  `dev-frontend` en `package.json`; `qa-tester` implementa los orquestadores. `devops`
  **no** edita `package.json`: si un script se renombra, hay que actualizar
  `.github/workflows/ci.yml` y avisar al supervisor.
- **Orden de integración:** `npm run test:unit`, el `tsc -p tsconfig.functions.json`
  del script `build`, el plugin `sw-assets` de Vite y los `scripts/evidencias-p*.mjs`
  deben existir en la rama **antes** del push; si falta un script, `build`/`d1-tests`
  fallan por script inexistente.
- **Playwright** es el paso más pesado (~1–3 min de descarga de Chromium + deps del
  sistema en `ubuntu-latest`); el timeout de `e2e` es de 30 min con margen enorme
  (suite local CI ~54 s). El offline con `context.setOffline` y las descargas headless
  están verificados localmente con `CI=true`; no dependen de servicios externos.
- **PDF Unicode (H-08):** al incrustar DejaVu en jsPDF, el texto del PDF se codifica
  como glifos, así que los tests **no** deben buscar cadenas latinas («Control
  documental») en el buffer; se validan páginas/estructura y con `pypdf` en local
  (`scripts/validar-pdf-p4.py`, fuera del CI).
- **Service worker:** si el manifiesto de assets faltase, el SW degrada leyendo los
  `<script>/<link>` del HTML; `CACHE_NAME` versionado (`v3`) fuerza la actualización
  de cachés en despliegues. El precache excluye jsPDF/html2canvas a propósito (se
  cargan bajo demanda para exportar).
- **Producción:** el check **Cloudflare Pages** es independiente de los 4 checks de
  GitHub Actions y de este workflow; tras el merge se verifica aparte (Pages project
  `hidria-bfp`, deployment Production, migración 0004 remota y smoke de `/`,
  `/api/health`, `GET /api/disenos` y activos PWA). CI 4/4 no sustituye ese smoke.
- La caché `npm` requiere `package-lock.json` versionado (lo genera `dev-frontend`).
- Node local del workspace es 26.x; el CI fija 22. Si aparece una diferencia de
  comportamiento, la referencia es Node 22.
