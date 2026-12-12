# Contrato de API y exportación — Fase P3 (SnapFlowH2O / BFD MD-OHI)

**Estado:** vinculante para P3 · **Fecha:** 2026-12-12 · **Decisor:** supervisor
**Base:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 §3.7, §4.3, §6.1.6, §7 · `docs/00/Instructivo-BFD-SRHDS.pdf` §3.7 y §8.1 (Tabla 6) · `docs/00/ADR/ADR-010-verificacion-exportacion-p3.md`.
**Compatibilidad:** se conservan todas las rutas y campos P0/P1/P2; P3 **añade** `checklist` y `motivos_no_exportable` a `POST /api/proyectos/:id/verificar` y las funciones de exportación en el cliente. No hay migración nueva ni cambios de esquema.

## 1. Verificación completa — `POST /api/proyectos/:id/verificar`

La respuesta P1/P2 se mantiene (`valido`, `exportable`, `grafo`, `bloques`, `balance_global`, `hallazgos`, `advertencias`) y se añade:

```json
{
  "checklist": [
    {
      "numero": 1,
      "clave": "frontera",
      "punto": "Frontera del sistema",
      "criterio": "Todas las corrientes externas están identificadas y rotuladas, desde la toma hasta la disposición final.",
      "estado": "pasa",
      "automatico": true,
      "detalle": "2 entradas externas y 3 salidas externas rotuladas; frontera declarada."
    }
  ],
  "resumen_checklist": {"pasa": 8, "falla": 0, "manual": 2, "no_aplica": 0},
  "motivos_no_exportable": [
    {"codigo": "sin_responsable", "mensaje": "Falta el responsable del BFD (R-4)."}
  ]
}
```

- `estado` ∈ `"pasa" | "falla" | "manual" | "no_aplica"` (campo obligatorio).
- `automatico`: `true` para los puntos que el sistema evalúa; `false` para los manuales.
- `detalle`: explicación verificable (conteos, bloques/corrientes involucrados) y **alcance honesto**: en los puntos 1 y 4 se indica que la exhaustividad de la frontera/salidas es declarativa; en el punto 10 se indica que el PDF/editable se materializan al exportar; los puntos 7 y 9 siguen siendo `manual` aunque el usuario los declare.
- Los 10 puntos y su criterio son los del **Instructivo §8.1 (Tabla 6)**, sin reordenar:
  1 Frontera del sistema · 2 Categorías · 3 Código y nombre · 4 Entradas y salidas ·
  5 Unidad y período · 6 Cierre por bloque · 7 Pérdidas y consumos · 8 Trazabilidad del dato ·
  9 Correspondencia documental · 10 Control documental.

### 1.1 Estados por punto (ADR-010 §C)

| # | Punto | Estado P3 | Evaluación |
|---|---|---|---|
| 1 | Frontera | `pasa`/`falla` | `frontera_sistema` no vacío; ≥1 entrada externa y ≥1 salida externa; todos los rótulos externos completos (R-7) |
| 2 | Categorías | `pasa`/`falla` | Todos los bloques con `cat_bloque` 1–6 |
| 3 | Código y nombre | `pasa`/`falla` | Códigos válidos/únicos con prefijo de categoría y nombres no vacíos; nombre fuera de 2–5 palabras → **aviso I-01**, no falla (R-8) |
| 4 | Entradas y salidas | `pasa`/`falla` | Cada bloque con ≥1 entrada y ≥1 salida declaradas (RB-BFP-5) |
| 5 | Unidad y período | `pasa`/`falla` | `anio_base` válido, `periodo` no vacío; documento siempre en m³/d (R-1) |
| 6 | Cierre por bloque | `pasa`/`falla` | Ningún bloque `incumplido`; `justificado` con `justificacion_balance` cuenta como pasa (RB-BFP-6) |
| 7 | Pérdidas y consumos | `manual` | Declaración del usuario: evaporación/arrastre, agua en producto, lodos/retiros; se muestran los conteos del modelo |
| 8 | Trazabilidad | `pasa`/`falla` | Todo caudal medido con `fuente_dato`; todo estimado con `metodo_estimacion` (R-5) |
| 9 | Correspondencia documental | `manual` | Cotejo externo con inventario de infraestructura y balance hídrico del mismo año base |
| 10 | Control documental | `pasa`/`falla` | `version` válida, fecha de emisión disponible y `responsable` no vacío; la entrega PDF/editable se genera con la exportación |

`no_aplica` queda disponible en el contrato/UI para puntos que no apliquen a un proyecto concreto
(no se emite en P3 para los 10 puntos de un BFD con datos, según el Instructivo).

### 1.2 Candado de exportación (RB-BFP-15)

- API: `exportable = valido && responsable no vacío && sin fallas automáticas del checklist` (R-4 + RB-BFP-15: exige que `motivos_no_exportable` esté vacío; el candado de la fase usa exactamente ese `exportable`). `valido` es el veredicto del grafo (P1/P2).
- `motivos_no_exportable` explica qué falta: `sin_responsable`, `balance_incumplido`,
  `hallazgos_error`, `sin_datos`, `checklist_falla` (si un punto automático falla), etc.
- UI: los botones de exportación están deshabilitados mientras no se cumpla `valido && exportable`
  o falten las **declaraciones de los puntos manuales** (7 y 9) exigidas por R-6. Los mensajes indican
  exactamente qué corregir/declarar.

## 2. Exportación (obligatoria v1.0 — Instructivo §3.7 / R-2 / R-3)

La exportación se ejecuta **en el navegador** (sin almacenamiento en servidor ni R2), a partir del
proyecto, sus tablas, el diseño activo y la verificación completa. Todos los entregables incluyen el
**control documental RB-BFP-13**: título, empresa/planta, año base, período, unidad, versión, fecha de
emisión y responsable.

### 2.1 Nombre de archivo

`{empresa-slug}_BFD_{anio_base}_v{version}.{png|pdf|json}` — `empresa-slug`: sin acentos, espacios y
caracteres no alfanuméricos convertidos en `_`; p. ej. `Industria_Quimica_Ejemplo_BFD_2026_v1.png`.

### 2.2 PNG

- 2× del lienzo carta horizontal: **2112 × 1632 px** (DA-BFP-11).
- Se serializa el SVG del BFD (encabezado, columnas, bloques, corrientes, pie) y se dibuja en `<canvas>`
  con fondo blanco; descarga `image/png`.
- Incluye el encabezado documental del lienzo (RB-BFP-13).

### 2.3 PDF

- **Página 1:** encabezado documental + BFD completo (imagen del SVG, ajustada a carta horizontal
  apaisada, 11 × 8.5 in) + pie «Caudales en m³/d».
- **Páginas siguientes:** **tabla de entradas y salidas por bloque** (R-3): una fila por bloque con
  código · nombre, categoría, entradas (origen y caudal en m³/d), salidas (destino y caudal en m³/d),
  totales de entrada/salida, Δ m³/d, |Δ%| y estado del balance. Se repite el control documental y el
  número de página en cada página.
- Generación con `jsPDF` (licencia MIT), sin servicios externos.

### 2.4 JSON (formato editable, R-3)

Objeto descargable con:

```json
{
  "meta": {
    "formato": "snapflowh2o-bfd-json",
    "version_formato": "1.0",
    "generado_en": "2026-12-12T…",
    "control_documental": {
      "titulo": "…", "empresa": "…", "planta": "…", "anio_base": 2026,
      "periodo": "…", "unidad": "m³/d", "version": 1, "fecha": "…", "responsable": "…"
    }
  },
  "proyecto": { /* filas API */ },
  "diseno": { /* ParametrosDiseno */ },
  "bloques": [ /* filas API */ ],
  "corrientes": [ /* filas API */ ],
  "verificacion": { /* respuesta completa de /verificar, incluido checklist */ }
}
```

Es el formato editable del proyecto; permite reimportación futura (roadmap P4) y conserva los datos
del modelo §4.2.

## 3. UI

- `BalancePanel`: balance global (entradas, salidas, Δ m³/d, |Δ%|, cierra) y tabla por bloque con
  entradas, salidas, Δ, |Δ%|, estado y `justificacion_balance`.
- `ChecklistPanel`: los 10 puntos con estado, criterio, detalle y marca de automático/manual;
  casillas de **declaración** para los puntos manuales (7 y 9) antes de exportar.
- Barra de exportación en `/diagrama/:id` con PNG/PDF/JSON y motivos claros cuando está bloqueada.
- Sin drag-and-drop; el flujo P2 (captura → personalizar → diagrama) se conserva.

## 4. Fuera de alcance P3

P4: PWA final, paletas institucionales definitivas, presets `bfp_disenos`, R2, dominio propio,
despliegue final, reimportación JSON. P3 no toca migraciones 0001–0003 ni el CRUD (vinculante).
