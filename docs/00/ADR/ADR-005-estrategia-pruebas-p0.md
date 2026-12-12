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

---

# Actualización P1 — captura, fixtures del Instructivo y verificación

- **Fecha:** 2026-12-12 · **Estado:** aceptado · **Ámbito:** fase P1
- **Contrato:** [`docs/00/API-P1.md`](../API-P1.md) · **ADR:** ADR-007, ADR-008
- La estrategia de P0 se conserva: las suites siguen sin framework adicional en
  API/D1 (node:test), Playwright para navegador y D1 emulada por wrangler con
  `--persist-to` limpio por corrida.

## 7. Fixtures normativos del Instructivo

- **Decisión:** las cifras de los tres ejemplos (`tests/fixtures/ejemplo1-quimica.json`,
  `ejemplo2-maquiladora.json`, `ejemplo3-central.json`) son **las Tablas 3–5 del
  Instructivo SRHDS** (§5–§7), sin corregir ni inventar valores:
  10/11/10 bloques, 19/21/18 corrientes, 800/640/9 850 m³/d, cierre exacto por
  bloque y global. Formato `{meta, proyecto, bloques, corrientes}`; las
  corrientes referencian bloques por `origen_bloque`/`destino_bloque` (código)
  para poder crearlos en dos fases.
- Cada corriente medida declara `fuente_dato` (R-5). La excepción «agua
  incorporada al producto» del Ejemplo 1 (96 m³/d de PRO-01, ADR-007 D5) se
  declara como `salida_sistema` con `destino_texto: "Producto — agua incorporada"`;
  los venteos del Ejemplo 3 y la evaporación/arrastre son `perdida_evap`; los
  retiros de EVA-02 son `retiro_lodos`.
- **Autocontrol:** `tests/support/fixtures.mjs` valida aritméticamente el
  fixture antes de usarlo (referencias, tipos, rótulos, fuente, cierre por
  bloque y global contra `meta`). Si una cifra se transcribe mal, falla con el
  detalle antes de tocar la API; el revisor independiente audita los mismos
  JSON contra el Instructivo.
- Los mismos JSON los consumen D1 (`tests/support/fixtures.mjs`) y E2E
  (`tests/e2e/support/fixtures.ts`): no hay cifras duplicadas.

## 8. API/D1 en P1 (node:test, sin framework)

- `tests/d1/api-p1.test.mjs` amplía la suite de P0 (que se mantiene) y corre en
  serie con ella (`--test-concurrency=1`): comparten el mismo servidor y las
  fixtures, así que se evita concurrencia entre archivos.
- Cobertura: migración 0002, contador persistente/no reutilización, histórico
  de códigos, `PREFIJO-00` rechazado, PUT/DELETE de bloques (código/categoría
  inmutables) y de corrientes, cascada de corrientes al borrar bloque,
  `fuente_dato`/`es_estimado`, caudal 0/negativo, rótulos R-7, reglas
  EVA/producto/venteos, advertencias I-01/A-08, `/verificar` de los tres
  fixtures, balance roto/justificado (|Δ%|, incluso negativo), recirculación y
  `exportable` sin responsable.
- **Evidencia de la migración 0002 sin SQL desde los tests:** tras aplicar las
  migraciones, `scripts/test-d1.mjs` vuelca el esquema real con
  `wrangler d1 execute ... --json` (tablas, columnas de `bfp_corrientes`,
  `bfp_contadores_codigo` y `bfp_codigos_historicos`, y `d1_migrations`) a
  `.wrangler/test-state-schema.json`; `BFP_TEST_SCHEMA_FILE` lo expone a la
  suite. El runner sigue hablando solo HTTP contra la API. El backfill desde
  datos de P0 se verificó al aplicar 0002 sobre la base remota existente
  (evidencia de arquitecto-d1); en CI la base nace limpia.
- Los tests siguen fijando el contrato: status y campos exactos; un fallo es un
  hallazgo que se reporta, no se «ablanda» la aserción.

## 9. Unitarias con Vitest (P1)

- `vitest.config.ts` (environment `node`, `include tests/unit/**/*.test.ts`) y
  script `npm run test:unit`; el job `d1-tests` lo ejecuta después de
  `npm run test:d1`.
- `tests/unit/bfpUnits.test.ts`: catálogo, factores exactos (1 L/s = 86.4,
  m³/h = 24, gpm = 5.45099296896), normalización `m³/d → m3/d`, redondeo a 6
  decimales, validación de caudales.
- `tests/unit/bfpGraph.test.ts`: 6 columnas fijas y orden por código; los tres
  fixtures (800/640/9 850, Δ=0); estados `ok/justificado/incumplido`; Δ%=0/2/5;
  excepción producto y EVA; recirculación una sola vez; A-03 (ciclo sin
  sumidero); advertencias I-01/A-08; `exportable` sin responsable.
- Se importan las entidades de `src/lib/api.ts` para construir filas como las
  de D1; no se replica la lógica del Worker (una sola fuente: `bfpGraph.ts`).
- **Descartado:** duplicar la suite de balance en Vitest y en node:test para el
  mismo cálculo; Vitest cubre el módulo puro y node:test la integración.

## 10. E2E de los tres ejemplos y captura manual

- `tests/e2e/p1-captura.spec.ts` carga cada fixture **por API** (mismos JSON),
  abre `/editar/:id/bloques` y `/editar/:id/corrientes`, verifica el número de
  filas, que el caudal canónico m³/d es visible y que el panel «Validación del
  BFD» muestra `BFD válido`, balance global y una fila por bloque (Δ=0).
- Escenario de captura manual: `/nuevo` → alta de proyecto → alta de bloque
  (código autogenerado) → dos corrientes (entrada externa y pérdida) → el panel
  queda válido y exportable. Todo se limpia por `DELETE` del proyecto en
  `finally`.
- Se mantiene el smoke de P0 (`tests/e2e/smoke.spec.ts`). Configuración:
  `webServer` = `node scripts/serve-local.mjs` (puerto 8788,
  `.wrangler/e2e-state`, `reuseExistingServer` solo local, `gracefulShutdown`
  SIGTERM en POSIX; en Windows Playwright mata el árbol).
- `tests/e2e/support/fixtures.ts` centraliza la carga por API y el borrado;
  las expectativas de conteo/caudal se derivan del propio fixture.

## 11. Criterios de aceptación P1 (`d1-tests` + `test:unit` + `e2e`)

1. `npm run test:d1` en verde: suite P0 + P1 (≥30 tests Worker/D1; objetivo 45+)
   sobre D1 local migrada 0001+0002.
2. `npm run test:unit` en verde: bfpUnits + bfpGraph (Vitest, environment node).
3. `npm run test:e2e` en verde: smoke P0 + los 3 fixtures + captura manual.
4. Sin secretos ni credenciales de Cloudflare; sin Supabase/HIDRIA.
5. Sin dependencia de orden: las suites D1 comparten estado por diseño pero se
   ejecutan en serie y limpian sus fixtures; cada describe es idempotente.
6. Reproducible en Windows y ubuntu-latest (Node 22 en CI), y en local con
   `npx playwright install chromium` una sola vez.

## 12. Riesgos P1 añadidos

- **Acoplamiento a la UI:** los E2E dependen de rutas (`/editar/:id/bloques`,
  `/editar/:id/corrientes`), labels y textos del panel de validación (ADR-008
  G2/G3). Un rediseño de P2 debe actualizar los selectores junto con la UI.
- **Tiempo de la suite:** cargar los 3 fixtures por API añade ~30 peticiones
  por ejemplo y el arranque de wrangler; los timeouts de readiness (120/240 s)
  y `timeout: 60 s` por test dejan margen suficiente en runners lentos.
- **Fixtures y revisor:** cualquier cambio en los JSON debe mantener la
  auditoría aritmética del revisor (ADR-008 G4); los tests de integridad de
  `tests/support/fixtures.mjs` fallan si el cierre por bloque/global se rompe.
- **Balance negativo:** la justificación aplica a |Δ%| (también Δ negativo),
  ratificado 2026-12-12; los tests cubren el caso simétrico con global cerrado.
- **`-00`:** los códigos válidos son `01–99`; el explícito `PREFIJO-00` se
  prueba como 400 y `/verificar` lo marcaría RB-BFP-2 si estuviera persistido.

---

# Actualización P2 — motor de dibujo, personalización y evidencia visual

- **Fecha:** 2026-12-12 · **Estado:** aceptado · **Ámbito:** fase P2
- **Contrato:** [`docs/00/API-P2.md`](../API-P2.md) · **ADR:** ADR-009
- La estrategia se mantiene: node:test para API/D1, Vitest para módulos puros,
  Playwright para navegador, D1 emulada por wrangler con `--persist-to` limpio.

## 13. `bfpLayout.ts` — pruebas unitarias de geometría (Vitest)

- Se prueba el módulo **puro** directamente (sin DOM ni Worker) con los tres
  fixtures del Instructivo convertidos a entidades de `src/lib/api.ts`
  (`tests/unit/bfpLayout.test.ts`). El contrato API-P2 §2 es la referencia.
- Cobertura: lienzo 1056×816; encabezado documental RB-BFP-13 y pie «Caudales
  en m³/d» (aunque la unidad de captura sea otra, R-1); seis columnas fijas y
  etiquetas 1·Captación…6·Evacuación; bloques en su columna, ordenados por
  código, dentro del lienzo y sin solapamientos; rutas ortogonales (cada
  segmento horizontal o vertical); entrada externa desde la izquierda al borde
  izquierdo del destino; salida de bloque por borde derecho→izquierdo; salida
  del sistema al borde derecho (con ~12 px para el marcador de flecha dentro
  del margen de 24); pérdidas hacia arriba; retiros hacia abajo; recirculación
  `dashed` (caso sintético, porque los ejemplos del Instructivo no traen
  recirculación) y resto sin dashed; etiquetas con caudal «m³/d» y rótulos R-7;
  EVA en la columna 6; `fontSize ≥ 9`; determinismo (misma entrada → mismo
  `LayoutBFD`); personalización (color de línea, `rx`/sombra, fuente y color de
  fuente) y defaults exactos (negro/recto/Arial/negro/auto); la información
  obligatoria se conserva con cualquier diseño (RB-BFP-17).
- Se evita duplicar la lógica de layout en los tests: se comprueban invariantes
  geométricas y de contrato, no posiciones mágicas (salvo las anclas exigidas:
  bordes de bloque/lienzo y direcciones).
- **Desviación declarada:** el contrato dice «hasta el borde derecho del
  lienzo»; la implementación termina en `1056−12` para que quepa la punta de
  flecha (dentro del margen de 24). El test acepta `[1044, 1056]` y verifica
  que el último segmento es horizontal.

## 14. API `/diseno` y migración 0003 (node:test)

- `tests/d1/api-p2.test.mjs`: GET defaults (`guardado:false` y parámetros
  neutros exactos); PUT válido (`guardado:true`, `actualizado_en`, parámetros
  devueltos); GET tras PUT; upsert que reemplaza el diseño; aislamiento por
  proyecto; 400 por hex inválido (línea y fuente), estilo/fuente/tamaño fuera
  de catálogo, campo extra, cuerpo incompleto y JSON malformado; 404 de
  proyecto inexistente (GET y PUT); 405 con `Allow` para POST/DELETE/PATCH.
- La evidencia de la migración 0003 se obtiene del mismo volcado de esquema D1
  que P1 (`scripts/test-d1.mjs` → `BFP_TEST_SCHEMA_FILE`), ampliado con
  `pragma_table_info('bfp_disenos')`: el test comprueba que 0003 está aplicada
  y que la tabla tiene `id`, `proyecto_id`, `parametros`, `created_at`,
  `updated_at`. El runner sigue hablando solo HTTP contra la API.
- El JSON malformado se envía con `rawBody` (el cliente de tests no serializa).

## 15. E2E captura → personalizar → dibujo (Playwright)

- `tests/e2e/p2-dibujo.spec.ts`: carga el fixture completo de química por API
  (800 m³/d, 10 bloques), navega de `/editar/:id/corrientes` a
  `/personalizar/:id`, cambia color de línea (`#1FA97A`), estilo redondeado y
  fuente Georgia comprobando que la vista previa cambia; guarda; abre
  `/diagrama/:id` y verifica el SVG (`[data-testid="bfd-svg"]`), 10 bloques con
  `[data-codigo]`, etiquetas de caudal m³/d y externas, EVA al final y el
  diseño aplicado (color/fuente); recarga y comprueba que persiste (PUT).
- Se añade un proyecto sintético con `recirculacion` para verificar el trazo
  discontinuo (`[data-tipo-corriente="recirculacion"]` con `stroke-dasharray`),
  porque los fixtures del Instructivo no incluyen recirculación.
- Los cambios de UI de P2 (nuevo paso Personalizar/Diagrama, badge, enlaces)
  exigen actualizar selectores de P1 **en el mismo PR**; se revisan
  `tests/e2e/smoke.spec.ts` y `tests/e2e/p1-captura.spec.ts`.

## 16. Evidencia visual de los 3 ejemplos (`scripts/evidencias-p2.mjs`)

- Script local (no CI, no commitea): levanta `wrangler pages dev dist` con D1
  local migrada, carga los 3 fixtures por API, abre `/diagrama/:id` con el
  diseño por defecto y guarda en `.tmp/evidencias-p2/`:
  - `ejemploN.svg` — `outerHTML` del SVG generado, y
  - `ejemploN.png` — screenshot del elemento `[data-testid="bfd-svg"]` con
    1056×816 CSS y `deviceScaleFactor: 2` → **2112×1632 px**, verificados
    leyendo la cabecera IHDR del PNG (sin dependencias de imagen).
- El script fuerza el tamaño CSS del SVG a 1056×816 antes de capturar (el
  componente es responsive) y comprueba que el SVG contiene al menos un
  `data-codigo` por bloque y rótulos «m³/d».
- **Legibilidad (H-01/H-02 del dictamen P2):** con `getBBox` y
  `getPointAtLength` (muestreo cada 2 px), el script mide por fixture y escribe
  en `solapes.json`: etiqueta↔bloque, etiqueta↔etiqueta, etiqueta↔banda de
  columnas, etiquetas fuera del lienzo, **etiqueta↔línea** (margen 2.5 px) y
  **asociación etiqueta↔corriente** por `data-corriente-id` (distancia a la
  polilínea propia ≤16 px y estrictamente menor que a cualquier ajena). El
  script devuelve **exit 1** si cualquiera de esas métricas no es 0; en la
  corrida final los 3 fixtures dieron 0/0 (sin roces que justificar).
- Los archivos los copia el supervisor a `reports/evidencias/`; el revisor los
  coteja con las Figuras 2–4 del Instructivo (ADR-009 §L6) y el dictamen P2.

## 17. Criterios de aceptación P2

1. `npm run test:unit` en verde incluyendo `bfpLayout` (31 pruebas, con
   legibilidad 0/0: solapes, cruces etiqueta↔línea y asociación).
2. `npm run test:d1` en verde incluyendo `api-p2` (migración 0003, `/diseno`).
3. `npm run test:e2e` en verde incluyendo el flujo captura→personalizar→dibujo
   y el smoke/P1 ajustados.
4. `node scripts/evidencias-p2.mjs` genera 3 SVG + 3 PNG 2112×1632 y devuelve
   exit 0 solo si `solapes.json` reporta 0 en las 6 métricas de legibilidad.
5. Sin P3/R2 adelantados; sin secretos; CI 4/4 (mismos jobs).

## 18. Riesgos P2 añadidos

- **Selectores de UI:** P2 modifica el flujo de pasos y añade pantallas; los
  E2E de P1 dependen de labels/rutas. Mitigación: actualizarlos en el mismo PR
  y mantener `data-*` estables (`data-testid`, `data-codigo`,
  `data-tipo-corriente`).
- **Captura de evidencia:** el SVG responsive debe forzarse a 1056×816 CSS
  antes del screenshot; si la UI cambia el `data-testid` o el contenedor, el
  script falla con mensaje claro (no genera evidencia silenciosa incorrecta).
- **Densidad de etiquetas:** con 21 corrientes (Ejemplo 2) el layout puede
  reducir el texto; los tests exigen ≥9 px pero la legibilidad fina la valida
  el revisor sobre el PNG.
- **Migración 0003:** si se olvida aplicarla, `api-p2` falla en el volcado de
  esquema y en `/diseno`; no hay omisión silenciosa.
- **Desviación borde derecho:** documentada en §13; si el responsable exige el
  borde exacto, se ajusta `X_SALIDA_DERECHA` y el test.

---

# Actualización P3 — checklist §8.1, candado y exportación

- **Fecha:** 2026-12-12 · **Estado:** aceptado · **Ámbito:** fase P3
- **Contratos:** [`docs/00/API-P3.md`](../API-P3.md) y
  [`ADR-010`](ADR-010-verificacion-exportacion-p3.md) §C1–C5
- Norma: Instructivo SRHDS §3.7 (entrega PDF + editable + tabla) y §8.1
  (Tabla 6, 10 puntos). P3 no añade migraciones ni toca el CRUD validado.

## 19. Checklist de 10 puntos (Vitest, módulo puro)

- `tests/unit/bfpChecklist.test.ts` prueba `evaluarChecklist(proyecto, bloques,
  corrientes, verificacion)` y `motivosNoExportable(...)` de
  `src/lib/bfpChecklist.ts` (módulo puro compartido con la API), sin DOM.
- Orden y textos oficiales de la Tabla 6; `estado ∈ pasa|falla|manual|no_aplica`;
  `automatico` verdadero salvo 7 y 9; `detalle` verificable no vacío.
- Los 3 fixtures devuelven `[pasa,pasa,pasa,pasa,pasa,pasa,manual,pasa,manual,pasa]`
  (8 pasa / 0 falla / 2 manual / 0 no_aplica). El punto 3 es `pasa` con aviso
  I-01 (nombres de 1 palabra o >5, R-8), nunca `falla`.
- **Honestidad de alcance (ratificada):** los detalles de los puntos 1 y 4
  declaran que la exhaustividad es sobre lo capturado/declarado (el modelo no
  puede afirmar «todas las corrientes/salidas»), y el punto 10 indica que el
  PDF/formato editable se materializan **al exportar**. Se prueba con regex y
  con aserciones negativas sobre «todas las…».
- Casos de fallo: sin `frontera_sistema` (punto 1), sin entrada/salida externa
  (punto 1), bloque sin entrada/salida (punto 4), balance incumplido (punto 6),
  medido sin `fuente_dato` y estimado sin `metodo_estimacion` (punto 8),
  categoría fuera de 1–6 (punto 2), código duplicado (punto 3) y sin
  responsable (punto 10). `valido` del grafo se conserva aunque falle el
  checklist; los puntos 7 y 9 permanecen `manual` siempre (la declaración en la
  UI solo habilita exportar, R-6).
- `motivosNoExportable`: códigos del contrato (`sin_responsable`,
  `balance_incumplido`, `hallazgos_error`, `sin_datos`, `checklist_falla`);
  los 3 fixtures con responsable no tienen motivos; sin responsable aparece
  `sin_responsable`; balance roto aparece `balance_incumplido`; fallo de
  checklist aparece `checklist_falla`.

## 20. `/verificar` extendido y candado (node:test)

- `tests/d1/api-p3.test.mjs`: los 3 fixtures por API verifican que la respuesta
  P1/P2 se conserva (`valido`, `exportable`, `grafo`, `bloques`,
  `balance_global`, `hallazgos`, `advertencias`) y se añaden `checklist`,
  `resumen_checklist` (8/0/2/0) y `motivos_no_exportable` (vacío en fixtures).
- Casos de candado por API: sin responsable → `valido=true`,
  `exportable=false`, punto 10 falla y motivo `sin_responsable`; balance roto →
  `valido=false`, `exportable=false`, punto 6 falla y motivo
  `balance_incumplido`; sin frontera → punto 1 falla y motivo
  `checklist_falla`; proyecto vacío → checklist completo y no exportable.
- No hay migración nueva: `api-p3` reutiliza el volcado de esquema existente
  (0001–0003) sin cambios.

## 21. E2E de exportación y candado (Playwright)

- `tests/e2e/p3-exportar.spec.ts`: con el fixture de química (800 m³/d, 10
  bloques) abre `/diagrama/:id`, comprueba `BalancePanel` y `ChecklistPanel`
  (10 puntos, 2 manuales con casilla de declaración), marca las declaraciones y
  descarga PNG/PDF/JSON interceptando el evento `download`:
  - PNG: nombre `{slug}_BFD_2026_v1.png` y dimensiones **2112×1632** (cabecera
    IHDR del buffer).
  - PDF: cabecera `%PDF`, y control documental verificable en el texto/estructura
    generada por jsPDF (si el stream va comprimido, se valida cabecera/tamaño y
    el contenido se coteja en la evidencia).
  - JSON: parseable con `meta.formato='snapflowh2o-bfd-json'`,
    `meta.version_formato`, `meta.control_documental`, `proyecto`, `diseno`,
    `bloques`, `corrientes` y `verificacion` completa (incl. checklist).
- Candado en UI: proyecto sin responsable, balance roto y manuales sin declarar
  → botones de exportación deshabilitados y motivo visible; marcar las
  declaraciones no cambia los estados `manual` del checklist, solo habilita la
  exportación.
- Los selectores P1/P2 se actualizan en el mismo PR si la UI P3 los rompe
  (`data-*` estables).

## 22. Evidencia de muestra P3 (`scripts/evidencias-p3.mjs`)

- Script local (no CI, no commitea): levanta `wrangler pages dev` con D1 local,
  carga los 3 fixtures por API, abre `/diagrama/:id`, marca manuales y descarga
  en `.tmp/evidencias-p3/`: `ejemploN.png`, `ejemploN.pdf`, `ejemploN.json` con
  el diseño por defecto (PNG 2112×1632 verificado por IHDR).
- **Evidencia de candado:** además genera capturas de los estados bloqueados
  `candado-sin-responsable.png`, `candado-balance-roto.png` y
  `candado-manuales-sin-declarar.png`, mostrando botones deshabilitados y el
  motivo exacto. El supervisor las copia a `reports/evidencias/P3-*`; el
  revisor las coteja con §3.7/§8.1/ADR-010.
- Validaciones del script: JSON parseable con `meta.formato`,
  `control_documental` y `checklist`; PDF empieza por `%PDF` (y contiene la
  cadena de control si jsPDF no comprime el stream); PNG con dimensiones
  exactas. El script devuelve exit code ≠0 si alguna validación falla.

## 23. Criterios de aceptación P3

1. `npm run test:unit` en verde incluyendo `bfpChecklist` (10 puntos, 3
   fixtures, fallos y motivos).
2. `npm run test:d1` en verde incluyendo `api-p3` (`/verificar` extendido y
   candado) sin regresiones P0–P2.
3. `npm run test:e2e` en verde incluyendo exportación PNG/PDF/JSON y candado.
4. `node scripts/evidencias-p3.mjs` genera 3 PNG/PDF/JSON + 3 capturas de
   candado en `.tmp/evidencias-p3/` y termina con exit 0.
5. Sin P4/R2 adelantados; sin migraciones nuevas; sin secretos; CI 4/4.

## 24. Riesgos P3 añadidos

- **PDF en Playwright:** jsPDF genera el PDF en el navegador; la descarga se
  captura con el evento `download` y se valida cabecera/tamaño. La extracción
  de texto del PDF comprimido no es fiable sin dependencias extra, por lo que
  el contenido documental se valida en el JSON y en la evidencia que revisa el
  revisor.
- **Candado y declaraciones:** la declaración de los puntos 7 y 9 es estado de
  UI; no altera el API ni convierte `manual` en `pasa`. Los E2E prueban ambos
  lados (bloqueado sin declarar, habilitado al declarar).
- **Evidencia de candado:** depende de los textos/data-* de la barra de
  exportación; si la UI cambia, el script falla con mensaje claro.
- **Descargas en CI:** los E2E usan `page.waitForEvent('download')` y leen el
  buffer; no se persisten archivos en el repo.
- **Sin migración:** si apareciera una migración nueva en P3, `api-p3`/ADR-010
  lo considerarían una desviación (P3 solo añade checklist y exportación).

## 25. Resultados de la corrida P3 (incluye ronda de veto H-01..H-04)

- `npm run test:unit` → **89/89** (bfpUnits 16 · bfpGraph 23 · bfpChecklist 19 ·
  bfpLayout 31).
- `npm run test:d1` → **99/99** (P0–P2 + `api-p3`: 3 fixtures con checklist
  8/0/2/0, honestidad de detalles 1/4/10, punto 3 con I-01, y candado con la
  semántica H-01 `exportable = valido && responsable && motivos vacíos`:
  checklist-only falla con responsable ⇒ `exportable=false` +
  `checklist_falla`; sin responsable / balance roto ⇒ false; fixtures ⇒ true).
- `npm run test:e2e` → **14/14** (P0–P2 + `p3-exportar` **4/4**: exportación
  PNG `Industria_Quimica_Ejemplo_BFD_2026_v1.png` 2112×1632 por IHDR, PDF
  `%PDF` con ≥2 páginas/control/tabla R-3, JSON `snapflowh2o-bfd-json` 1.0 con
  checklist; candado sin responsable, balance roto y **checklist-only**
  (H-01: botones deshabilitados antes y después de declarar los manuales, sin
  descarga); el flujo P1 manual declara `frontera_sistema` para que el BFD
  siga siendo exportable con el nuevo candado).
- `node scripts/evidencias-p3.mjs` → **exit 0** con
  `.tmp/evidencias-p3/ejemplo{1,2,3}.{png,pdf,json}` (PNG 2112×1632, PDF 2
  páginas cada uno, JSON con checklist/resumen), **capturas H-04**
  `balance-ejemploN.png` y `checklist-ejemploN.png` (10 puntos, 2 manuales,
  casillas marcadas), las 3 de candado y `resumen.json` con conteos del
  checklist. El supervisor las copia a `reports/evidencias/P3-*`.
- `python scripts/validar-pdf-p3.py` (pypdf) → **3/3 OK**: página 1 con un
  solo control documental y un solo pie «Caudales en m³/d» (H-03), encabezados
  «Delta m³/d» y «|Delta %|» en las páginas de tabla (H-02), control y
  numeración en todas las páginas y nota de alcance declarativa al final.
- `npm run lint` → exit 0. Sin workerd, puertos ni locks al terminar.

## 26. Riesgos reales observados en la corrida P3

- **Arranque de wrangler en Windows:** en una corrida concurrente con otro
  agente, `pages dev` devolvió 404 transitorio a una ruta SPA
  (`/diagrama/3`); reintentar con estado limpio la dejó en verde. Los E2E usan
  `reuseExistingServer` solo en local y el runner de d1 tiene cerradura; en CI
  los runners están aislados. Si aparece, es entorno, no producto.
- **Descargas Playwright:** `download.path()` es asíncrono en Playwright
  1.66; el spec espera la promesa y lee el buffer (PNG por IHDR, PDF por texto
  latino, JSON parseado).
- **PDF:** el cuerpo del BFD va como JPEG y el control/pie son texto; por eso
  la validación fina usa `pypdf` (`scripts/validar-pdf-p3.py`) y no solo el
  buffer latino. Si jsPDF comprimiera los streams, el script pypdf sigue
  extrayendo texto.
- **Cambio de candado H-01:** cualquier UI/flujo que asuma
  `exportable = valido && responsable` debe declarar `frontera_sistema` y
  revisar el checklist; el E2E P1 manual se actualizó por eso.
- **Evidencia de candado/paneles:** depende de los `data-testid` y textos de la
  barra de exportación y de los paneles; el script falla con mensaje claro si
  cambian.
- **Selección de dependencia:** jsPDF ^4.2.1 la instala dev-frontend (único
  `npm install`); CI usa `npm ci` (warning ERESOLVE wrangler↔vitest existente,
  no bloqueante).

---

# Actualización P4 — cierre final (PWA, paleta, presets, importación)

- **Fecha:** 2026-12-12 · **Estado:** aceptado · **Ámbito:** fase P4 (final)
- **Contratos:** [`docs/00/API-P4.md`](../API-P4.md) y
  [`ADR-011`](ADR-011-cierre-p4.md) §D1–§D5
- Norma: Instructivo SRHDS §3.7/§8.1; no se reabre A-02b, ADR-004 v1.3 ni el
  checklist/candado P3. P4 no deja deudas declaradas dentro del alcance.

## 27. D1 P4 — presets, exportación 1.1 e importación (`api-p4`)

`tests/d1/api-p4.test.mjs` cubre contra la API real (D1 emulado):

- **Presets** (`/api/disenos`): GET/listado ordenado, POST con `proyecto_id`
  NULL (2 presets), parámetros inválidos → 400, DELETE solo presets (204/404) y
  comprobación de que **el diseño de proyecto no se borra** por esa ruta.
- **Exportación** `GET /api/proyectos/:id/exportar`: `snapflowh2o-bfd-json`
  **1.1**, control documental, proyecto con versión, bloques/corrientes,
  diseño guardado, contadores con MAX por prefijo, históricos vivos y
  verificación completa con checklist/motivos; 404 si no existe.
- **Importación** `POST /api/proyectos/importar`: 1.1 preserva
  versión/contadores/histórico y produce un proyecto **nuevo** con dominio
  idéntico (normalizado sin ids/timestamps); 1.0 reconstruye contadores
  (MAX por prefijo) e histórico desde los códigos vivos y documenta la
  degradación; doble import del mismo JSON ⇒ dos proyectos con dominio
  idéntico; errores (formato, versión, código, caudal, categoría, FK rota,
  duplicado y JSON malformado) devuelven 400 y **no dejan proyectos
  parciales**.
- **Regresión P0–P3**: health, CRUD, `/diseno`, `/verificar` (checklist
  8/0/2/0) y `/api/disenos` siguen respondiendo; `api-p2` se actualiza al
  esquema 0004 (`nombre`, `proyecto_id` nullable) sin perder 0003.

## 28. Unit P4 — paleta final y PWA

- `tests/unit/paleta.test.ts`: valores oficiales de marca e institucional,
  las 6 categorías RB-BFP-17, `bfpLayout` re-exporta la misma paleta (sin
  copias divergentes) y **contraste WCAG 2.1 ≥4.5:1** (negro sobre relleno de
  cada categoría, blanco sobre la banda vino y sobre cada borde); se comprueba
  la fórmula (21:1, 1:1, simetría) y el fondo institucional.
- `tests/unit/manifest-pwa.test.ts`: manifiesto instalable (name/short_name,
  `display: standalone`, id/scope/start_url `/`, tema `#611232`, fondo
  `#F7F4F5`, iconos 192/512 `any`+`maskable` con PNG de tamaño real),
  `index.html` enlaza manifiesto/tema, `sw.js` v3 (precache shell +
  `sw-assets.json` + fuentes DejaVu, `skipWaiting`/`claim`, navegación
  network-first con fallback a `/` y `/api/*` fuera de caché), fuentes con
  licencia y, si existe el build, `dist/sw-assets.json` con los assets
  hasheados.

## 29. E2E P4 y evidencias

- `tests/e2e/p4-pwa.spec.ts`: manifiesto/iconos, SW v3 registrado y
  controlando la página, **offline real** con `context.setOffline(true)`
  (recarga de `/` y ruta SPA profunda `/nuevo`, `/api/*` no cacheado) y vuelta
  online. La instalación (prompt) no es automatizable en headless; se
  comprueban sus criterios y se documenta.
- `tests/e2e/p4-flujo-completo.spec.ts`: captura (fixture Instructivo) →
  Personalizar con paleta institucional → diagrama → checklist → declarar 7/9
  → exportar PNG 2112×1632, PDF con DejaVu incrustada (`DejaVuSans`,
  `/ToUnicode`, ≥2 páginas) y JSON 1.1 con contadores/histórico/checklist;
  persistencia del diseño tras recargar.
- `tests/e2e/p4-importar-presets.spec.ts`: importación JSON 1.1 por la UI
  (crea proyecto nuevo, abre su diagrama, re-exportable) + error claro con
  archivo ajeno; presets: crear en Personalizar con acento vino, aplicar y
  guardar, usarlo como **diseño inicial** en el alta y comprobar persistencia,
  eliminar y desaparecer del listado.
- `scripts/evidencias-p4.mjs`: los 3 fixtures con paleta/fuente finales
  (PNG/PDF/JSON), capturas Balance/Checklist, PWA online y **offline**, preset
  aplicado, importación y **H-07** (`candado-checklist-only.png` bloqueado);
  `resumen.json`. La validación fina de PDF usa `scripts/validar-pdf-p4.py`
  (pypdf): DejaVu incrustada, Δ/acentos reales, un solo control/pie en página
  1, tabla/control/numeración y ≤3 MB. Las muestras P3 se regeneran porque el
  PDF/paleta cambia (el supervisor las copia a `reports/evidencias/P3-*` y
  `P4-*`).
- Los selectores P0–P3 se actualizan en el mismo ciclo: P1 manual declara
  `frontera_sistema` (candado H-01) y los E2E P4 usan `exact: true` donde la
  UI añade botones con texto solapado («Guardar diseño» vs «Guardar diseño
  actual como preset»).

## 30. Criterios de aceptación P4

1. `npm run test:unit` en verde incluyendo `paleta` y `manifest-pwa`.
2. `npm run test:d1` en verde incluyendo `api-p4` y sin romper P0–P3.
3. `npm run test:e2e` en verde incluyendo PWA/offline, flujo completo e
   importación/presets.
4. `node scripts/evidencias-p4.mjs` genera `.tmp/evidencias-p4/` con 3
   PNG/PDF/JSON, capturas PWA/offline/presets/importación/H-07 y `resumen.json`;
   `python scripts/validar-pdf-p4.py` valida los 3 PDF con pypdf.
5. Sin migraciones distintas de 0004; sin secretos; CI 4/4; producción
   `https://hidria-bfp.pages.dev` con smoke de `/` y `/api/health`.

## 31. Riesgos P4 añadidos

- **Offline real en CI:** depende de que el build incluya `sw-assets.json` y de
  que Playwright soporte `context.setOffline`; el E2E limpia el estado del SW
  por contexto y falla con mensaje claro si el shell no carga sin red.
- **PDF Unicode:** con DejaVu incrustada el texto va codificado; la validación
  robusta es pypdf (`Δ`/acentos, `/FontFile2`), no el buffer latino. El
  fallback ASCII solo se usa si la fuente no carga y queda documentado.
- **Presets/importación:** son datos de terceros; el Worker valida todo y no
  ejecuta nada del JSON. La UI de presets depende del DOM (`presets-empresa`,
  `preset-inicial`); el script/test falla con mensaje claro si cambia.
- **Doble import / idempotencia:** se compara el dominio normalizado (sin ids
  ni timestamps); cualquier campo nuevo debe añadirse a esa normalización para
  no dar falsos positivos/negativos.
- **Concurrencia local en Windows:** igual que en fases anteriores, dos
  `page dev`/E2E a la vez pueden provocar races de D1 local; ejecutar en serie
  con estado limpio (el supervisor integra así).
