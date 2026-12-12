# Reporte de fase — P3 · SnapFlowH2O (App del Diagrama de Bloques de Agua · MD-OHI)

**Equipo:** `bfp_coding_team` (agentes autónomos DeepSeek Harness) · **Fase:** P3 — «Verificación, candado y exportación»
**Fecha de cierre:** 2026-12-12 · **Documento rector:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 · **Normativo:** `docs/00/Instructivo-BFD-SRHDS.pdf` (DA-BFP-1)
**Modelo:** DeepSeek-V4.1-Flash-1017 (harness `deepseek-flash`); **prohibido GLM — no se utilizó**.

---

## 1. Resumen ejecutivo

P3 quedó **cerrada y verificada**: verificación completa del Instructivo §8.1 (10 puntos con estados),
paneles de balance y checklist, candado de exportación RB-BFP-15 y **exportación PNG/PDF/JSON** con tabla
de entradas/salidas por bloque y control documental RB-BFP-13, con muestras de los 3 fixtures.

- **Commit de cierre en `main`:** `e59dbecfd0b7300cac72c147eb7803d3e4b7f469` (squash merge del PR #8).
- **CI en `main`:** run `49034848821` → `build` ✅ `lint` ✅ `d1-tests` ✅ `e2e` ✅ (4/4).
- **CI en la rama `p3/verificacion-exportacion`:** runs `49031391048` (inicial), `49034063140` (fix veto),
  `49034687037` (dictamen) → **success 4/4**.
- **Dictamen independiente:** `docs/00/P3-dictamen.md` v1.1 — **SIN VETO**. Un **VETO v1.0** previo
  (H-01 candado, H-02 PDFs, H-03 duplicación, H-04 capturas) fue **corregido y re-verificado** en el SHA final.
- **Pruebas:** 99 Worker/D1 · 89 unitarias Vitest · 14 E2E (P3: 4, con descargas validadas y candado);
  validación pypdf 3/3 de PDFs de muestra.
- **Sin migración nueva** (0001–0003 intactas), **sin secretos** en repo/historial, **sin Supabase/HIDRIA**,
  **sin P4 ni R2**.

### Constitución del equipo (TEAM.md §2 — 7 roles, modelo único DeepSeek-V4.1-Flash-1017)

| Agente | Rol | Aporte en P3 |
|---|---|---|
| **supervisor** (`lead`) | Coordinación y cierre | Contrato API-P3, ADR-010, integración, CI, PR/squash, validación de exportaciones, reporte y suspensión |
| **arquitecto-d1** | Base de datos | Auditoría read-only: P3 no requiere migración; JSON exportable cubre el modelo §4.2 (reimportación probada) |
| **dev-frontend** | UI | BalancePanel, ChecklistPanel, candado y exportación PNG/PDF/JSON (jsPDF MIT), correcciones H-02/H-03/H-05 |
| **dev-worker** | API | `bfpChecklist.ts`, `/verificar` extendido (checklist, resumen, motivos) y H-01 en la API |
| **qa-tester** | Calidad | 19 tests checklist, tests D1/E2E P3, muestras y capturas de candado, validación pypdf |
| **revisor-especificaciones** | Fidelidad normativa | Dictamen P3 v1.0 VETO → v1.1 SIN VETO; verificación de §8.1, §3.7 y candado |
| **devops** | CI/CD | CI 4/4 con P3, `exclude` documentado del módulo de exportación, licencia MIT, docs/CI |

---

## 2. Estado por objetivo de P3

| # | Objetivo P3 | Estado | Evidencia |
|---|---|---|---|
| 0 | Vinculantes: A-02b, ADR-004 v1.3, migración 0003/CRUD sin cambios | **Cumplido** | Sin migración nueva; 0001–0003 intactas; CRUD P1/P2 sin diff |
| 1 | `/verificar` completo: checklist §8.1 de 10 puntos con estados pasa/falla/manual/no_aplica | **Completado** | `src/lib/bfpChecklist.ts`, respuesta extendida; tests unit/D1 |
| 2 | `BalancePanel` y `ChecklistPanel` integrados en captura/diagrama | **Completado** | Componentes + `/diagrama/:id`; E2E y capturas |
| 3 | Candado RB-BFP-15 (exportar solo si válido y exportable; mensajes claros) | **Completado** | `exportable = valido && responsable && motivos vacíos`; UI defensa; E2E casos bloqueados |
| 4 | Exportación PNG 2×, PDF con BFD + tabla por bloque, JSON editable, control documental | **Completado** | `src/lib/exportarBfd.ts`; muestras en `reports/evidencias/P3-*` |
| 5 | Tests checklist/candado/E2E y actualización de selectores | **Completado** | 99 D1, 89 unit, 14 E2E; P1/P2 intactos |

---

## 3. Evidencias técnicas

### 3.1 Checklist §8.1 (Instructivo, Tabla 6)

Los 10 puntos oficiales, en su orden y con su criterio literal. Estados de los 3 fixtures:
**8 `pasa` · 0 `falla` · 2 `manual` · 0 `no_aplica`** (`[pasa,pasa,pasa,pasa,pasa,pasa,manual,pasa,manual,pasa]`).

| # | Punto | Estado fixtures | Automatización |
|---|---|---|---|
| 1 | Frontera del sistema | pasa | frontera declarada; corrientes externas **registradas** rotuladas; exhaustividad declarativa (detalle honesto) |
| 2 | Categorías | pasa | `cat_bloque` 1–6 |
| 3 | Código y nombre | pasa | código/prefijo/único; nombre; I-01 (PTAR) como **aviso**, no falla |
| 4 | Entradas y salidas | pasa | ≥1 entrada y ≥1 salida por bloque; exhaustividad de salidas declarativa (detalle) |
| 5 | Unidad y período | pasa | año/período válidos; documento siempre m³/d (R-1) |
| 6 | Cierre por bloque | pasa | ningún `incumplido`; `justificado` cuenta (RB-BFP-6) |
| 7 | Pérdidas y consumos | **manual** | declaración del usuario; se muestran conteos de pérdidas/retiros/producto |
| 8 | Trazabilidad del dato | pasa | medido→`fuente_dato`; estimado→`metodo_estimacion` (R-5) |
| 9 | Correspondencia documental | **manual** | cotejo externo con inventario/balance; no integrable en v1.0 |
| 10 | Control documental | pasa | versión, fecha de emisión, responsable; PDF/editable se materializan al exportar (detalle condicionado) |

- Puntos 7 y 9 permanecen `manual` **aunque el usuario los declare**; la declaración solo habilita exportar
  (R-6) y requiere casillas específicas en la UI.
- `no_aplica` está soportado en contrato/UI; no se emite para los 10 puntos de un BFD con datos.
- La API conserva `valido` (grafo) y añade `resumen_checklist` y `motivos_no_exportable`.

### 3.2 Candado RB-BFP-15

- `exportable = valido && responsable && motivos_no_exportable vacío` (RB-BFP-15 + R-4). Caso real de prueba:
  `frontera_sistema` vacío + responsable + balance cerrado ⇒ `valido=true`, punto 1 `falla`,
  `exportable=false`, motivo `checklist_falla`; la UI deshabilita PNG/PDF/JSON incluso tras declarar 7/9.
- Casos probados: sin responsable (motivo `sin_responsable`), balance roto (`balance_incumplido` +
  `hallazgos_error`), checklist-only falla, proyecto vacío, manuales sin declarar.
- Mensajes claros en UI: «Falta el responsable del BFD (R-4)», «Corrige los bloques con balance incumplido»,
  «Declara los puntos manuales 7 y 9», «El checklist tiene N puntos en falla».

### 3.3 Exportación (Instructivo §3.7; R-2/R-3)

- **PNG 2×**: 2112×1632 px desde el SVG completo (encabezado, columnas, bloques, corrientes, pie), fondo
  blanco; nombre `{empresa-slug}_BFD_{anio}_v{version}.png`.
- **PDF** (jsPDF MIT, cliente, 2 páginas para los fixtures): página 1 con control documental RB-BFP-13
  (título, empresa/planta, año base, período, unidad, versión, fecha de emisión, responsable) + BFD
  (imagen «solo BFD» sin duplicar encabezado/pie) + pie «Caudales en m³/d»; páginas siguientes con la
  **tabla de entradas/salidas por bloque** (código·nombre, categoría, entradas origen+caudal m³/d,
  salidas destino+caudal, totales, Δ, |Δ%|, estado), control documental, numeración y nota de
  exhaustividad declarativa. Etiquetas `Delta m³/d`/`|Delta %|` (ASCII) para compatibilidad jsPDF;
  tabla a 7.6 pt.
- **JSON editable** `snapflowh2o-bfd-json` 1.0: `meta.control_documental`, `proyecto`, `diseno`, `bloques`,
  `corrientes` y `verificacion` completa (checklist incluido); reimportación probada por API (datos
  idénticos; ids/timestamps/version no se preservan, documentado).
- Nombres, tamaños y validaciones: 3 PDFs de 2 páginas (150–159 KB), 3 PNG 2112×1632, 3 JSON parseables;
  validados con pypdf/IHDR y por el revisor.

**Exportaciones de muestra (en el repositorio):**

| Fixture | PNG | PDF | JSON |
|---|---|---|---|
| 1 · Industria química (800 m³/d) | [V1](reports/evidencias/P3-ejemplo1-quimica.png) | [Ver PDF](reports/evidencias/P3-ejemplo1-quimica.pdf) | [Ver JSON](reports/evidencias/P3-ejemplo1-quimica.json) |
| 2 · Maquiladora (640 m³/d) | [V2](reports/evidencias/P3-ejemplo2-maquiladora.png) | [Ver PDF](reports/evidencias/P3-ejemplo2-maquiladora.pdf) | [Ver JSON](reports/evidencias/P3-ejemplo2-maquiladora.json) |
| 3 · Central termoeléctrica (9,850 m³/d) | [V3](reports/evidencias/P3-ejemplo3-central.png) | [Ver PDF](reports/evidencias/P3-ejemplo3-central.pdf) | [Ver JSON](reports/evidencias/P3-ejemplo3-central.json) |

Paneles y candado: [BalancePanel](reports/evidencias/P3-balance-ejemplo1-quimica.png) ·
[ChecklistPanel](reports/evidencias/P3-checklist-ejemplo1-quimica.png) ·
[candado sin responsable](reports/evidencias/P3-candado-sin-responsable.png) ·
[candado balance roto](reports/evidencias/P3-candado-balance-roto.png) ·
[candado manuales sin declarar](reports/evidencias/P3-candado-manuales-sin-declarar.png) ·
[resumen de muestras](reports/evidencias/P3-resumen.json).

### 3.4 Pruebas ejecutadas (local y CI)

| Suite | Resultado | Evidencia |
|---|---|---|
| `npm run build` | EXIT 0 (app + functions + vite; jsPDF lazy, chunk principal ~305 kB) | CI `build` success |
| `npm run lint` | EXIT 0 | CI `lint` success |
| `npm run test:unit` | **89/89** (bfpUnits 16, bfpGraph 23, bfpChecklist 19, bfpLayout 31) | CI `d1-tests` (paso unit) |
| `npm run test:d1` | **99/99** (16 suites; P0–P3, checklist y candado) | CI `d1-tests` success |
| `npm run test:e2e` | **14/14** (P0 3 + P1 4 + P2 3 + P3 4, con descargas PNG/PDF/JSON y candado) | CI `e2e` success |
| Validación de PDFs | 3/3 OK con `scripts/validar-pdf-p3.py` (pypdf) | Delta/|Delta %|, sin Δ crudo, 2 páginas, control único |

---

## 4. ADRs de la fase

| ADR | Tema | Estado |
|---|---|---|
| ADR-010 | Checklist §8.1, estados, «honestidad de alcance», candado RB-BFP-15, exportación PNG/PDF/JSON, jsPDF, control documental y riesgos | Aceptado |
| ADR-001/002/003/004/006/007/008/009 | Sin cambios respecto a P2 (migración 0003/CRUD intactos; A-02b y adenda A-03 vigentes) | Vigentes |
| ADR-005 (secciones P3) | Estrategia de pruebas: checklist, exportación, candado, muestras y riesgos | Aceptado |

Dictamen: `docs/00/P3-dictamen.md` v1.1 — **SIN VETO**; VETO v1.0 corregido en `44eb6f9` y re-verificado.
Hallazgos no bloqueantes H-06 (duplicación de un motivo en el aviso del candado), H-07 (falta captura del
caso checklist-only en el resumen de evidencias) y H-08 (etiquetas ASCII del PDF) quedan registrados para P4.

---

## 5. Simplificaciones (declaradas)

1. **Puntos 7 y 9 manuales**: la completitud de pérdidas/consumos y la correspondencia con inventario/balance
   no son deducibles del modelo; se exige declaración explícita y nunca se pintan como verdes automáticos (R-6).
2. **Alcance declarativo de los puntos 1, 4 y 10**: el checklist automático verifica lo registrado (rótulos,
   ≥1 entrada/salida, metadatos); la exhaustividad y la entrega PDF/editable se declaran y se condicionan en
   el detalle (honestidad de alcance, ADR-010 §C1).
3. **`no_aplica`** está soportado en el contrato/UI pero no se emite en P3 para los 10 puntos de un BFD con
   datos; un proyecto vacío produce `falla`, no un falso verde.
4. **PDF generado en cliente con jsPDF (MIT)**; el BFD se rasteriza como imagen JPEG dentro del PDF y el
   control documental/tabla van como texto. No hay servidor ni R2.
5. **Etiquetas ASCII en el PDF** (`Delta`, `|Delta %|`, `Codigo/Titulo/Anio/Periodo/Version/Emision`) por la
   codificación WinAnsi de las fuentes estándar de jsPDF; legibles, aunque sin acentos en esos rótulos.
   Una fuente Unicode incrustada queda como mejora P4.
6. **JSON como formato editable/documental**, no backup bit a bit: no incluye contadores/histórico de códigos
   ni conserva ids/timestamps/version al reimportar; documentado por la auditoría de D1.
7. **Declaraciones manuales no persisten** (estado de UI): tras recargar/importar hay que re-declarar 7 y 9
   antes de exportar; no afectan al documento ya generado.
8. **Exportación exclusivamente cliente**: el API expone `valido/exportable/motivos` y la UI aplica el candado;
   no hay endpoint de exportación ni almacenamiento de archivos.
9. **Sin P4/R2**: no hay presets, paletas institucionales definitivas, dominio propio, despliegue final ni R2.

---

## 6. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación / estado |
|---|---|---|
| PDF acoplado a jsPDF ^4.2.1 (estructura/compatibilidad) | Fallos si cambia la librería | Versión fijada por lock; validación pypdf en script + E2E |
| Etiquetas ASCII en PDF (H-08) | Menor ortografía en rótulos de control | Registrado; P4 puede incrustar fuente Unicode |
| E2E de descargas headless | Flakiness | Esperas de `download`/`saveAs`, validación de bytes; 14/14 en CI |
| Estado local de wrangler en E2E (race D1) | Fallo transitorio local | Limpiar `.wrangler/e2e-state`/workerd y correr en serie; CI aislado |
| Evidencia visual/exportaciones fuera del CI | Regresiones no detectadas por CI | Script local + validación pypdf + dictamen; evidencias versionadas |
| H-06 motivo duplicado en candado | Cosmético | No bloqueante; corregir en P4 (deduplicar mensajes) |
| H-07 captura checklist-only en resumen | Documental | E2E lo cubre; añadir captura en P4 |
| Declaraciones manuales locales | No persisten | UI clara; re-declarar tras recarga |
| JSON no es backup bit a bit | Reimportación pierde ids/version/contadores | Documentado; reimportación por API validada en datos de dominio |
| `exclude` de `exportarBfd.ts` en `tsconfig.functions` | Contrato implícito | Módulo cliente; type-chequeado por tsconfig app; revisar si P4 lo comparte |

---

## 7. Pendientes para fases siguientes (NO iniciadas)

**P4** (requiere autorización expresa): PWA final, paletas institucionales definitivas, presets `bfp_disenos`,
R2 opcional, dominio propio, despliegue final; importación JSON (con preservación de versión/ids/contadores),
fuente Unicode en PDF, deduplicación H-06, captura H-07. **Opcional futuro:** `no_aplica` específico por
proyecto, checklist con confirmaciones persistentes. **No se inicia P4 ni R2.**

---

## 8. Declaración de cierre y suspensión

- Criterios P3 cumplidos: checklist §8.1 completo y honesto, paneles integrados, candado RB-BFP-15,
  exportación PNG/PDF/JSON con tabla por bloque y control documental, **99 D1 + 89 unit + 14 E2E**,
  dictamen **SIN VETO** y **CI 4/4 verde en `main`** (run `49034848821`, commit `e59dbec`).
- Sin secretos en repo/historial; sin migración nueva; sin Supabase ni recursos HIDRIA; P4/R2 no iniciados.
- **El equipo `bfp_coding_team` SUSPENDE** su operación al cierre de este reporte. **No se inicia P4** ni otra
  fase sin autorización explícita del responsable.

*Reporte generado por el supervisor con evidencia verificable; runs de CI, PR #8, dictamen, ADRs y archivos
PNG/PDF/JSON de muestra quedan en el repositorio como respaldo.*
