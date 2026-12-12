# Dictamen P1 — SnapFlowH2O · Captura BFD, validaciones y verificación

> **ESTADO: EN REVISIÓN — ESQUELETO.** No emite VETO ni SIN VETO. El veredicto final se emite
> cuando el lead notifique árbol congelado (commit/SHA) y CI 4/4 verde. Este documento fija
> método, base de aceptación y checklist; se completará con evidencia en el cierre.

- **Fase:** P1 — «Modelo de datos + tablas» (Arquitectura §10; §11.2)
- **Rama:** `p1/captura-bfd` · **Commit evaluado:** *pendiente de fijar por el lead*
- **Fecha de apertura:** 2026-12-12 · **Cierre:** *pendiente*
- **Revisor:** revisor-especificaciones · bfp_coding_team (sin participación en la implementación)
- **Normativa:** Arquitectura v2.1 §4.2/§4.3/§5/§6.1/§8/§10/§11.2/§12; Instructivo SRHDS
  (dic. 2026); `docs/00/API-P1.md` (vinculante); ADR-004 v1.2 (ratificación 2026-12-12);
  ADR-007 y ADR-008; ADR-001/002 enmendados por `database_id`; TEAM.md §3–§4.

---

## 1. Objeto y método

Verificar de forma independiente que P1 cumple su alcance: migración 0002 y contador
persistente de códigos; CRUD anidado completo; validaciones del Instructivo ratificadas
(R-1…R-9, A-01…A-14, A-02b); `bfpGraph`/`POST /verificar`; UI de captura; correcciones
H-03/H-04/H-06; pruebas (Worker/D1 ≥30, unitarias, E2E con los 3 fixtures); CI 4/4; ausencia
de secretos y de Supabase/HIDRIA; no adelanto de P2/P3.

Método (igual que P0, tres capas):
1. **Estática:** lectura del árbol versionado y cotejo contra contrato/ADR/Instructivo.
2. **Ejecución local:** build, lint, type-check de functions, `test:d1`, `test:unit`,
   `test:e2e`, migración local y verificación de esquema; pruebas adversariales contra
   `wrangler pages dev`.
3. **Auditoría independiente de fixtures:** cotejo aritmético bloque por bloque y de totales
   contra los tres ejemplos del Instructivo; tipos/reglas (EVA, producto, venteos, rótulos,
   `fuente_dato`); comprobación de que E2E usa los mismos datos y de que no se «inventaron»
   cifras.
4. **Configuración remota:** GitHub API (repo público) para CI del SHA congelado y PR.

**Severidad:** Bloqueante (VETO) · Mayor · Menor · Observación. **Regla:** SIN VETO sólo si
todos los criterios bloqueantes están verificados conformes; VETO si falla uno o falta
evidencia.

---

## 2. Base de aceptación

| Fuente | Criterio |
|---|---|
| Arquitectura §10 (P1) | Migración §4.2+, API §4.3 (guardado atómico, códigos por categoría sin reuso), `bfpUnits`, `bfpGraph` (balance RB-BFP-6, checklist), UI formulario + `BlocksTable` + `StreamsTable`; tests Worker/D1 ≥30, E2E, reporte P1 |
| Arquitectura §11.2 (P1) | Contenido por fase: migración, API, `bfpUnits`, `bfpGraph`, formulario, tablas, conversión, `fuente_dato` condicional |
| `docs/00/API-P1.md` | Contrato vinculante: rutas, modelos, validaciones, `/verificar`, excepción producto §4.4, seguridad sin cambios |
| ADR-007 / ADR-008 | Migración 0002, contador/histórico, CRUD, validaciones, `bfpGraph`, UI, fixtures, H-03/H-04/H-06, enmienda `database_id` |
| ADR-004 v1.2 | Ratificación R-1…R-9 / A-01…A-14 / A-02b (vinculantes) e implementación P1 |
| Instructivo SRHDS | Tablas 3–5 (fixtures), §2.2, §3.3–§3.6, §4.1–§4.2, §8.1 |
| TEAM.md §3–§4 / plan §12 | CI verde, sin secretos, aislamiento Supabase/HIDRIA, reporte honesto |

---

## 3. Checklist verificable

Leyenda: `pendiente` · `conforme` · `hallazgo` · `no verificable`.

### 3.1 Bloqueantes

| ID | Criterio | Evidencia a exigir | Estado |
|---|---|---|---|
| **P1-01** | Migración 0002 aditiva: `fuente_dato TEXT` en `bfp_corrientes`; `bfp_contadores_codigo(proyecto_id,prefijo,ultimo_consecutivo)` con CHECK/FK/cascada; `bfp_codigos_historicos(proyecto_id,codigo,creado_en)`; backfill idempotente; aplica en D1 local; `wrangler.toml` conserva `database_id` literal y no expone `account_id` ni tokens | `migrations/0002*.sql` cotejada con ADR-007 D1; `wrangler d1 migrations apply --local`; `pragma table_info`; `wrangler.toml`; ADR-001/002 | pendiente |
| **P1-02** | Contador y no reutilización (R-9/A-14): autogenerado por contador persistente; código explícito histórico/duplicado → 400; borrar bloque conserva histórico; borrar proyecto limpia contadores/histórico; test «borrar PRO-02 ⇒ siguiente PRO-04» | `functions/**` + tests D1; `POST`/`DELETE` reales; tablas de contadores/histórico | pendiente |
| **P1-03** | CRUD anidado completo API-P1 §3/§4: PUT/DELETE bloque por código y corriente por id; `codigo`/`cat_bloque` inmutables; borrar bloque elimina sus corrientes en batch; PUT de corriente revalida todo; respuestas con `advertencias` | `functions/api/**`; tests; peticiones adversariales | pendiente |
| **P1-04** | Validaciones del Instructivo ratificadas: `caudal > 0` (A-13); `fuente_dato` obligatorio si medido y `metodo_estimacion` si estimado (R-5/RB-BFP-7); rótulos externos obligatorios (R-7); `salida_sistema`/`retiro_lodos` sólo desde EVA (A-02); `perdida_evap` desde cualquier bloque (A-01); **excepción producto A-02b** (cat≠6 aceptado sólo con destino producto/incorporada, resto 400); entrada externa a cat≠1 advertencia (A-08); nombre 2–5 palabras advertencia I-01 (R-8); `estado_fisico` no dibujado (A-12) | validadores Worker, tests D1, comentarios de contrato; fixtures | pendiente |
| **P1-05** | `bfpGraph` + `POST /api/proyectos/:id/verificar` conforme API-P1 §5: grafo 6 columnas; balance por bloque y global; Δ y Δ% (A-04); estados ok/justificado/incumplido; hallazgos RB-BFP-2/3/5/6/7/8/11/13; recirculación no suma como entrada global y una vez por bloque; A-03 caminos terminan en EVA/atmósfera; `exportable = valido && responsable` (R-4); sin checklist completo ni candado (P3) | `src/lib/bfpGraph.ts`; endpoint; tests unitarios y D1; fixtures | pendiente |
| **P1-06** | Auditoría independiente de los 3 fixtures (`tests/fixtures/*.json`): 10/11/10 bloques, totales 800/640/9,850 m³/d, cierre exacto bloque por bloque, tipos correctos (EVA/producto/venteos/perdidas/lodos), rótulos y `fuente_dato`; E2E usa los mismos datos; **sin cifras inventadas** | cotejo del revisor contra Tablas 3–5 del Instructivo; `tests/e2e/**` | **pendiente (fixtures aún no creados)** |
| **P1-07** | Pruebas: Worker/D1 ≥30; unitarias `bfpGraph`/`bfpUnits` (Vitest); E2E con los 3 fixtures y un flujo de captura manual por UI; `npm run test:unit` integrado en CI | `package.json`, `tests/**`, CI; ejecución local y logs | pendiente |
| **P1-08** | Correcciones ordenadas: H-03 citas v2.0→v2.1 (sin tocar histórico); H-04 `tsconfig.functions.json` + `tsc -p` en `npm run build` que cubra `functions/**` y `src/lib/**`; H-06 SW precachea `'/'` y fallback; enmienda `database_id` coherente en wrangler/ADR | `tsconfig.functions.json`, `package.json`, `public/sw.js`, ADR-001/002, `wrangler.toml`; build y e2e | pendiente |
| **P1-09** | CI 4/4 verde en el SHA congelado: `build` (con type-check functions), `lint`, `d1-tests` (D1 + unit), `e2e`; sin atajos; contexts exactos | GitHub API run del SHA; `ci.yml` | pendiente |
| **P1-10** | Sin secretos y aislamiento: `.env`/`.dev.vars` fuera del repo; 0 secretos en tracked/historial; 0 referencias operativas a Supabase/HIDRIA en código/config/deps; `database_id` permitido (no secreto), `account_id` fuera | `git ls-files`, `git grep`, lockfile, `wrangler.toml` | pendiente |

### 3.2 Mayores / observaciones

| ID | Criterio | Evidencia | Estado |
|---|---|---|---|
| **P1-11** | UI de captura (ADR-008 G3): rutas `/`, `/nuevo`, `/editar/:id`, `/editar/:id/bloques`, `/editar/:id/corrientes`; `ProjectForm` (nota unidad captura/doc m³/d, responsable requisito exportable), `BlocksTable` (alta/edición/borrado con confirmación, justificación), `StreamsTable` (conversión visible 1 L/s=86.4, selectores según tipo, rótulos obligatorios, fuente_dato); sin drag-and-drop; identidad/PWA conservadas; panel Validación del BFD | `src/**`, E2E, captura manual | pendiente |
| **P1-12** | No adelanto de P2/P3: sin `bfpLayout`/`DiagramCanvas`/DesignPanel/`bfp_disenos`; sin `GET /diagrama`; sin exportación PNG/PDF/JSON; `/verificar` sin checklist de 10 puntos ni estados manuales | árbol, API, docs | pendiente |
| **P1-13** | Compatibilidad API-P0: rutas/campos P0 conservados; endurecimientos deliberados (`caudal>0`, `fuente_dato` medido) documentados y con tests P0 actualizados | tests D1, API-P0 vs API-P1, reporte | pendiente |
| **P1-14** | Documentación honesta: reporte P1 con resumen/evidencias/ADR/hallazgos/simplificaciones/riesgos/pendientes; ADR-007/008 y API-P1 finales; ADR-004 v1.2 coherente; sin contradicciones ni promesas falsas | `reports/`, `docs/00/**` | pendiente |

---

## 4. Hallazgos

*(Se completa al cierre con severidad, evidencia y corrección mínima.)*

| ID | Severidad | Criterio | Hallazgo | Evidencia | Corrección mínima |
|---|---|---|---|---|---|
| — | — | — | Sin hallazgos registrados: dictamen en revisión | — | — |

---

## 5. Evidencia recolectada

*(Se completa al cierre: comando/archivo → resultado → criterio.)*

---

## 6. Veredicto

**PENDIENTE.** Se emitirá al recibir del lead el commit congelado y la evidencia CI 4/4.
**SIN VETO** ⇔ P1-01…P1-10 conformes con evidencia + P1-11…P1-14 conformes o aceptados por el
lead. **VETO** ⇔ falla un bloqueante, aparecen secretos/Supabase/HIDRIA, los fixtures no son
fieles al Instructivo, o el CI no es verde/verificable.

---

## 7. Insumos necesarios para el cierre

1. Commit/SHA congelado de `p1/captura-bfd` y aviso del lead.
2. CI 4/4 del SHA (URL o logs) con los jobs `build`, `lint`, `d1-tests`, `e2e`.
3. `tests/fixtures/ejemplo{1,2,3}-*.json` + E2E que los consume (auditoría del revisor).
4. `reports/coding_team_report01.md` de P1 (nombre exacto a confirmar) y ADR-007/008 finales.
5. Decisión del lead si algún endurecimiento de API-P1 requiere aceptación explícita.

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-12 | revisor-especificaciones | Apertura: método, base y checklist P1-01…P1-14; sin veredicto |
