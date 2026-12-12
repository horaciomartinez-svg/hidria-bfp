# CI — GitHub Actions (SnapFlowH2O / BFD MD-OHI)

**Ámbito:** fases P0–P1 · **Workflow:** `.github/workflows/ci.yml`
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
| `build` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` (incluye el type-check de `functions/` y `src/lib/` con `tsconfig.functions.json`, H-04) | 10 min |
| `lint` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run lint` | 10 min |
| `d1-tests` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → diagnóstico (`node/npm/wrangler --version`) → `npm run test:d1` → `npm run test:unit` (Vitest) | 25 min |
| `e2e` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e` → subir `playwright-report/` y `test-results/` como artefacto si falla | 25 min |

Los cuatro jobs son independientes (sin `needs`): cada contexto requerido se publica
en paralelo sobre el mismo commit. `d1-tests` y `e2e` repiten `npm ci` y
`npm run build` a propósito, para que cada check sea autocontenido y reproducible.

El job `d1-tests` agrupa la suite de contrato D1/API (`npm run test:d1`, `node:test`
con `wrangler pages dev` sobre D1 local) y los tests unitarios puros
(`npm run test:unit`, Vitest con `environment: node`). Se mantiene dentro del mismo
job para no añadir un quinto check context (el ruleset exige exactamente cuatro).

## 3. Type-check de `functions/` (H-04)

- `tsconfig.functions.json` cubre `functions/**/*.ts` y `src/lib/**/*.ts` con
  `target/lib ES2022`, `module: ESNext`, `moduleResolution: bundler`, `strict`,
  `noEmit`, `isolatedModules`, `verbatimModuleSyntax`, `skipLibCheck` y
  `types: ["@cloudflare/workers-types"]`; **sin** `DOM` (tipos de Worker/Pages, no de
  navegador).
- `dev-frontend` añade `tsc -p tsconfig.functions.json` al script `build`; por tanto el
  job `build` es el que publica el contexto `build` y a la vez type-checkea las
  Functions. Local: `npx tsc -p tsconfig.functions.json`.
- Si el type-check falla por código de `functions/`, el job `build` se pone rojo: el
  error se reporta al supervisor y lo corrige el dueño del código (nunca se «ablanda»
  el tsconfig).

## 4. D1 local sin secretos

- `npm run test:d1` prepara un estado limpio en `.wrangler/`, aplica las migraciones
  (`0001_init.sql` + `0002_contadores_y_fuente_dato.sql`) con
  `npx wrangler d1 migrations apply bfp-db --local --persist-to …`, levanta
  `npx wrangler pages dev dist --persist-to …` y ejecuta la suite del contrato
  `docs/00/API-P1.md` contra `http://127.0.0.1:<puerto>`.
- `npm run test:unit` (Vitest) no toca D1 ni red: solo módulos puros
  (`bfpUnits`, `bfpGraph`).
- `npm run test:e2e` usa Playwright con `webServer` propio (mismo esquema local) y los
  fixtures del Instructivo cargados por API.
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

## 6. Verificación local

- **2026-12-11 (P0):** `actionlint 1.7.12` y PyYAML 6.0.4 → 0 errores; scripts
  `build`/`lint`/`test:d1`/`test:e2e` coincidentes con `package.json`.
- **2026-12-12 (P1):** workflow validado de nuevo con actionlint y PyYAML tras añadir
  `npm run test:unit` y subir `d1-tests` a 25 min (4 jobs exactos, `test:unit` después
  de `test:d1`, cero `secrets.`).
- `npm ci --dry-run` → exit 0 (sin ERESOLVE). El `peerOptional` de
  `@cloudflare/workers-utils` (dependencia de wrangler 4.173.1) pide
  `vitest ^4.1.0 || ^5.0.0`, pero es opcional y el proyecto usa `vitest 3.2.7`:
  no bloquea la instalación ni el CI (Node 22/npm 10 ejecuta además los install
  scripts de workerd con normalidad).
- `npx tsc -p tsconfig.functions.json` → exit 0 con el código P1 completo
  (`functions/**` CRUD/verificar y `src/lib/**`: `bfpUnits`, `bfpGraph`, `api`,
  `catalogos`, `formato`); `tsc -p tsconfig.json` (app) → exit 0. Se reverifica en el
  commit congelado antes del merge.
- `npm run test:unit` (Vitest 3.2.7, environment `node`) → **39 tests en verde**
  (2 archivos: `tests/unit/bfpUnits.test.ts`, `tests/unit/bfpGraph.test.ts`).
- El binario de actionlint se descarga fuera del repo (`.tmp/`, gitignored): no se
  añade dependencia al proyecto.

## 7. Propiedad de los scripts y riesgos

- Los scripts npm (`build`, `lint`, `test:d1`, `test:e2e`, `test:unit`) los define
  `dev-frontend` en `package.json`; `qa-tester` implementa los orquestadores. `devops`
  **no** edita `package.json`: si un script se renombra, hay que actualizar
  `.github/workflows/ci.yml` y avisar al supervisor.
- **Orden de integración:** `npm run test:unit` y el `tsc -p tsconfig.functions.json`
  del script `build` deben existir en `package.json` (dev-frontend) **antes** de que el
  CI evalúe el push; si no, `d1-tests`/`build` fallan por script inexistente.
- **Playwright** es el paso más pesado (~1–3 min de descarga de Chromium + deps del
  sistema en `ubuntu-latest`); el timeout de `e2e` es de 25 min.
- **`wrangler pages dev`** tarda varios segundos en arrancar y el script de QA espera
  `GET /api/health`; un readiness mal ajustado puede dar *flakes*. El timeout de
  `d1-tests` es de 25 min (antes 20).
- La caché `npm` requiere `package-lock.json` versionado (lo genera `dev-frontend`).
- Node local del workspace es 26.x; el CI fija 22. Si aparece una diferencia de
  comportamiento, la referencia es Node 22.
