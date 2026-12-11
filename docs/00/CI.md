# CI — GitHub Actions (SnapFlowH2O / BFD MD-OHI)

**Ámbito:** fase P0 · **Workflow:** `.github/workflows/ci.yml`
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
`CLOUDFLARE_*`, ni Supabase/HIDRIA. D1 se usa **emulado en local** (ver §3).

## 2. Jobs

| Job (contexto requerido) | Pasos | Timeout |
|---|---|---|
| `build` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` | 10 min |
| `lint` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run lint` | 10 min |
| `d1-tests` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → diagnóstico (`node/npm/wrangler --version`) → `npm run test:d1` | 20 min |
| `e2e` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e` → subir `playwright-report/` y `test-results/` como artefacto si falla | 25 min |

Los cuatro jobs son independientes (sin `needs`): cada contexto requerido se publica
en paralelo sobre el mismo commit. `d1-tests` y `e2e` repiten `npm ci` y
`npm run build` a propósito, para que cada check sea autocontenido y reproducible.

## 3. D1 local sin secretos

- `npm run test:d1` (script de `qa-tester`) prepara un estado limpio en
  `.wrangler/`, aplica las migraciones con
  `npx wrangler d1 migrations apply bfp-db --local --persist-to …`, levanta
  `npx wrangler pages dev dist --local --persist-to …` y ejecuta el smoke test del
  contrato `docs/00/API-P0.md` §4 contra `http://127.0.0.1:<puerto>`.
- `npm run test:e2e` usa Playwright con `webServer` propio (mismo esquema local).
- El binding `DB` apunta a `bfp-db` por nombre; en modo `--local` wrangler/miniflare
  emula D1 en disco y **no** contacta la cuenta de Cloudflare ni requiere
  credenciales (ADR-001, decisión 5).
- El runner solo necesita el `dist/` construido por el paso `npm run build`
  (por eso `d1-tests` y `e2e` lo ejecutan antes).

## 4. Reproducir el CI en local

```powershell
npm ci
npm run build
npm run lint
npm run test:d1
npx playwright install --with-deps chromium   # una vez; en Windows sin --with-deps basta con chromium
npm run test:e2e
```

Validación estática del workflow (opcional, sin añadir dependencias al repo):

```powershell
# actionlint: descargar el binario de https://github.com/rhysd/actionlint/releases
actionlint -no-color .github/workflows/ci.yml
```

## 5. Verificación local (2026-12-11)

- `package.json` define exactamente los scripts que invoca el workflow:
  `build` = `tsc -p tsconfig.json && tsc -p tsconfig.node.json && vite build`;
  `lint` = `eslint .`; `test:d1` = `node scripts/test-d1.mjs`;
  `test:e2e` = `playwright test`. Coinciden con los pasos de `.github/workflows/ci.yml`.
- `package-lock.json` está versionado (requisito de `npm ci` y de `cache: npm`).
- `scripts/test-d1.mjs` y `scripts/serve-local.mjs` verifican `dist/` antes de
  arrancar (de ahí el `npm run build` previo en `d1-tests` y `e2e`) y fuerzan
  `CI=1` en los procesos de wrangler (sin prompts interactivos).
- Validación estática del workflow: `actionlint 1.7.12` → 0 errores
  (`actionlint -no-color -shellcheck= -pyflakes= .github/workflows/ci.yml`)
  y parseo con PyYAML 6.0.4 comprobando jobs, triggers, permisos y ausencia de
  secretos. El binario de actionlint se descarga fuera del repo (no se añade
  dependencia al proyecto).

## 6. Propiedad de los scripts y riesgos

- Los scripts npm (`build`, `lint`, `test:d1`, `test:e2e`) los define `dev-frontend`
  en `package.json`; `qa-tester` implementa los orquestadores. `devops` **no** edita
  `package.json`: si un script se renombra, hay que actualizar `.github/workflows/ci.yml`
  y avisar al supervisor.
- **Playwright** es el paso más pesado (~1–3 min de descarga de Chromium + deps del
  sistema en `ubuntu-latest`); el timeout de `e2e` es de 25 min.
- **`wrangler pages dev`** tarda varios segundos en arrancar y el script de QA debe
  esperar `GET /api/health`; un readiness mal ajustado puede dar *flakes*. El timeout
  de `d1-tests` es de 20 min.
- La caché `npm` requiere `package-lock.json` versionado (lo genera `dev-frontend`).
- Node local del workspace es 26.x; el CI fija 22. Si aparece una diferencia de
  comportamiento, la referencia es Node 22.
