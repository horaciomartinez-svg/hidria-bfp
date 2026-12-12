# ADR-008 — Motor de grafo, captura, correcciones y pruebas de P1

- **Fecha:** 2026-12-12 · **Estado:** aceptado
- **Decisor:** supervisor (lead) · `bfp_coding_team`
- **Ámbito:** `bfpGraph.ts`, verificación P1, UI de captura, fixtures/E2E y correcciones H-03/H-04/H-06.
- **Base:** Arquitectura v2.1 §4.3, §5, §6.1, §8, §10, §11.2, §12; Instructivo SRHDS §2–§8.

## Contexto

P1 exige el motor `bfpGraph.ts` (grafo por seis columnas + balance) y la UI de captura (datos generales,
`BlocksTable`, `StreamsTable`). Además el responsable ordenó cerrar tres hallazgos de P0 (H-03 referencias
v2.0, H-04 type-check de `functions/`, H-06 precache de `/`) y usar los tres ejemplos del Instructivo como
fixtures E2E. La fase no incluye `bfpLayout`/`DiagramCanvas`/`DesignPanel` (P2) ni exportación (P3).

## Decisiones

### G1 — `bfpGraph.ts` puro, compartido

- Módulo TypeScript puro en `src/lib/bfpGraph.ts`: sin DOM, sin APIs de Node, sin dependencias de Cloudflare.
  Lo consumen las Pages Functions (endpoint `/verificar`) y los tests unitarios.
- `construirGrafo(bloques)` produce las 6 columnas fijas (1 Captación … 6 Evacuación), con cada bloque en su
  columna ordenado por código; no calcula rutas ni SVG (eso es P2).
- `validarBFD(proyecto, bloques, corrientes)` calcula balance por bloque/global y hallazgos/advertencias con la
  semántica del ADR-007 y `docs/00/API-P1.md` §5.
- El layout para dibujo (`bfpLayout.ts`), rutas ortogonales y auto-fit quedan para P2: P1 solo fija columnas y
  validación.

### G2 — Verificación P1 expuesta por API y vista en UI

- `POST /api/proyectos/:id/verificar` (contrato API-P1 §5). No se implementa `GET /diagrama` (P2) ni el
  checklist de 10 puntos con estados `manual` (P3); P1 devuelve `valido`/`exportable` y hallazgos balance/reglas.
- La UI de captura incluye un panel **«Validación del BFD»** (botón «Validar»), en la pantalla de corrientes,
  que muestra: balance global, tabla de balance por bloque (ok/justificado/incumplido), hallazgos y
  advertencias. Es un subconjunto del futuro `BalancePanel` (P3), no el panel definitivo.
- El bloque `justificacion_balance` se edita en `BlocksTable` (campo opcional visible cuando se requiere).

### G3 — UI de captura (sin drag-and-drop)

- Rutas: `/` (lista), `/nuevo`, `/editar/:id` (datos generales), `/editar/:id/bloques`, `/editar/:id/corrientes`.
  Se añade `react-router-dom` como dependencia; no se implementa `/personalizar/:id` (P2) ni `/diagrama/:id` (P2/P3).
- `ProjectForm`: empresa, planta, descripción, año base, período, unidad de captura (con nota de que el BFD se
  rotula siempre en m³/d, R-1/D-03), frontera, responsable (marcado como requisito de exportable, R-4). Sin
  drag-and-drop; el diagrama se regenerará siempre desde las tablas (RB-BFP-16).
- `BlocksTable`: alta con categoría (código autogenerado mostrado tras crear), edición de nombre/descripción/
  justificación, borrado con confirmación explicando que elimina sus corrientes y que el código no se reutiliza.
- `StreamsTable`: alta/edición/borrado; selects de tipo, bloques de origen/destino según tipo; textos externos
  obligatorios según el tipo; caudal + unidad con conversión a m³/d visible (1 L/s = 86.4; galón EE. UU.);
  `es_estimado` + método; `fuente_dato` obligatorio si es medido; `estado_fisico` opcional y no dibujado.
- Identidad SnapFlowH2O y PWA de P0 se conservan; H-06 corrige el precache de `'/'`.

### G4 — Fixtures del Instructivo y E2E

- `tests/fixtures/ejemplo1-quimica.json`, `ejemplo2-maquiladora.json`, `ejemplo3-central.json` con proyecto,
  bloques y corrientes **exactos** de las Tablas 3–5 del Instructivo (10/11/10 bloques; 800/640/9,850 m³/d).
  Cada corriente medida lleva `fuente_dato` declarada («Ejemplo 1 del Instructivo SRHDS, Tabla 3»).
- E2E: los tres fixtures se cargan por API y se navega la UI para verificar tablas, conversión a m³/d y
  validación (balance global y por bloque, Δ=0, `valido=true`); además un escenario de captura manual por UI
  (crear proyecto, agregar bloque, agregar corriente) para cubrir el flujo de formularios.
- Los tests Worker/D1 (mínimo 30) cubren contador/no reutilización, histórico, `fuente_dato`, reglas por tipo,
  CRUD completo, cascada y verificación. Los tests unitarios de `bfpGraph`/`bfpUnits` corren con Vitest
  (`npm run test:unit`) dentro del job `d1-tests` del CI (se mantienen los 4 jobs exigidos).
- El revisor verifica aritméticamente los fixtures contra las tablas del Instructivo antes del merge
  (evita «fixtures inventados»); no se corrigen cifras del Instructivo.

### G5 — Correcciones obligatorias de P0

- **H-03:** actualizar a v2.1 las referencias al documento rector que aún digan v2.0 (TEAM.md §2 y
  Arquitectura §11.1/§11.2 de ejemplo; no se toca la sección histórica «Cambios v2.0»). Los reportes de fases
  cerradas son históricos y no se reescriben.
- **H-04:** `tsconfig.functions.json` + `tsc -p tsconfig.functions.json` dentro de `npm run build`, de modo que
  el type-check cubra `functions/**` y `src/lib/**` compartido.
- **H-06:** `public/sw.js` precachea `'/'` (y no `'/index.html'`) en `APP_SHELL`; el fallback de navegación usa
  la misma entrada.

### G6 — Enmienda ADR-001 (database_id)

Se registra en ADR-001/ADR-002 que `database_id` literal es aceptable y obligatorio en `wrangler.toml` para
Pages (decisión del responsable 2026-12-12). Se corrigen los comentarios del archivo y las afirmaciones
«sin database_id» de los ADR; no se revierte a `.env`.

## Consecuencias

- P1 entrega captura completa y validación básica; el diagrama visual, la personalización y la exportación
  siguen siendo P2/P3 (no se adelantan).
- Añadir `react-router-dom` y `vitest` requiere actualizar `package-lock.json`; un solo agente ejecuta
  `npm install` (dev-frontend) y el CI usa `npm ci`.
- La UI P1 es funcional, sin drag-and-drop; el usuario no posiciona bloques (RB-BFP-16).

## Evidencia

- Arquitectura v2.1 §4.3, §6.1, §8, §10-P1, §11.2-P1, §12.
- Instructivo SRHDS §2.1–§2.3, §3.3–§3.6, §4.1–§4.2, §5–§7 (Tablas 3–5), §8.1.
- `docs/00/API-P1.md`, `docs/00/ADR/ADR-007-api-datos-p1.md`.
