# Reporte de fase — P1 · SnapFlowH2O (App del Diagrama de Bloques de Agua · MD-OHI)

**Equipo:** `bfp_coding_team` (agentes autónomos DeepSeek Harness) · **Fase:** P1 — «Modelo de datos + tablas»
**Fecha de cierre:** 2026-12-12 · **Documento rector:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 · **Normativo:** `docs/00/Instructivo-BFD-SRHDS.pdf` (DA-BFP-1)
**Modelo:** DeepSeek-V4.1-Flash-1017 (harness `deepseek-flash`); **prohibido GLM — no se utilizó**.

---

## 1. Resumen ejecutivo

P1 quedó **cerrada y verificada**: migración D1 0002 aplicada (local y remota), CRUD anidado completo,
validaciones del Instructivo, motor `bfpGraph` + endpoint `/verificar` (subconjunto P1), UI de captura
(proyecto, bloques, corrientes, validación) y pruebas con los tres ejemplos del Instructivo.

- **Commit de cierre en `main`:** `2574173a201f3f5469f09b0164872198eec8d931` (squash merge del PR #4).
- **CI en `main`:** run `49016181484` → `build` ✅ `lint` ✅ `d1-tests` ✅ `e2e` ✅ (4/4).
- **CI en la rama `p1/captura-bfd`:** runs `49015183537` (código, `db4359c`), `49016000603` (push docs),
  `49016005313` (PR, `8b4e03e`) → **success 4/4**.
- **Dictamen independiente:** `docs/00/P1-dictamen.md` v1.0 — **SIN VETO** (`revisor-especificaciones`);
  P1-01…P1-13 conformes, P1-14 conforme parcial por este reporte (H-02, cerrado aquí).
- **Ratificaciones del responsable (2026-12-12) implementadas:** ADR-004 v1.2 (R-1…R-9 y A-01…A-14),
  enmienda ADR-001 (`database_id` literal se mantiene), H-03/H-04/H-06 corregidos.
- **Pruebas:** 72 Worker/D1 (mínimo exigido: 30), 39 unitarias Vitest, 7 E2E Playwright con los 3 fixtures
  (química 800, maquiladora 640, central 9,850 m³/d).
- **Sin secretos en el repo** (`database_id` es identificador público ratificado; `account_id`/tokens fuera).
  **Sin Supabase ni recursos HIDRIA.** **No se inició P2/P3.**

### Constitución del equipo (TEAM.md §2 — 7 roles, modelo único DeepSeek-V4.1-Flash-1017)

| Agente | Rol | Aporte en P1 |
|---|---|---|
| **supervisor** (`lead`) | Coordinación y cierre | Contrato API-P1, ADR-007/008, enmienda ADR-001, integración, CI, PR/squash, reporte y suspensión |
| **arquitecto-d1** | Base de datos | Migración 0002 (contador/histórico/`fuente_dato`), aplicada local+remoto, enmienda ADR-002 |
| **dev-frontend** | UI | Router, ProjectForm, BlocksTable, StreamsTable, ValidationPanel, H-06, dependencias |
| **dev-worker** | API | CRUD anidado, contador atómico, validaciones, `bfpGraph.ts`, `/verificar` |
| **qa-tester** | Calidad | 3 fixtures del Instructivo, 72 tests D1, 39 unit, 7 E2E, orquestadores |
| **revisor-especificaciones** | Fidelidad normativa | ADR-004 v1.2 (ratificación + A-02b), auditoría independiente de fixtures, dictamen SIN VETO |
| **devops** | CI/CD | `tsconfig.functions.json` (H-04), CI 4/4 con unit tests, H-03, README/CI.md |

---

## 2. Estado por objetivo de P1

| # | Objetivo P1 | Estado | Evidencia |
|---|---|---|---|
| 0a | Ratificar ADR-004 (R-1…R-9, A-01…A-14) e implementar | **Completado** | ADR-004 v1.2; implementación trazada en §10; A-02b documentada |
| 0b | Enmienda ADR-001: `database_id` literal permanece | **Completado** | `wrangler.toml` con `database_id`; ADR-001/ADR-002 enmendados; comentario corregido |
| 0c | H-03 v2.0→v2.1; H-04 type-check functions; H-06 SW precachea `/` | **Completado** | Ver §6 |
| 1 | Migración 0002: contador persistente por categoría + no reutilización + `fuente_dato` | **Completado** | `migrations/0002_*.sql`; aplicada local y remota; tests contador/histórico |
| 2 | Backend CRUD anidado completo (PUT/DELETE proyectos, bloques, corrientes) y validaciones del Instructivo | **Completado** | `functions/.../[codigo].ts`, `/[corrienteId].ts`, `validar-*`; 53 tests P1 |
| 3 | `bfpGraph.ts` (6 columnas + balance por bloque) y validación | **Completado** | `src/lib/bfpGraph.ts`; `POST /verificar`; 23 tests unit + E2E |
| 4 | UI de captura React (datos generales, BlocksTable, StreamsTable), sin drag-and-drop | **Completado** | `src/pages/*`, `src/components/*`; 7 E2E (3 fixtures + flujo manual) |
| 5 | Pruebas: ≥30 Worker/D1; E2E con los 3 fixtures verificando balances y reglas | **Completado** (72 D1, 39 unit, 7 E2E) | `tests/`; CI jobs `d1-tests` y `e2e` verdes |

---

## 3. Evidencias técnicas

### 3.1 Repositorio y gobierno

- Repo público `github.com/horaciomartinez-svg/hidria-bfp`; rama por defecto `main`; ruleset `proteccion-main`
  activo (deletion, non_fast_forward, `build`/`lint`/`d1-tests`/`e2e`, sin bypass) — verificado en P0 y mantenido.
- PR #4 «P1: migración 0002, CRUD completo y validaciones, bfpGraph/verificar, UI de captura y pruebas»,
  squash por el supervisor; sin force push; sin cambios de settings en P1.
- Observación: en el PR aparece además un check «Cloudflare Pages» (integración externa de la cuenta) que
  pasó; no forma parte del CI 4/4 ni requiere secretos del repo. No se modificó esa integración.

### 3.2 D1 y migración 0002

- `migrations/0002_contadores_y_fuente_dato.sql` (aditiva): `ALTER TABLE bfp_corrientes ADD COLUMN fuente_dato TEXT`;
  `bfp_contadores_codigo` (PK `(proyecto_id, prefijo)`, CHECK prefijo/0–99, FK CASCADE);
  `bfp_codigos_historicos` (PK `(proyecto_id, codigo)`, FK CASCADE); backfill idempotente desde `bfp_bloques`.
- **Aplicada local y remota** con `wrangler d1 migrations apply bfp-db`; remoto: 6 comandos, `d1_migrations`
  con 0001+0002, `PRAGMA table_info(bfp_corrientes)` termina en `fuente_dato TEXT`, PK/FK correctas.
- Contador verificado con batch transaccional D1 (INSERT OR IGNORE + UPDATE + SELECT); D1 soporta `RETURNING`
  (no fue necesario); `batch()` revierte ante CHECK 0–99. Borrar bloque no decrementa contador ni histórico;
  borrar proyecto cascadea ambos.
- `wrangler.toml` conserva `database_id` literal (identificador público, exigido por Pages); `account_id`
  y tokens siguen fuera del repo (enmienda ADR-001).

### 3.3 API P1

- Rutas nuevas: `PUT/DELETE /api/proyectos/:id/bloques/:codigo` (código/categoría inmutables; DELETE en batch
  borra corrientes que referencian el bloque y conserva el histórico); `PUT/DELETE /api/proyectos/:id/corrientes/:id`
  (PUT revalida todo el `CorrienteInput`); `POST /api/proyectos/:id/verificar` (grafo, balance, hallazgos,
  advertencias, `valido`, `exportable`).
- Validaciones: `caudal > 0`; medido exige `fuente_dato`, estimado exige `metodo_estimacion`; coherencia por tipo;
  `salida_sistema`/`retiro_lodos` solo desde EVA (excepción normativa A-02b: producto/agua incorporada, Ejemplo 1);
  `perdida_evap` = toda salida atmosférica (evaporación, arrastre, venteos, vapor); rótulos externos R-7;
  consecutivos 01–99; `-00` rechazado; advertencias I-01/A-08 no bloqueantes.
- Balance: Δ% = |Σentradas − Σsalidas| / Σentradas × 100 (A-04); `ok` (Δ=0) / `justificado`
  (0<|Δ%|<5 con `justificacion_balance`) / `incumplido` (|Δ%|≥5, sin justificación o sin entradas);
  recirculación excluida del global y contada una vez por bloque (self-loop excluido); rutas internas:
  error solo si dead-end sin salida o ciclo (A-03 ratificada).

### 3.4 Pruebas ejecutadas (local y CI)

| Suite | Resultado | Evidencia |
|---|---|---|
| `npm run build` | EXIT 0 (app + vite config + **functions** + vite build, 55 módulos) | CI job `build` success |
| `npm run lint` | EXIT 0 | CI job `lint` success |
| `npm run test:d1` | **72/72 pass** (19 P0 + 53 P1, 12 suites) | CI job `d1-tests` success |
| `npm run test:unit` | **39/39** (bfpUnits 16 + bfpGraph 23) | CI `d1-tests` (paso test:unit) success |
| `npm run test:e2e` | **7/7** (3 fixtures por API + validación UI, captura manual UI, 3 smoke P0) | CI job `e2e` success (10.6 s) |
| Fixtures | 10/11/10 bloques; 19/21/18 corrientes; **800/640/9,850 m³/d**; Δ=0 por bloque y global | Auditoría independiente del revisor: 0 errores |
| Esquema remoto | 0001 + 0002; 5 tablas `bfp_*`; `fuente_dato` presente | Verificación API/CLI del arquitecto |

### 3.5 UI de captura y PWA

- Rutas: `/`, `/nuevo`, `/editar/:id`, `/editar/:id/bloques`, `/editar/:id/corrientes` (react-router-dom 7);
  sin drag-and-drop (RB-BFP-16). Marca SnapFlowH2O y PWA de P0 conservadas.
- ProjectForm (datos generales; unidad de captura ≠ unidad del documento, R-1/D-03; responsable marcado
  como requisito de exportable R-4); BlocksTable (código autogenerado, edición, `justificacion_balance`,
  borrado con advertencia de cascada/no reutilización); StreamsTable (conversión en línea 1 L/s = 864 m³/d,
  reglas R-7, estimado/método, medido/`fuente_dato`); ValidationPanel (balance global y por bloque,
  hallazgos, advertencias, badges válido/exportable).
- E2E verificado en Chromium real contra `wrangler pages dev` con migraciones 0001+0002, 0 errores de consola.
- H-06: `public/sw.js` precachea `'/'` (`ENTRADA_APP`) y ya no `'/index.html'`; fallback de navegación
  usa la misma entrada.

---

## 4. ADRs de la fase

| ADR | Tema | Estado |
|---|---|---|
| ADR-001 (enmendado) | Bootstrap/entorno + **enmienda 2026-12-12: `database_id` literal permanece** | Aceptado |
| ADR-002 (actualizado) | Migración D1 P0 + §9 «Actualización 2026-12-12» (enmienda database_id + migración 0002) | Aceptado |
| ADR-003 | Seguridad ligera (sin cambios) | Aceptado |
| ADR-004 v1.2 | **Ratificación 2026-12-12** de R-1…R-9 y A-01…A-14 + **A-02b** excepción «agua incorporada al producto» | Aceptado / ratificado |
| ADR-005 (sección P1) | Estrategia de pruebas P1 (fixtures, unit Vitest, E2E) | Aceptado |
| ADR-006 | Endpoints anidados mínimos de P0 (superados por CRUD completo P1) | Aceptado |
| ADR-007 | Datos y API P1: migración 0002, contador/histórico, `fuente_dato`, CRUD, validaciones, A-02b, verificación P1 + adendas ratificadas | Aceptado |
| ADR-008 | `bfpGraph`, UI de captura, fixtures/E2E y correcciones H-03/H-04/H-06 | Aceptado |

Dictamen: `docs/00/P1-dictamen.md` v1.0 — **SIN VETO**; H-01 (Menor, texto UI «R-13») corregido en el commit
documental `8b4e03e`; H-02 (este reporte) cerrado con el PR de cierre.

---

## 5. Correcciones H-03 / H-04 / H-06

| Hallazgo P0 | Estado | Evidencia |
|---|---|---|
| **H-03** referencias al documento rector en v2.0 | **Corregido** | Arquitectura §11.1/§11.2 → v2.1; `bfp_coding_team/TEAM.md` rector/revisor → v2.1 (se conserva la versión propia de TEAM.md); `docs/00/seguridad.md` ya estaba en v2.1. Grep sin citas del rector en v2.0 (solo históricos «Cambios v2.0», ADRs que describen el hallazgo y reportes de fases cerradas). |
| **H-04** type-check no cubría `functions/` | **Corregido** | `tsconfig.functions.json` + `tsc -p tsconfig.functions.json` dentro de `npm run build`; CI `build` verde con functions + `src/lib` (sin DOM). |
| **H-06** SW precacheaba `/index.html` | **Corregido** | `public/sw.js`: `ENTRADA_APP = '/'`, `APP_SHELL` incluye `'/'`, fallback de navegación usa `ENTRADA_APP`; E2E smoke sigue verde. |

---

## 6. Cobertura de pruebas (detalle)

- **Worker/D1 (72):** migración 0002 y esquema; contador persistente y **no reutilización** tras DELETE
  (PRO-02 borrado → siguiente PRO-03/04); histórico (reutilización explícita → 400); `PREFIJO-00` → 400;
  PUT/DELETE bloques (inmutabilidad código/categoría, cascada con `corrientes_eliminadas`); PUT/DELETE
  corrientes; `fuente_dato`/`es_estimado`; caudal 0/negativo; rótulos R-7; EVA/producto/venteos/A-03;
  I-01/A-08; `/verificar` de los 3 fixtures (valido, Δ=0, global cierra); balance roto (≥5%), justificado
  (0<|Δ%|<5, incluso negativo); recirculación no duplicada; `exportable=false` sin responsable; Bearer 401/200;
  compatibilidad API-P0.
- **Unitarias (39):** `bfpUnits` (catálogo, factores, redondeo 6 decimales, alias `m³/d`) y `bfpGraph`
  (6 columnas y orden, balance ok/justificado/incumplido, |Δ%|, reglas EVA/producto, recirculación,
  A-03, advertencias, exportable).
- **E2E (7):** smoke P0 (3) + los 3 fixtures cargados por API con verificación de tablas, conversión m³/d y
  panel Validación + captura manual por UI (proyecto → bloque → corrientes → BFD válido/exportable).

---

## 7. Simplificaciones (declaradas)

1. **Verificación P1 = subconjunto de `/verificar`**: balance + reglas + `valido`/`exportable`; el checklist de
   10 puntos con estados `pasa/falla/manual/no_aplica` y el candado de exportación son P3 (R-6/R-2/R-3).
2. **Sin `bfpLayout`/`DiagramCanvas`/`DesignPanel`/`/diagrama`**: el dibujo, las rutas ortogonales y la
   personalización son P2; P1 solo fija columnas y validación (no se adelanta alcance).
3. **`bfp_disenos`** no se crea aún (P2, migración 0003 prevista); **`punto_medicion`** (opcional en R-5)
   queda diferido; solo se añadió `fuente_dato`.
4. **A-02b excepción «agua incorporada al producto»**: el Ejemplo 1 del Instructivo exige 96 m³/d saliendo de
   PRO-01 (categoría 4). Aplicar literalmente «`salida_sistema` solo desde EVA» invalidaría un ejemplo normativo;
   por DA-BFP-1 se acepta `salida_sistema` desde otra categoría solo si `destino_texto` declara producto/agua
   incorporada (ADR-004 §11, ADR-007 D5). Documentado para ratificación explícita del responsable.
5. **A-03 ratificada en adenda**: un camino interno puede terminar en un bloque ≠EVA si este emite salida externa
   (atmósfera/producto); solo dead-end sin salida o ciclo se marca RB-BFP-11.
6. **RB-BFP-9 sin hallazgo propio**: la matemática (global excluye recirculación; por bloque una vez; self-loop
   fuera) impide contarla como entrada nueva.
7. **E2E de fixtures por API + verificación en UI**: los 3 ejemplos se cargan por API (60+ filas) y se comprueba
   la captura/validación en la UI; además hay un flujo 100 % manual por UI. No se teclean los 3 fixtures fila
   por fila para no acoplar la prueba a tiempos de formulario.
8. **Fixtures con `fuente_dato` = «Ejemplo N — Instructivo SRHDS, Tabla N»**: son datos de ejemplo normativos,
   no mediciones reales; la trazabilidad declarada evita inventar fuentes.
9. **Límite de 99 consecutivos** por categoría y hueco de contador si falla el INSERT tras reservar: se acepta
   (invariante: nunca reutilizar, no contigüidad perfecta).
10. **`database_id` público** en `wrangler.toml` (enmienda ratificada); no es secreto.

---

## 8. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación / estado |
|---|---|---|
| E2E acoplado a rutas/labels/textos de la UI P1 | Ruido al rediseñar en P2 | Tests declaran selectores/role; P2 debe actualizar E2E junto con la UI (ADR-005) |
| Puertos fijos (8788/8789/8790) | Colisión local | Lock de instancia única en d1-tests y detección ocupación; CI aislado |
| Volcado de esquema D1 en tests (~2 s) | Falla ruidosa si cambia el JSON de wrangler | Comprobación explícita de 0002; re-verificar en upgrades mayores |
| Suite D1 en serie (`--test-concurrency=1`) | Más lenta | Necesario por estado/servidor compartido; tiempos holgados (CI <40 s) |
| Fixtures atados a la auditoría del revisor | Cambios de cifras rompen integridad | Autoauditoría aritmética en `tests/support/fixtures.mjs` |
| Chromium local noVersionado | `test:e2e` local requiere `npx playwright install chromium` | CI instala la versión correcta; documentado |
| peerOptional `vitest ^4||^5` de wrangler vs vitest 3 | Warning `ERESOLVE` (no bloqueante) | `npm ci`/CI verdes; revisar si wrangler lo vuelve requerido |
| A-02b es una interpretación normativa (DA-BFP-1) | Divergencia con la regla general | Documentada en ADR-004/007 y en este reporte; ratificar con el responsable en P2 |
| D1 remoto no auditable desde el repo | Verificación manual | Evidencia del arquitecto + migraciones versionadas + CI local |
| Huecos/límite del contador | Códigos no contiguos (>99) | Aceptado; no reutilización garantizada; 400 al superar 99 |

---

## 9. Pendientes para fases siguientes (NO iniciadas)

**P2** (requiere autorización expresa): `bfpLayout.ts` (6 columnas, rutas ortogonales, lienzo carta
horizontal, texto automático), `DiagramCanvas` SVG, `DesignPanel` + `bfp_disenos` (migración 0003),
paleta por categoría, marca en todas las pantallas. **P3:** `/verificar` completo (checklist §8.1 con
`pasa/falla/manual/no_aplica`), `BalancePanel`/`ChecklistPanel`, candado RB-BFP-15, EXPORTAR PNG 2× y
PDF/JSON + tabla por bloque (R-2/R-3). **P4:** PWA final, paletas institucionales, R2 opcional, despliegue
Pages/dominio. **Deudas ratificadas:** `punto_medicion` diferido, A-02b a confirmar, sincronizar la copia
interna gitignored de la Arquitectura (v2.0→v2.1) si se desea.

---

## 10. Declaración de cierre y suspensión

- Criterios P1 cumplidos: migración 0002 aplicada, CRUD y validaciones del Instructivo, `bfpGraph`/`verificar`,
  UI de captura, **72 tests D1 + 39 unit + 7 E2E**, correcciones H-03/H-04/H-06, dictamen **SIN VETO** y
  **CI 4/4 verde en `main`** (run `49016181484`, commit `2574173`).
- Sin secretos en repo/historial (`database_id` público ratificado); sin Supabase ni recursos HIDRIA;
  P2/P3 no iniciados.
- **El equipo `bfp_coding_team` SUSPENDE** su operación al cierre de este reporte. **No se inicia P2** ni
  ninguna otra fase sin autorización explícita del responsable.

*Reporte generado por el supervisor con evidencia verificable; los runs de CI, PR, ADR y dictamen citados
quedan en el repositorio como respaldo.*
