# Dictamen P1 — SnapFlowH2O · Captura BFD, validaciones y verificación

> **ESTADO: EMITIDO (v1.0).**
> **VEREDICTO: SIN VETO.** El entregable P1 en el SHA `db4359c` cumple el alcance y los
> contratos de la fase; los 3 fixtures del Instructivo son fieles (auditoría independiente
> sin errores) y las pruebas locales reproducen la evidencia de CI (39 unit, 72 D1, 7 E2E).
> Queda un **único pendiente documental admisible** (H-02: reporte P1, dentro del PR de
> cierre, no bloqueante) y un **hallazgo Menor** de texto en la UI (H-01: cita «R-13»
> inexistente; no funcional). Ninguno bloquea el squash merge.

- **Fase:** P1 — «Modelo de datos + tablas» (Arquitectura §10; §11.2)
- **Rama:** `p1/captura-bfd` · **Commit evaluado:** `db4359cfcc7d8547f0cc1d8f293300889891cdaf`
  (remota `github.com/horaciomartinez-svg/hidria-bfp`), árbol congelado y limpio.
- **Fecha de apertura:** 2026-12-12 · **Emisión:** 2026-12-12
- **Revisor:** revisor-especificaciones · bfp_coding_team (sin participación en la implementación)
- **Normativa:** Arquitectura v2.1 §4.2/§4.3/§5/§6.1/§8/§10/§11.2/§12; Instructivo SRHDS
  (dic. 2026); `docs/00/API-P1.md` (vinculante); `docs/00/ADR/ADR-004` **v1.2** (ratificación
  2026-12-12 y excepción A-02b); ADR-007/ADR-008 (con adendas de implementación ratificadas);
  ADR-001/ADR-002 enmendados por `database_id`; TEAM.md §3–§4.
- **Independencia:** el revisor no modificó código, no hizo commits ni alteró settings.

---

## 1. Objeto y método

Verificar de forma independiente que P1 cumple: migración 0002 y contador persistente de
códigos; CRUD anidado completo; validaciones del Instructivo ratificadas (R-1…R-9,
A-01…A-14, A-02b); `bfpGraph` y `POST /verificar`; UI de captura; correcciones H-03/H-04/H-06;
pruebas (Worker/D1, unitarias, E2E con los 3 fixtures); CI 4/4; ausencia de secretos y de
Supabase/HIDRIA; no adelanto de P2/P3.

**Método (cuatro capas, todo verificado por el revisor):**

1. **Estática:** lectura del árbol versionado; cotejo contra Arquitectura, Instructivo,
   `API-P1.md`, ADR-004 v1.2, ADR-007/008/005 y ADR-001/002.
2. **Ejecución local:** `npm run build` (tsc app + vite config + **tsc functions** + vite),
   `lint`, `test:unit`, `test:d1`, `test:e2e`; migraciones 0001+0002 en D1 local; e2e sobre
   `wrangler pages dev`.
3. **Auditoría independiente de fixtures:** script propio del revisor (sin usar el validador
   de qa-tester) con la referencia construida a mano desde las Tablas 3–5 del Instructivo;
   conteos, cierre por bloque/global, tipos, rótulos, `fuente_dato` y producto.
4. **Configuración remota:** GitHub REST API (repo público) para el run de CI del SHA, sus
   jobs/check-runs y el PR de la fase.

**Severidad:** Bloqueante (VETO) · Mayor (corrección recomendada; el lead decide) · Menor
(forma) · Observación (sin incumplimiento). **Regla aplicada:** SIN VETO sólo si todos los
criterios bloqueantes están verificados conformes; VETO si falla uno o falta evidencia.

---

## 2. Veredicto

# SIN VETO

- **Bloqueantes P1-01…P1-10: todos conformes** con evidencia de ejecución y de CI (§4–§5).
- **Fixtures (P1-06): auditados sin hallazgos**; son fieles a las Tablas 3–5 y los consumen
  D1, unitarios y E2E.
- **H-01 (Menor, texto UI):** `src/components/ProjectForm.tsx:69` cita «R-13», resolución
  inexistente (las ratificadas son R-1…R-9; el requisito de `empresa` proviene del contrato
  API-P1 §2). No afecta funcionalidad ni tests; corregir el texto en el PR de cierre.
- **H-02 (Mayor — pendiente documental declarado):** `reports/coding_team_report02.md` no
  existe en el commit evaluado; el lead se comprometió a añadirlo en el PR de cierre tras el
  squash merge. No bloquea el merge (mismo criterio que H-02 en P0), pero debe existir antes
  de declarar P1 cerrada y suspender la fase.
- **Observaciones** (A-03 adenda, D1 remota, metadatos de fixtures, deudas ratificadas) en §7;
  ninguna exige cambios para el merge.
- **No hay fundamento de VETO por fidelidad normativa:** ADR-004 v1.2 registra R-1…R-9,
  A-01…A-14 y A-02b ratificadas e implementadas; los fixtures reproducen cifras y tipos del
  Instructivo; la excepción «agua incorporada al producto» está implementada y probada.

**Condiciones de cierre:** (1) añadir el reporte P1 en el PR de cierre; (2) el squash merge lo
realiza el supervisor (TEAM.md §3); (3) corregir H-01 cuando se integre el commit documental
o en P2 (recomendado antes de cerrar P1). El revisor no mergea.

---

## 3. Base de aceptación

| Fuente | Criterio aplicado |
|---|---|
| Arquitectura §10 (P1) | Migración §4.2+, API §4.3 (guardado atómico, códigos sin reuso), `bfpUnits`, `bfpGraph` (balance RB-BFP-6/checklist base), UI de captura; tests Worker/D1 ≥30, E2E, reporte P1 |
| Arquitectura §11.2 (P1) | Contenido de fase: migración, API, unidades, grafo, formulario, tablas, conversión, `fuente_dato` condicional |
| `docs/00/API-P1.md` | Contrato vinculante: rutas, modelos, validaciones, `/verificar`, excepción producto §4.4, seguridad sin cambios |
| ADR-007 / ADR-008 | Migración 0002, contador/histórico, CRUD, validaciones, `bfpGraph`, UI, fixtures, H-03/H-04/H-06, enmienda `database_id`; adendas ratificadas (A-03, \|Δ%\|, 01–99, RB-BFP-9, huecos de contador) |
| ADR-004 v1.2 | Ratificación 2026-12-12 de R-1…R-9 / A-01…A-14 / A-02b e implementación P1 |
| Instructivo SRHDS | Tablas 3–5 (fixtures), §2.2, §3.3–§3.6, §4.1–§4.2, §8.1 |
| TEAM.md §3–§4 / plan §12 | CI verde, sin secretos, aislamiento Supabase/HIDRIA, reporte honesto |

---

## 4. Evidencia ejecutada por el revisor

| # | Comprobación | Resultado |
|---|---|---|
| E-01 | `git rev-parse HEAD`, `git status`, `git branch --show-current`, `git show --stat db4359c` | HEAD = `db4359c…` (rama `p1/captura-bfd`), **árbol limpio**; commit de 65 archivos (+10 913/−667) con el alcance P1 |
| E-02 | GitHub API: `GET /actions/runs/49015183537` | `head_sha = db4359c…`, `status: completed`, **`conclusion: success`** |
| E-03 | GitHub API: jobs del run | `build` ✅ (19:17:30→19:17:51Z), `lint` ✅ (→19:17:52Z), `d1-tests` ✅ (→19:18:01Z), `e2e` ✅ (→19:18:29Z) — **4/4 success** |
| E-04 | GitHub API: check-runs del SHA y PR #4 | Contextos `build`, `lint`, `d1-tests`, `e2e` en `completed/success`; PR #4 (`p1/captura-bfd`→`main`, head `db4359c`): `state:open`, `mergeable:true`, `mergeable_state:clean` |
| E-05 | `npm run build` | **EXIT 0**: `tsc -p tsconfig.json && tsc -p tsconfig.node.json && tsc -p tsconfig.functions.json && vite build`; 55 módulos, «built in 1.89s». El type-check cubre `functions/**` y `src/lib/**` (H-04) |
| E-06 | `npm run lint` | **EXIT 0** |
| E-07 | `npm run test:unit` | **EXIT 0 — 39/39** (2 archivos: `bfpUnits.test.ts` 16, `bfpGraph.test.ts` 23) |
| E-08 | `npm run test:d1` | **EXIT 0 — 72 tests / 12 suites / 72 pass / 0 fail**; migraciones 0001 y **0002** aplicadas localmente; suite P0 (19) + P1 (53) |
| E-09 | `npm run test:e2e` | **EXIT 0 — 7 passed (30.2 s)**: 3 fixtures del Instructivo por UI, captura manual (proyecto→bloque→corrientes→validar) y 3 smoke P0 |
| E-10 | Auditoría independiente de fixtures (script propio) | **0 errores** en los 3 JSON: 10/11/10 bloques, 19/21/18 corrientes, totales 800/640/9 850 m³/d, cierre exacto por bloque y global; tipos/rótulos/`fuente_dato`/producto/venteos/EVA correctos (detalle §5 P1-06) |
| E-11 | H-03: `git grep 'v2\.0' docs` | Sólo quedan menciones históricas («Cambios v2.0» de la Arquitectura), citas de la propia corrección (ADR-004/ADR-008), `TEAM.md` v2.0 (versión del documento de equipo, no del rector) y reportes cerrados; **`docs/00/seguridad.md:4` ya cita v2.1**. TEAM.md externo actualizado a v2.1 del rector (verificado en `bfp_coding_team/TEAM.md:4`) |
| E-12 | H-04: `package.json` + `tsconfig.functions.json` | Build incluye `tsc -p tsconfig.functions.json`; el tsconfig incluye `functions/**/*.ts` y `src/lib/**/*.ts`, `strict:true`, tipos de Workers |
| E-13 | H-06: `public/sw.js` | `const ENTRADA_APP = '/'`; `APP_SHELL = [ENTRADA_APP, …]`; fallback de navegación `caches.match(ENTRADA_APP)`; e2e sirve `/sw.js` 200 |
| E-14 | Secretos | `.env`/`.dev.vars` **no trackeados** e ignorados (`.gitignore:10,13`); `.env.example` sólo nombres; 0 coincidencias de patrones de secreto en archivos versionados e historial (valores nunca impresos) |
| E-15 | Aislamiento Supabase/HIDRIA | `git grep -i` en `src/`, `functions/`, `scripts/`, `tests/`, `migrations/`, `.github/`, `public/`, `package*.json`, `wrangler.toml` → **0 referencias**; lockfile sin `supabase`/`pg`/`postgres`/`hidria` |
| E-16 | Migración 0002 (esquema) | `0001_init.sql` + `0002_contadores_y_fuente_dato.sql` aplicadas; suite «migración 0002» verifica columnas/tablas (`fuente_dato`, `bfp_contadores_codigo`, `bfp_codigos_historicos` y continuidad de las tablas P0); backfill idempotente en el SQL |
| E-17 | Rutas API/UI y alcance | API: health, proyectos, `:id`, bloques GET/POST/PUT/DELETE, corrientes GET/POST/PUT/DELETE, `/verificar`; UI: `/`, `/nuevo`, `/editar/:id`, `/editar/:id/bloques`, `/editar/:id/corrientes`. `git grep` de símbolos P2/P3 (`bfpLayout`, `DiagramCanvas`, `DesignPanel`, `bfp_disenos`, `/diagrama`, PNG/PDF/export) → **0**; sin drag-and-drop |
| E-18 | Pruebas vs plan | Worker/D1: **72** (≥30 exigidos); unitarias: **39**; E2E: **7** (3 fixtures + captura manual + smoke P0) |
| E-19 | Inventario/higiene | 108 archivos versionados; sin `node_modules/`, `dist/`, `.wrangler/`, `.env`, `.tmp/`, reportes de test; sin rutas absolutas; único binario grande: logotipo de marca (entregable) |
| E-20 | Documentación final | ADR-004 v1.2, ADR-007/008 con adendas, ADR-001/002 enmendados, `API-P1.md` final, ADR-005 con actualización P1, README y seguridad actualizados; **falta sólo `reports/coding_team_report02.md`** (H-02) |

**Limitaciones honestas:** (a) el estado de la D1 **remota** (aplicación de 0002) no es
auditable desde el repositorio ni desde la API pública de GitHub; la aceptación P1 se verificó
sobre D1 local/migraciones versionadas y el CI, y el despliegue remoto es materia de P4;
(b) los logs internos del run de CI no se descargan sin token, por lo que el detalle se
reprodujo localmente (mismos scripts) y la conclusión 4/4 se confirmó por API; (c) no se
inspeccionaron visualmente las Figuras 2–4 del Instructivo (imágenes del PDF): el cotejo
visual del dibujo es P2; la fidelidad auditada aquí es de datos/tipos/reglas; (d) el reporte
P1 no existe aún (H-02, declarado por el lead como no bloqueante).

---

## 5. Checklist verificable

Leyenda: `conforme` · `conforme parcial` · `hallazgo` · `no verificable`.

### 5.1 Criterios bloqueantes

| ID | Criterio | Resultado | Evidencia verificada |
|---|---|---|---|
| **P1-01** | Migración 0002 aditiva: `fuente_dato` en `bfp_corrientes`; `bfp_contadores_codigo` (PK proyecto/prefijo, CHECK 0–99, FK cascada); `bfp_codigos_historicos` (PK, FK, cascada); backfill idempotente; aplica en D1 local; `wrangler.toml` con `database_id` literal permitido y sin `account_id`/tokens | **conforme** | `migrations/0002_contadores_y_fuente_dato.sql` (96 líneas; columnas/tablas/CHECK/FK/backfill: líneas 37, 46–64, 70–87); E-08/E-16; `wrangler.toml:29-31` (binding DB, `bfp-db`, `database_id`), sin `account_id`; ADR-001/002 actualizados |
| **P1-02** | Contador y no reutilización (R-9/A-14): autogenerado por contador persistente; explícito histórico/duplicado → 400; borrar bloque conserva histórico; borrar proyecto limpia contadores/histórico; «borrar PRO-02 ⇒ siguiente PRO-04»; consecutivo 01–99 (sin 00) | **conforme** | `functions/_lib/repositorio.ts`: borrado proyecto con contadores/histórico (137–150), histórico/duplicado (184–215), reserva atómica batch (228–277), creación con histórico/contador (284–348); `validar-bloque.ts:171-185` (01–99); E-08 incluye 11 tests de contadores, histórico, `-00` rechazado y límites |
| **P1-03** | CRUD anidado completo API-P1 §3/§4: PUT/DELETE bloque por código y corriente por id; `codigo`/`cat_bloque` inmutables; borrar bloque elimina corrientes en batch; PUT de corriente revalida todo; respuestas con `advertencias` | **conforme** | `functions/api/proyectos/[id]/bloques/[codigo].ts` (82 líneas), `.../corrientes/[corrienteId].ts` (61), validadores (`validar-bloque.ts:112-166` inmutable; `validar-corriente.ts` revalidación completa); E-08 suites PUT/DELETE bloques y corrientes (incluye 404 e inmutabilidad) |
| **P1-04** | Validaciones del Instructivo ratificadas: `caudal>0` (A-13); `fuente_dato` obligatorio si medido y `metodo_estimacion` si estimado (R-5/RB-BFP-7); rótulos externos obligatorios (R-7); `salida_sistema`/`retiro_lodos` sólo desde EVA (A-02); `perdida_evap` desde cualquier bloque (A-01); **excepción producto A-02b** (cat≠6 sólo con destino producto/incorporada); entrada externa a cat≠1 advertencia (A-08); nombre 2–5 palabras advertencia I-01 (R-8); `estado_fisico` no dibujado (A-12) | **conforme** | `validar-corriente.ts`: regex producto (50), rótulos R-7 (144–160), validación completa (162–218), reglas EVA/D5 (249–280), A-08 (282–300); `validar-bloque.ts:186-200` (I-01); E-08 suite «validaciones de corrientes del Instructivo» (15 tests: caudal 0/negativo, fuente, estimado, rótulos, EVA, producto aceptado/rechazado, lodos, pérdidas, A-08, I-01, estado físico, recirculación) |
| **P1-05** | `bfpGraph` + `POST /verificar` conforme API-P1 §5: grafo 6 columnas; balance por bloque/global; Δ y Δ% (A-04, \|Δ%\|); estados ok/justificado/incumplido; hallazgos RB-BFP-2/3/5/6/7/11/13; recirculación no suma como entrada global y una vez por bloque; A-03 (adenda ratificada: camino válido si termina en EVA o en bloque con salida externa; RB-BFP-11 sólo dead-end/ciclo); `exportable = valido && responsable` (R-4); sin checklist completo/candado (P3) | **conforme** | `src/lib/bfpGraph.ts` (740 líneas): validaciones de bloques (290–338), corrientes/rótulos/RB-BFP-7 (373–459), A-02/D5 (511–534), balance/bloque y \|Δ%\| (549–610), A-03 (612–671), balance global (673–698), RB-BFP-13/exportable (700–726); endpoint `verificar.ts` (34); E-07 23 tests unitarios + E-08 suite «verificar los tres fixtures» y «balance roto/justificado/recirculación/exportable» |
| **P1-06** | Auditoría independiente de los 3 fixtures: 10/11/10 bloques, totales 800/640/9 850 m³/d, cierre exacto por bloque, tipos correctos (EVA/producto/venteos/pérdidas/lodos), rótulos y `fuente_dato`; E2E usa los mismos datos; sin cifras inventadas | **conforme** | E-10 (script propio del revisor contra Tablas 3–5, 0 errores): 19/21/18 corrientes; cierre Δ=0 en todos los bloques y global (p. ej. PRE-01 Ej1 800=300+380+92+28; TRA-01 Ej1 362=342+20; TRA-01 Ej3 896=780+116; EVA-02 Ej3 376=260+116); producto 96 de PRO-01 como `salida_sistema` (A-02b), «Venteos y vapor» 84 como `perdida_evap` (A-01), EVA-01 `salida_sistema`, EVA-02 `retiro_lodos`, rótulos R-7 completos y `fuente_dato` en el 100 % de los datos medidos. D1 (`tests/d1/api-p1.test.mjs:869-930`) y E2E (`tests/e2e/p1-captura.spec.ts`, `support/fixtures.ts`) cargan los mismos JSON |
| **P1-07** | Pruebas: Worker/D1 ≥30; unitarias `bfpGraph`/`bfpUnits` (Vitest); E2E con los 3 fixtures y un flujo de captura manual por UI; `test:unit` integrado en CI | **conforme** | E-08 72/72 (12 suites), E-07 39/39, E-09 7/7; `package.json` scripts; `.github/workflows/ci.yml` job `d1-tests` con pasos `npm run test:d1` + `npm run test:unit` (líneas 86–88); E-04 CI 4/4 |
| **P1-08** | Correcciones ordenadas: H-03 citas del rector v2.0→v2.1 (sin tocar histórico); H-04 `tsconfig.functions.json` + `tsc` en build que cubra `functions/**` y `src/lib/**`; H-06 SW precachea `'/'` y fallback; enmienda `database_id` coherente | **conforme** | E-11 (seguridad.md v2.1; TEAM.md externo v2.1; sólo quedan citas históricas/de la propia corrección), E-12, E-13; ADR-001/002 con sección de enmienda; `wrangler.toml` conserva el `database_id` y `account_id` sigue fuera (E-14) |
| **P1-09** | CI 4/4 verde en el SHA congelado: `build` (con type-check functions), `lint`, `d1-tests` (D1+unit), `e2e`; sin atajos; contexts exactos | **conforme** | E-02/E-03/E-04: run 49015183537 en `db4359c`, 4 jobs success, contexts exactos, PR #4 clean; E-05/E-06/E-07/E-08/E-09 reproducen localmente el pipeline |
| **P1-10** | Sin secretos y aislamiento: `.env`/`.dev.vars` fuera del repo; 0 secretos en tracked/historial; 0 referencias operativas a Supabase/HIDRIA en código/config/deps; `database_id` permitido (no secreto), `account_id` fuera | **conforme** | E-14/E-15/E-19; `.gitignore:10,13`; `wrangler.toml:31` sólo `database_id`; lockfile limpio; 108 archivos versionados sin artefactos ni rutas absolutas |

### 5.2 Mayores / observaciones

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **P1-11** | UI de captura (ADR-008 G3): rutas `/`, `/nuevo`, `/editar/:id`, `/editar/:id/bloques`, `/editar/:id/corrientes`; `ProjectForm` (nota unidad captura/documento m³/d R-1/D-03; responsable R-4), `BlocksTable` (alta/edición/borrado con confirmación, justificación, no reutilización R-9), `StreamsTable` (conversión visible 1 L/s=86.4, selectores por tipo, rótulos R-7, `fuente_dato` R-5, aviso producto/EVA), panel Validación del BFD; sin drag-and-drop; identidad/PWA conservadas | **conforme** | E-17; `src/App.tsx:12-21` (rutas); `ProjectForm.tsx:179-180,304-305`; `BlocksTable.tsx:543-546,170`; `StreamsTable.tsx:112-128,522,342,627`; `ValidationPanel.tsx:91-94,150`; E-09 (captura manual + 3 fixtures por UI); smoke P0 dentro de E2E |
| **P1-12** | No adelanto de P2/P3: sin `bfpLayout`/`DiagramCanvas`/DesignPanel/`bfp_disenos`; sin `GET /diagrama`; sin exportación PNG/PDF/JSON; `/verificar` sin checklist de 10 puntos ni estados manuales | **conforme** | E-17 (búsquedas sin resultados; sólo un comentario histórico en `migrations/0001_init.sql:12`); API sin `/diagrama`; ADR-007 D7/ADR-008 G1-G2 declaran el subconjunto P1 |
| **P1-13** | Compatibilidad API-P0: rutas/campos P0 conservados; endurecimientos deliberados (`caudal>0`, `fuente_dato` medido) documentados y con tests P0 actualizados | **conforme** | API-P1 §1/§2 conserva P0; `tests/d1/api-p0.test.mjs` sólo añade `fuente_dato` a corrientes medidas (diff de 5 líneas, incluida una nota); E-08 incluye los 19 tests P0 en verde; ADR-007 «Consecuencias» documenta los 2 endurecimientos |
| **P1-14** | Documentación honesta: reporte P1 con resumen/evidencias/ADR/hallazgos/simplificaciones/riesgos/pendientes; ADR-007/008 y API-P1 finales; ADR-004 v1.2 coherente; sin contradicciones ni promesas falsas | **conforme parcial — H-02** | E-20: ADR-004 v1.2, ADR-007/008 con adendas, ADR-001/002, API-P1, ADR-005, README y seguridad al día; **falta `reports/coding_team_report02.md`** (declarado por el lead como no bloqueante, se añade en el PR de cierre) |

---

## 6. Hallazgos

| ID | Severidad | Criterio | Hallazgo | Evidencia | Corrección mínima |
|---|---|---|---|---|---|
| **H-01** | **Menor** | P1-11 / P1-14 | Texto de validación de la UI cita una resolución inexistente: «La empresa es obligatoria (R-13)». Las resoluciones ratificadas son R-1…R-9; el requisito de `empresa` proviene del contrato API-P1 §2 y del modelo, no de una R. No afecta funcionalidad, validación ni tests | `src/components/ProjectForm.tsx:69`; `docs/00/ADR/ADR-004` §7 (R-1…R-9) | Sustituir la cita por «(campo obligatorio, API-P1 §2)» o eliminarla. Cambio de una línea; puede ir en el commit documental o en P2 (no bloquea el merge) |
| **H-02** | **Mayor — pendiente documental declarado (no bloqueante)** | P1-14 | `reports/coding_team_report02.md` no existe en el commit evaluado; la Arquitectura §10/§11.2 lo exige como parte del cierre de fase. El lead se comprometió a añadirlo en el PR de cierre inmediatamente después del squash merge (mismo criterio que H-02 de P0) | `git ls-files reports` (sólo `coding_team_report01.md`); declaración del lead (2026-12-12) | Añadir el reporte P1 con resumen, evidencias, ADR, hallazgos REA/simplificaciones, riesgos y pendientes, con estado honesto. Condición para declarar P1 cerrada y suspender |

---

## 7. Observaciones (sin incumplimiento)

| ID | Observación | Evidencia / tratamiento |
|---|---|---|
| O-01 | **A-03**: ADR-007 adenda 1 (ratificada) precisa que un camino interno puede terminar en un bloque no-EVA que emite salida externa; RB-BFP-11 sólo se marca ante dead-end interno o ciclo. El código lo implementa así y los 3 fixtures cumplen ambas lecturas; se recomienda que ADR-004 v1.3 o el reporte registren que la interpretación vigente es la adenda | `src/lib/bfpGraph.ts:612-671`; ADR-007 adenda 1; E-10 |
| O-02 | **\|Δ%\|**: la justificación del balance usa valor absoluto (adenda 2, `API-P1.md` §5.2 actualizado); el texto de ayuda de `BlocksTable` («diferencia mayor a 0% y menor a 5%») podría redactarse como «diferencia distinta de cero con \|Δ%\| < 5» para evitar ambigüedad | `BlocksTable.tsx:310,499`; API-P1 §5.2; ADR-007 adenda 2 |
| O-03 | **D1 remota**: ADR-007 D1 declara aplicada la 0002 también en remoto; no es verificable desde el repo/API pública. La aceptación P1 se verificó en D1 local + CI; el despliegue remoto corresponde a P4 | Limitación E; ADR-007 D1 |
| O-04 | **Metadatos de fixtures**: los JSON declaran `empresa`, `anio_base: 2026`, `planta` y `responsable` que las Tablas 3–5 no fijan; son metadatos necesarios del modelo y no alteran ninguna cifra normativa (auditoría E-10 sólo coteja cifras/tipos/reglas) | `tests/fixtures/*.json`; E-10 |
| O-05 | **Deudas ratificadas**: `punto_medicion` queda diferido (ratificado como opcional, ADR-007 D1); RB-BFP-9 no emite hallazgo propio (adenda 4: garantía matemática, cubierta por test de recirculación); los huecos del contador tras fallo se aceptan (adenda 5: invariante = no reutilizar). Ninguna es incumplimiento | ADR-007 adendas 4–5; E-08 (test de recirculación) |
| O-06 | **Reportes cerrados**: `docs/00/P0-dictamen.md` conserva la mención histórica a H-03/v2.0; ADR-008 G5 establece no reescribir reportes cerrados. No requiere acción | ADR-008 G5; `P0-dictamen.md` (histórico) |

---

## 8. Conformidad resumida (para el lead)

- **Datos/API:** migración 0002 y contador/histórico operativos (72/72 tests D1, incluido
  «PRO-02 borrado → PRO-04», histórico no reutilizable, rechazo de `-00`, límites 01–99);
  CRUD anidado completo con inmutabilidad de código/categoría y cascada de corrientes;
  endurecimientos `caudal>0` y `fuente_dato` documentados.
- **Normativo:** R-1 (unidad captura vs documento), R-5 (`fuente_dato`), R-7 (rótulos),
  R-8 (I-01 aviso), R-9/A-14 (no reutilización) implementados; A-01 (venteos como pérdida),
  A-02/A-02b (EVA + producto), A-03 (adenda), A-04 (\|Δ%\|), A-08 (advertencia), A-12
  (estado físico no dibujado), A-13 (caudal>0) implementados y probados; R-2/R-3/R-6 y el
  candado de exportación quedan correctamente diferidos a P3/P4.
- **Fixtures:** los 3 ejemplos del Instructivo son exactos (auditoría independiente 0
  errores) y alimentan D1, unitarios y E2E.
- **UI:** captura completa, conversión visible, validación del BFD, sin drag-and-drop ni
  adelanto de P2/P3; identidad PWA de P0 conservada.
- **CI/gobierno:** run 49015183537 4/4 success en `db4359c`; PR #4 mergeable/clean; H-03,
  H-04 y H-06 corregidos y verificados; sin secretos ni Supabase/HIDRIA.
- **Pendiente:** reporte P1 (H-02, no bloqueante, PR de cierre) y corrección Menor H-01.

---

## 9. Aprobaciones y control

| Rol | Nombre | Resultado |
|---|---|---|
| revisor-especificaciones | este dictamen (v1.0) | **SIN VETO** — P1-01…P1-13 conformes; P1-14 parcial por reporte (H-02 no bloqueante); H-01 Menor |
| qa-tester / supervisor | evidencia local (build/lint/unit/D1/E2E) y CI run 49015183537 | conformes (reproducidas por el revisor) |
| supervisor (lead) | squash merge y reporte de cierre | autorizado por el revisor (SIN VETO); el lead ejecuta merge y añade `reports/coding_team_report02.md` |

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-12 | revisor-especificaciones | Apertura: método, base y checklist P1-01…P1-14; sin veredicto |
| 1.0 | 2026-12-12 | revisor-especificaciones | Dictamen final sobre `db4359c`: **SIN VETO**; evidencia E-01…E-20; H-01 Menor; H-02 pendiente documental no bloqueante; observaciones O-01…O-06 |
