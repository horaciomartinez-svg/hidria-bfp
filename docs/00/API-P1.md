# Contrato de API — Fase P1 (SnapFlowH2O / BFD MD-OHI)

**Estado:** vinculante para P1 · **Fecha:** 2026-12-12 · **Decisor:** supervisor
**Base:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 §4.3/§4.4 · `docs/00/ADR/ADR-004` (R-1…R-9 ratificadas) · `docs/00/ADR/ADR-007-api-datos-p1.md` · `docs/00/ADR/ADR-008-verificacion-ui-pruebas-p1.md`.
**Compatibilidad:** todas las rutas y campos de `docs/00/API-P0.md` se conservan; P1 los extiende (no rompe).

## 1. Convenciones

- Prefijo `/api`, JSON UTF-8. Seguridad ligera sin cambios: si `BFP_API_TOKEN` existe y no está vacío, todas las rutas `/api/*` exigen `Authorization: Bearer <token>`; si no, acceso abierto.
- Códigos: `200` OK · `201` creado · `400` validación/conflicto de dominio · `401` no autorizado · `404` no encontrado · `405` método no permitido · `500` error interno.
- Error: `{"error":"<codigo>","mensaje":"<texto>"}` (`datos_invalidos`, `no_autorizado`, `no_encontrado`, `metodo_no_permitido`, `error_interno`).
- Las respuestas de escritura y `verificar` pueden incluir `advertencias` (no bloqueantes) con formato `{"codigo":"I-01","mensaje":"..."}`. Los errores bloqueantes van en `400/404` (escritura) o en `hallazgos` con `severidad:"error"` (`verificar`).
- SQL siempre parametrizado. La normalización de caudal y la validación de dominio viven en el Worker, no en CHECK de SQL.

## 2. Proyectos (sin cambios de contrato)

`GET /api/proyectos` · `POST /api/proyectos` · `GET /api/proyectos/:id` · `PUT /api/proyectos/:id` · `DELETE /api/proyectos/:id` — igual que API-P0.

- `unidad` sigue siendo **unidad de captura** (R-1): el documento/BD son siempre m³/d; la API no la usa para dibujar.
- `responsable` puede guardarse vacío (borrador), pero un BFD sin `responsable` no es exportable (R-4; se refleja en `verificar`).
- DELETE elimina corrientes, bloques, contadores e histórico de códigos del proyecto.

## 3. Bloques

### 3.1 Rutas

| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/api/proyectos/:id/bloques` | `200 {"bloques":[Bloque,...]}` |
| POST | `/api/proyectos/:id/bloques` | `201 {"bloque":Bloque,"advertencias":[...]}` |
| PUT | `/api/proyectos/:id/bloques/:codigo` | `200 {"bloque":Bloque,"advertencias":[...]}` |
| DELETE | `/api/proyectos/:id/bloques/:codigo` | `200 {"ok":true,"eliminado":"<codigo>","corrientes_eliminadas":<n>}` |

### 3.2 BloqueInput

| Campo | Regla |
|---|---|
| `codigo` | opcional solo en POST; si falta se autogenera con el contador persistente. Formato `^(CAP\|ALM\|PRE\|PRO\|TRA\|EVA)-[0-9]{2}$` y prefijo coherente con `cat_bloque`. En PUT es inmutable y debe coincidir con el de la ruta |
| `cat_bloque` | obligatorio en POST, 1–6; inmutable en PUT (cambiar la categoría exige borrar y crear el bloque) |
| `nombre_bloque` | obligatorio, 2–120 caracteres. Conteo de palabras 2–5: **advertencia** (I-01/R-8), nunca 400 |
| `descripcion_bloque` | opcional, ≤300 |
| `estado_fisico` | opcional `"S"\|"L"\|"V"`; metadato, no se valida en el BFD ni se dibuja |
| `justificacion_balance` | opcional, ≤500; el motor de balance la exige cuando `0 < Δ% < 5` |

### 3.3 Códigos persistentes (R-9 / A-14)

- Contador persistente por `(proyecto, prefijo)` en `bfp_contadores_codigo`; nunca decrece ni se reinicia al borrar bloques.
- Histórico de códigos usados en `bfp_codigos_historicos`; un código **eliminado jamás se reutiliza** (ni autogenerado ni explícito).
- Autogenerado: `PREFIJO-NN` con `NN` = contador+1 (2 dígitos, `01`–`99`; `-00` inválido y si supera 99 → 400 `datos_invalidos`).
- Código explícito: se acepta solo si nunca se ha usado en el proyecto; avanza el contador a `max(actual, NN)`.
- Duplicado o reutilización de código histórico → `400 datos_invalidos` con mensaje explícito.

### 3.4 Borrado de bloque

- Elimina en un batch transaccional las corrientes que lo referencian (`origen_bloque_id` o `destino_bloque_id`) y después el bloque (Arch. §11, «borrado en cascada de corrientes»).
- El código queda en el histórico; **no se reutiliza**.

## 4. Corrientes

### 4.1 Rutas

| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/api/proyectos/:id/corrientes` | `200 {"corrientes":[Corriente,...]}` |
| POST | `/api/proyectos/:id/corrientes` | `201 {"corriente":Corriente,"advertencias":[...]}` |
| PUT | `/api/proyectos/:id/corrientes/:corrienteId` | `200 {"corriente":Corriente,"advertencias":[...]}` |
| DELETE | `/api/proyectos/:id/corrientes/:corrienteId` | `200 {"ok":true,"eliminado":<id>}` |

### 4.2 CorrienteInput

Campos de API-P0 más `fuente_dato`:

| Campo | Regla P1 |
|---|---|
| `tipo` | catálogo: `entrada_externa`, `salida_bloque`, `salida_sistema`, `perdida_evap`, `retiro_lodos`, `recirculacion` |
| `origen_bloque_id`, `destino_bloque_id` | coherencia por tipo (API-P0) y pertenencia al proyecto |
| `origen_texto`, `destino_texto` | ≤500; **obligatorios según R-7** (ver §4.4) |
| `caudal` | numérico **> 0** (A-13/RB-BFP-5; el CHECK de SQL admite ≥0 como cota estructural) |
| `unidad` | `m3/d`, `l/s`, `m3/h`, `gpm`; `caudal_m3d = round(caudal × factor, 6)` (1/86.4/24/5.45099296896) |
| `es_estimado` | booleano, default `false` |
| `metodo_estimacion` | obligatorio si `es_estimado = true` (1–500) |
| `fuente_dato` | **obligatorio si `es_estimado = false`** (R-5: todo dato medido registra su fuente: medidor, recibo, bitácora). Opcional si es estimado. ≤500 |
| `estado_fisico` | opcional `S/L/V`; no se dibuja ni entra al BFD |

### 4.3 Reglas por tipo (A-01, A-02, R-7)

| Tipo | Origen | Destino | Rótulo obligatorio |
|---|---|---|---|
| `entrada_externa` | — (null) | bloque requerido | `origen_texto` no vacío |
| `salida_bloque` | bloque | bloque | — |
| `salida_sistema` | bloque **cat 6 (EVA)** — excepción «agua incorporada al producto» (§4.4) | — (null) | `destino_texto` no vacío |
| `perdida_evap` | cualquier bloque (toda salida a la atmósfera: evaporación, arrastre, venteos, vapor) | — (null) | `destino_texto` no vacío |
| `retiro_lodos` | bloque **cat 6 (EVA)** | — (null) | `destino_texto` no vacío |
| `recirculacion` | bloque | bloque | Línea rotulada «recirculación/reuso» (derivada del tipo) |

- `entrada_externa` cuyo destino no sea categoría 1: **advertencia** (A-08), no bloqueo.
- `recirculacion` nunca suma como entrada nueva del sistema; el balance global la excluye y el balance por bloque la cuenta una sola vez (si origen = destino, se excluye).

### 4.4 Excepción normativa «agua incorporada al producto» (§4.4)

El Instructivo (Ejemplo 1, Tabla 3) declara `96 m³/d` de agua incorporada al producto como **salida del bloque de proceso PRO-01**, no como descarga de un EVA. Para no rechazar un ejemplo normativo:
- `salida_sistema` desde un bloque que **no** es categoría 6 se acepta **solo** si `destino_texto` declara producto/agua incorporada (`/producto|incorporad[oa]s?/i`).
- En cualquier otro caso `salida_sistema` desde categoría ≠ 6 → `400 datos_invalidos`.
- Decisión registrada en ADR-007 (precedencia DA-BFP-1 sobre una regla general que, aplicada literalmente, invalidaría el Ejemplo 1 del Instructivo).

## 5. Verificación P1 — `POST /api/proyectos/:id/verificar`

Subconjunto P1 del futuro `/verificar` (P3 completa checklist, semáforo de 10 puntos y candado de exportación). Devuelve grafo de 6 columnas + balance por bloque + reglas de corrientes.

### 5.1 Respuesta

```json
{
  "valido": true,
  "exportable": false,
  "grafo": {
    "columnas": [
      {"categoria": 1, "nombre": "Captación", "bloques": ["CAP-01", "CAP-02"]},
      {"categoria": 2, "nombre": "Almacenamiento", "bloques": ["ALM-01"]}
    ],
    "nodos": [{"codigo": "CAP-01", "cat_bloque": 1, "columna": 1, "orden": 0}]
  },
  "bloques": [{
    "codigo": "PRE-01",
    "cat_bloque": 3,
    "entradas_m3d": 800,
    "salidas_m3d": 800,
    "delta_m3d": 0,
    "delta_pct": 0,
    "estado": "ok",
    "justificacion_balance": null
  }],
  "balance_global": {
    "entradas_m3d": 800,
    "salidas_m3d": 800,
    "delta_m3d": 0,
    "delta_pct": 0,
    "cierra": true
  },
  "hallazgos": [
    {"codigo": "RB-BFP-6", "severidad": "error", "mensaje": "…", "bloque": "PRO-02", "corriente_id": 12}
  ],
  "advertencias": [
    {"codigo": "I-01", "mensaje": "El nombre del bloque TRA-01 tiene 1 palabra (se recomiendan 2–5)."}
  ]
}
```

### 5.2 Reglas de balance (A-04 / RB-BFP-6)

- Por bloque: `Σ entradas = Σ salidas` en m³/d, contando solo corrientes con `destino_bloque_id`/`origen_bloque_id` = bloque (incluye internas y recirculación, una vez).
- `delta_m3d = entradas − salidas`; `delta_pct = |delta| / entradas × 100` (0 si `entradas = 0` → estado `incumplido`, RB-BFP-5).
- `estado`: `ok` (Δ = 0) · `justificado` (0 < |Δ%| < 5 **y** `justificacion_balance` presente) · `incumplido` (|Δ%| ≥ 5, |Δ%| > 0 sin justificación, o sin entradas/salidas).
- `valido = true` solo si no hay bloques `incumplido` ni hallazgos de severidad `error`.
- `exportable = valido && responsable no vacío` (R-4; P3 añadirá el candado definitivo).
- Global: entradas = `entrada_externa`; salidas = `salida_sistema` + `perdida_evap` + `retiro_lodos`; la recirculación y las internas no cuentan.

### 5.3 Hallazgos P1 (errores)

- `RB-BFP-2`: código inválido/duplicado/prefix inconsistente (datos ya validados; se re-verifica).
- `RB-BFP-3`: tipo de corriente fuera de catálogo o categoría fuera de 1–6.
- `RB-BFP-5`: bloque sin entrada o sin salida declarada; caudal ≤ 0.
- `RB-BFP-6`: balance incumplido (§5.2).
- `RB-BFP-8/11`: `salida_sistema` fuera de EVA (salvo excepción §4.4), `retiro_lodos` fuera de EVA; y camino interno sin destino final: se acepta que un camino termine en un bloque que emite salida externa (atmósfera o producto), y se marca error solo si queda un dead-end interno sin salida o un ciclo (A-03).
- `RB-BFP-7`: `es_estimado` sin `metodo_estimacion`; dato medido sin `fuente_dato`.
- `R-7`: corriente externa sin rótulo de origen/destino.
- `RB-BFP-9`: recirculación contada como entrada nueva del sistema.
- `RB-BFP-13`: `responsable` vacío → `advertencia` + `exportable=false`.

## 6. Seguridad y alcance

- Seguridad ligera sin cambios (DA-BFP-3b); `BFP_API_TOKEN` opcional Bearer.
- Fuera de alcance P1: `GET /api/proyectos/:id/diagrama`, diseño/personalización (`bfp_disenos`, P2), exportación PNG/PDF/JSON, R2, checklist completo de 10 puntos y candado de exportación (P3).

## 7. Smoke/aceptación P1

- 3 fixtures del Instructivo cargados por API: química 800 m³/d (10 bloques), maquiladora 640 (11), central 9,850 (10); `verificar` devuelve `valido=true`, `balance_global.cierra=true` y Δ=0 en todos los bloques.
- Borrar `PRO-02` (química) y crear otro PRO: recibe `PRO-04`, nunca `PRO-02` reutilizado.
- `PUT/DELETE` de bloques y corrientes funcionan; borrar bloque elimina sus corrientes; códigos históricos intactos.
- `fuente_dato` obligatorio en dato medido; `es_estimado=true` exige `metodo_estimacion`.
