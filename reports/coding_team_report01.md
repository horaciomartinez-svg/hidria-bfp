# Reporte de fase — P0 · SnapFlowH2O (App del Diagrama de Bloques de Agua · MD-OHI)

**Equipo:** `bfp_coding_team` (agentes autónomos DeepSeek Harness) · **Fase:** P0 — «Scaffold + referencia»
**Fecha de cierre:** 2026-12-11 · **Documento rector:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 · **Normativo:** `docs/00/Instructivo-BFD-SRHDS.pdf` (DA-BFP-1)
**Modelo:** DeepSeek-V4.1-Flash-1017 (harness `deepseek-flash`); **prohibido GLM — no se utilizó**.

---

## 1. Resumen ejecutivo

P0 quedó **cerrada y verificada**: repositorio público `hidria-bfp` con scaffold React 18 + TypeScript + Vite + Tailwind + PWA, marca SnapFlowH2O, backend Cloudflare Pages Functions + D1 `bfp-db`, migración inicial §4.2, seguridad ligera, smoke test, CI con los 4 checks exigidos y **CI 4/4 verde en `main`**.

- **Commit de cierre en `main`:** `d132e2fd47924f64b3c639e711a34ff6fb51ca5e` (squash merge del PR #1).
- **CI en `main`:** run `48852772970` → `build` ✅ `lint` ✅ `d1-tests` ✅ `e2e` ✅ (4/4).
- **CI en la rama `p0/scaffold`:** runs `48847361219` (push, commit `6176d48`), `48848317885` (PR, mismo SHA) y `48851799140` (push documental, `fe05f83`) → **success 4/4** en todos.
- **Dictamen independiente:** `docs/00/P0-dictamen.md` v1.1 — **SIN VETO** (`revisor-especificaciones`); VETO inicial H-01 (ruleset no protegía `main`) fue corregido y re-verificado.
- **PR:** #1 «P0: scaffold SnapFlowH2O + Pages Functions/D1 + CI 4 jobs + marca», base `main`, squash por el supervisor.
- **Sin secretos en el repositorio.** Sin Supabase. Sin recursos HIDRIA-ECT/Kanban. No se inició P1.

### Constitución del equipo (TEAM.md §2 — 7 roles, modelo único DeepSeek-V4.1-Flash-1017)

| Agente | Rol | Resultado de P0 |
|---|---|---|
| **supervisor** (`lead`) | Coordinación y cierre | Integración, CI, PR, squash merge, reporte y suspensión |
| **arquitecto-d1** | Base de datos | `migrations/0001_init.sql`, `wrangler.toml`, migración aplicada local y remoto, ADR-002 |
| **dev-frontend** | UI | Scaffold React/Vite/Tailwind/PWA, marca en UI, `public/`, ADR de diseño implícito |
| **dev-worker** | API | Pages Functions `/api`, `bfpUnits.ts`, seguridad ligera, ADR-003/ADR-006 |
| **qa-tester** | Calidad | 19 tests d1-tests + 3 E2E, orquestadores locales, ADR-005 |
| **revisor-especificaciones** | Fidelidad normativa | ADR-004 (Instructivo vs arquitectura), dictamen v1.1 SIN VETO |
| **devops** | CI/CD | `.github/workflows/ci.yml` (4 jobs), `docs/00/CI.md` |

---

## 2. Estado por objetivo de P0

| # | Objetivo P0 | Estado | Evidencia |
|---|---|---|---|
| 1 | Scaffold React 18 + TS + Vite + Tailwind + PWA + marca; CI 4 jobs | **Completado** (con simplificaciones §6) | `package.json`, `vite.config.ts`, `index.html`, `public/`; run CI 4/4 |
| 2 | Backend: `wrangler.toml` + binding D1 `bfp-db`; migración §4.2 aplicada local y remoto; API `GET/POST /api/proyectos` y `GET/PUT/DELETE /api/proyectos/:id` | **Completado** (+ GET/POST anidados mínimos, ADR-006) | `migrations/0001_init.sql`, `functions/**`, tablas remotas verificadas |
| 3 | Seguridad ligera sin auth; `BFP_API_TOKEN` opcional Bearer; documentar en `docs/00` | **Completado** | `docs/00/seguridad.md`, `functions/api/_middleware.ts`, tests Bearer 401/200, ADR-003 |
| 4 | Smoke test (d1-tests): proyecto «Industria Química Ejemplo» 2026/«300 días», bloques CAP-01 y ALM-01, 2 corrientes vía API, persistencia y normalización m³/d (1 L/s = 86.4) | **Completado** | `tests/d1/api-p0.test.mjs`: **19/19 pass**; 10 L/s → `caudal_m3d = 864`; persistencia y cascada |
| 5 | REA opcional sobre draw.io Desktop, 4 funciones, evidencia por función | **No completado (opcional)** — target ausente | `docs/00/REA-findings.md`: plugin REA disponible; draw.io Desktop **no instalado** (verificado en registro, Appx, menús, `Program Files`, `%LOCALAPPDATA%\Programs`, `scoop` y PATH). No se descargó software |
| 6 | ADR ante ambigüedad; tests antes de implementación visible; reporte honesto; suspensión | **Completado** | 6 ADR; tests escritos contra contrato antes de cerrar; este reporte; suspensión al final |

Criterio de salida del plan §10: **CI verde; `wrangler pages dev` levanta app+D1; smoke test; reporte P0** → cumplido (verificación local + CI).

---

## 3. Evidencias técnicas

### 3.1 Repositorio y gobierno

- Repo público `github.com/horaciomartinez-svg/hidria-bfp`, rama por defecto **`main`**.
- Ruleset `proteccion-main` (id 29296563): `active`; reglas `deletion`, `non_fast_forward` y `required_status_checks` con los contexts exactos `build`, `lint`, `d1-tests`, `e2e`; `bypass_actors = []`; `conditions.ref_name.include = ["~DEFAULT_BRANCH", "refs/heads/main"]`.
- **H-01 corregido:** el dictamen detectó que la rama por defecto era `bootstrap` (primera rama publicada) y el ruleset protegía esa rama, no `main`. Se cambió `default_branch` a `main`, se añadió `refs/heads/main` a las condiciones, se verificó `main.protected = true` y se eliminó `bootstrap`. Registro: ADR-001 «Actualización 2026-12-11 — corrección de H-01» y dictamen v1.1 §7.
- PR #1 mergeado por squash por el supervisor; sin force push; sin modificar reglas para saltar checks.
- Única incidencia operativa: a partir de ~18:47Z el endpoint git de `github.com` devolvió *Connection reset* de forma persistente (mientras `api.github.com` seguía operativo). Los commits documentales finales y el cierre se hicieron por la API de Git de GitHub; el estado del remoto y los runs de CI son la fuente de verdad.

### 3.2 D1 y migración

- `migrations/0001_init.sql`: `bfp_proyectos`, `bfp_bloques`, `bfp_corrientes` exactas a §4.2 (PK autoincrement, NOT NULL, defaults `datetime('now')`, `CHECK` cat 1–6/tipo/caudal/estado físico, `UNIQUE(proyecto_id, codigo)`, FKs `ON DELETE CASCADE`) + 6 índices.
- Aplicada **local** y **remota** con `wrangler d1 migrations apply bfp-db --local|--remote` (10 comandos, sin errores); remoto verificado: 3 tablas + `sqlite_sequence`, 6 índices `idx_bfp_*`, `pragma foreign_keys = 1`, conteos 0/0/0.
- `wrangler.toml`: Pages `snapflowh2o`, `pages_build_output_dir = "dist"`, `migrations_dir = "migrations"`, binding `DB` → `database_name = "bfp-db"`, **sin** `database_id` ni `account_id` (ADR-001/ADR-002; wrangler resuelve por nombre con la cuenta autenticada).
- `bfp_disenos` (§4.2b) diferida a P2 — ADR-002.

### 3.3 API y seguridad

- Rutas P0 implementadas: `GET /api/health`; `GET/POST /api/proyectos`; `GET/PUT/DELETE /api/proyectos/:id`; `GET/POST /api/proyectos/:id/bloques`; `GET/POST /api/proyectos/:id/corrientes` (contrato: `docs/00/API-P0.md`).
- Validación en Worker (SQL 100 % parametrizado), normalización de caudal con factores exactos (`m3/d`=1, `l/s`=86.4, `m3/h`=24, `gpm`=5.45099296896; redondeo a 6 decimales), coherencia por tipo de corriente, `es_estimado` exige `metodo_estimacion`, ids del mismo proyecto, cascada y 404.
- Seguridad ligera: sin auth de usuarios; si `BFP_API_TOKEN` existe y no está vacío **todas** las `/api/*` exigen `Authorization: Bearer` (401 sin token, 200 con token; probado con dos servidores en el smoke suite).
- `src/lib/bfpUnits.ts` puro (sin DOM/Node/Worker), reusable por frontend, Worker y tests.

### 3.4 Pruebas ejecutadas (local y CI)

| Suite | Resultado | Evidencia |
|---|---|---|
| `npm run build` | EXIT 0 | `dist/index.html` + assets (Vite 6.4.6); CI job `build` success |
| `npm run lint` | EXIT 0 (eslint 9 flat) | CI job `lint` success |
| `npm run test:d1` | **19/19 pass, 0 fail** (4 suites) | CI job `d1-tests` success; cubre 200/201/400/401/404, Bearer 401/200 y cascada |
| `npm run test:e2e` | **3 passed** | CI job `e2e` success (`/`, manifest PWA, iconos 192/512, `/api/health`) |
| Migración D1 local y remota | OK | 3 tablas, 6 índices, FK=1, conteos 0/0/0 en remoto |
| Smoke §4 | OK | proyecto «Industria Química Ejemplo» (`anio_base` 2026, periodo «300 días»), bloques CAP-01/ALM-01, 2 corrientes, 10 L/s → 864 m³/d, DELETE cascada y 404 |

### 3.5 Marca y PWA

- `public/manifest.webmanifest`: `name`/`short_name` **SnapFlowH2O**, `theme_color` `#0E4E8A`, `display: standalone`, iconos 192/512 `any` + `maskable`; `sw.js` propio (cache-first de assets, network-first en navegación, `/api` nunca cacheada) registrado solo en producción.
- Logo horizontal oficial y variante transparente en `public/`; header con logo transparente, tarjeta P0 con logo oficial, paleta de marca `#0E4E8A`/`#23B5D3`/`#1FA97A`/`#2E3A46`; título y nombre en manifiesto verificados en CI (E2E).
- Iconos redimensionados desde `docs/00/marca/SnapFlowH2O-icono-512.png` con margen de seguridad (contenido al 78 % del lienzo) y fondo blanco para máscaras.

---

## 4. ADRs de la fase

| ADR | Tema | Estado |
|---|---|---|
| ADR-001 | Bootstrap del repo y manejo del entorno (ruleset, `.env`, wrangler sin interpolación, resolución D1 por nombre) + corrección H-01 | Aceptado |
| ADR-002 | Migración D1 P0 (3 tablas §4.2; `bfp_disenos` diferida; local vs remoto) | Aceptado |
| ADR-003 | Seguridad ligera (sin auth de usuarios; `BFP_API_TOKEN` opcional Bearer) | Aceptado |
| ADR-004 | Discrepancias Instructivo SRHDS ↔ arquitectura v2.1 (DA-BFP-1): 7 discrepancias P1–P4, 14 ambigüedades A-01…A-14, 9 resoluciones R-1…R-9 propuestas para inicio de P1 | Aceptado / ratificado |
| ADR-005 | Estrategia de pruebas P0 (node:test + Playwright, D1 local emulado, criterios CI) | Aceptado |
| ADR-006 | Endpoints anidados mínimos en P0 (necesarios para el smoke §4; CRUD completo en P1) | Aceptado |

Dictamen: `docs/00/P0-dictamen.md` v1.1 — **SIN VETO**; H-01 «bloqueante — CERRADO»; hallazgos no bloqueantes H-02…H-07 registrados (H-02 = este reporte; H-03 corregido en el PR de cierre; H-04…H-07 → P1).

---

## 5. Hallazgos REA (opcional)

**Estado: NO EJECUTADO** — causa verificable: el plugin REA está disponible (servidor MCP `rea` con herramientas), pero **draw.io Desktop (Apache 2.0) no está instalado** en el entorno y no se descarga software en esta fase. Detalle en `docs/00/REA-findings.md`. No bloquea P0 (era opcional); si se autoriza en P2, repetir el análisis dirigido a render de canvas, conectores ortogonales, serialización del grafo y export SVG/PNG, sin copiar código decompilado (DA-BFP-8).

---

## 6. Simplificaciones (declaradas)

1. **Wrangler no interpola variables en `wrangler.toml`** (verificado en 4.162.0: `${CLOUDFLARE_DATABASE_ID}` llega literal y la API responde `Invalid uuid`). Se optó por declarar solo `database_name = "bfp-db"` sin IDs: wrangler resuelve la base por nombre con la cuenta autenticada (local y remoto probados). Los IDs siguen en `.env` para despliegues futuros (ADR-001).
2. **`.env` quedó en la raíz del workspace**, que también es la raíz del repo, porque así estaba provisionado; se excluye con `.gitignore` (nunca tracked, verificado) y no se copia a artefactos ni prompts. En CI no existe `.env`.
3. **API P0 = subconjunto de §4.3**: se añadieron `GET/POST` anidados de bloques y corrientes para poder cumplir el smoke «vía API»; `PUT/DELETE` anidados, `/diagrama`, `/verificar` y `/diseno` quedan para P1–P3 (ADR-006).
4. **Autogenerado de códigos** = siguiente consecutivo sobre códigos existentes (máx. 99 en P0); la garantía de **no reutilización de códigos eliminados** (RB-BFP-2) requiere contador persistente y se implementa en P1.
5. **PWA con service worker propio** (sin `vite-plugin-pwa`) para reducir dependencias y riesgo de compatibilidad; requisito P0 (manifiesto + SW + iconos instalables) cumplido.
6. **Assets web optimizados**: los originales de 5 MB / 0.85 MB viven en `docs/00/marca/`; en `public/` se sirven derivados redimensionados (logo 1200 px, iconos 192/512, favicon, apple-touch-icon) para no inflar el build.
7. **E2E = smoke mínimo (3 tests)**, según alcance P0; la ampliación con los flujos de tablas y ejemplos del Instructivo es P1 (plan §12).
8. **`compatibility_date`** de `wrangler.toml` acoplada a la build de workerd disponible en el entorno; revisar al actualizar wrangler.
9. **Sin despliegue a Cloudflare Pages** en P0: el criterio era `wrangler pages dev` + D1 (cumplido); publicación/dominio queda para P4.

---

## 7. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación / estado |
|---|---|---|
| Flakiness de `wrangler pages dev`/workerd en CI (arranque lento, `SQLITE_BUSY`) | Jobs rojos intermitentes | `persist-to` aislado, servidores en serie, reintento único, readiness 120/240 s, timeouts 20/25 min; CI verde 4/4 en 4 runs |
| Puertos fijos locales (8788/8789/8790) | Colisión en ejecución local concurrente | Lock de instancia única en d1-tests y mensaje claro en e2e; CI aislado |
| Node local 26 vs CI 22 | Diferencias menores | Lockfile v3 y CI con Node 22 (referencia); build/lint/tests verdes en ambos |
| Acoplamiento de tests al contrato/UI P0 | Ruido al evolucionar P1 | Tests fijan contrato explícito (`docs/00/API-P0.md`); cambios exigen actualizar tests y ADR-005, no «ablandarlos» |
| FKs de `origen_bloque_id`/`destino_bloque_id` sin acción de borrado (§4.2) | Decisión al borrar bloques en P1 | Migración nueva/revisión en P1 (ADR-002) |
| Wrangler carga `.env` local automáticamente | Exposición local de variables | `.env` gitignored; CI sin `.env`; no se imprimen valores; `--binding BFP_API_TOKEN=` determinista en tests |
| Endpoint git de github.com inestable (connection reset) | Bloqueo de push directo | Cierre documental vía API de GitHub; CI como verificación; ya mitigado |
| REA no ejecutado | Deuda opcional | Documentado; requiere instalar draw.io Desktop y autorización |
| Deploy Pages no realizado | Fuera de alcance P0 | Previsto P4 |

---

## 8. Pendientes para fases siguientes (NO iniciadas)

**P1** (requiere autorización expresa): CRUD completo de §4.3 (PUT/DELETE anidados, guardado atómico), códigos por categoría sin reutilización, UI de datos generales + `BlocksTable` + `StreamsTable`, `bfpGraph.ts`/verificación, tests Worker/D1 ≥30, E2E de flujo, ratificación de R-1…R-9 y decisiones D-01…D-07 de ADR-004, corregir H-04/H-06/H-07. **P2:** `bfpLayout.ts` + `DiagramCanvas` + `DesignPanel`, `bfp_disenos`. **P3:** `/verificar`, `BalancePanel`, `ChecklistPanel`, export PNG 2×. **P4:** PWA final, paletas, R2 opcional, despliegue Pages/dominio, dump JSON. **REA:** opcional si se instala draw.io Desktop.

---

## 9. Declaración de cierre y suspensión

- Criterios P0 cumplidos: CI **4/4 verde en `main`** (run `48852772970`), `wrangler pages dev` levantando app+D1, smoke test reproducible, reporte emitido, dictamen **SIN VETO**.
- Sin secretos en `repo`/historial; `.env` fuera de git; sin Supabase ni recursos HIDRIA.
- **El equipo `bfp_coding_team` SUSPENDE** su operación al cierre de este reporte. **No se inicia P1** ni ninguna otra fase sin autorización explícita del responsable.

*Reporte generado por el supervisor con evidencia verificable; los run de CI, el PR y los ADR/dictamen citados quedan en el repositorio como respaldo.*
