# Dictamen P2 — SnapFlowH2O · Motor de dibujo, lienzo y personalización

> **ESTADO: EN REVISIÓN — ESQUELETO.** No emite VETO ni SIN VETO. El veredicto se emitirá
> cuando el lead notifique commit congelado + CI 4/4 + evidencias visuales
> (`.tmp/evidencias-p2/` copiadas a `reports/evidencias/`). Este documento fija método, base
> de aceptación, protocolo de verificación visual y checklist P2-01…P2-12.

- **Fase:** P2 — «Motor de dibujo + personalización» (Arquitectura §10; §11.2)
- **Rama:** `p2/dibujo-personalizacion` · **Commit evaluado:** *pendiente de fijar por el lead*
- **Fecha de apertura:** 2026-12-12 · **Cierre:** *pendiente*
- **Revisor:** revisor-especificaciones · bfp_coding_team (sin participación en la implementación)
- **Normativa:** Arquitectura v2.1 §3 Paso 4, §4.2b, §4.3, §6, §7, §8, §10 (P2), §11.2 (P2),
  §12; Instructivo SRHDS §3.6, §4.1, §4.2, §8.1 y **Figuras 1–4** (pp. 7–11); `docs/00/API-P2.md`
  (vinculante); `docs/00/ADR/ADR-009`; `docs/00/ADR/ADR-004` **v1.3** (ratificación R-1…R-9 /
  A-01…A-14 / A-02b + adenda A-03/O-01); ADR-007/008; TEAM.md §3–§4.

---

## 1. Objeto y método

Verificar de forma independiente que P2 entrega el documento BFD: migración 0003 y API de
diseño; `bfpLayout` puro y determinista; `DiagramCanvas` SVG propio; pantallas
`/personalizar/:id` y `/diagrama/:id`; personalización persistida con defaults neutros;
registro O-01 (adenda A-03 en ADR-004 v1.3) y O-02 (texto \|Δ%\|); **verificación visual de los
3 fixtures contra las Figuras 2–4**; tests unitarios/E2E; CI 4/4; sin secretos ni
Supabase/HIDRIA; **sin adelanto de P3/R2**; reporte honesto.

**Método (cuatro capas):**
1. **Estática:** lectura del árbol congelado y cotejo con Arquitectura §6, API-P2, ADR-009,
   ADR-004 v1.3 e Instructivo §3.6/§4/§8.1 + Figuras.
2. **Ejecución local:** `npm run build` (incluye `tsc` app/vite/functions), `lint`,
   `test:unit`, `test:d1`, `test:e2e`; migración 0003 local.
3. **Verificación visual independiente:** cotejo de los PNG/SVG de los 3 fixtures contra las
   Figuras 2–4 (extraídas por el revisor del PDF) en estructura, convenciones, rotulación y
   legibilidad; el revisor abre los PNG (`read_image`) y lee los SVG.
4. **Configuración remota:** GitHub API (repo público) para run de CI del SHA, jobs/check-runs
   y PR.

**Regla de veredicto:** SIN VETO sólo si P2-01…P2-09 están verificados conformes con evidencia
y P2-10…P2-12 conformes o aceptados por el lead. VETO si falla un bloqueante, la verificación
visual muestra desviaciones no declaradas que alteren información obligatoria, hay
secretos/Supabase/HIDRIA, se adelanta P3/R2 o falta evidencia.

---

## 2. Base de aceptación

| Fuente | Criterio aplicado |
|---|---|
| Arquitectura §10 (P2) y §11.2 | `bfpLayout`: 6 columnas, lienzo carta, auto-fit texto, rutas con convenciones, mezclas/bifurcaciones, recirculación discontinua, inyección de diseño; `DiagramCanvas` + `DesignPanel` con preview; marca SnapFlowH2O |
| Arquitectura §3 Paso 4/5, §6, §7, §8 | Pantalla Personalizar y defaults DA-BFP-10/RB-BFP-18; ancho 1056×816; encabezado RB-BFP-13 y pie «Caudales en m³/d»; sin drag-and-drop |
| `docs/00/API-P2.md` | Migración 0003, contrato GET/PUT `/diseno`, contrato de `bfpLayout` (tipos/geometría), personalización UI y fuera de alcance |
| ADR-009 | Decisiones L1–L7, simplificación de nodos de mezcla/bifurcación en P2, paleta por categoría, verificación visual y desviaciones esperadas, O-01/O-02 |
| ADR-004 v1.3 | R/A ratificadas, excepción A-02b y **adenda A-03 (O-01)** vigentes |
| Instructivo SRHDS | §3.6, §4.1, §4.2, §8.1 y Figuras 1–4 (estructura, convenciones, rotulación) |
| Plan §12 | T-BFP-03 (unitarias `bfpLayout`, mínimo 25), E2E-BFP-01..10 (fixtures), CI 4 checks |
| TEAM.md §3–§4 | CI verde, sin secretos, aislamiento Supabase/HIDRIA, reporte honesto |

---

## 3. Protocolo de verificación visual (Figuras 2–4)

**Referencias del revisor.** Extraídas independientemente del PDF con `pypdf` (no se usan
capturas de otros): Figura 1 (p. 7, anatomía de bloque), Figura 2 (p. 8, Ej. 1), Figura 3
(p. 9, Ej. 2) y Figura 4 (p. 11, Ej. 3). Observaciones de las figuras normativas:

- Barra superior de **seis columnas** 1 Captación · 2 Almacenamiento · 3 Pretratamiento ·
  4 Proceso · 5 Tratamiento · 6 Evacuación, en ese orden.
- Cuadros de bloque con **código** y **nombre** dentro; sin equipos ni instrumentos.
- **Entradas externas** por la izquierda, con caudal y procedencia; **salidas del sistema** por
  la derecha, con caudal y destino (incluye «Agua incorporada al producto» desde PRO-01 en la
  Figura 2 y «Venteos y vapor» en la Figura 4); **evaporación** con flecha hacia arriba.
- Pie «Caudales en m³/d»; en la Figura 1, ecuación de balance bajo el bloque
  (`300 = 180 + 96 + 24`).
- Estilo monocromo rojo institucional; figuras recortadas, sin encabezado documental ni título.
- En **Figuras 2–4 el retiro de lodos se dibuja hacia la derecha** (EVA-02 → destino externo),
  mientras que el **texto §4.2** manda «lodos y retiros, hacia abajo».

**Qué coteja el revisor en cada evidencia** (`.tmp/evidencias-p2/ejemplo{1,2,3}.{png,svg}`):

| Dimensión | Criterio |
|---|---|
| Estructura | Lienzo 1056×816 (PNG 2× 2112×1632); seis columnas en orden; bloques por categoría; **10/11/10** bloques; sin solapamientos |
| Convenciones | Entradas al borde izquierdo; salidas del sistema al derecho; pérdidas hacia arriba; lodos hacia abajo; segmentos ortogonales; recirculación discontinua si aparece; último tramo con descarga/retiro en EVA |
| Rotulación | Código + nombre dentro de cada bloque; cada corriente con caudal en m³/d; entradas externas con procedencia y salidas/pérdidas/retiros con destino (R-7); etiquetas dentro del lienzo |
| Legibilidad | Carta horizontal; texto ≥9 px lógicos; etiquetas sin recorte ni desbordamiento; documento completo (encabezado RB-BFP-13 + pie) |
| Fidelidad de datos | Los 10/11/10 bloques y los caudales de las Tablas 3–5 (coincidencia con fixtures auditados en P1); ninguna cifra inventada |

**Desviaciones esperadas (declaradas en ADR-009 L6; no son hallazgos por sí mismas):**
(a) estilo monocromo rojo institucional de las figuras vs marca/categorías de la app
(DA-BFP-9/RB-BFP-17); (b) encabezado documental añadido (RB-BFP-13) y lienzo carta completo,
ausentes en figuras recortadas; (c) **retiro de lodos hacia abajo** por §4.2 texto, frente a
derecha en figuras (DA-BFP-1; se registra la diferencia); (d) ecuación de balance bajo el
bloque y `BalancePanel` son **P3** — en P2 el caudal va en las flechas; (e) nodos explícitos
de mezcla/bifurcación no se dibujan en P2 (ADR-009 L1, simplificación declarada; las figuras
también dibujan flechas separadas); (f) en la Figura 1 el producto se representa como cuadro
destino; el texto sólo exige flecha rotulada, por lo que en P2 es aceptable una flecha al borde
derecho con rótulo «Producto — agua incorporada». Cualquier otra diferencia se registra como
hallazgo con severidad.

---

## 4. Checklist verificable

Leyenda: `pendiente` · `conforme` · `hallazgo` · `no verificable`.

### 4.1 Bloqueantes

| ID | Criterio | Evidencia a exigir | Estado |
|---|---|---|---|
| **P2-01** | Migración 0003 y API de diseño: `bfp_disenos` con `id`, `proyecto_id` FK `ON DELETE CASCADE`, **parámetros JSON**, `created_at`/`updated_at`, `UNIQUE(proyecto_id)` y `CHECK(json_valid(parametros))` si D1 lo admite; aditiva (no toca tablas P1); `GET/PUT /api/proyectos/:id/diseno` conforme API-P2 §1 (defaults/`guardado`, validación hex/catálogo/`tamano_texto:auto`, upsert, 400/404, sin cambios de seguridad); aplica en D1 local | `migrations/0003*.sql`; `functions/api/proyectos/[id]/diseno.ts`; validadores; tests D1; `wrangler d1 migrations apply --local`; API-P1/P0 sin cambios | pendiente |
| **P2-02** | `bfpLayout` puro/determinista conforme API-P2 §2: lienzo **1056×816**; encabezado RB-BFP-13 (título, empresa/planta, año, unidad m³/d, versión, fecha, período, responsable) + pie «Caudales en m³/d»; 6 columnas; bloques por categoría en orden de código y sin solapamientos; rutas ortogonales con convenciones (izquierda/derecha/arriba/abajo), `dashed` sólo recirculación; etiquetas R-7; auto-fit ≥9 px y nunca recorta | `src/lib/bfpLayout.ts`; tests unitarios; salida de los 3 fixtures | pendiente |
| **P2-03** | `DiagramCanvas` React+SVG propio (sin librerías de diagramación): `viewBox 0 0 1056 816`, flechas/marcadores, `stroke-dasharray` para recirculación, estilos de cuadro recto/redondeado/sombra, fuente/colores del diseño, responsive sin deformar, `data-*` estables; sin controles de P3 | `src/components/DiagramCanvas.tsx`; E2E selectores; captura | pendiente |
| **P2-04** | Rutas/UI: `/personalizar/:id` entre captura y dibujo y `/diagrama/:id`; flujo de pasos Datos→Bloques→Corrientes→Personalizar→Diagrama; vista previa en vivo; botones Guardar/Restablecer/Ir al diagrama; marca SnapFlowH2O conservada; sin drag-and-drop | `src/App.tsx`/páginas/componentes; E2E flujo personalizar | pendiente |
| **P2-05** | Personalización persistida y defaults: guardar/reabrir aplica el diseño; defaults exactos **negro/Arial/recto/auto** (RB-BFP-18); la personalización no elimina códigos, categorías, caudales ni rótulos y conserva la paleta por categoría (RB-BFP-17); límites del catálogo de fuentes/hex | tests unit/E2E; migración+API; captura con diseño extremo | pendiente |
| **P2-06** | O-01 y O-02: ADR-004 **v1.3** registra la adenda A-03 ratificada (camino interno puede terminar en bloque no-EVA con salida externa; RB-BFP-11 sólo dead-end/ciclo) sin reabrir R/A; O-02: texto de ayuda de `BlocksTable` con «\|Δ%\| < 5» | `docs/00/ADR/ADR-004…` §12/§13; `src/components/BlocksTable.tsx`; diff | pendiente (O-01 escrito) |
| **P2-07** | **Verificación visual independiente** contra Figuras 2–4 con evidencias `.png` y `.svg` de los 3 fixtures: estructura (6 columnas, 10/11/10, sin solapes), convenciones, rotulación (códigos/nombres/caudales m³/d/R-7), legibilidad carta y desviaciones esperadas declaradas; sin cifras inventadas | `reports/evidencias/ejemplo{1,2,3}.{png,svg}`; cotejo del revisor; reporte P2 | pendiente (evidencias aún no generadas) |
| **P2-08** | Tests: unitarias `bfpLayout` (mínimo §12 T-BFP-03: 25) y de diseño; E2E flujo captura→personalizar→BFD con el Ejemplo 1 (y los 3 fixtures si aplica); sin regresión P0/P1; `sample` build/lint verdes | `tests/unit/**`, `tests/e2e/**`; logs locales y CI | pendiente |
| **P2-09** | CI 4/4 verde en el SHA congelado (`build`, `lint`, `d1-tests`, `e2e`), sin atajos, contexts exactos; PR mergeable | GitHub API run del SHA; `.github/workflows/ci.yml` | pendiente |

### 4.2 Mayores / observaciones

| ID | Criterio | Evidencia | Estado |
|---|---|---|---|
| **P2-10** | No adelanto de P3/R2: sin `POST /verificar` completo/checklist §8.1, `BalancePanel`/`ChecklistPanel`, candado RB-BFP-15, exportación PNG/PDF/JSON, tabla por bloque, R2 ni presets de empresa; sin drag-and-drop/posiciones manuales | árbol, API, docs | pendiente |
| **P2-11** | Secretos/aislamiento: `.env`/`.dev.vars` fuera de git; 0 secretos en tracked/historial; 0 referencias operativas a Supabase/HIDRIA en código/config/deps; `database_id` permitido, `account_id` fuera | `git ls-files`, `git grep`, lockfile, `wrangler.toml` | pendiente |
| **P2-12** | Documentación honesta: `reports/coding_team_report03.md` con evidencias visuales citadas; ADR-009/API-P2 finales; ADR-004 v1.3 coherente; desviaciones y límites declarados; sin promesas falsas de P3/P4 | `reports/**`, `docs/00/**` | pendiente (reporte se añade en PR de cierre, mismo criterio que fases anteriores si el lead lo confirma) |

---

## 5. Hallazgos

*(Se completa con la evidencia visual y de código; severidad, ruta/línea y corrección mínima.)*

| ID | Severidad | Criterio | Hallazgo | Evidencia | Corrección mínima |
|---|---|---|---|---|---|
| — | — | — | Sin hallazgos registrados: dictamen en revisión | — | — |

---

## 6. Evidencia recolectada

*(Se completa al cierre: comando/archivo → resultado → criterio.)*

---

## 7. Veredicto

**PENDIENTE.** Se emitirá al recibir del lead el commit congelado, la evidencia CI 4/4 y las
evidencias visuales de los 3 fixtures. Mientras no haya evidencia visual del SHA congelado no
se puede emitir SIN VETO (la verificación visual es criterio de la fase).

---

## 8. Insumos necesarios para el cierre

1. Commit/SHA congelado de `p2/dibujo-personalizacion` y aviso del lead.
2. CI 4/4 del SHA (run/logs) con los jobs `build`, `lint`, `d1-tests`, `e2e`.
3. Evidencias `.tmp/evidencias-p2/ejemplo{1,2,3}.{png,svg}` (y copia en `reports/evidencias/`)
   para la verificación visual, con los 3 fixtures cargados por API y el diseño por defecto.
4. `reports/coding_team_report03.md` (o el nombre que fije el lead) y ADR-009/API-P2 finales.
5. Confirmación de si el reporte P2 es condición de cierre no bloqueante (criterio de fases
   anteriores) o requisito previo al merge.

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-12 | revisor-especificaciones | Apertura: método, base, protocolo visual y checklist P2-01…P2-12; sin veredicto |
