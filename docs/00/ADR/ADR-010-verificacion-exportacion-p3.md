# ADR-010 — Verificación completa, candado y exportación (P3)

- **Fecha:** 2026-12-12 · **Estado:** aceptado
- **Decisor:** supervisor (lead) · `bfp_coding_team`
- **Ámbito:** fase P3 — checklist §8.1 de 10 puntos con estados, `BalancePanel`/`ChecklistPanel`,
  candado RB-BFP-15 y exportación PNG/PDF/JSON con control documental.
- **Norma de precedencia:** Instructivo SRHDS > Arquitectura v2.1 (DA-BFP-1). Vinculantes vigentes:
  A-02b (producto desde no-EVA solo con `destino_texto`), ADR-004 v1.3 (adenda A-03), migración 0003 y
  CRUD de P1/P2 validados (no se modifican salvo bug bloqueante demostrado por test).

## Contexto

P2 entregó el BFD dibujado y personalizable. El Instructivo §3.7 exige que la entrega incluya el
diagrama en **PDF** y en **formato editable**, la **tabla de entradas y salidas por bloque** y el
control documental; §8.1 fija los 10 puntos de verificación. La Arquitectura §3 Paso 6 promete panel de
balance y checklist con semáforo, y RB-BFP-15 condiciona exportar a que el BFD sea válido. ADR-004
(R-2, R-3, R-6) ratificó que PDF/JSON y la tabla son requisitos v1.0 y que el checklist debe distinguir
lo automático de lo declarativo.

## Decisiones

### C1 — Checklist §8.1 con estados

La verificación expone los **10 puntos oficiales** en el orden de la Tabla 6 del Instructivo, cada uno con
`estado ∈ {pasa, falla, manual, no_aplica}`, criterio oficial, `automatico` y detalle verificable:

| # | Punto | Estado P3 | Automatización |
|---|---|---|---|
| 1 | Frontera del sistema | pasa/falla | `frontera_sistema` declarada; ≥1 entrada externa y ≥1 salida externa rotuladas (R-7) |
| 2 | Categorías | pasa/falla | `cat_bloque` 1–6 en todos los bloques |
| 3 | Código y nombre | pasa/falla | código válido/único con prefijo; nombre presente. Nombre fuera de 2–5 palabras = **aviso I-01**, no falla (R-8) |
| 4 | Entradas y salidas | pasa/falla | cada bloque con ≥1 entrada y ≥1 salida (RB-BFP-5) |
| 5 | Unidad y período | pasa/falla | año base, período; documento siempre en m³/d (R-1) |
| 6 | Cierre por bloque | pasa/falla | sin bloques `incumplido`; `justificado` con justificación cuenta como pasa (RB-BFP-6) |
| 7 | Pérdidas y consumos | **manual** | declaración del usuario; se muestran conteos de pérdidas/retiros/producto; no es deducible con el modelo |
| 8 | Trazabilidad del dato | pasa/falla | medido→`fuente_dato`; estimado→`metodo_estimacion` (R-5) |
| 9 | Correspondencia documental | **manual** | cotejo externo con inventario y balance hídrico (no hay integración IIH/BHE en v1.0) |
| 10 | Control documental | pasa/falla | versión, fecha de emisión y responsable; PDF/editable disponibles con la exportación |

- `no_aplica` queda en el contrato/UI para puntos que no apliquen a un proyecto concreto; en P3 los 10
  puntos aplican a un BFD con datos (un proyecto vacío produce `falla`, no `no_aplica`).
- **Honestidad de alcance (obligatoria en los `detalle`):** el checklist automático no debe afirmar más de
  lo que verifica.
  - Punto 1 («Todas las corrientes externas…»): se comprueba que las corrientes externas **registradas**
    están rotuladas y que la frontera está declarada; la **exhaustividad** de la frontera es declarativa y
    se indica en el detalle.
  - Punto 4 («…todas las salidas están dibujadas»): se comprueba ≥1 entrada y ≥1 salida por bloque
    (RB-BFP-5); la exhaustividad de las salidas dibujadas es declarativa y se indica en el detalle.
  - Punto 10: se comprueban versión/fecha de emisión/responsable; el PDF y el formato editable se
    materializan al exportar, y el detalle lo condiciona explícitamente (no se afirma que ya existan
    antes de la descarga).
  - Los puntos 7 y 9 permanecen `manual` **aun cuando el usuario los declare**; la declaración solo
    habilita la exportación, nunca convierte el estado en `pasa`.
- El checklist **no sustituye** el veredicto del grafo: `valido` sigue siendo el resultado de
  `bfpGraph` (P1/P2) y `exportable = valido && responsable` (R-4), tal como fijó la fase. Los fallos
  automáticos del checklist corresponden a reglas ya validadas por el Worker/grafo; si existiera una
  discrepancia, el panel la muestra y el candado de la fase sigue siendo `valido && exportable`.
- **R-6 (puntos manuales):** en la UI son declarativos; el usuario debe marcar explícitamente que los
  revisó antes de exportar (el API los devuelve `manual`, sin falsear un verde automático).

### C2 — Candado RB-BFP-15

- API: `exportable = valido && responsable && sin fallas automáticas del checklist` (R-4 + RB-BFP-15: `motivos_no_exportable` debe quedar vacío); `valido` sigue siendo el veredicto del grafo. Se añade
  `motivos_no_exportable` (códigos + mensajes) para explicar qué falta.
- UI: exportación deshabilitada si `!valido || !exportable` o si faltan las declaraciones de los puntos
  manuales (7 y 9). Mensajes concretos: «Falta el responsable del BFD», «Hay bloques con balance
  incumplido», «Revisa y declara los puntos manuales del checklist 7 y 9», etc.
- Nunca se oculta un fallo: los botones deshabilitados conviven con la tabla de hallazgos y el checklist.

### C3 — Exportación (Instructivo §3.7; R-2/R-3)

1. **PNG 2× (2112×1632)** desde el SVG del BFD (encabezado, columnas, bloques, corrientes, pie),
   canvas con fondo blanco; nombre `{empresa-slug}_BFD_{anio_base}_v{version}.png` (DA-BFP-11).
2. **PDF** con **jsPDF** (MIT, cliente, sin servicios externos): página 1 encabezado documental + BFD
   ajustado a carta horizontal; páginas siguientes con la **tabla de entradas y salidas por bloque**
   (código·nombre, categoría, entradas origen+caudal m³/d, salidas destino+caudal, totales, Δ, |Δ%|,
   estado). Control documental y numeración en cada página.
3. **JSON editable** con `meta.control_documental`, `proyecto`, `diseno`, `bloques`, `corrientes` y
   `verificacion` completa; formato versionado `snapflowh2o-bfd-json` 1.0; nombre homólogo `.json`.
4. Todos incluyen **RB-BFP-13**: título, empresa/planta, año base, período, unidad, versión, fecha de
   emisión y responsable. La fecha del documento es la de **emisión/exportación** (A-10).
5. El slug del nombre elimina acentos/espacios/caracteres no alfanuméricos (`_`).

### C4 — UI

- `BalancePanel`: balance global (entradas, salidas, Δ, |Δ%|, cierra) y tabla por bloque con Δ y |Δ%|;
  `estado` ok/justificado/incumplido y justificación.
- `ChecklistPanel`: 10 puntos con badge de estado, criterio, detalle, marca automático/manual y
  casillas de declaración de los manuales.
- Barra de exportación en `/diagrama/:id` (PNG/PDF/JSON) con motivos de bloqueo; se conserva el flujo
  P2 captura → personalizar → diagrama y las rutas actuales (sin romper selectores E2E; ADR-005).
- La exportación es una acción del usuario, sin subida a R2 ni almacenamiento en servidor (P4).

### C5 — Pruebas y evidencia

- Tests unitarios del checklist puro: 10 puntos y estados esperados para los 3 fixtures
  (`[pasa,pasa,pasa,pasa,pasa,pasa,manual,pasa,manual,pasa]`), casos de fallo (sin frontera, sin
  entradas/salidas, balance incumplido, sin fuente/método, sin responsable), aviso I-01 y `no_aplica`
  del contrato.
- Tests D1 de `POST /verificar` con checklist sobre los 3 fixtures y casos de candado (sin responsable,
  balance roto).
- E2E del flujo captura → verificar → exportar: balance y checklist visibles, descarga PNG/PDF/JSON con
  nombre, dimensiones/cabeceras válidas, JSON parseable con control documental, y candado (botones
  deshabilitados con motivo cuando falta responsable o el BFD es inválido).
- **Exportaciones de muestra de los 3 fixtures** (PNG/PDF/JSON) generadas localmente y versionadas en
  `reports/evidencias/P3-*` para el reporte; el revisor coteja PDF/JSON/PNG contra §3.7/§8.1.
- No se modifica el layout; si por un bug bloqueante hubiera que cambiarlo, se regenerarían las
  evidencias P2 y se repetiría el criterio visual 0 cruces/0 mal asociadas.

## Consecuencias y riesgos

- `jsPDF` (MIT) añade peso al bundle del cliente; se importa en el módulo de exportación y se verifica el
  build. No hay dependencias de servidor ni R2.
- El PDF depende del SVG renderizado en el navegador; E2E verifica descarga y páginas; el JSON es
  independiente y sirve de formato editable.
- Los puntos manuales (7 y 9) no son «verdes automáticos»; se muestran como tales y requieren
  declaración, evitando falsa conformidad (R-6).
- El candado queda en UI; el API expone `valido/exportable/motivos` para que cualquier cliente lo aplique.
- P3 no toca migraciones 0001–0003 ni el CRUD (validados); no inicia P4 ni R2.

## Evidencia prevista

- `docs/00/Instructivo-BFD-SRHDS.pdf` §3.7, §8.1 Tabla 6, §4.2.
- `docs/00/Arquitectura_BFP_OHI.md` §3 Paso 6, §4.3, §6.1.6, §7, §10 P3, §11.2 P3, §12.
- `docs/00/API-P3.md`, tests P3, exportaciones de muestra en `reports/evidencias/`, dictamen P3.
