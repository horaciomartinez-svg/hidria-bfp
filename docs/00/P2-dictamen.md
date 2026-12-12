# Dictamen P2 — SnapFlowH2O · Motor de dibujo, lienzo y personalización

> **ESTADO: EMITIDO (v1.1 — re-evaluación tras H-01/H-02).**
> **VEREDICTO: SIN VETO.** Los hallazgos H-01 (etiquetas atravesadas por líneas/mal
> asociadas) y H-02 (evidencia sin métrica etiqueta↔línea) quedaron **corregidos y
> verificados** en el SHA `6646947`: etiquetas colocadas junto a su propia corriente, halo
> blanco de respaldo y evidencia con **0** en las 6 métricas por fixture (incluye
> `etiqueta_Vs_línea` y `mal_asociadas`). El resto del checklist sigue conforme; los datos,
> modelo, migración y contrato no cambiaron. Único pendiente: reporte P2 en el PR de cierre
> (documento, no bloqueante; criterio de fases anteriores).

- **Fase:** P2 — «Motor de dibujo + personalización» (Arquitectura §10; §11.2)
- **Rama:** `p2/dibujo-personalizacion` · **Commit evaluado:** `66469470c750bb4d3f81ea58a7e6696743c0d872`
  (remota `github.com/horaciomartinez-svg/hidria-bfp`), árbol congelado y limpio.
- **Fecha de apertura:** 2026-12-12 · **Emisión v1.0:** 2026-12-12 (VETO)
  · **Re-evaluación v1.1:** 2026-12-12 (SIN VETO)
- **Revisor:** revisor-especificaciones · bfp_coding_team (sin participación en la implementación)
- **Normativa:** Arquitectura v2.1 §3 Paso 4, §4.2b, §4.3, §6, §7, §8, §10 (P2), §11.2,
  §12; Instructivo SRHDS §3.6, §4.1, §4.2, §8.1 y **Figuras 1–4** (pp. 7–11);
  `docs/00/API-P2.md` (vinculante); `docs/00/ADR/ADR-009`; `docs/00/ADR/ADR-004` **v1.3**
  (R/A ratificadas + A-02b + adenda A-03/O-01); ADR-007/008; TEAM.md §3–§4.

---

## 1. Objeto y método

Verificar de forma independiente que P2 entrega el documento BFD: migración 0003 y API de
diseño; `bfpLayout` puro/determinista; `DiagramCanvas` SVG propio; pantallas
`/personalizar/:id` y `/diagrama/:id`; personalización persistida con defaults neutros;
O-01 (adenda A-03 en ADR-004 v1.3) y O-02 (texto \|Δ%\|); **verificación visual de los 3
fixtures contra las Figuras 2–4**; tests unitarios/E2E; CI 4/4; sin secretos ni
Supabase/HIDRIA; sin adelanto de P3/R2; reporte honesto.

**Método aplicado (v1.1, cuatro capas):**
1. **Estática:** lectura del árbol congelado y cotejo con Arquitectura §6, API-P2, ADR-009,
   ADR-004 v1.3 e Instructivo §3.6/§4/§8.1.
2. **Ejecución local:** `npm run build` (tsc app + vite + tsc functions, 60 módulos),
   `lint`, `test:unit` (**70/70**), `test:d1` (**89/89**), `test:e2e` (**10/10**);
   migración 0003 local.
3. **Verificación visual independiente:** Figuras 1–4 extraídas del PDF con `pypdf`;
   PNG `read_image`; SVG: geometría de polilíneas, etiquetas, `data-corriente-id`,
   intersecciones etiqueta↔línea y asociación etiqueta↔corriente con script propio;
   comprobación de las 6 métricas de `P2-solapes.json`.
4. **Configuración remota:** GitHub API para run de CI, jobs/check-runs y PR.

**Regla de veredicto aplicada:** SIN VETO ⇔ P2-01…P2-09 conformes. VETO ⇔ falla un
bloqueante, la verificación visual muestra defectos de rotulación/legibilidad no
declarados, hay secretos/Supabase/HIDRIA, se adelanta P3/R2 o falta evidencia.

---

## 2. Veredicto

# SIN VETO

**H-01 y H-02 cerrados y verificados en `6646947`:**

- **Etiquetas junto a su propia corriente** (salidas y recirculación al lado del origen,
  primer tramo horizontal del bloque origen; entradas escalonadas en destino; pérdidas
  encima de su flecha; altura dinámica): las imágenes regeneradas muestran «24/318 m³/d
  Evaporación…», «84/Venteos y vapor», entradas externas («620/500/9,850 m³/d») y salidas
  de borde junto a sus líneas, sin las etiquetas en el canal ajeno que motivaron el VETO.
- **Halo blanco** en las etiquetas (`paint-order: stroke; stroke:#fff; stroke-width:3`) y
  `data-corriente-id` en textos y polilíneas (`DiagramCanvas.tsx`).
- **Evidencia ampliada:** `P2-solapes.json` (v2) reporta **0** en las seis métricas por
  fixture: etiqueta↔bloque, etiqueta↔etiqueta, etiqueta↔banda, fuera de lienzo,
  **etiqueta↔línea** y **mal asociadas** (margen de línea 2.5 px). La verificación
  independiente del revisor sobre los SVG regenerados confirma **0 cruces** (medición
  aproximada de bbox vs polilíneas) y **0 asociaciones incorrectas** atribuibles a
  corrientes (los únicos avisos de la medición aproximada son líneas de continuación de
  rótulos multilínea, no cruces ni asociaciones reales).
- **Pruebas:** `tests/unit/bfpLayout.test.ts` pasa a **31** tests; incluye
  `etiqueta↔línea` y asociación con control positivo forzado; total unit **70/70**.
  `scripts/evidencias-p2.mjs` mide con `getPointAtLength`/`getBBox` (margen 2.5) y ya forma
  parte de la evidencia reproducible.

**Resto del checklist:** conforme (P2-01…P2-12); sin hallazgos bloqueantes restantes.
**Sin cambios de datos/modelo/migración/contrato:** el fix es de presentación y evidencia.

**Condición de cierre:** `reports/coding_team_report03.md` se añade en el PR de cierre
(documento, no bloqueante; mismo criterio que P0/P1). El squash merge lo ejecuta el
supervisor con TEAM.md §3; el revisor no mergea.

---

## 3. Base de aceptación

| Fuente | Criterio aplicado |
|---|---|
| Arquitectura §10 (P2) y §11.2 | `bfpLayout`: 6 columnas, lienzo carta, auto-fit, rutas con convenciones, recirculación discontinua, personalización; `DiagramCanvas` + pantallas; marca |
| Arquitectura §3 Paso 4/5, §6, §7, §8 | Pantalla Personalizar/defaults (DA-BFP-10/RB-BFP-18); 1056×816; encabezado RB-BFP-13 y pie «Caudales en m³/d»; sin drag-and-drop |
| `docs/00/API-P2.md` | Migración 0003, GET/PUT `/diseno`, contrato de `bfpLayout`, personalización y fuera de alcance |
| ADR-009 | L1–L7; simplificación de nodos de mezcla/bifurcación; paleta por categoría; verificación visual y desviaciones esperadas; O-01/O-02 |
| ADR-004 v1.3 | R/A ratificadas, A-02b y adenda A-03 (O-01) vigentes |
| Instructivo SRHDS | §3.6, §4.1, §4.2, §8.1 y Figuras 1–4 |
| Plan §12 | T-BFP-03 unitarias `bfpLayout` (mínimo 25), E2E-BFP-01..10, CI 4 checks |
| TEAM.md §3–§4 | CI verde, sin secretos, aislamiento Supabase/HIDRIA, reporte honesto |

---

## 4. Evidencia ejecutada por el revisor (v1.1)

| # | Comprobación | Resultado |
|---|---|---|
| E-01 | `git rev-parse HEAD`, `git status`, `git show --stat 6646947` | HEAD = `6646947…` (rama `p2/dibujo-personalizacion`), **árbol limpio**; commit de 13 archivos: fix de `bfpLayout`, halo/`data-*` en `DiagramCanvas`, evidencia v2, tests y ADR-005 |
| E-02 | GitHub API: run **49026643545** | `head_sha = 6646947…`, `status: completed`, **`conclusion: success`** |
| E-03 | GitHub API: jobs | `build` ✅ (21:10:07→21:10:28Z), `lint` ✅ (→21:10:25Z), `d1-tests` ✅ (→21:10:31Z), `e2e` ✅ (→21:10:59Z) — **4/4 success** |
| E-04 | GitHub API: PR #6 | Head `6646947…`, base `main`; `mergeable: true`, `mergeable_state: clean`; check-runs `build`, `lint`, `d1-tests`, `e2e` success |
| E-05 | `npm run build` | **EXIT 0**; tsc app + vite config + `tsc -p tsconfig.functions.json`; vite **60 módulos** (1.33 s) |
| E-06 | `npm run lint` | **EXIT 0** |
| E-07 | `npm run test:unit` | **EXIT 0 — 70/70** (bfpUnits 16, bfpGraph 23, **bfpLayout 31**) |
| E-08 | `npm run test:d1` | **EXIT 0 — 89 tests / 14 suites / 89 pass / 0 fail**; migraciones 0001–0003 aplicadas; suites P0/P1/P2 (incluida `/diseno` y esquema 0003) |
| E-09 | `npm run test:e2e` | **EXIT 0 — 10/10 passed (41.1 s)**: P0 smoke, P1 captura/fixtures y P2 captura→personalizar→dibujo, recirculación, 3 fixtures en `/diagrama` |
| E-10 | Migración 0003 y API de diseño | `bfp_disenos` (FK/UNIQUE/cascada, `parametros` JSON con `CHECK json_valid`, timestamps); `GET/PUT /api/proyectos/:id/diseno` defaults/upsert/400/404/405/aislamiento — E-08 |
| E-11 | Figuras normativas | Figuras 1–4 extraídas del PDF (pp. 7–11) e inspeccionadas por el revisor: 6 columnas, cuadros con código+nombre, entradas izquierda, salidas derecha (producto desde PRO-01 en Fig. 2), evaporación/venteos arriba, pie «Caudales en m³/d», Fig. 1 con ecuación (P3) y lodos a la derecha en figuras (vs texto §4.2) |
| E-12 | Evidencias v2 | `reports/evidencias/P2-ejemplo{1,2,3}.{png,svg}` regenerados (12/12/2026 15:06), PNG **2112×1632**; `P2-solapes.json` v2 con **0** en `etiqueta_bloque`, `etiqueta_etiqueta`, `etiqueta_banda`, `fuera_lienzo`, **`etiqueta_linea`**, **`mal_asociadas`** en los 3 fixtures (19/21/18 etiquetas) |
| E-13 | Estructura visual (independiente) | 6 columnas en orden (bandas x=81…1009, ancho 153); **10/11/10** bloques en su columna; sin solapes bloque↔bloque; códigos/nombres dentro; texto 9–16 px; lienzo carta; sin recortes |
| E-14 | Convenciones visuales (independiente) | Entradas externas desde x=12 al bloque; `salida_sistema` hasta x=1044; `perdida_evap` hacia arriba; `retiro_lodos` hacia abajo (desviación esperada vs figuras); **0 segmentos no ortogonales**; recirculación discontinua cubierta por test/E2E |
| E-15 | Datos en el dibujo | Los 3 fixtures muestran los caudales de las Tablas 3–5: 800/640/9 850 m³/d; producto 96 desde PRO-01; venteos 84 como `perdida_evap`; EVA-01 descarga/EVA-02 retiro; rótulos R-7 en corrientes externas |
| E-16 | **Re-verificación H-01/H-02** | Análisis independiente de los SVG v2: **0 cruces etiqueta↔línea** (bbox aproximado); **0 etiquetas asociadas a corriente ajena**; las etiquetas de pérdidas y de borde quedaron junto a su flecha/tramo; los avisos aproximados restantes corresponden a líneas de continuación de rótulos multilínea (misma etiqueta), no a cruces. Imágenes v2 inspeccionadas con `read_image`; SVG analizados con script propio |
| E-17 | O-01 (ADR-004 v1.3) | §12 «Adenda ratificada A-03 (O-01)» presente; control de cambios 1.3; sin reapertura de R/A |
| E-18 | O-02 | `BlocksTable.tsx:310,417,499` con «0 < \|Δ%\| < 5» (corregido) |
| E-19 | Rutas/UI | `/`, `/nuevo`, `/editar/:id`, `/editar/:id/bloques`, `/editar/:id/corrientes`, **`/personalizar/:id`**, **`/diagrama/:id`**, `*`; sin drag-and-drop; marca/PWA conservadas (E-09) |
| E-20 | Alcance P2 (sin P3/R2) | `git grep` de `BalancePanel`, `ChecklistPanel`, export PNG/PDF/JSON, RB-BFP-15, R2, presets, `/api/.../diagrama` → sin implementaciones; menciones sólo «requisito para exportar» y comentarios de migración; `DiagramCanvas` sólo React/bfpLayout |
| E-21 | Secretos/aislamiento | `.env`/`.dev.vars` no trackeados; 0 patrones de secreto en tracked/historial; 0 referencias operativas a Supabase/HIDRIA; `database_id` permitido, `account_id` fuera |
| E-22 | Inventario/higiene | Sin `node_modules/`, `dist/`, `.wrangler/`, `.env` versionados; evidencias intencionales versionadas; sin rutas absolutas |
| E-23 | Documentación | ADR-009/API-P2 finales; ADR-004 v1.3; O-02 corregido; **falta `reports/coding_team_report03.md`** (pendiente admitido, PR de cierre) |
| E-24 | Limitaciones | D1 remota no auditable desde repo/API (el supervisor reporta 0003 aplicada); logs CI no descargables sin token (conclusión por API + reproducción local); Figuras 2–4 ilustrativas (cotejo estructural, no pixel a pixel) |

---

## 5. Checklist verificable (v1.1)

Leyenda: `conforme` · `conforme parcial` · `hallazgo` · `no verificable`.

### 5.1 Bloqueantes

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **P2-01** | Migración 0003 y API de diseño conforme API-P2 §1: `bfp_disenos` (FK cascada, UNIQUE proyecto, JSON con CHECK, timestamps), aditiva; GET/PUT `/diseno` (defaults/guardado, validación, upsert, 400/404/405, seguridad); aplica en D1 local | **conforme** | E-05/E-08/E-10; `migrations/0003_disenos.sql`; `functions/_lib/validar-diseno.ts`; `functions/api/proyectos/[id]/diseno.ts` |
| **P2-02** | `bfpLayout` puro/determinista: lienzo 1056×816; encabezado RB-BFP-13 + pie; 6 columnas; bloques por categoría/orden sin solapes; rutas ortogonales con convenciones; etiquetas R-7; auto-fit ≥9 px sin recortar | **conforme** | E-13/E-14; `src/lib/bfpLayout.ts`; tests `bfpLayout.test.ts` (lienzo/encabezado/columnas/bloques/rutas/etiquetas/determinismo/legibilidad) |
| **P2-03** | `DiagramCanvas` SVG propio (sin librerías), `viewBox`, flechas, `stroke-dasharray`, estilos recto/redondeado/sombra, fuente/colores, `data-*`, halo de etiquetas | **conforme** | `src/components/DiagramCanvas.tsx` (halo + `data-corriente-id`); E-09 recirculación discontinua; E-19 |
| **P2-04** | Rutas/UI `/personalizar/:id` entre captura y dibujo y `/diagrama/:id`; flujo de pasos; vista previa; Guardar/Restablecer/Ir; marca; sin drag-and-drop | **conforme** | `src/App.tsx:25-26`; `PersonalizarPage.tsx`; `DiagramaPage.tsx`; E-09; E-19 |
| **P2-05** | Personalización persistida y defaults exactos (negro/Arial/recto/auto); no elimina información ni la paleta por categoría (RB-BFP-17/18); límites de catálogo | **conforme** | Tests unit de diseño; tests D1 de defaults/upsert; E-09; ADR-009 L2/L3 |
| **P2-06** | O-01 y O-02: ADR-004 v1.3 registra la adenda A-03 ratificada sin reabrir R/A; O-02 texto con «\|Δ%\| < 5» | **conforme** | E-17; E-18 |
| **P2-07** | Verificación visual independiente contra Figuras 2–4: estructura, convenciones, rotulación (códigos/nombres/caudales m³/d/R-7) y legibilidad carta; desviaciones esperadas declaradas; **sin etiquetas atravesadas ni mal asociadas** | **conforme** (H-01/H-02 cerrados) | E-11…E-16; `P2-solapes.json` v2 con 6 métricas en 0; verificación independiente 0 cruces/0 malas; imágenes v2 sin cruces |
| **P2-08** | Tests: unitarias `bfpLayout` (mínimo 25) y diseño; E2E flujo captura→personalizar→BFD; sin regresión P0/P1; build/lint verdes | **conforme** | E-07 70/70 (**bfpLayout 31**); E-08 89/89; E-09 10/10; E-05/E-06 |
| **P2-09** | CI 4/4 verde en el SHA congelado, sin atajos, contexts exactos; PR mergeable | **conforme** | E-02/E-03/E-04: run 49026643545 4/4; PR #6 clean; E-05…E-09 reproducen localmente |

### 5.2 Mayores / observaciones

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **P2-10** | No adelanto de P3/R2: sin checklist §8.1, `BalancePanel`/`ChecklistPanel`, RB-BFP-15, exportación PNG/PDF/JSON, tabla por bloque, R2 ni presets; sin drag-and-drop | **conforme** | E-20 |
| **P2-11** | Secretos/aislamiento: `.env`/`.dev.vars` fuera de git; 0 secretos en tracked/historial; 0 referencias operativas a Supabase/HIDRIA; `database_id` permitido, `account_id` fuera | **conforme** | E-21/E-22 |
| **P2-12** | Documentación honesta: reporte P2 con evidencias; ADR-009/API-P2 finales; ADR-004 v1.3; desviaciones y límites declarados | **conforme parcial — reporte pendiente admitido** | E-23: falta `reports/coding_team_report03.md`; se añade en el PR de cierre (no bloqueante) |

---

## 6. Hallazgos (v1.1)

| ID | Severidad | Criterio | Estado / hallazgo | Evidencia | Acción |
|---|---|---|---|---|---|
| **H-01** | **Bloqueante — CERRADO** | P2-07 | Etiquetas atravesadas por líneas y/o asociadas a otra corriente (v1.0). **Corregido**: etiquetas al lado del origen con primer tramo dimensionado, halo blanco de respaldo y `data-corriente-id`; 31 tests de layout y evidencia v2 con 0 cruces/0 malas; verificado por el revisor | v1.0: crops/coords; v1.1: E-12/E-16; `bfpLayout.ts`, `DiagramCanvas.tsx`, tests, `P2-solapes.json` | Ninguna; cerrado |
| **H-02** | **Mayor — CERRADO** | P2-07/P2-08 | La evidencia v1.0 no medía etiqueta↔línea ni asociación. **Corregido**: `medirLineasYAsociacion` con `getPointAtLength`/`getBBox` (margen 2.5), métricas en `P2-solapes.json` y tests con control positivo (6 métricas en 0) | E-12/E-16; `scripts/evidencias-p2.mjs:188-287`; `tests/unit/bfpLayout.test.ts:480-612` | Ninguna; cerrado |
| **H-03** | **Menor — CERRADO** | P2-07 | Las etiquetas de entradas/salidas de borde quedaban a 64–96 px de su flecha (v1.0). **Corregido**: ahora junto a su tramo/origen (p. ej. «620 m³/d / Red municipal» a ~19 px del tramo; salidas de borde junto a su flecha) | E-16; imágenes v2 | Ninguna; cerrado |
| **H-04** | Observación | P2-07 | Los troncos compartidos sin nodo de bifurcación (p. ej. PRE-01 320/260 en Ej. 3) son la simplificación declarada en ADR-009 L1 (sin nodos de mezcla/bifurcación); no alteran cifras | ADR-009 L1; E-14/E-15 | Ninguna en P2; nodos explícitos serían extensión futura |

---

## 7. Desviaciones esperadas (aceptadas, no hallazgos)

1. **Estilo monocromo rojo institucional de las figuras vs marca/paleta por categoría**
   (DA-BFP-9/RB-BFP-17; ADR-009 L2): el color nunca sustituye información; códigos y
   etiquetas se conservan.
2. **Encabezado documental RB-BFP-13** (título, empresa/planta, año, unidad, versión, fecha,
   período, responsable) y pie «Caudales en m³/d»: las figuras están recortadas y no los
   muestran; su ausencia no es exigible a la app.
3. **Retiro de lodos hacia abajo** (texto §4.2) frente a **derecha en las Figuras 2–4**:
   DA-BFP-1 hace prevalecer el texto; se registra la diferencia.
4. **Ecuación de balance** bajo el bloque (Figura 1) y `BalancePanel`: son P3; P2 muestra el
   caudal en cada flecha.
5. **Sin nodos explícitos de mezcla/bifurcación**: simplificación declarada en ADR-009 L1;
   las figuras también dibujan flechas separadas hacia el bloque.
6. **Producto** como flecha externa al borde derecho con rótulo (Figura 1 lo ilustra como
   cuadro destino): el texto sólo exige flecha rotulada; aceptado.
7. **Figuras recortadas vs lienzo carta completo** con seis columnas y encabezado:
   diferencia de soporte, no de contenido.

---

## 8. Corrección aplicada y verificada (registro de v1.0 → v1.1)

**Cambios del commit `6646947` (no alteran datos ni contrato):**
1. `bfpLayout.ts`: etiquetas de `salida_bloque`/`recirculacion` al lado del **origen**
   (primer tramo horizontal dimensionado al ancho del rótulo + 12; rótulo encima antes del
   primer giro), salidas/entradas escalonadas, altura dinámica y sin rótulos en fan-in.
2. `DiagramCanvas.tsx`: halo blanco (`paint-order: stroke`, `stroke-width: 3`) y
   `data-corriente-id` en textos y polilíneas.
3. `scripts/evidencias-p2.mjs` + tests: `etiquetaVsLinea` (muestreo con
   `getPointAtLength`, margen 2.5) y `malAsociadas` por `data-corriente-id`; helper
   `detectarColisionesEtiquetas` ampliado; **31** tests de layout.
4. Evidencias v2 regeneradas: PNG 2112×1632 y SVG con 6 columnas/10-11-10 bloques/19-21-18
   corrientes; `P2-solapes.json` con **0** en las 6 métricas por fixture.

**Verificación del revisor (v1.1):** E-12/E-16 — evidencia v2, análisis independiente de
los SVG (0 cruces, 0 malas), imágenes sin las etiquetas en el canal ajeno; CI 4/4 y suites
locales en verde. No quedan correcciones pendientes para H-01/H-02.

**Si en el futuro se altera el layout:** repetir `npm run test:unit`, `test:d1`,
`test:e2e`, regenerar `reports/evidencias` y verificar de nuevo 0 cruces/0 malas; el
criterio de aceptación visual es el mismo.

---

## 9. Conformidad resumida (para el lead)

- **Datos/API/migración:** conformes; 0003 aplica local; `/diseno` cumple contrato; 21+
  tests D1 de la API de diseño; defaults y persistencia correctos.
- **Layout/Canvas/UI:** estructura, convenciones, datos, rótulos y personalización
  conformes; **H-01/H-02/H-03 cerrados** con evidencia v2; halo y asociación verificados.
- **Pruebas/CI:** 70 unit (31 layout), 89 D1, 10 E2E; build/lint; run 49026643545 4/4 en
  `6646947`; PR #6 mergeable/clean.
- **Normativo:** ADR-004 v1.3 (O-01), O-02 corregido, desviaciones esperadas aceptadas; sin
  secretos ni Supabase/HIDRIA; sin adelanto P3/R2.
- **Pendiente documental admitido:** `reports/coding_team_report03.md` en el PR de cierre.
- **Merge autorizado por el revisor (SIN VETO).** El squash merge lo ejecuta el supervisor
  conforme a TEAM.md §3; el revisor no mergea.

---

## 10. Aprobaciones y control

| Rol | Nombre | Resultado |
|---|---|---|
| revisor-especificaciones | este dictamen (v1.1) | **SIN VETO** — H-01/H-02/H-03 cerrados y verificados; H-04 observación; P2-12 parcial por reporte (no bloqueante) |
| qa-tester / supervisor | evidencia local/CI y evidencia visual v2 | conformes y reproducidas por el revisor |
| supervisor (lead) | squash merge y reporte de cierre | autorizado por el revisor (SIN VETO); el lead ejecuta merge y añade `reports/coding_team_report03.md` |

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-12 | revisor-especificaciones | Apertura: método, base, protocolo visual y checklist P2-01…P2-12; sin veredicto |
| 1.0 | 2026-12-12 | revisor-especificaciones | Dictamen final sobre `b9acb35`: **VETO** por H-01 (etiquetas atravesadas/mal asociadas); H-02 Mayor (evidencia); H-03/H-04 menores; resto conforme |
| 1.1 | 2026-12-12 | revisor-especificaciones | Re-evaluación sobre `6646947`: **SIN VETO**; H-01/H-02/H-03 cerrados con evidencia v2 (6 métricas en 0, 0 cruces/0 malas), 70 unit/31 layout, 89 D1, 10 E2E, CI 4/4; desviaciones esperadas y H-04 observación mantenidas |
