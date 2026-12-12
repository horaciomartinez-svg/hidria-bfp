# CI — GitHub Actions (SnapFlowH2O / BFD MD-OHI)

**Ámbito:** fases P0–P2 · **Workflow:** `.github/workflows/ci.yml`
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
`CLOUDFLARE_*`, ni Supabase/HIDRIA. D1 se usa **emulado en local** (ver §5).

## 2. Jobs

| Job (contexto requerido) | Pasos | Timeout |
|---|---|---|
| `build` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` (tsc app + tsc node + **`tsc -p tsconfig.functions.json`** + vite) | 10 min |
| `lint` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run lint` | 10 min |
| `d1-tests` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → diagnóstico → `npm run test:d1` (node:test, P0–P2) → `npm run test:unit` (Vitest) | 25 min |
| `e2e` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e` → subir `playwright-report/` y `test-results/` como artefacto si falla | **30 min** (P2) |

Los cuatro jobs son independientes (sin `needs`): cada contexto requerido se publica
en paralelo sobre el mismo commit. `d1-tests` y `e2e` repiten `npm ci` y
`npm run build` a propósito, para que cada check sea autocontenido y reproducible.

El job `d1-tests` agrupa la suite de contrato D1/API (`npm run test:d1`, `node:test`
con `wrangler pages dev` sobre D1 local) y los tests unitarios puros
(`npm run test:unit`, Vitest con `environment: node`). Se mantiene dentro del mismo
job para no añadir un quinto check context (el ruleset exige exactamente cuatro).

### Cobertura P2 sin tocar los 4 contextos

El descubrimiento de pruebas es automático, así que P2 no requirió pasos nuevos:

| Check | Descubrimiento | Qué añade P2 |
|---|---|---|
| `build` | `tsconfig.functions.json` cubre `src/lib/**`; `tsconfig.json` cubre `src/` | type-check de `src/lib/bfpLayout.ts` y de `src/components/DiagramCanvas.tsx` / páginas |
| `d1-tests` | `scripts/test-d1.mjs` ejecuta **todos** los `tests/d1/*.test.mjs` ordenados; Vitest usa `include: tests/unit/**/*.test.ts` | `tests/d1/api-p2.test.mjs` (`GET/PUT /diseno`) y `tests/unit/bfpLayout.test.ts` |
| `e2e` | `playwright.config.ts` con `testDir: tests/e2e` | `tests/e2e/p2-dibujo.spec.ts` (personalizar + diagrama + 3 fixtures + recirculación) |

Único cambio de CI en P2: `e2e` pasa de 25 a **30 min** (tope acordado) por el render
de los 3 fixtures, la vista previa de personalización y el reintento automático en CI.
Los nombres e ids de los jobs no cambian.

## 3. Type-check de `functions/` y pureza de `bfpLayout` (H-04)

- `tsconfig.functions.json` cubre `functions/**/*.ts` y `src/lib/**/*.ts` con
  `target/lib ES2022`, `module: ESNext`, `moduleResolution: bundler`, `strict`,
  `noEmit`, `isolatedModules`, `verbatimModuleSyntax`, `skipLibCheck` y
  `types: ["@cloudflare/workers-types"]`; **sin** `DOM` (tipos de Worker/Pages, no de
  navegador).
- `dev-frontend` añade `tsc -p tsconfig.functions.json` al script `build`; por tanto el
  job `build` publica el contexto `build` y a la vez type-checkea las Functions y
  `src/lib/**`. Local: `npx tsc -p tsconfig.functions.json`.
- **`src/lib/bfpLayout.ts` es puro**: solo importa de `./bfpGraph` (tipos y constantes
  puras); no usa DOM (`document`, `window`, `HTMLElement`…), ni Node (`node:*`,
  `process`, `Buffer`), ni APIs de Cloudflare, ni React. Se verificó por grep y queda
  forzado por dos vías del CI: (a) `tsconfig.functions.json` no incluye `DOM`, así que
  cualquier uso de globals de navegador rompe el job `build`; (b) los tests unitarios
  corren con Vitest `environment: node` (sin jsdom) e importan el módulo directamente.
- Si el type-check falla por código de `functions/` o `src/lib/`, el job `build` se pone
  rojo: el error se reporta al supervisor y lo corrige el dueño del código (nunca se
  «ablanda» el tsconfig).

## 4. D1 local sin secretos

- `npm run test:d1` prepara un estado limpio en `.wrangler/`, aplica las migraciones
  (`0001_init.sql`, `0002_contadores_y_fuente_dato.sql`, `0003_disenos.sql`) con
  `npx wrangler d1 migrations apply bfp-db --local --persist-to …`, levanta
  `npx wrangler pages dev dist --persist-to …` y ejecuta las suites de los contratos
  `docs/00/API-P0.md`, `API-P1.md` y `API-P2.md` contra `http://127.0.0.1:<puerto>`.
- `npm run test:unit` (Vitest) no toca D1 ni red: solo módulos puros
  (`bfpUnits`, `bfpGraph`, `bfpLayout`).
- `npm run test:e2e` usa Playwright con `webServer` propio (mismo esquema local), los
  fixtures del Instructivo cargados por API y el render SVG de P2.
- El binding `DB` apunta a `bfp-db`; en modo `--local` wrangler/miniflare emula D1 en
  disco y **no** contacta la cuenta de Cloudflare ni requiere credenciales. El
  `database_id` literal de `wrangler.toml` es público y exigido por Pages (enmienda
  ADR-001, 2026-12-12); `account_id` y tokens siguen fuera del repo.
- El runner necesita el `dist/` construido por el paso `npm run build`
  (por eso `d1-tests` y `e2e` lo ejecutan antes).

## 5. Reproducir el CI en local

```powershell
npm ci
npm run build                              # incluye tsc -p tsconfig.functions.json
npx tsc -p tsconfig.functions.json         # solo el type-check de Functions/src/lib
npm run lint
npm run test:unit
npm run test:d1
npx playwright install --with-deps chromium   # una vez; en Windows sin --with-deps basta con chromium
npm run test:e2e
```

Validación estática del workflow (opcional, sin añadir dependencias al repo):

```powershell
# actionlint: descargar el binario de https://github.com/rhysd/actionlint/releases
actionlint -no-color .github/workflows/ci.yml
```

### Evidencia visual de P2 (local, NO corre en CI)

```powershell
npm run build
node scripts/evidencias-p2.mjs     # levanta pages dev local (puerto 8791) y genera:
                                   #   .tmp/evidencias-p2/ejemploN.svg
                                   #   .tmp/evidencias-p2/ejemploN.png (2112×1632 = 2×)
```

- Requiere Chromium de Playwright instalado y `dist/` construido; usa D1 local
  (`.wrangler/evidencias-state`) y no necesita credenciales.
- El supervisor copia esos SVG/PNG a `reports/evidencias/` para el reporte/dictamen.
- **No forma parte del CI** (ni como paso ni como artefacto): es lento, escribe en
  `.tmp/` (gitignored) y su objetivo es la revisión humana, no bloquear el merge.

## 6. Verificación local

- **2026-12-11 (P0):** `actionlint 1.7.12` y PyYAML 6.0.4 → 0 errores; scripts
  `build`/`lint`/`test:d1`/`test:e2e` coincidentes con `package.json`.
- **2026-12-12 (P1):** workflow validado de nuevo tras añadir `npm run test:unit` y
  subir `d1-tests` a 25 min (4 jobs exactos, `test:unit` después de `test:d1`, cero
  `secrets.`). `npm ci --dry-run` → exit 0 (el `peerOptional` de
  `@cloudflare/workers-utils` hacia `vitest ^4||^5` no bloquea con vitest 3.x).
- **2026-12-12 (P2):** workflow revalidado con PyYAML 6.0.4 y `actionlint 1.7.12`
  → 0 errores; sigue habiendo exactamente `build`, `lint`, `d1-tests`, `e2e`, sin
  jobs ni secretos nuevos, con `e2e` a 30 min. Verificación local de la rama P2:
  - `npm run build` → exit 0 (tsc app + tsc node + tsc functions + vite; 60 módulos).
  - `npm run lint` → exit 0.
  - `npm run test:unit` → **69 tests verdes** (3 archivos: `bfpUnits` 16,
    `bfpGraph` 23, `bfpLayout` 30).
  - `npm run test:d1` → **89 tests / 14 suites en verde** (~10 s; incluye
    `api-p2.test.mjs` de `/diseno` sobre migración 0003 local).
  - `bfpLayout.ts` sin imports DOM/Node/Cloudflare (grep) y sin jsdom en Vitest.
- El binario de actionlint se descarga fuera del repo (`.tmp/`, gitignored): no se
  añade dependencia al proyecto.

## 7. Propiedad de los scripts y riesgos

- Los scripts npm (`build`, `lint`, `test:d1`, `test:e2e`, `test:unit`) los define
  `dev-frontend` en `package.json`; `qa-tester` implementa los orquestadores. `devops`
  **no** edita `package.json`: si un script se renombra, hay que actualizar
  `.github/workflows/ci.yml` y avisar al supervisor.
- **Orden de integración:** `npm run test:unit`, el `tsc -p tsconfig.functions.json`
  del script `build` y `scripts/evidencias-p2.mjs` deben existir en la rama **antes**
  del push; si falta un script, `build`/`d1-tests` fallan por script inexistente.
- **Playwright** es el paso más pesado (~1–3 min de descarga de Chromium + deps del
  sistema en `ubuntu-latest`). En P2 el job `e2e` sube a 30 min: render de los 3
  fixtures (hasta 21 corrientes), vista previa de personalización y reintento
  automático de CI.
- **`wrangler pages dev`** tarda varios segundos en arrancar y el script de QA espera
  `GET /api/health`; un readiness mal ajustado puede dar *flakes*. El timeout de
  `d1-tests` es de 25 min.
- La evidencia visual (`scripts/evidencias-p2.mjs`) queda fuera del CI a propósito:
  no debe añadir minutos al check `e2e` ni subir artefactos de revisión.
- La caché `npm` requiere `package-lock.json` versionado (lo genera `dev-frontend`).
- Node local del workspace es 26.x; el CI fija 22. Si aparece una diferencia de
  comportamiento, la referencia es Node 22.
