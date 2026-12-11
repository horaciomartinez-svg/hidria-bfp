# ADR-005 — Estrategia de pruebas de la fase P0 (node:test + Playwright + D1 local)

- **Fecha:** 2026-12-11
- **Estado:** aceptado
- **Decisor:** supervisor (lead) · bfp_coding_team · autor: qa-tester
- **Ámbito:** repo `hidria-bfp`, workspace `C:\Proyectos\bfp`, fase P0
- **Contrato que verifican las pruebas:** [`docs/00/API-P0.md`](../API-P0.md); plan marco:
  [`docs/00/Arquitectura_BFP_OHI.md`](../Arquitectura_BFP_OHI.md) §12

## 1. Contexto

P0 debe demostrar que el scaffold (React 18 + TS + Vite + Tailwind + PWA),
las Pages Functions con binding D1 y la migración `bfp-db` funcionan juntos,
sin credenciales de Cloudflare y de forma reproducible en local y en GitHub
Actions. El smoke obligatorio está fijado en API-P0 §4: crear el proyecto
"Industria Química Ejemplo" (2026, "300 días", m³/d), dos bloques `CAP-01` y
`ALM-01`, dos corrientes (10 l/s → **864** m³/d y 864 m³/d → **864** m³/d),
verificar persistencia con `GET`, borrado en cascada, 404 y validaciones, más
`401/200` con `BFP_API_TOKEN`.

Restricciones del arranque: sin Supabase/HIDRIA, sin secretos en el repo, CI
con 4 checks (`build`, `lint`, `d1-tests`, `e2e`), Node 22 en CI y D1 emulada
localmente (ADR-001/ADR-002).

## 2. Decisiones

### 2.1 Runner de API: `node:test` (sin framework adicional)

- **Decisión:** las pruebas de Worker/API-D1 usan el runner nativo
  (`node --test`, archivo `tests/d1/api-p0.test.mjs`).
- **Motivos:** cero dependencias nuevas (CI más liviano y sin riesgo de
  cadena de suministro), disponible en Node 22/26, reporte legible con
  `--test-reporter=spec`, y los tests son llamadas HTTP `fetch` contra un
  servidor real (`wrangler pages dev`), no unit tests de framework.
- **Descartado:** Vitest/Supertest/Miniflare programático para P0. Vitest se
  usará en P1/P2 para módulos puros (`bfpUnits.ts`, `bfpGraph.ts`,
  `bfpLayout.ts`), donde sí aporta aserciones sobre código TS importado. En P0
  la verificación es de contrato end-to-end; añadir un framework para eso no
  aporta y complica el job `d1-tests`.

### 2.2 E2E: Playwright + Chromium

- **Decisión:** `@playwright/test` (ya previsto en el scaffold) con un único
  spec `tests/e2e/smoke.spec.ts` y `playwright.config.ts` en la raíz.
- **Motivos:** verifica lo que `fetch` no puede: que la app React monta en un
  navegador real y que el título/heading/logo están visibles; además valida
  assets PWA (`manifest.webmanifest`, iconos 192/512 con 200) y `/api/health`
  servidos por el mismo `pages dev`. Es el runner estándar del ecosistema y
  permite ampliar en P1–P3 el flujo tablas → BFD → exportación sin cambiar de
  herramienta.
- **Descartado:** tests E2E con `jsdom` (no prueban PWA ni assets estáticos) y
  Cypress (dependencia más pesada, ya hay Playwright en el stack).

### 2.3 Emulación de D1: wrangler local con estado aislado por suite

- **Decisión:** cada suite prepara su propia base SQLite local con
  `--persist-to`, **la misma ruta para migraciones y servidor**:
  - `d1-tests`: `.wrangler/test-state`
  - `e2e`: `.wrangler/e2e-state`
  El estado se borra al inicio de cada corrida; el servidor se levanta con
  `wrangler pages dev dist --port <puerto> --persist-to <ruta>`.
- **Motivos:** el job de CI no lleva credenciales de Cloudflare; el binding se
  resuelve contra una base emulada, reproducible y desechable. Verificado con
  wrangler 4.162.0: si `d1 migrations apply` y `pages dev` no comparten
  `--persist-to`, el servidor arranca con una base vacía y la API falla por
  "no such table".
- **Sin SQL directo en los tests:** las pruebas verifican el comportamiento a
  través de la API (contrato), no el archivo SQLite interno; así no se acoplan
  a la implementación de miniflare ni al motor de la migración. Las
  constraints se cubrirán con tests de P1 cuando exista una librería de acceso
  o un servidor de pruebas con ese fin.
- **Descartado:** migrar contra la D1 remota en CI (requeriría secretos y
  ensuciaría una base compartida) y `--remote` en tests.

### 2.4 Autenticación Bearer sin depender del entorno del desarrollador

- **Decisión:** el orquestador levanta **dos** servidores sobre la misma base:
  - `8789` con `--binding BFP_API_TOKEN=` (cadena vacía) ⇒ rutas abiertas,
  - `8790` con `--binding BFP_API_TOKEN=<token aleatorio de prueba>` ⇒
    `401` sin `Authorization` y `200` con `Bearer`.
  El token de prueba se genera por corrida (`BFP_TEST_TOKEN` opcional) y no se
  imprime. El proceso hijo de wrangler recibe además el entorno con
  `BFP_API_TOKEN` eliminado, para que `.env`/`.dev.vars` no alteren el
  resultado.
- **Motivos:** el contrato exige probar ambos modos; fijar el binding por línea
  de comandos hace determinista el resultado y no requiere editar archivos ni
  usar secretos reales.
- **Descartado:** probar el 401 con la D1 remota/entorno del usuario (no
  reproducible) y duplicar bases (los dos servidores solo leen en el caso de
  autenticación; probado que comparten el estado sin conflicto).

### 2.5 Aislamiento y limpieza de datos de prueba

- **Decisión:** los tests no dependen de orden ni de estado previo:
  - `tests/d1/api-p0.test.mjs` crea sus fixtures en `before` y las elimina en
    `after`; antes de crear, borra cualquier proyecto de fixture que hubiera
    quedado de una corrida anterior.
  - Empresas fixture únicas (`Industria Química Ejemplo`, `QA-P0 …`), sin
    tocar datos ajenos.
  - El borrado se hace vía `DELETE /api/proyectos/:id` (cascada del contrato).
- **Motivos:** determinismo e idempotencia; una re-ejecución no acumula datos
  ni falla por códigos duplicados.

### 2.6 Orquestación multiplataforma

- **Decisión:** `scripts/test-d1.mjs` (d1-tests) y `scripts/serve-local.mjs`
  (webServer de Playwright) comparten `scripts/lib/local-server.mjs`. Usan el
  binario `node_modules/wrangler/bin/wrangler.js` con `process.execPath`
  (equivale a `npx wrangler`, sin problemas de `.cmd` en Windows) y:
  - `CI=1` para que `d1 migrations apply` no pida confirmación interactiva,
  - `taskkill /T /F` en Windows para terminar también `workerd` (hijo de
    wrangler) y `SIGTERM`/`SIGKILL` en POSIX,
  - limpieza garantizada en `finally` y en `SIGINT`/`SIGTERM`.
- **Motivos:** el job `d1-tests` corre en ubuntu-latest y el equipo trabaja en
  Windows; el mismo comando debe funcionar en ambos. El requisito "siempre
  matar el proceso" evita puertos ocupados entre pasos del CI y en local.
- **Puertos:** `8789`/`8790` para d1-tests y `8788` para e2e, configurables por
  variable de entorno; el orquestador falla con mensaje claro si ya están
  ocupados.

### 2.7 Requisito de build

- **Decisión:** ambos scripts exigen `dist/index.html` y fallan con un mensaje
  accionable (`npm run build`) si no existe. No construyen ellas mismas.
- **Motivos:** el CI compila una sola vez por job (`build` + `d1-tests`/`e2e`)
  y en local se evita competir con builds de otros agentes/procesos (el
  workspace es compartido). Playwright no necesita un `webServer` que compile:
  Vite ya produjo `dist/` y `pages dev` sirve ese artefacto con las Functions.

## 3. Alcance P0 vs P1 (trazabilidad)

| Suite | P0 (este ADR) | P1 en adelante |
|---|---|---|
| `tests/d1/api-p0.test.mjs` | Smoke API-P0 §4: health, proyecto/bloques/corrientes, normalización m³/d, persistencia, 400/404, DELETE cascada, Bearer 401/200 | CRUD completo (`PUT`/`DELETE` anidados), códigos autogenerados sin reuso, ≥30 tests Worker/D1, constraints de migración, bfpUnits/bfpGraph |
| `tests/e2e/smoke.spec.ts` | App carga, marca (título/heading/logo), manifest "SnapFlowH2O", iconos 192/512, `/api/health` | Flujo tablas → personalizar → BFD, los tres ejemplos del Instructivo (E2E-BFP-01..10), exportación PNG |
| Unitarias | — | `bfpUnits`, `bfpGraph`, `bfpLayout` (Vitest, mínimo §12) |

Estas suites **no** cubren la corrección normativa del dibujo ni el balance
(RB-BFP-6/8/9/12): eso es P2–P3. En P0 el objetivo es la integración
scaffold + D1 + API + PWA.

## 4. Criterios de CI

El workflow (`.github/workflows/ci.yml`, job `d1-tests`) debe ejecutar:

```bash
npm ci
npm run build
npm run test:d1        # = node scripts/test-d1.mjs
```

y el job `e2e`:

```bash
npm ci
npm run build
npx playwright install --with-deps chromium
npm run test:e2e       # = playwright test
```

Criterios de aceptación:

1. `npm run test:d1` devuelve exit code 0 (y ≠0 si falla un test, si una
   migración falla o si el servidor no arranca en el timeout).
2. `npm run test:e2e` devuelve exit code 0; el `webServer` de Playwright se
   apaga solo al terminar.
3. Ninguna suite requiere secretos ni `wrangler login`; `BFP_API_TOKEN` de
   prueba se genera en memoria.
4. Sin estado compartido entre corridas: se borra `.wrangler/test-state` y
   `.wrangler/e2e-state` al inicio.
5. Sin dependencia de orden: los tests pueden correr aislados
   (`node --test tests/d1/api-p0.test.mjs` contra un server ya levantado).

Reproducción local:

```bash
npm install            # una sola vez (dev-frontend)
npm run build
npm run test:d1        # puerto 8789/8790, ~20–40 s de arranque
npm run test:e2e       # requiere `npx playwright install chromium` la 1.ª vez
```

## 5. Consecuencias y riesgos

- **Tiempo de arranque de wrangler:** workerd + bundle de Functions puede
  tardar 10–40 s por servidor (más en CI en frío). Mitigación: readiness con
  timeouts de 120 s (d1) y 240 s (e2e). Los dos servidores de d1-tests se
  levantan **en serie** y, si uno no queda listo, el orquestador reintenta una
  vez: dos workerd abriendo a la vez el mismo SQLite recién migrado pueden dar
  `SQLITE_BUSY` transitorio.
- **Puertos:** 8788–8790. Si un proceso queda vivo, el orquestador lo detecta
  y falla con mensaje explícito en lugar de probar contra el servidor
  equivocado. En CI los runners están aislados.
- **Instancia única:** `.wrangler/test-state` es compartido, así que
  `script/test-d1.mjs` toma una cerradura (`.wrangler/test-d1.lock` con PID,
  con detección de cerradura obsoleta) y falla con mensaje claro si otra
  corrida está activa. Nunca ejecutar dos suites d1 en paralelo en el mismo
  workspace (fue la causa de un fallo transitorio durante el desarrollo con
  varios agentes).
- **Windows:** terminar `workerd` requiere `taskkill /T /F` **sobre la raíz
  antes** de cualquier kill individual (si se mata primero el shell, los
  nietos `npx → wrangler → workerd` quedan huérfanos y retienen la base); está
  encapsulado en `killProcessTree` y se ejecuta siempre en `finally`/señales.
- **Deriva del contrato:** los tests fijan campos exactos (`db:"bfp-db"`,
  `auth:"abierto"|"bearer"`, `caudal_m3d`, 201/400/401/404). Si una
  implementación se aparta, el fallo es el hallazgo: se reporta al lead y se
  corrige el código (no el test) o se actualiza el contrato vía ADR.
- **Acoplamiento a wrangler 4.x:** el flag `--persist-to` y `--binding` están
  verificados con wrangler 4.162.0; una actualización mayor de wrangler debe
  re-ejecutar `npm run test:d1` antes de mergear.
- **Playwright:** primera ejecución en CI necesita `playwright install` (el
  job e2e lo hace; nunca `npm install` dentro de los tests).

## 6. Evidencia de la decisión (P0)

- `wrangler d1 migrations apply bfp-db --local --persist-to <dir>` (CI=1) aplica
  `0001_init.sql` sin prompt y crea el estado D1 local en `<dir>/v3/d1`.
- `wrangler pages dev dist --port <p> --persist-to <dir>` con el mismo `<dir>`
  ve las tablas migradas (health con consulta a `bfp_proyectos` → OK).
- `--binding BFP_API_TOKEN=` expone la variable como cadena vacía (modo
  abierto); `--binding BFP_API_TOKEN=<token>` expone el token (modo bearer).
- Dos instancias de `pages dev` concurrentes sobre el mismo `--persist-to`
  arrancan y responden (verificado en el entorno Windows del workspace).
