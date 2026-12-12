# Dictamen P3 — SnapFlowH2O · Verificación completa, candado y exportación

> **ESTADO: EMITIDO (v1.1 — re-evaluación).**
> **VEREDICTO: SIN VETO.** Los cuatro hallazgos del v1.0 quedaron corregidos y verificados en
> `44eb6f9`: **H-01** (candado bloquea checklist automático en falla: API `exportable=false`,
> UI defensa en profundidad y E2E nuevo), **H-02** (encabezados PDF `Delta m³/d` / `|Delta %|`
> sin Δ crudo ni comillas corruptas), **H-03** (página 1 con un solo control documental/pie y
> BFD sin encabezado duplicado), **H-04** (capturas de `ChecklistPanel` y `BalancePanel`) y
> **H-05** (tabla PDF 7.6 pt). Queda un hallazgo **Menor** (H-06: mensaje de checklist
> duplicado en el candado) y dos observaciones, sin bloqueo. CI 4/4, 89 unit, 99 D1 y 14 E2E en
> el SHA congelado; P1/P2 intactos; sin P4/R2, sin migración nueva ni secretos.

- **Fase:** P3 — «Verificación + exportación» (Arquitectura §10; §11.2)
- **Rama:** `p3/verificacion-exportacion` · **Commit evaluado:** `44eb6f9b133cfca97c3ad7317ba964b31b8c3705`
  (remota `github.com/horaciomartinez-svg/hidria-bfp`), árbol congelado y limpio.
- **Fecha de apertura:** 2026-12-12 · **Emisión v1.0:** 2026-12-12 · **Re-evaluación v1.1:** 2026-12-12
- **Revisor:** revisor-especificaciones · bfp_coding_team (sin participación en la implementación)
- **Normativa:** Instructivo SRHDS **§3.7** (entrega) y **§8.1 Tabla 6** (10 puntos), §4.2;
  Arquitectura v2.1 §3 Paso 6, §4.3, §6.1.6, §7, §8, §10 P3, §11.2 P3, §12; `docs/00/API-P3.md`
  (vinculante); `docs/00/ADR/ADR-010`; `docs/00/ADR/ADR-004` v1.3 (R-2, R-3, R-6, A-02b, O-01);
  TEAM.md §3–§4.

---

## 1. Objeto y método

Verificación independiente de: (1) **checklist §8.1** (10 puntos oficiales, orden, textos y
criterios de la Tabla 6; estados honestos; `valido/exportable/motivos` sin falsa
conformidad); (2) **entrega §3.7/R-2/R-3/RB-BFP-13** (PDF con BFD + tabla por bloque +
control documental; JSON editable; PNG 2× 2112×1632; nombres); (3) **candado y mensajes**
(sin responsable/inválido/checklist en falla → no exporta; manuales 7/9 requieren
declaración; sin exportación simulada); (4) contraste con los 3 fixtures y casos de fallo;
P1/P2 intactos; sin secretos ni Supabase/HIDRIA; P3 no adelanta P4/R2.

**Método aplicado:** (1) estática del árbol y cotejo con la Tabla 6/ADR-010/API-P3;
(2) ejecución local (`build`, `lint`, `test:unit`, `test:d1`, `test:e2e`); (3) verificación
documental independiente con `pypdf` (texto, páginas, content streams, imágenes embebidas),
`scripts/validar-pdf-p3.py`, JSON, IHDR y `read_image`; (4) GitHub API para CI/PR.

**Severidad:** Bloqueante (VETO) · Mayor · Menor · Observación. **Regla aplicada:** SIN VETO
si P3-01…P3-09 conformes; VETO si falta un requisito normativo de §3.7/§8.1, hay falsa
conformidad, se adelanta P4/R2 o falta evidencia.

---

## 2. Veredicto

# SIN VETO

**H-01 (antes bloqueante) — CERRADO:** la API calcula
`exportable = verificacion.exportable && motivos.length === 0` y conserva `valido` del grafo;
`DiagramaPage.tsx` exige además `motivos_api` vacío, ningún checklist en `falla` y las
declaraciones 7/9; los motivos se muestran siempre. El caso checklist-only
(`frontera_sistema:null` + responsable + balanceado) devuelve `valido=true`,
punto 1 `falla`, `exportable=false`, motivo `checklist_falla`; el E2E nuevo comprueba botones
deshabilitados incluso tras declarar manuales y que no se dispara descarga.

**H-02 (antes bloqueante) — CERRADO:** los 3 PDFs usan `Delta m³/d` y `|Delta %|` (sin Δ
crudo); pypdf no encuentra `Δ` ni `”`/bytes de control; `scripts/validar-pdf-p3.py` devuelve
**3 PDF válidos**. Tabla R-3 con filas de los 10/11/10 bloques, totales, Delta, |Delta %| y
estado; fuente 7.6 pt (H-05).

**H-03 (antes Mayor) — CERRADO:** el PDF rasteriza un SVG «solo BFD» (elimina
`bfd-encabezado`/`bfd-pie`, viewBox recortado 0 100 1056 620); página 1 tiene **1** control
documental y **1** pie «Caudales en m³/d», imagen 2112×1243 sin encabezado/pie; página 2
repite control y numeración.

**H-04 (antes Menor) — CERRADO:** `P3-checklist-ejemplo{1,2,3}.png` muestran el
`ChecklistPanel` completo (10 puntos, 2 manuales, casillas marcadas) y `P3-balance-ejemplo*`
el `BalancePanel`; `P3-resumen.json` registra ambos y `casillas_marcadas:2`.

**Resto:** checklist oficial exacto (10/10 criterios, estados `8 pasa + 2 manual`, I-01 aviso,
detalles 1/4/10 honestos, 7/9 manuales); JSON editable completo; PNG 2112×1632; nombres
contractuales; candado de los 3 casos exigidos; 89 unit/99 D1/14 E2E; CI run **49034063140**
4/4; P1/P2 intactos; sin P4/R2, migración nueva, secretos ni Supabase/HIDRIA.

**Hallazgo no bloqueante H-06 (Menor):** el aviso del candado repite el motivo de checklist
en falla (mensaje de la API + línea añadida por la UI) en `P3-candado-sin-responsable` y
`P3-candado-balance-roto`; conviene deduplicar. No altera el bloqueo, la información ni la
conformidad; no impide el merge.

**Pendiente documental admitido:** `reports/coding_team_report04.md` se añade en el PR de
cierre (no bloqueante, criterio P0–P2). **SIN VETO:** el squash merge puede ejecutarlo el
supervisor conforme a TEAM.md §3; el revisor no mergea.

---

## 3. Referencia normativa — Tabla 6 del Instructivo §8.1 (texto oficial)

| # | Punto | Criterio de aceptación (Instructivo, p. 12) |
|---|---|---|
| 1 | Frontera del sistema | Todas las corrientes externas están identificadas y rotuladas, desde la toma hasta la disposición final. |
| 2 | Categorías | Cada bloque tiene una sola de las seis categorías y su número es visible en el cuadro o en el encabezado de la columna. |
| 3 | Código y nombre | Código único con el prefijo de su categoría y nombre de dos a cinco palabras escrito dentro del cuadro. |
| 4 | Entradas y salidas | Ningún bloque queda sin flujo de entrada ni sin flujo de salida, y todas las salidas del bloque están dibujadas. |
| 5 | Unidad y periodo | Una sola unidad en todo el diagrama y el año base declarado en la leyenda. |
| 6 | Cierre por bloque | La entrada iguala a la suma de las salidas; toda diferencia está explicada y no excede el 5 %. |
| 7 | Pérdidas y consumos | La evaporación, el arrastre, el agua incorporada al producto y el agua de los lodos están declaradas como salidas. |
| 8 | Trazabilidad del dato | Cada caudal puede rastrearse a un medidor, un recibo o una estimación con método declarado. |
| 9 | Correspondencia documental | Los códigos y los caudales coinciden con el inventario de infraestructura y con el balance hídrico del mismo año base. |
| 10 | Control documental | Hay versión, fecha y responsable; se entrega en PDF y en formato editable, y se lee al imprimirse en tamaño carta. |

**Estados exigidos:** 7 y 9 siempre `manual`; punto 3: nombre fuera de 2–5 palabras = aviso
I-01, no `falla`; punto 10 ligado a `version`/fecha/`responsable` y PDF/editable; `no_aplica`
disponible pero no emitido para los 10 puntos con datos. Estados de los 3 fixtures:
`[pasa,pasa,pasa,pasa,pasa,pasa,manual,pasa,manual,pasa]` (8 pasa + 2 manual).

**Honestidad de alcance (ADR-010 §C1/API-P3 §1.1), verificada en los `detalle`:** punto 1
declara exhaustividad declarativa; punto 4 declara alcance ≥1 entrada/≥1 salida y
exhaustividad declarativa; punto 10 condiciona PDF/editable a la exportación; 7/9 siguen
`manual` aunque se declaren.

---

## 4. Evidencia ejecutada por el revisor (v1.1)

| # | Comprobación | Resultado |
|---|---|---|
| E-01 | `git rev-parse HEAD`, `git status`, `git show --stat 44eb6f9` | HEAD = `44eb6f9…` (rama `p3/verificacion-exportacion`), **árbol limpio** salvo el dictamen del revisor; commit de 28 archivos con los fixes H-01…H-05, muestras v2, tests y validador |
| E-02 | GitHub API run **49034063140** | `head_sha = 44eb6f9…`, `status: completed`, **`conclusion: success`**; jobs `build` 22:24:10→22:24:31Z, `lint`→22:24:27Z, `d1-tests`→22:24:53Z, `e2e`→22:25:25Z — **4/4 success** |
| E-03 | PR #8 | Head `44eb6f9…`, base `main f6d2049`; `mergeable: true`, `mergeable_state: clean` |
| E-04 | Ejecución local | build **EXIT 0** (chunks jsPDF lazy); lint **EXIT 0**; unit **89/89** (bfpChecklist 19, bfpLayout 31, bfpGraph 23, bfpUnits 16); D1 **99/99 (16 suites)**; E2E **14/14 (50.5 s)** — incluye el E2E nuevo de checklist-only |
| E-05 | Checklist §8.1 — oficialidad | 10/10 `punto` y `criterio` de los 3 JSON coinciden literalmente con la Tabla 6 y en orden; `numero`/`clave` completos; `automatico` true salvo 7/9; `no_aplica` no emitido |
| E-06 | Checklist — estados/detalles | 3 fixtures: `[pasa,pasa,pasa,pasa,pasa,pasa,manual,pasa,manual,pasa]`, resumen `{pasa:8,falla:0,manual:2,no_aplica:0}`, `valido=true`, `exportable=true`, `motivos=[]`; punto 3 con aviso I-01 (Ej.1/Ej.2 TRA-01 «PTAR»), pasa; 7/9 `manual`/`automatico=false`; detalles 1/4/10 con alcance honesto |
| E-07 | H-01 — API | `verificar.ts:49-61` calcula `exportable = verificacion.exportable && motivos.length === 0`; `motivosNoExportable` incluye `checklist_falla`; el test D1 `sin frontera` ahora afirma `valido=true`, `exportable=false`, punto 1 `falla`, motivo `checklist_falla` (D1 99/99) |
| E-08 | H-01 — UI/defensa | `DiagramaPage.tsx:158-190` añade `fallasChecklist`, exige `motivosApi.length===0 && fallasChecklist.length===0` en `puedeExportar`, y muestra el aviso/motivos siempre; E2E nuevo (línea 306) verifica botones deshabilitados incluso tras declarar 7/9, mensaje de checklist y ninguna descarga (14/14) |
| E-09 | H-02 — PDF Delta | 3 PDFs de **2 páginas**, 792×612 pt; pypdf extrae `Delta m³/d` y `|Delta %|`, **sin** `Δ` crudo, sin `”` ni bytes de control; `scripts/validar-pdf-p3.py` → **3 PDF válidos**; tabla con filas 10/11/10, totales/Delta/|Delta %|/estado |
| E-10 | H-03 — página 1 | Página 1 con **1** «Control documental» y **1** «Caudales en m³/d»; sin tabla; imagen embebida **2112×1243** «solo BFD» (sin encabezado/pie; verificada con `read_image`); página 2 con tabla, control y «Página 2 de 2» |
| E-11 | H-05 — legibilidad | Content stream de tabla con `/F2 7.6 Tf` y filas 7.6; página 1/2 numeradas; textos extraíbles; sin páginas en blanco |
| E-12 | H-04 — paneles | `P3-checklist-ejemplo{1,2,3}.png` (1104×1197) muestra los 10 puntos, resumen 8/2/0/0 e I-01, casillas 7/9 marcadas; `P3-balance-ejemplo*` muestra el balance global y por bloque; `P3-resumen.json` con `casillas_marcadas:2` y ambas rutas |
| E-13 | H-06 — mensaje duplicado | `P3-candado-sin-responsable.png` y `P3-candado-balance-roto.png` muestran dos líneas de checklist en falla (motivo de API + línea añadida por la UI); no afecta el bloqueo (botones deshabilitados) ni la información |
| E-14 | Candado — casos | Sin responsable (botones deshabilitados, motivos responsable/checklist/declaraciones), balance roto (motivos balance/verificación/checklist) y manuales sin declarar (motivo declaraciones); E2E 14/14 incluye el caso checklist-only |
| E-15 | JSON editable | 3 JSON parseables: `snapflowh2o-bfd-json` 1.0, `generado_en`, `control_documental` completo (título, empresa, planta, año, período, m³/d, versión, fecha, responsable), `proyecto`, `diseno`, `bloques` 10/11/10, `corrientes` 19/21/18, `verificacion` con checklist/resumen |
| E-16 | PNG/nombres | 3 PNG **2112×1632** (IHDR), encabezado/pie/BFD visibles; nombres `{slug}_BFD_{anio}_v{version}.{png|pdf|json}` (`Industria_Quimica_Ejemplo_BFD_2026_v1.*`, etc.) según `nombreArchivo` y `P3-resumen.json`; E2E valida nombres |
| E-17 | Pruebas/CI | 19 unit de checklist, 7 D1 P3 (incluido checklist-only y P1/P2 intacta), 4 E2E P3; CI 4/4 en `44eb6f9` (E-02/E-04) |
| E-18 | Alcance | Sin migración nueva (`migrations/` 0001–0003 intactas); jsPDF MIT en cliente; sin R2/servidor/reimport/presets/paletas P4 en `src`/`functions` (sólo comentarios); ADR-010/API-P3 actualizados con la fórmula del candado |
| E-19 | Secretos/aislamiento | `.env`/`.dev.vars` no trackeados; 0 patrones de secreto; 0 referencias operativas a Supabase/HIDRIA; `database_id` permitido, `account_id` fuera |
| E-20 | Documentación | ADR-010 y API-P3 finales con «Honestidad de alcance» y fórmula del candado; ADR-004 v1.3; **`reports/coding_team_report04.md` aún no existe** (se añade en el PR de cierre: pendiente admitido, no bloqueante) |
| E-21 | Límites | Sin renderizador PDF externo; verificación visual del PDF por estructura, texto extraído, content stream e imagen embebida (no pixel a pixel); las capturas UI y los PNG se revisaron con `read_image` |

---

## 5. Checklist verificable (v1.1)

Leyenda: `conforme` · `conforme parcial` · `hallazgo` · `no verificable`.

### 5.1 Bloqueantes

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **P3-01** | Checklist §8.1: 10 puntos en orden/textos/criterios de la Tabla 6; estados honestos (7/9 manual, I-01 aviso, 10 ligado a responsable/PDF-editable, `no_aplica` no usado con datos); detalles con alcance (1/4/10); fixtures y fallos | **conforme** | E-05/E-06/E-17; `src/lib/bfpChecklist.ts:79-150`; JSON 3 fixtures |
| **P3-02** | API `/verificar` P3: `checklist` (10 objetos con `numero`, `clave`, `punto`, `criterio`, `estado`, `automatico`, `detalle`), `resumen_checklist`, `motivos_no_exportable`; P1/P2 intacta; `no_aplica` en contrato; `automatico` coherente | **conforme** | E-06/E-07/E-17; `functions/api/proyectos/[id]/verificar.ts`; D1 99/99 |
| **P3-03** | PDF §3.7/R-2/R-3: nombre; página 1 control+BFD+pie; tabla por bloque con totales, Delta, \|Delta %\|, estado; control/numeración por página; legible; 3 fixtures | **conforme** | E-09/E-10/E-11: 3 PDFs válidos, página 1 con 1 control/pie, página 2 con tabla R-3 y control/numeración; Delta/|Delta %| correctos, sin Δ crudo |
| **P3-04** | JSON editable: formato versionado, control documental completo, proyecto/diseño/bloques/corrientes y verificación con checklist; nombre homólogo; parseable | **conforme** | E-15/E-16; `exportarBfd.ts`; 3 JSON |
| **P3-05** | PNG 2×: 2112×1632, fondo blanco, encabezado/pie y BFD completo; nombre homólogo; sin recortes | **conforme** | E-16; 3 PNG + `read_image`; E2E dimensiones/nombres |
| **P3-06** | Candado RB-BFP-15/R-4: `exportable = valido && responsable && motivos vacíos`; motivos claros; UI deshabilitada con mensajes (`sin responsable`, balance, hallazgos, **checklist falla**, manuales); sin exportación simulada; manuales 7/9 requieren declaración | **conforme** | E-07/E-08/E-14: API `exportable=false` en checklist-only; UI defensa en profundidad; E2E nuevo 14/14 |
| **P3-07** | UI P3: `BalancePanel` (global + por bloque, Delta, \|Delta %\|, estado/justificación), `ChecklistPanel` (10 puntos, estados, criterio, detalle, automático/manual, casillas), barra de exportación; flujo P2 y marca; sin drag-and-drop | **conforme — H-06 Menor de mensajes** | `BalancePanel.tsx`/`ChecklistPanel.tsx`; E-12 (capturas checklist/balance); E-13 (duplicado de motivo) |
| **P3-08** | Pruebas: unit checklist, D1 `/verificar`/candado, E2E exportación/bloqueo; CI integra todo | **conforme** | E-04/E-17: 89 unit (19 checklist), 99 D1, 14 E2E, incluido checklist-only; CI 4/4 |
| **P3-09** | CI 4/4 en el SHA congelado, contexts exactos; PR mergeable | **conforme** | E-02/E-03: run 49034063140 4/4 success; PR #8 clean/mergeable |

### 5.2 Mayores / observaciones

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **P3-10** | No adelanto P4/R2: sin R2/servidor, reimportación, presets/paletas finales, migración nueva ni cambios 0001–0003; exportación sólo cliente | **conforme** | E-18 |
| **P3-11** | Secretos/aislamiento: `.env`/`.dev.vars` fuera de git; 0 secretos; 0 referencias operativas a Supabase/HIDRIA; `database_id` permitido, `account_id` fuera | **conforme** | E-19 |
| **P3-12** | Documentación honesta: reporte P3 con evidencias; ADR-010/API-P3 finales; ADR-004 v1.3; desviaciones y límites declarados; sin promesas P4 | **conforme parcial — reporte04 pendiente admitido** | E-20: falta `reports/coding_team_report04.md`; se añade en el PR de cierre (no bloqueante) |

---

## 6. Hallazgos (v1.1)

| ID | Severidad | Criterio | Estado / hallazgo | Evidencia | Acción |
|---|---|---|---|---|---|
| **H-01** | **Bloqueante — CERRADO** | P3-06 / RB-BFP-15 | El candado ignoraba checklist en falla. **Corregido:** API `exportable = valido && responsable && motivos.length===0`; UI exige motivos vacíos, sin checklist en falla y declaraciones 7/9; E2E checklist-only comprueba bloqueo y ausencia de descarga | E-07/E-08/E-14 | Ninguna; cerrado |
| **H-02** | **Bloqueante — CERRADO** | P3-03 / R-3 | Encabezados Δ/|Δ%| corruptos. **Corregido:** `Delta m³/d` y `|Delta %|` ASCII; pypdf y validador no encuentran Δ crudo/`”`; 3 PDFs válidos | E-09; `scripts/validar-pdf-p3.py` | Ninguna; cerrado |
| **H-03** | **Mayor — CERRADO** | P3-03 / §3.7 | Página 1 duplicaba encabezado/pie. **Corregido:** PDF rasteriza SVG «solo BFD» (sin `bfd-encabezado`/`bfd-pie`) y página 1 tiene 1 control y 1 pie | E-10; `read_image` imagen 2112×1243 | Ninguna; cerrado |
| **H-04** | **Menor — CERRADO** | P3-07 / evidencia | Faltaba captura del ChecklistPanel. **Corregido:** `P3-checklist-ejemplo*` y `P3-balance-ejemplo*` + `P3-resumen.json` con 10 puntos/2 manuales/2 casillas | E-12 | Ninguna; cerrado |
| **H-05** | **Observación — CERRADO** | P3-03 | Tabla PDF a 6.4–6.6 pt. **Corregido:** 7.6 pt y alto de fila ajustado | E-11 | Ninguna; cerrado |
| **H-06** | **Menor (activo)** | P3-07 / mensajes | En el aviso del candado se repite el motivo de checklist en falla: mensaje de la API + línea añadida por la UI (p. ej. «El checklist tiene 1 punto en falla: 10» y «…1 punto(s) en falla: 10 Control documental»). No altera el bloqueo ni la información, pero no es un mensaje limpio | E-13; `P3-candado-sin-responsable.png`, `P3-candado-balance-roto.png`; `DiagramaPage.tsx:166-174` | Deduplicar: si `motivosApi` ya contiene `checklist_falla`, no añadir la línea derivada de `fallasChecklist` (o unificar en un solo texto). No bloquea el merge |
| **H-07** | Observación | P3-07 / evidencia | `P3-resumen.json` lista sólo los 3 casos de candado originales; el caso nuevo checklist-only se prueba en E2E pero no tiene captura propia en el resumen | E-14/E-20 | Opcional: añadir captura `P3-candado-checklist-falla.png` y entrada en el resumen |
| **H-08** | Observación | P3-03 | El PDF evita el problema de codificación con etiquetas ASCII (`Codigo - nombre`, `Titulo`, `Anio base`, `Periodo`, `Version`, `Emision`); son legibles y semánticamente correctas, pero pierden la ortografía acentuada del control documental | E-09/E-10; content stream | Opcional: fuente Unicode en jsPDF para conservar acentos y Δ sin perder legibilidad; no bloquea |

---

## 7. Desviaciones y límites aceptados (sin hallazgo)

1. **Estilo de figuras vs app**: validado en P2; P3 conserva marca/paleta.
2. **P4 fuera de alcance** (R2, reimportación, presets, paletas finales, dominio): no implementado.
3. **`no_aplica`** disponible pero no emitido para BFD con datos: correcto.
4. **D1 remota** no auditable desde el repo; local/CI validan migraciones 0001–0003.
5. **Reporte `coding_team_report04.md`** en el PR de cierre: pendiente documental no bloqueante.
6. **PDF sin renderizador externo**: verificación por estructura/texto/content stream/imagen y validador propio; sin pixel a pixel.

---

## 8. Corrección aplicada y verificada (v1.0 → v1.1)

**Cambios del commit `44eb6f9` (sin cambios de modelo/migración):**
1. **H-01:** `verificar.ts` calcula `exportable = verificacion.exportable && motivos.length===0`;
   `DiagramaPage.tsx` exige `motivosApi` vacío, `fallasChecklist` vacío y declaraciones 7/9;
   motivos visibles siempre; D1 y E2E nuevos (checklist-only).
2. **H-02:** `sanitizarPdf` normaliza Δ a `Delta` y otras no-WinAnsi; encabezados
   `Delta m³/d`/`|Delta %|`; pypdf/validador sin Δ crudo ni `”`.
3. **H-03:** `DiagramCanvas` expone `bfd-pie`; `svgSerializado(..., soloBfd)` elimina
   `bfd-encabezado`/`bfd-pie` y recorta viewBox 0 100 1056 620; página 1 con 1 control/pie.
4. **H-04:** capturas `P3-balance-*`/`P3-checklist-*` y `P3-resumen.json` actualizado.
5. **H-05:** tabla PDF a 7.6 pt y filas de 3.45.

**Verificación del revisor:** E-07…E-14; 14/14 E2E; CI 4/4; pypdf/validador 3 PDFs;
`read_image` de página 1/checklist/candado. **H-06 (Menor)** queda como recomendación de
limpieza de mensajes; no bloquea.

---

## 9. Conformidad resumida (para el lead)

- **Checklist §8.1:** conforme (10/10 textos/orden; 8 pasa + 2 manual; I-01 aviso; detalles
  honestos; fixtures y fallos cubiertos).
- **API/extensión:** conforme (checklist/resumen/motivos; `exportable` con motivos; P1/P2
  intacta; D1 99/99).
- **PDF:** conforme (2 páginas, página 1 con 1 control/pie y BFD solo-BFD, tabla R-3 con
  Delta/|Delta %|/estado, 10/11/10 bloques, control/numeración; sin Δ crudo ni corrupción;
  tabla 7.6 pt).
- **JSON:** conforme (formato 1.0, control documental, datos completos, checklist).
- **PNG:** conforme (2112×1632, BFD/encabezado/pie, nombres).
- **Candado:** conforme (sin responsable, balance roto, manuales, checklist-only; botones
  deshabilitados, motivos, sin descarga). H-06 menor de mensajes duplicados.
- **UI/tests/CI:** paneles y capturas conformes; 89 unit, 99 D1, 14 E2E; CI 4/4 en `44eb6f9`;
  P1/P2 intactos.
- **Alcance/seguridad:** sin P4/R2, sin migración nueva, sin secretos/Supabase/HIDRIA.
- **Pendiente documental admitido:** `reports/coding_team_report04.md` en el PR de cierre.
- **SIN VETO:** el squash merge puede ejecutarlo el supervisor (TEAM.md §3); el revisor no
  mergea. Se recomienda corregir H-06 y, opcionalmente, H-07/H-08 antes o después del merge
  sin reabrir P3.

---

## 10. Aprobaciones y control

| Rol | Nombre | Resultado |
|---|---|---|
| revisor-especificaciones | este dictamen (v1.1) | **SIN VETO** — H-01…H-05 cerrados y verificados; H-06 Menor activo; H-07/H-08 observaciones; P3-12 parcial por reporte (no bloqueante) |
| qa-tester / supervisor | evidencia local/CI y muestras v2 | conforme; pypdf/validador 3 PDFs; E2E 14/14 |
| supervisor (lead) | squash merge y reporte de cierre | autorizado por el revisor (SIN VETO); ejecuta merge y añade `reports/coding_team_report04.md` |

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-12 | revisor-especificaciones | Apertura: método, referencia literal Tabla 6, protocolo y checklist; sin veredicto |
| 1.0 | 2026-12-12 | revisor-especificaciones | Dictamen sobre `60156ae`: **VETO** por H-01/H-02; H-03 Mayor, H-04 Menor |
| 1.1 | 2026-12-12 | revisor-especificaciones | Re-evaluación sobre `44eb6f9`: **SIN VETO**; H-01…H-05 cerrados con evidencia v2 (pypdf/validador, página 1 sin duplicado, E2E checklist-only, capturas checklist/balance, tabla 7.6); H-06 Menor (mensajes duplicados), H-07/H-08 observaciones; CI 4/4, 89/99/14 |
