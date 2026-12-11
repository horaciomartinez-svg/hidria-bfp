# Contrato de API — Fase P0 (SnapFlowH2O / BFD MD-OHI)

**Estado:** vinculante para P0 · **Fecha:** 2026-12-11 · **Decisor:** supervisor
**Base:** `docs/00/Arquitectura_BFP_OHI.md` §4.3 y §4.4 · alcance P0 del arranque.

Este contrato fija el subconjunto de la API que se implementa en P0. La API
completa de §4.3 llega en P1/P2/P3.

## 1. Convenciones

- Prefijo `/api` (Pages Functions). Respuestas y cuerpos en JSON UTF-8.
- **Seguridad ligera (DA-BFP-3b):** si la variable de entorno `BFP_API_TOKEN` existe
  y no está vacía, **todas** las rutas `/api/*` exigen `Authorization: Bearer <token>`;
  sin token o token inválido → `401 {"error":"no_autorizado"}`. Si no existe o está
  vacía, acceso abierto (sin auth).
- Códigos de estado: `200` OK, `201` creado, `400` validación, `401` no autorizado,
  `404` no encontrado, `405` método no permitido, `500` error interno.
- Formato de error: `{"error":"<codigo>","mensaje":"<texto>"}`.
- SQL siempre parametrizado (`prepare(...).bind(...)`); nunca concatenar entrada.

## 2. Rutas P0

| Método | Ruta | Cuerpo / respuesta |
|---|---|---|
| GET | `/api/health` | `200 {"ok":true,"app":"SnapFlowH2O","db":"bfp-db","auth":"abierto"\|"bearer"}` |
| GET | `/api/proyectos` | `200 {"proyectos":[Proyecto,...]}` (orden `id` asc) |
| POST | `/api/proyectos` | cuerpo `ProyectoInput` → `201 {"proyecto":Proyecto}` |
| GET | `/api/proyectos/:id` | `200 {"proyecto":Proyecto,"bloques":[Bloque,...],"corrientes":[Corriente,...]}` |
| PUT | `/api/proyectos/:id` | cuerpo parcial `ProyectoInput` → `200 {"proyecto":Proyecto}` |
| DELETE | `/api/proyectos/:id` | `200 {"ok":true,"eliminado":<id>}` (borra bloques y corrientes) |
| GET | `/api/proyectos/:id/bloques` | `200 {"bloques":[Bloque,...]}` |
| POST | `/api/proyectos/:id/bloques` | cuerpo `BloqueInput` → `201 {"bloque":Bloque}` |
| GET | `/api/proyectos/:id/corrientes` | `200 {"corrientes":[Corriente,...]}` |
| POST | `/api/proyectos/:id/corrientes` | cuerpo `CorrienteInput` → `201 {"corriente":Corriente}` |

Las rutas anidadas de bloques/corrientes se incluyen en P0 **solo** porque el smoke
test de la fase exige insertar 2 bloques y 2 corrientes vía API (ADR-006); el CRUD
completo (PUT/DELETE anidados) es de P1.

## 3. Modelos y validación

### ProyectoInput

| Campo | Tipo | Regla P0 |
|---|---|---|
| `empresa` | string | obligatorio, 1–200 caracteres (trim) |
| `planta` | string \| null | opcional, ≤200 |
| `descripcion_proceso` | string | default `"Diagrama de Bloques de Agua"`, ≤300 |
| `anio_base` | integer | obligatorio, 1900–2100 |
| `periodo` | string | obligatorio, 1–120 |
| `unidad` | string | default `"m3/d"`; catálogo `m3/d`, `l/s`, `m3/h`, `gpm` (normalizar `m³/d`→`m3/d`) |
| `frontera_sistema` | string \| null | opcional, ≤1000 |
| `responsable` | string \| null | opcional, ≤200 |

### BloqueInput

| Campo | Tipo | Regla P0 |
|---|---|---|
| `codigo` | string | opcional en el cuerpo; si falta se autogenera el siguiente consecutivo de la categoría. Formato `^(CAP\|ALM\|PRE\|PRO\|TRA\|EVA)-[0-9]{2}$` y prefijo coherente con `cat_bloque` |
| `cat_bloque` | integer | obligatorio, 1–6 (1 CAP, 2 ALM, 3 PRE, 4 PRO, 5 TRA, 6 EVA) |
| `nombre_bloque` | string | obligatorio, 2–120 |
| `descripcion_bloque` | string \| null | opcional, ≤300 |
| `estado_fisico` | `"S"\|"L"\|"V"\|null` | opcional (metadato, no se dibuja) |

`codigo` es único por proyecto (`UNIQUE(proyecto_id, codigo)`); duplicado → `400`.
En P0 el autogenerado se calcula sobre los códigos existentes; la garantía de
**no reutilización de códigos eliminados** se implementa en P1 (contador persistente).

### CorrienteInput

| Campo | Tipo | Regla P0 |
|---|---|---|
| `tipo` | enum | `entrada_externa` \| `salida_bloque` \| `salida_sistema` \| `perdida_evap` \| `retiro_lodos` \| `recirculacion` |
| `origen_bloque_id` | integer \| null | ver coherencia por tipo |
| `origen_texto` | string \| null | procedencia para entradas externas |
| `destino_bloque_id` | integer \| null | ver coherencia por tipo |
| `destino_texto` | string \| null | destino para salidas del sistema |
| `caudal` | number | obligatorio, ≥ 0 |
| `unidad` | string | catálogo §2 (default `m3/d`) |
| `es_estimado` | boolean \| 0/1 | default `false` |
| `metodo_estimacion` | string \| null | obligatorio si `es_estimado` es verdadero |
| `estado_fisico` | `"S"\|"L"\|"V"\|null` | opcional |

Coherencia obligatoria (RB-BFP-3/5/8):

- `entrada_externa`: `origen_bloque_id` = null, `destino_bloque_id` requerido; `origen_texto` recomendado no vacío.
- `salida_bloque`: `origen_bloque_id` y `destino_bloque_id` requeridos.
- `salida_sistema`, `perdida_evap`, `retiro_lodos`: `origen_bloque_id` requerido, `destino_bloque_id` = null.
- `recirculacion`: ambos bloques requeridos.
- Los `*_bloque_id` referenciados deben existir **en el mismo proyecto** (si no → `400`).

### Normalización de caudal (DA-BFP-6)

`caudal_m3d` se calcula siempre en el Worker y se persiste:

| unidad | factor a m³/d |
|---|---|
| `m3/d` | 1 |
| `l/s` | 86.4 |
| `m3/h` | 24 |
| `gpm` | 5.45099296896 (US gallon/min) |

`caudal_m3d = round(caudal * factor, 6)` (6 decimales). El objeto `Corriente`
devuelto incluye `caudal`, `unidad` y `caudal_m3d`.

## 4. Smoke test obligatorio (job `d1-tests`)

Contra una instancia `wrangler pages dev` con D1 local migrado:

1. `GET /api/health` → `200` y `db` OK.
2. `POST /api/proyectos` con `{"empresa":"Industria Química Ejemplo","anio_base":2026,"periodo":"300 días","unidad":"m3/d"}` → `201`.
3. `POST .../bloques` → `CAP-01` (cat 1) y `ALM-01` (cat 2).
4. `POST .../corrientes` → entrada externa de **10 l/s** (`caudal_m3d` = 864) y salida de bloque de **864 m3/d** (`caudal_m3d` = 864).
5. `GET /api/proyectos/:id` verifica persistencia de proyecto, 2 bloques y 2 corrientes y `caudal_m3d`.
6. `DELETE /api/proyectos/:id` → `200`; `GET /api/proyectos/:id` → `404`.
7. Con `BFP_API_TOKEN` definido en el server: petición sin Bearer → `401`; con Bearer → `200`.

## 5. Fuera de alcance P0

Verificación/balance (`/verificar`), diagrama resuelto (`/diagrama`), diseños
(`/diseno`, presets), exportación, autenticación de usuarios, rate limiting y
cualquier recurso de HIDRIA-ECT/HIDRIA-Kanban o Supabase. Todo eso pertenece a
P1–P4 y no debe aparecer en este repositorio.
