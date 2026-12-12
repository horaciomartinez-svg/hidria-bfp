# CI — GitHub Actions (SnapFlowH2O / BFD MD-OHI)

**Ámbito:** fases P0–P3 · **Workflow:** `.github/workflows/ci.yml`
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
| `build` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` (tsc app + tsc node + **`tsc -p tsconfig.functions.json`** + vite) | 10 min |
| `lint` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run lint` | 10 min |
| `d1-tests` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → diagnóstico → `npm run test:d1` (node:test, P0–P3) → `npm run test:unit` (Vitest) | 25 min |
| `e2e` | checkout → setup-node 22 + cache npm → `npm ci` → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e` → subir `playwright-report/` y `test-results/` como artefacto si falla | **30 min** (P2; P3 no lo requiere) |

Los cuatro jobs son independientes (sin `needs`): cada contexto requerido se publica
en paralelo sobre el mismo commit. `d1-tests` y `e2e` repiten `npm ci` y
`npm run build` a propósito, para que cada check sea autocontenido y reproducible.

El job `d1-tests` agrupa la suite de contrato D1/API (`npm run test:d1`, `node:test`
con `wrangler pages dev` sobre D1 local) y los tests unitarios puros
(`npm run test:unit`, Vitest con `environment: node`). Se mantiene dentro del mismo
job para no añadir un quinto check context (el ruleset exige exactamente cuatro).

### Cobertura P2/P3 sin tocar los 4 contextos

El descubrimiento de pruebas es automático, así que P2 y P3 no requirieron pasos
nuevos:

| Check | Descubrimiento | Qué añade P2 | Qué añade P3 |
|---|---|---|---|
| `build` | `tsconfig.functions.json` cubre `functions/**` y las libs puras de `src/lib/**`; `tsconfig.json` cubre `src/` | type-check de `bfpLayout` y `DiagramCanvas` | type-check de `bfpChecklist`, `BalancePanel`, `ChecklistPanel` y del cliente de exportación (`src/lib/exportarBfd.ts`, vía tsconfig app con DOM) |
| `d1-tests` | `scripts/test-d1.mjs` ejecuta **todos** los `tests/d1/*.test.mjs` ordenados; Vitest usa `include: tests/unit/**/*.test.ts` | `api-p2.test.mjs` (`/diseno`), `bfpLayout.test.ts` | `api-p3.test.mjs` (`/verificar` con checklist y candado), `bfpChecklist.test.ts` |
| `e2e` | `playwright.config.ts` con `testDir: tests/e2e` | `p2-dibujo.spec.ts` | `p3-exportar.spec.ts` (paneles, descargas PNG/PDF/JSON, candado) |

Timeouts: `e2e` quedó en **30 min** desde P2 y **P3 no lo sube**. La suite completa
local (13 tests, incluida la exportación) tarda ~45 s; el tope permitido por el
responsable era 35 min y no hace falta consumirlo. Los nombres e ids de los jobs no
cambian.

## 3. Type-check de `functions/` y pureza de los módulos compartidos (H-04)

- `tsconfig.functions.json` cubre `functions/**/*.ts` y `src/lib/**/*.ts` con
  `target/lib ES2022`, `module: ESNext`, `moduleResolution: bundler`, `strict`,
  `noEmit`, `isolatedModules`, `verbatimModuleSyntax`, `skipLibCheck` y
  `types: ["@cloudflare/workers-types"]`; **sin** `DOM` (tipos de Worker/Pages, no de
  navegador).
- `dev-frontend` añade `tsc -p tsconfig.functions.json` al script `build`; por tanto el
  job `build` publica el contexto `build` y a la vez type-checkea las Functions y
  `src/lib/**`. Local: `npx tsc -p tsconfig.functions.json`.
- **Excepción P3 documentada:** `tsconfig.functions.json` excluye
  `src/lib/exportarBfd.ts`. Es el módulo **cliente** de exportación (DOM:
  `document`, `window`, `URL.createObjectURL`, `XMLSerializer`, `SVGSVGElement`,
  `canvas`; además carga `jsPDF` con `import()` dinámico) y no forma parte del runtime
  Worker. Sin el `exclude`, el job `build` fallaba con 16 errores TS por incluir un
  archivo DOM en un config sin lib DOM. El archivo **sí** se type-checkea en el mismo
  `npm run build` con `tsc -p tsconfig.json` (config de la app, con DOM), así que
  H-04 sigue cubriendo `functions/**` + libs puras y no se pierde cobertura. Si en P4
  ese código pasara a compartirse con el Worker, habría que revisar la separación
  (p. ej. moverlo fuera de `src/lib`).
- **Módulos puros** (`bfpUnits`, `bfpGraph`, `bfpLayout`, `bfpChecklist`) no usan DOM,
  Node, Cloudflare ni React. Se verifica por grep y queda forzado por dos vías del CI:
  (a) `tsconfig.functions.json` no incluye `DOM`; (b) los tests unitarios corren con
  Vitest `environment: node` (sin jsdom) e importan los módulos directamente.
- Si el type-check falla por código de `functions/` o `src/lib/`, el job `build` se pone
  rojo: el error se reporta al supervisor y lo corrige el dueño del código (nunca se
  «ablanda» el tsconfig).

## 4. D1 local sin secretos

- `npm run test:d1` prepara un estado limpio en `.wrangler/`, aplica las migraciones
  (`0001_init.sql`, `0002_contadores_y_fuente_dato.sql`, `0003_disenos.sql`) con
  `npx wrangler d1 migrations apply bfp-db --local --persist-to …`, levanta
  `npx wrangler pages dev dist --persist-to …` y ejecuta las suites de los contratos
  `docs/00/API-P0.md`, `API-P1.md`, `API-P2.md` y `API-P3.md` contra
  `http://127.0.0.1:<puerto>`.
- **P3 no añade migración**: 0001–0003 siguen intactas y `wrangler.toml` no cambia
  (verificado con `git diff` contra la base P3 `f6d2049`). El checklist y la
  exportación viven en el Worker (`/verificar` extendido) y en el cliente; no hay
  almacenamiento nuevo ni R2.
- `npm run test:unit` (Vitest) no toca D1 ni red: solo módulos puros
  (`bfpUnits`, `bfpGraph`, `bfpLayout`, `bfpChecklist`).
- `npm run test:e2e` usa Playwright con `webServer` propio (mismo esquema local), los
  fixtures del Instructivo cargados por API, el render SVG de P2 y las descargas
  PNG/PDF/JSON de P3.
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
npx tsc -p tsconfig.functions.json         # solo el type-check de Functions/libs puras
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

### Evidencias locales (NO corren en CI)

```powershell
npm run build
node scripts/evidencias-p2.mjs   # P2: .tmp/evidencias-p2/ejemploN.svg + ejemploN.png (2112×1632)
node scripts/evidencias-p3.mjs   # P3: .tmp/evidencias-p3/
                                 #   ejemploN.png (2112×1632), ejemploN.pdf (%PDF, ≥2 págs,
                                 #   control documental + tabla R-3), ejemploN.json,
                                 #   paneles-ejemploN.png, candado-*.png, resumen.json
```

- Requieren Chromium de Playwright instalado y `dist/` construido; levantan
  `wrangler pages dev` con D1 local (`.wrangler/evidencias-p2-state`,
  `.wrangler/evidencias-p3-state`) y no necesitan credenciales.
- El supervisor copia los artefactos a `reports/evidencias/` para el reporte/dictamen
  (P2: `reports/evidencias/`; P3: `reports/evidencias/P3-*`).
- **No forman parte del CI** (ni como paso ni como artefacto): son lentos, escriben en
  `.tmp/` (gitignored) y su objetivo es la revisión humana, no bloquear el merge.

## 6. Verificación local

- **2026-12-11 (P0):** `actionlint 1.7.12` y PyYAML 6.0.4 → 0 errores; scripts
  `build`/`lint`/`test:d1`/`test:e2e` coincidentes con `package.json`.
- **2026-12-12 (P1):** workflow revalidado tras añadir `npm run test:unit` y subir
  `d1-tests` a 25 min (4 jobs exactos, `test:unit` después de `test:d1`, cero
  `secrets.`). `npm ci --dry-run` → exit 0 (el `peerOptional` de
  `@cloudflare/workers-utils` hacia `vitest ^4||^5` no bloquea con vitest 3.x).
- **2026-12-12 (P2):** workflow revalidado con `e2e` a 30 min; verificación local
  build/lint/unit (69)/d1 (89) en verde.
- **2026-12-12 (P3):** workflow revalidado con PyYAML 6.0.4 y `actionlint 1.7.12`
  → 0 errores; exactamente `build`, `lint`, `d1-tests`, `e2e`, sin jobs ni secretos
  nuevos; `e2e` se queda en 30 min porque el flujo de descargas/PDF no lo exige.
  Verificación local de la rama P3 (tras el cierre de tests):
  - `npm run build` → exit 0. El build de Vite code-split `jsPDF` (`jspdf.es.min` ~391 kB)
    y sus dependencias (`html2canvas` ~202 kB) en chunks aparte cargados con `import()`
    solo al exportar PDF; el chunk principal queda en ~304 kB (gzip ~92 kB).
  - `npm run lint` → exit 0.
  - `npm run test:unit` → **89 tests verdes** (4 archivos: `bfpUnits` 16,
    `bfpChecklist` 19, `bfpGraph` 23, `bfpLayout` 31).
  - `npm run test:d1` → **99 tests / 16 suites en verde** (~15 s; incluye
    `api-p3.test.mjs` de `/verificar` con checklist y candado; sin migración nueva).
  - `npm run test:e2e` → **13 tests en verde en 44.8 s** (smoke P0 + captura P1 +
    dibujo/personalización P2 + exportación/candado P3), muy por debajo del timeout
    de 30 min.
  - **jsPDF:** `jspdf@4.2.1`, licencia **MIT** (`package.json` y archivo `LICENSE`:
    «Permission is hereby granted…»; el lock registra `license: MIT`). Sin servicios
    externos: PDF generado en el navegador.
  - **Sin cambios de datos:** migraciones solo 0001–0003, `wrangler.toml` sin diff
    contra la base `f6d2049`; en `functions/` solo cambia
    `api/proyectos/[id]/verificar.ts` (no se toca el CRUD de bloques/corrientes).
- El binario de actionlint se descarga fuera del repo (`.tmp/`, gitignored): no se
  añade dependencia al proyecto.

## 7. Propiedad de los scripts y riesgos

- Los scripts npm (`build`, `lint`, `test:d1`, `test:e2e`, `test:unit`) los define
  `dev-frontend` en `package.json`; `qa-tester` implementa los orquestadores. `devops`
  **no** edita `package.json`: si un script se renombra, hay que actualizar
  `.github/workflows/ci.yml` y avisar al supervisor.
- **Orden de integración:** `npm run test:unit`, el `tsc -p tsconfig.functions.json`
  del script `build` y los `scripts/evidencias-p*.mjs` deben existir en la rama **antes**
  del push; si falta un script, `build`/`d1-tests` fallan por script inexistente.
- **Playwright** es el paso más pesado (~1–3 min de descarga de Chromium + deps del
  sistema en `ubuntu-latest`); el timeout de `e2e` es de 30 min con margen amplio
  (suite local ~45 s). Las descargas PNG/PDF/JSON funcionan en Chromium headless de CI
  (evento `download` de Playwright); el análisis del PDF asume la estructura de jsPDF
  (cabecera `%PDF`, ≥2 páginas, texto de control documental/tabla).
- **jsPDF (MIT)** añade peso al cliente, pero queda en chunks lazy: no penaliza la
  carga inicial del dashboard. Si en P4 se comparte con el Worker, revisar la
  separación y el `exclude` del tsconfig (ver §3).
- **`wrangler pages dev`** tarda varios segundos en arrancar y el script de QA espera
  `GET /api/health`; un readiness mal ajustado puede dar *flakes*. El timeout de
  `d1-tests` es de 25 min.
- La evidencia visual/exportaciones de muestra (`scripts/evidencias-p2.mjs`,
  `evidencias-p3.mjs`) quedan fuera del CI a propósito: no deben añadir minutos al
  check `e2e` ni subir artefactos de revisión.
- La caché `npm` requiere `package-lock.json` versionado (lo genera `dev-frontend`).
- Node local del workspace es 26.x; el CI fija 22. Si aparece una diferencia de
  comportamiento, la referencia es Node 22.
