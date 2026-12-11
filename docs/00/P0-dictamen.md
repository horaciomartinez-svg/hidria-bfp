# Dictamen P0 — SnapFlowH2O · App del Diagrama de Bloques de Agua (MD-OHI)

> **ESTADO: EMITIDO v1.1 (re-evaluación tras la corrección de H-01).**
> **VEREDICTO: SIN VETO.** El hallazgo bloqueante H-01 (ruleset que no protegía `main`)
> fue corregido por el supervisor en la configuración de GitHub y **verificado
> independientemente por API** (E-17…E-21). El resto del checklist queda conforme. Queda un
> pendiente **documental** (H-02: reporte P0) que el lead añadirá en el PR de cierre
> inmediatamente después del merge y cerrará antes de suspender; no bloquea el merge.
> Riesgo residual: H-03 (Menor) y observaciones H-04…H-07.

- **Fase:** P0 — «Scaffold + referencia» (Arquitectura §10; prompt §11.1)
- **Commit evaluado:** `6176d485a69f5176e32f31fab8086f8b77653d60` (rama `p0/scaffold`,
  remota `github.com/horaciomartinez-svg/hidria-bfp`), árbol congelado y limpio.
- **Fecha de apertura:** 2026-12-11 · **Emisión v1.0:** 2026-12-11 (VETO por H-01)
  · **Re-evaluación v1.1:** 2026-12-11 (SIN VETO)
- **Revisor:** revisor-especificaciones · bfp_coding_team
- **Independencia:** revisor sin participación en la implementación; no modificó código,
  no hizo commits y no alteró la configuración de GitHub. Producto: este dictamen y ADR-004.
- **Insumos:** Arquitectura v2.1, `docs/00/API-P0.md`, TEAM.md, Instructivo SRHDS,
  ADR-001…ADR-006, plan §12, evidencia de CI (runs 48847361219 y 48848317885) y PR #1.

---

## 1. Objeto y método

Emitir dictamen independiente sobre la fase P0: alcance (scaffold/PWA/marca, D1/migración
§4.2, API/seguridad, smoke, tests/CI), unidad canónica m³/d, aislamiento de
HIDRIA/Supabase, ausencia de secretos en archivos versionados y coherencia documental.

**Método (tres capas, todo verificado por el revisor):**

1. **Estática:** lectura íntegra de los 69 archivos versionados relevantes
   (`package.json`, configs, `src/`, `functions/`, `migrations/`, `tests/`, `scripts/`,
   `.github/`, `wrangler.toml`, ADRs y documentos).
2. **Ejecución local:** `npm run build`, `npm run lint`, `npm run test:d1`,
   `npm run test:e2e`, migración D1 local, introspección de esquema y pruebas manuales
   adversariales contra `wrangler pages dev`. Verificación del service worker con Chromium.
3. **Configuración remota:** GitHub REST API sin autenticar (repo público) para visibilidad,
   rama por defecto, ramas, ruleset, PR y runs de CI. La re-evaluación v1.1 repitió esta capa
   tras la corrección de H-01.

Toda afirmación se ancla a ruta:línea, comando y resultado. **Ningún valor de secreto fue
impreso:** de `.env` solo se verificaron nombres y longitud del valor.

**Severidad:** Bloqueante (incumple criterio/invariante ⇒ VETO; al corregirse pasa a
«Bloqueante — CERRADO») · Mayor (corrección recomendada; el lead decide) · Menor
(forma/documentación) · Observación (sin incumplimiento).

**Regla de veredicto aplicada:** SIN VETO sólo si todos los criterios bloqueantes están
verificados conformes; VETO si falla uno o si no hay evidencia suficiente.

---

## 2. Veredicto

# SIN VETO

**Fundamento:** **H-01 quedó cerrado y verificado** por API independiente:

- `repo.default_branch` = **`main`** (antes `bootstrap`).
- `branches/main` → **`protected: true`**; `p0/scaffold` → `protected: false` (correcto: es
  una rama de trabajo sin protección); rama `bootstrap` **eliminada** (ref 404; sólo existen
  `main` y `p0/scaffold`).
- Ruleset `proteccion-main` (id 29296563): `enforcement: active`;
  `conditions.ref_name.include = ["~DEFAULT_BRANCH", "refs/heads/main"]`; reglas `deletion`,
  `non_fast_forward` y `required_status_checks` con los 4 contexts exactos (`build`, `lint`,
  `d1-tests`, `e2e`); sin bypass visible en la lectura pública (el supervisor reporta
  `bypass_actors = 0`; ninguna evidencia contradice la ausencia de bypass).
- PR #1 (`p0/scaffold` → `main`, head `6176d48`): `mergeable: true`, `mergeable_state:
  clean`; CI 4/4 verde en el SHA evaluado, en dos runs: 48847361219 (`push`) y 48848317885
  (`pull_request`), con los check-runs `build`, `lint`, `d1-tests`, `e2e` en `success`.

**El resto del entregable ya estaba conforme en v1.0** (§5): scaffold/PWA/marca, migración
§4.2, API/seguridad/`bfpUnits`, smoke, tests/CI, aislamiento y ausencia de secretos. No hay
hallazgos bloqueantes abiertos.

**Condiciones de cierre (no bloquean el merge, sí el cierre de fase):**
1. **H-02 (documental):** `reports/coding_team_report01.md` debe existir en el PR de cierre;
   el lead se comprometió a añadirlo inmediatamente después del merge y cerrarlo antes de
   suspender la fase.
2. **H-05 (observación):** ADR-001 ya fue actualizado por el lead en el *working tree*
   con la corrección (verificado por el revisor en el diff: nueva sección «Actualización
   2026-12-11 — corrección de H-01»); sólo queda incluirlo en el commit documental.
3. El **squash merge** lo realiza el supervisor conforme a TEAM.md §3 (el revisor no mergea).

---

## 3. Base de aceptación

| Fuente | Criterio aplicado |
|---|---|
| Arquitectura §10 (fila P0) y §11.1 | Repo público + ruleset; scaffold React 18+TS+Vite+Tailwind+PWA; D1 + Pages Functions con binding; CI 4 jobs; REA opcional; **CI verde, app+D1 levantan, smoke, reporte P0** |
| `docs/00/API-P0.md` | Contrato vinculante: rutas, modelos, validaciones, normalización, token opcional, smoke §4 |
| Arquitectura §4.2/§4.2b/§4.4 | Migración D1, `bfp_disenos` diferida, validación de dominio en Worker, seguridad ligera |
| TEAM.md §3–§4 | Invariables: CI verde antes de mergear; prohibido Supabase/HIDRIA; nunca secretos; reporte honesto; manda el Instructivo |
| Arquitectura §12; ADR-005 | Suites `d1-tests` (node:test contra D1 emulada) y `e2e` (Playwright), 4 checks de CI |
| ADR-004 (ratificado) | Fidelidad Instructivo vs Arquitectura: sin discrepancia material en P0 |

---

## 4. Evidencia de ejecución del revisor (resumen)

| # | Comprobación | Resultado |
|---|---|---|
| E-01 | `git rev-parse HEAD` / `git status` / `git branch -a` / `git remote -v` | `6176d48…`; árbol limpio; rama `p0/scaffold`; remoto `https://github.com/horaciomartinez-svg/hidria-bfp.git` |
| E-02 | GitHub API: repo (v1.0) | público, no fork, `default_branch: "bootstrap"` → **H-01** |
| E-03 | GitHub API: ramas (v1.0) | `bootstrap protected:true`; `main protected:false` → **H-01** |
| E-04 | GitHub API: ruleset 29296563 (v1.0) | `active`; `conditions.include:["~DEFAULT_BRANCH"]`; 4 checks; deletion/non-fast-forward → **H-01** |
| E-05 | GitHub API: run CI 48847361219 (v1.0) | `head_sha = 6176d48…`; `conclusion: success`; jobs `build`, `lint`, `d1-tests`, `e2e` success |
| E-06 | `npm run build` (local) | **EXIT 0**; `tsc` OK; Vite 6.4.6 «built in 735ms»; `dist/` con `index.html`, assets, PWA |
| E-07 | `npm run lint` (local) | **EXIT 0** |
| E-08 | `npm run test:d1` (local) | **EXIT 0**; `node:test`: **19 tests / 4 suites / 19 pass / 0 fail**; log del smoke §4 (creación, 10 L/s→864, persistencia, DELETE/404, 401/200) |
| E-09 | `npm run test:e2e` (local) | **3 passed (18.9 s)** en Chromium contra `wrangler pages dev` (requirió `npx playwright install chromium` por desajuste de caché del entorno; no es defecto del repo) |
| E-10 | Migración D1 local | `0001_init.sql` aplicada: «10 commands executed successfully»; `sqlite_master`: `bfp_proyectos`, `bfp_bloques`, `bfp_corrientes` + 6 índices + `d1_migrations`; `pragma table_info(bfp_proyectos)` coincide con §4.2 (defaults incluidos) |
| E-11 | Pruebas manuales API adversariales (curl) | `405` PATCH → `Allow: GET, POST` + error JSON; `404` `/api/proyectos/abc`; `400` empresa vacía / JSON inválido / código duplicado / `perdida_evap` con destino / estimado sin método; `201` bloque; `DELETE` → `{"ok":true,"eliminado":n}` |
| E-12 | Estáticos y PWA | `GET /` → 200 HTML; `/sw.js` → 200 JS; `/manifest.webmanifest` → 200 `application/manifest+json`; `/index.html` → 308 a `/` (normal en Pages) |
| E-13 | Service worker en Chromium | Registro `activated`, scope `/`; caché `snapflowh2o-p0-v1` con las 9 entradas del APP_SHELL |
| E-14 | Secretos | `.env` y `.dev.vars` **no trackeados**; `git check-ignore` OK; `.env.example` sólo nombres; 0 coincidencias de patrones de secreto en archivos versionados e historial; `.env` local sólo tiene claves esperadas (IDs Cloudflare; `BFP_API_TOKEN` y `GITHUB_TOKEN` vacíos). Valores nunca impresos |
| E-15 | Aislamiento | `git grep -i supabase|hidria` → sólo menciones documentales que declaran independencia/prohibición (Arquitectura §2, API-P0 §5, ADR/CI); 0 en `src/`, `functions/`, `scripts/`, `tests/`, `migrations/`, `.github/`, `public/`, `package*.json` |
| E-16 | Inventario versionado | 69 archivos; sin `node_modules/`, `dist/`, `.wrangler/`, `.env`, `.tmp/`, `bfp_coding_team/`; sin rutas absolutas personales; único binario grande: logotipo de marca en `docs/00/marca/` (entregable intencional) |
| **E-17** | **Re-verificación v1.1 — repo** | `"private": false`, `"visibility": "public"`, **`"default_branch": "main"`** → H-01 corregido |
| **E-18** | **Re-verificación v1.1 — ramas** | `branches`: `main` → `protected: true` (SHA `7628538`); `p0/scaffold` → `protected: false` (SHA `6176d48`); `GET /git/ref/heads/bootstrap` → **404**; `refs/heads` sólo `main` y `p0/scaffold` → rama auxiliar eliminada |
| **E-19** | **Re-verificación v1.1 — ruleset 29296563** | `enforcement: active`; `conditions.ref_name.include = ["~DEFAULT_BRANCH", "refs/heads/main"]`; reglas `deletion`, `non_fast_forward`, `required_status_checks` con contexts `build`, `lint`, `d1-tests`, `e2e`; `do_not_enforce_on_create: false`; único ruleset del repo (`GET /rulesets` devuelve sólo 29296563). La lectura pública no expone `bypass_actors`; el supervisor reporta 0 y no hay evidencia en contra |
| **E-20** | **Re-verificación v1.1 — PR #1** | `p0/scaffold` → `main`; head `6176d48…`, base `main` (`7628538…`); `state: open`; `mergeable: true`; `mergeable_state: clean` |
| **E-21** | **Re-verificación v1.1 — CI del SHA** | Run 48847361219 (`event: push`) y run 48848317885 (`event: pull_request`): ambos `head_sha = 6176d48…`, `conclusion: success`; check-runs del commit con contexts `build`, `lint`, `d1-tests`, `e2e` en `completed/success`; jobs del run de PR 4/4 `success` |

**Limitaciones honestas:** (a) la configuración clásica de protección de rama no es legible
sin autenticación; se compensó con la API pública de ramas y rulesets, que muestra el estado
efectivo (`main protected:true`); (b) el campo `bypass_actors` no se expone en la lectura
pública del ruleset: se acepta la declaración del supervisor (0) al no existir evidencia en
contra y estar el ruleset en `active` con `main` marcada `protected:true`; (c) los logs
internos de los runs de CI no son descargables sin token, por lo que el detalle de los tests
se verificó localmente (mismos scripts del workflow) y la conclusión 4/4 por la API;
(d) el entorno local requería el navegador de Playwright que faltaba (se instaló para
verificar); (e) no se evaluó el despliegue real en Cloudflare Pages (fuera de P0).

---

## 5. Checklist verificable

Leyenda: `conforme` · `hallazgo` · `conforme parcial` · `no aplica`.

### 5.1 Criterios bloqueantes

| ID | Criterio | Resultado | Evidencia verificada |
|---|---|---|---|
| **C-01** | Repo público correcto, rama de trabajo, **rama por defecto `main`**, ruleset `proteccion-main` con los 4 contexts y sin bypass; sin force push; squash sólo del supervisor | **conforme** (H-01 corregido) | E-01/E-17/E-18/E-19/E-20/E-21: repo público y no fork ✓; `p0/scaffold` en `6176d48` ✓; `default_branch: main` ✓; `main protected:true` ✓; ruleset activo con `~DEFAULT_BRANCH` + `refs/heads/main` y los 4 checks + deletion + non-fast-forward ✓; `bootstrap` eliminada ✓; PR #1 mergeable/clean con CI 4/4 en el SHA ✓ |
| **C-02** | Scaffold React 18 + TS + Vite + Tailwind + PWA; build de producción; sin librería de diagramación | conforme | `package.json`: React 18.3.1, Vite 6.4.6, Tailwind 3.4.19, TS 5.7.3, PWA propia (manifest + `public/sw.js`); sin deps de diagramación; E-06 build EXIT 0; `src/main.tsx`, `src/App.tsx`, `src/index.css` |
| **C-03** | PWA y marca: manifiesto «SnapFlowH2O», iconos 192/512 (any/maskable), logo horizontal visible en dashboard/encabezado, título correcto; activos de marca | conforme | `public/manifest.webmanifest` (`name`/`short_name` SnapFlowH2O; iconos 192/512 any+maskable; `theme_color #0E4E8A`); `index.html` título/meta/`manifest`; `src/App.tsx:288-303` logo transparente en header y `NotaFaseP0` con logo; E-09 (título/heading/logo) y E-13 (SW activo). Activos derivados de `docs/00/marca/` (logo 1200×675, transparente 1200×800, iconos 192/512; identidad visual verificada por el revisor) |
| **C-04** | D1/migración conforme a §4.2: 3 tablas con columnas/defaults/CHECK/UNIQUE/FK cascada; `bfp_disenos` diferida con justificación; `wrangler.toml` binding `DB`→`bfp-db` sin IDs ni secretos; migración aplica en local | conforme | `migrations/0001_init.sql` (100 líneas; cotejo campo por campo con Arquitectura §4.2: todas las columnas, defaults `'Diagrama de Bloques de Agua'`/`'m3/d'`/1/`datetime('now')`, `CHECK cat_bloque BETWEEN 1 AND 6`, `UNIQUE(proyecto_id,codigo)`, FKs `ON DELETE CASCADE`, `estado_fisico` S/L/V, `caudal_m3d`); `wrangler.toml` binding `DB`, `database_name="bfp-db"`, `migrations_dir`, sin IDs/secrets; E-10 aplicación local + esquema; `bfp_disenos` diferida documentada (ADR-002 §3) y no usada por API-P0 |
| **C-05** | API conforme a `API-P0.md`: 10 rutas y respuestas, códigos y formato de error, seguridad §1, modelos/validaciones §3, SQL parametrizado, `caudal_m3d` normalizado y factores | conforme | `functions/api/**` (health, proyectos GET/POST, proyectos/:id GET/PUT/DELETE, bloques GET/POST, corrientes GET/POST); `functions/_lib/http.ts` formato `{error,mensaje}`; `router.ts` 405 + `Allow`; `auth.ts` token en todas las rutas (middleware `functions/api/_middleware.ts` + defensa en router); validadores `validar-proyecto/bloque/corriente.ts`; `repositorio.ts` y `db.ts` con `prepare().bind()` (sin concatenación); `src/lib/bfpUnits.ts` factores 1/86.4/24/5.45099296896 y redondeo 6; E-08 19/19 y E-11 adversariales |
| **C-06** | Seguridad ligera y ausencia de secretos: sin auth de usuarios; `BFP_API_TOKEN` opcional por entorno; `.env`/`.dev.vars` fuera del repo; token nunca logueado ni devuelto | conforme | `.gitignore:10,13`; E-14 (no trackeados/ignorados, `.env.example` vacío, 0 patrones de secreto en tracked e historial); `functions/_lib/auth.ts` token por `env`, comparación casi constante, 401 sin distinguir ausente/inválido; `http.ts` no registra cuerpos/secretos; E-08 pruebas 401/200. Observación: `pages dev` local carga `.env` como secrets (riesgo ya documentado en ADR-002 §7.6; no versionado) |
| **C-07** | Smoke P0 reproducible: los 7 pasos de API-P0 §4, incluido **10 L/s → 864 m³/d**, persistencia, cascada/404 y Bearer 401/200 | conforme | E-08: `tests/d1/api-p0.test.mjs` (547 líneas) con 19 tests; `scripts/test-d1.mjs` orquesta migración + dos servidores (`8789` abierto / `8790` con token) y `node --test`; salida local 19/19 y log del contrato; CI `d1-tests` success en el SHA |
| **C-08** | CI acorde al plan: 4 jobs con nombres exactos, sin atajos, sin secretos, e2e real; CI verde en la rama | conforme | `.github/workflows/ci.yml`: jobs `build`, `lint`, `d1-tests`, `e2e`; sin `continue-on-error`/`if: false`; `permissions: contents: read`; D1 local; e2e instala Chromium y ejecuta Playwright; E-05/E-21: runs 48847361219 (`push`) y 48848317885 (`pull_request`) success 4/4 en `6176d48`; E-06/E-07/E-08/E-09 reproducen localmente |
| **C-09** | Aislamiento total: sin referencias operativas a Supabase/HIDRIA (deps, imports, URLs, bindings); D1 nueva `bfp-db`; repo nuevo | conforme | E-15: 0 referencias en código/config/deps; sólo menciones documentales de independencia; `package-lock.json` sin `supabase`/`pg`/`postgres`/`hidria`; `wrangler.toml` sólo `DB`; remoto repo nuevo `hidria-bfp` (no fork) |

### 5.2 Criterios mayores

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **C-10** | Unidad canónica m³/d; factores 1/86.4/24/5.45099296896; redondeo declarado; `m³/d`→`m3/d`; `estado_fisico` no dibujado; sin invenciones de modelo | conforme | `src/lib/bfpUnits.ts` (factores exactos, `redondear6`, `normalizarUnidad`, `UNIDAD_CANONICA='m3/d'`); `functions/_lib/unidades.ts` reexporta el módulo compartido (sin duplicar factores); E-08 test 10 L/s = 864 y normalización `m³/d`; `estado_fisico` validado pero no usado en UI (P0 no dibuja). Observación H-07 sobre la unidad mostrada en el dashboard |
| **C-11** | Documentación/reporte: README, ADR-001…006 coherentes, reporte P0 con estado honesto | **conforme parcial — H-02 (Mayor, pendiente documental declarado)** | README ✓; ADR-001 (bootstrap/entorno), ADR-002 (migración), ADR-003 (seguridad), ADR-004 (discrepancias, ratificado), ADR-005 (pruebas), ADR-006 (endpoints anidados) presentes y coherentes con el árbol; `docs/00/CI.md` y `docs/00/seguridad.md` coherentes; **`reports/coding_team_report01.md` se añadirá en el PR de cierre inmediatamente después del merge** (compromiso del lead, a cerrar antes de suspender); no es defecto de código |
| **C-12** | Higiene del repo: sólo archivos previstos; `node_modules/dist/.wrangler/.env` fuera; `.gitignore` correcto; sin temporales ni rutas absolutas | conforme | E-16: 69 archivos versionados; 0 artefactos; `.gitignore` cubre deps, build, estado wrangler, `.env`/`.dev.vars`, tests, material interno y temporales; 0 rutas absolutas en archivos versionados; único binario grande = logotipo entregado en `docs/00/marca/` |
| **C-13** | Fidelidad normativa de la fase: ADR-004 presente/ratificado; sin contradicciones ni promesas falsas de P1 | conforme | ADR-004 presente (ratificado por el lead como registro normativo; D-01…D-07/A-01…A-14 son deuda P1–P4 y no bloquean P0); API-P0 y ADRs distinguen explícitamente P0/P1; ninguna afirmación de P1 ejecutada. Hallazgo menor H-03 (referencia de versión v2.0 en `seguridad.md`) |

### 5.3 Menor / opcional

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **C-14** | REA opcional: evidencia si se ejecutó; declaración honesta si no | conforme | `docs/00/REA-findings.md`: **NO EJECUTADO** por ausencia de draw.io Desktop, con inventario de disponibilidad y límites de licencia (DA-BFP-8); opcional por §10/§11.1 |

---

## 6. Hallazgos (v1.1)

| ID | Severidad | Criterio | Estado / hallazgo | Evidencia | Acción |
|---|---|---|---|---|---|
| **H-01** | **Bloqueante — CERRADO** | C-01 | En v1.0 el ruleset protegía `bootstrap` (rama por defecto) y no `main`. **Corregido y re-verificado en v1.1**: `main` es la rama por defecto y está protegida por el ruleset con los 4 checks, deletion y non-fast-forward; `bootstrap` eliminada; PR #1 mergeable/clean con CI 4/4 | v1.0: E-02/E-03/E-04; v1.1: **E-17…E-21** | Ninguna; cerrado. Registro histórico de la corrección en §7 |
| **H-02** | Mayor (pendiente documental declarado) | C-11 | `reports/coding_team_report01.md` no existe todavía; el P0 lo exige como parte del cierre de fase. El lead lo añadirá en el PR de cierre tras el merge y lo cerrará antes de suspender; **no bloquea el merge** | `git ls-files`: no aparece; declaración del lead (2026-12-11) | Añadir el reporte P0 con la estructura exigida (resumen, evidencias, ADR, hallazgos REA, simplificaciones, riesgos, pendientes) y estado honesto. Condición para declarar P0 cerrada |
| **H-03** | Menor | C-11/C-13 | `docs/00/seguridad.md` cita la Arquitectura como **v2.0**, pero el documento rector versionado es **v2.1** | `docs/00/seguridad.md:4`; `docs/00/Arquitectura_BFP_OHI.md:4` (`Versión: 2.1`) | Actualizar la referencia a v2.1 en `seguridad.md` (y cualquier otra cita v2.0 del cuerpo de docs del proyecto, no de la sección «Cambios v2.0» histórica) |
| **H-04** | Observación | C-02/C-05 | `npm run build` no type-checkea `functions/**`: `tsconfig.json` incluye sólo `src` y `tsconfig.node.json` sólo `vite.config.ts`; las Functions pasan por ESLint, por la compilación de wrangler (esbuild, sin type-check) y por los tests de contrato | `tsconfig.json:22`, `tsconfig.node.json:14`, `package.json:12` | Sin acción en P0 (lint + tests cubren). En P1, añadir `tsconfig.functions.json` o incluir `functions` en `tsc --noEmit` del script `build` |
| **H-05** | Observación — **CERRADO (pendiente de commit)** | C-01/C-13 | ADR-001 ya fue actualizado por el lead en el *working tree*: nueva sección «Actualización 2026-12-11 — corrección de H-01» que documenta default branch `main`, condición explícita `refs/heads/main`, `bypass_actors = []`, eliminación de `bootstrap` y H-02 diferido al PR de cierre. Sólo queda incluirlo en el commit documental | `git diff docs/00/ADR/ADR-001-bootstrap-repo-y-entorno.md` (sección «Actualización 2026-12-11»); E-17…E-19 | Incluir la modificación de ADR-001 en el commit documental; registrar la verificación en el reporte P0 |
| **H-06** | Observación | C-03 | El APP_SHELL del service worker precarga `/index.html`, que en Pages responde `308` hacia `/`. Funciona (el SW sigue el redirect y la caché se pobló), pero es más limpio precargar `/` | `public/sw.js:13`; E-12 (308); E-13 (caché incluye `/index.html` y `/`) | P1: cambiar `'/index.html'` por `'/'` en `APP_SHELL` (opcional; no afecta P0) |
| **H-07** | Observación | C-05/C-11 | `src/App.tsx` muestra `proyecto.unidad` (unidad de **captura**) en la tarjeta del proyecto; el pie sí dice «Caudales en m³/d». Conforme en P0 (no hay dibujo), pero en P2 el BFD debe rotularse siempre en m³/d (ADR-004, D-03) | `src/App.tsx:189-191,369`; ADR-004 D-03 | P2: el encabezado/leyenda del BFD siempre m³/d; la unidad de captura, como anotación secundaria |

---

## 7. Corrección de H-01 aplicada y verificada (registro)

**Aplicada por el supervisor (settings de GitHub, sin tocar código):**

1. Rama por defecto `bootstrap` → **`main`** (`PATCH /repos/... {"default_branch":"main"}`).
2. Ruleset `proteccion-main` (id `29296563`): `conditions.ref_name.include` =
   `["~DEFAULT_BRANCH", "refs/heads/main"]`; se mantienen `deletion`, `non_fast_forward` y
   `required_status_checks` con los 4 contexts exactos; `bypass_actors` = 0 (reportado por el
   supervisor; no visible en lectura pública).
3. Rama auxiliar `bootstrap` eliminada.
4. ADR-001 actualizado por el lead en el *working tree* (sección «Actualización
   2026-12-11 — corrección de H-01»), verificado por el revisor; pendiente de commit documental.

**Verificación independiente del revisor (v1.1, E-17…E-21):**

- `repo.default_branch` = `"main"`; repo público y no fork.
- `branches`: `main` → `protected: true`; `p0/scaffold` → `protected: false`;
  `GET /git/ref/heads/bootstrap` → `404`; `refs/heads` sólo `main` y `p0/scaffold`.
- Ruleset 29296563: `enforcement: active`; include `~DEFAULT_BRANCH` + `refs/heads/main`;
  reglas deletion/non-fast-forward/4 checks; único ruleset del repositorio.
- PR #1: base `main`, head `p0/scaffold@6176d48`; `mergeable: true`, `mergeable_state:
  clean`.
- CI: runs 48847361219 (`push`) y 48848317885 (`pull_request`) → `success` en `6176d48`;
  check-runs `build`, `lint`, `d1-tests`, `e2e` → `completed/success`.

**Conclusión:** H-01 cerrado; el criterio C-01 se satisface y no queda fundamento de VETO.

---

## 8. Conformidad técnica resumida (para el lead)

- **Código/migración/API/seguridad/smoke/tests/PWA: conformes.** 19/19 tests de contrato,
  3/3 E2E, build y lint en verde, migración aplicada, esquema §4.2 exacto, endpoints
  adversariales correctos, SW activo con caché, secretos y aislamiento verificados.
- **Gobierno del repositorio: conforme y re-verificado** (H-01 cerrado): `main` es la rama por
  defecto y está protegida por `proteccion-main` con los 4 checks, sin bypass visible;
  `bootstrap` eliminada; PR #1 mergeable/clean con CI 4/4.
- **Normativo (ADR-004):** sin discrepancia material en P0; las discrepancias D-01…D-07 y
  ambigüedades son deuda P1–P4 y no condicionan P0. ADR-004 ratificado.
- **Pendientes de cierre (no bloquean merge):** H-02 (reporte P0 en el PR de cierre, antes de
  suspender). H-05 quedó cerrado con la actualización de ADR-001 ya presente en el *working
  tree* (pendiente sólo de incluirla en el commit documental). H-03 y H-04/H-06/H-07 quedan
  como mejoras menores para P1/P2.
- **Autorización:** el revisor no mergea; el squash merge corresponde al supervisor conforme a
  TEAM.md §3, después de este dictamen.

---

## 9. Aprobaciones y control

| Rol | Nombre | Resultado |
|---|---|---|
| revisor-especificaciones | este dictamen (v1.1) | **SIN VETO** — H-01 cerrado y verificado; H-02…H-07 no bloqueantes |
| qa-tester / supervisor | evidencia de CI runs 48847361219 y 48848317885; PR #1 clean | conformes (verificadas por el revisor por API) |
| supervisor (lead) | squash merge y reporte de cierre | autorizado por el revisor (SIN VETO); el lead ejecuta merge y añade `reports/coding_team_report01.md` |

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-11 | revisor-especificaciones | Apertura: método y checklist; sin veredicto (código en construcción) |
| 1.0 | 2026-12-11 | revisor-especificaciones | Dictamen final sobre `6176d48`: **VETO** por H-01 (ruleset/default branch); resto conforme; H-02…H-07 registrados |
| 1.1 | 2026-12-11 | revisor-especificaciones | Re-evaluación tras corrección de H-01 (default branch `main`, ruleset con `refs/heads/main`, `bootstrap` eliminada): **SIN VETO**; H-01 cerrado con evidencia E-17…E-21; H-05 cerrado con la actualización de ADR-001 en el working tree; H-02…H-07 sin cambios de severidad |
