# ADR-002 — Migración D1 de la fase P0 (`bfp-db`)

- **Fecha:** 2026-12-11 · **Actualizado:** 2026-12-12 (P1: enmienda `database_id` y
  migración 0002 — §9; P2: migración 0003 `bfp_disenos` — §10)
- **Estado:** aceptado
- **Decisor:** `arquitecto-d1` · **Revisión:** supervisor (`lead`), `revisor-especificaciones`
- **Ámbito:** `migrations/0001_init.sql`, `migrations/0002_contadores_y_fuente_dato.sql`,
  `migrations/0003_disenos.sql`, `wrangler.toml` · fases P0, P1 y P2 · base D1 `bfp-db`
- **Normativa:** `docs/00/Arquitectura_BFP_OHI.md` §4.2, §4.2b, §4.5 · `docs/00/API-P0.md` ·
  `docs/00/API-P1.md` · `docs/00/API-P2.md` · ADR-001 · ADR-007 · ADR-009

## 1. Contexto

P0 necesita la capa de datos mínima que consumen las rutas de `docs/00/API-P0.md`
y el smoke test obligatorio del job `d1-tests` (crear proyecto, 2 bloques, 2
corrientes, leer, borrar en cascada). La base D1 `bfp-db` ya existía vacía en la
cuenta de Cloudflare (0 tablas) y el repositorio no tenía todavía `wrangler.toml`
ni `migrations/`.

ADR-001 fijó dos premisas que esta ADR hereda:

1. el repo **no** contiene `database_id` ni `account_id`: wrangler resuelve la base
   por `database_name` con la cuenta autenticada;
2. las credenciales viven en `C:\Proyectos\bfp\.env`, que nunca se versiona.

## 2. Decisión — esquema P0

`migrations/0001_init.sql` crea **exactamente** las tres tablas del modelo §4.2
(`bfp_proyectos`, `bfp_bloques`, `bfp_corrientes`) con los tipos, `NOT NULL`,
`DEFAULT`, `CHECK` y `UNIQUE` del documento rector, y añade los índices que usa la
API P0. No se renombra ni se añade ninguna columna respecto de §4.2: la API P0
(`docs/00/API-P0.md` §3) consume justo ese conjunto.

| Tabla | Rol | Invariantes declarados en SQL |
|---|---|---|
| `bfp_proyectos` | un proyecto = un diagrama | `PK id` autoincrement; `empresa`, `anio_base`, `periodo` `NOT NULL`; `descripcion_proceso` default `'Diagrama de Bloques de Agua'`; `unidad` default `'m3/d'`; `version` default 1; `created_at`/`updated_at` default `datetime('now')` |
| `bfp_bloques` | un renglón de la tabla de bloques | `FK proyecto_id → bfp_proyectos(id) ON DELETE CASCADE`; `cat_bloque` 1–6 (`CHECK`); `UNIQUE(proyecto_id, codigo)`; `estado_fisico ∈ {S,L,V}` o `NULL` |
| `bfp_corrientes` | un renglón = una flecha del diagrama | `FK proyecto_id → bfp_proyectos(id) ON DELETE CASCADE`; `tipo` en el catálogo de 6 valores (`CHECK`); `caudal ≥ 0` (`CHECK`); `caudal_m3d` `NOT NULL` (normalizado por el Worker, DA-BFP-6); `estado_fisico` como en bloques; `FK origen_bloque_id`/`destino_bloque_id → bfp_bloques(id)` |

Índices (todos con prefijo `idx_`):

- `bfp_bloques(proyecto_id)` — listado de bloques y cascada.
- `bfp_bloques(proyecto_id, cat_bloque)` — agrupación por columna de categoría (§6.1)
  y cálculo del siguiente consecutivo de la categoría.
- `bfp_bloques(codigo)` — búsqueda global por código (soporte/depuración). Las
  consultas por proyecto ya las cubre el índice que crea `UNIQUE(proyecto_id, codigo)`.
- `bfp_corrientes(proyecto_id)` — `GET /api/proyectos/:id/corrientes` y cascada.
- `bfp_corrientes(origen_bloque_id)`, `bfp_corrientes(destino_bloque_id)` —
  validación de FKs y comprobación de existencia de bloques referenciados.

**Dónde NO se valida el dominio.** Longitudes (empresa 1–200, nombre 2–120, etc.),
catálogo de unidades, formato `^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$` y coherencia
origen/destino por tipo de corriente se validan en el Worker, como manda §4.2b
("la validación de dominio se hace en el Worker, no en CHECK de SQL") y detalla
`API-P0.md` §3. En SQL solo quedan invariantes estructurales y de integridad.

**`PRAGMA foreign_keys`.** No se incluye en la migración: D1 aplica las
`FOREIGN KEY` por defecto (verificado en producción: `pragma foreign_keys` → `1`) y
un `PRAGMA` dentro de una migración no persistiría, porque cada sentencia se
ejecuta en una llamada independiente. La integridad se verificó empíricamente
(§5) y quedará cubierta por `d1-tests`.

## 3. Decisión — `bfp_disenos` se difiere a P2

§4.2b define `bfp_disenos`, pero **no se crea en P0**:

- La tabla no es necesaria para ninguna ruta de `API-P0.md` (`/diseno` y `/disenos`
  están explícitamente fuera del alcance P0, §5 de ese contrato).
- La pantalla Personalizar es P2 y la exportación con diseño activo es P4
  (arranque/§7); crearla ahora sería esquema muerto y riesgo de que su DDL se
  congele antes de que exista el caso de uso real.
- Cuando llegue P2 se añade con **una migración nueva** (`0002_disenos.sql`). Las
  migraciones ya aplicadas son inmutables: no se edita `0001_init.sql`.
  `bfp_disenos` es una tabla nueva (con su `proyecto_id ... ON DELETE CASCADE` y
  `proyecto_id NULL` para presets) y no requiere alterar las tres tablas de P0.

## 4. Decisión — resolución de la base por nombre, sin IDs en el repo

`wrangler.toml` (raíz del repo):

```toml
name = "snapflowh2o"
compatibility_date = "2026-11-13"
pages_build_output_dir = "dist"

[[d1_databases]]
binding = "DB"
database_name = "bfp-db"
migrations_dir = "migrations"
```

- `binding = "DB"` es el nombre que verá el Worker (`env.DB` en Pages Functions).
- **Sin `database_id` ni `account_id`.** Wrangler resuelve `bfp-db` contra la cuenta
  autenticada (ADR-001). Se verificó que el binding llega a `env.DB` en
  `wrangler pages dev` sin `database_id` (§5, evidencia 6).
- `migrations_dir` apunta a `migrations/` (donde vive `0001_init.sql`).
- `compatibility_date = "2026-11-13"`: la build de workerd instalada es
  `1.20261113.1`, por lo que es la fecha más reciente soportada por el wrangler
  4.162.0 del entorno. Subirla requiere actualizar wrangler/workerd primero.
- El archivo no contiene secretos ni IDs; se versiona tal cual. Cualquier valor
  que dependa del entorno se pasa por variable de entorno en el paso de despliegue
  (P4), nunca interpolado en el TOML (ADR-001 §4).

## 5. Evidencia de aplicación y verificación (2026-12-11)

Entorno: Windows, Node v26.13.1, `wrangler 4.162.0` (token OAuth de la cuenta
`cedconsultoria`), D1 remota `bfp-db` resuelta por nombre (UUID redactado aquí
deliberadamente). Se usó el binario global del entorno porque `node_modules/`
aún no estaba instalado; los scripts del repo invocan `npx wrangler`, que
resolverá la misma versión (`^4.162.0` en `package.json`).

1. **Migración local aplicada** (`npx wrangler d1 migrations apply bfp-db --local`):

   ```
   Migrations to be applied: 0001_init.sql
   🚣 10 commands executed successfully.
   0001_init.sql  ✅
   ```

2. **Esquema local**: `select type, name from sqlite_master ...` devuelve
   `bfp_proyectos`, `bfp_bloques`, `bfp_corrientes` y los 6 índices `idx_*`.

3. **Migración remota aplicada** (`wrangler d1 migrations apply bfp-db --remote`):

   ```
   Migrations to be applied: 0001_init.sql
   🚣 Executed 10 commands in 3.08ms
   0001_init.sql  ✅
   ```

4. **Verificación remota**:

   ```
   select name from sqlite_master where type='table'  → bfp_bloques, bfp_corrientes,
                                                        bfp_proyectos, sqlite_sequence
   select name from sqlite_master where type='index'  → idx_bfp_bloques_codigo,
        (name not like 'sqlite_%')                       idx_bfp_bloques_proyecto,
                                                         idx_bfp_bloques_proyecto_cat,
                                                         idx_bfp_corrientes_destino,
                                                         idx_bfp_corrientes_origen,
                                                         idx_bfp_corrientes_proyecto
   pragma foreign_keys                                → 1
   counts de las 3 tablas                             → 0 / 0 / 0 (producción limpia)
   ```

   `sqlite_sequence` aparece porque las PK son `AUTOINCREMENT` (lo crea SQLite).
   `wrangler d1 migrations list bfp-db --local` y `--remote` responden
   "✅ No migrations to apply" (historial de migraciones al día).

5. **Constraints probados localmente** (filas de prueba insertadas y eliminadas;
   la base local quedó en 0/0/0 y sin secuencia residual):

   | Caso | Resultado |
   |---|---|
   | bloque con `proyecto_id` inexistente | `FOREIGN KEY constraint failed` |
   | segundo bloque `CAP-01` en el mismo proyecto | `UNIQUE constraint failed: bfp_bloques.proyecto_id, bfp_bloques.codigo` |
   | `cat_bloque = 7` | `CHECK constraint failed: cat_bloque BETWEEN 1 AND 6` |
   | `caudal = -1` | `CHECK constraint failed: caudal >= 0` |
   | `tipo = 'otro_tipo'` | `CHECK constraint failed: tipo IN (...)` |
   | defaults de proyecto | `descripcion_proceso='Diagrama de Bloques de Agua'`, `unidad='m3/d'`, `version=1`, `created_at` con fecha |
   | `delete from bfp_proyectos where id=…` | bloques y corrientes del proyecto desaparecen (`ON DELETE CASCADE` operativo) |

6. **Binding válido en `wrangler pages dev`** (copia de prueba desechable, ya
   eliminada): el servidor arranca con `compatibility_date = "2026-11-13"`
   (`Ready on http://127.0.0.1:…`) y anuncia `env.DB (bfp-db) — D1 Database`; una
   Function de prueba que ejecuta `select 1` sobre `env.DB` responde
   `{"db":true,"ok":{"ok":1}}`. Es decir: **el binding D1 funciona sin
   `database_id` en el TOML**, y el estado local vive en `.wrangler/state/v3/d1`
   (ignorado por git).

## 6. Local vs remoto

| | Local (`--local`) | Remoto (`--remote`) |
|---|---|---|
| Qué es | D1 emulada por miniflare | D1 real de la cuenta |
| Estado | `.wrangler/state/v3/d1` (git-ignored) | gestionado por Cloudflare |
| Cómo se crea | `wrangler d1 migrations apply bfp-db --local` | igual con `--remote` |
| Historial | tabla interna de migraciones de wrangler | igual, en la base remota |
| Quién lo usa | `wrangler pages dev`, job `d1-tests`, e2e locales | despliegue P4 |
| Credenciales | no requiere | requiere token OAuth/API |

`d1-tests` y `e2e` de CI corren **solo local** (ADR-001 §5): cada job aplica las
migraciones con `--local` antes de los tests, así que el CI es reproducible sin
secretos de Cloudflare. Regla de trabajo: cualquier cambio de esquema = migración
nueva + `apply --local` (para dev/CI) + `apply --remote` (cuando la fase lo exija).

Además, el estado D1 se aísla por suite con `--persist-to` (ADR-005): verificado
que `wrangler d1 migrations apply bfp-db --local --persist-to .wrangler/verify-state`
seguido de `wrangler d1 execute bfp-db --local --persist-to .wrangler/verify-state`
ve las tres tablas, que es exactamente el flujo de `scripts/lib/local-server.mjs`
(`d1-tests` y `e2e`). El directorio de verificación se eliminó después.

## 7. Riesgos y pendientes (P1+)

1. **Borrado de bloques con corrientes asociadas.** `origen_bloque_id` y
   `destino_bloque_id` son FKs sin acción de borrado (según §4.2): hoy no existe
   `DELETE` anidado en P0, pero en P1 borrar un bloque referenciado fallará por FK.
   Decisión pendiente en P1: rechazar con `400` si hay corrientes asociadas
   (recomendado, conserva el expediente), o `ON DELETE SET NULL`/`CASCADE` en una
   migración nueva. No se decidió en P0 para no congelar la semántica antes de
   tener las rutas de P1.
2. **No reutilización de códigos eliminados (RB-BFP-2).** P0 autogenera el
   siguiente consecutivo a partir de los códigos existentes; la garantía fuerte
   necesita un contador persistente (p. ej. `bfp_contadores`) y es de P1, tal como
   reconoce `API-P0.md` §3.
3. **`justificacion_balance`** existe en el esquema (§4.2) pero no está expuesta en
   `BloqueInput` de P0; se usará en P1 con la verificación de balance.
4. **Sin `created_at`/`updated_at` en bloques y corrientes** (así está §4.2). Si P1
   necesita auditoría por fila, se añade con `ALTER TABLE ... ADD COLUMN` en una
   migración nueva; SQLite/D1 no permite añadir `NOT NULL` sin default.
5. **`compatibility_date` acoplada a wrangler/workerd.** Al actualizar wrangler,
   revisar si se puede subir la fecha con un PR que también pase `d1-tests`.
6. **`.env` en la raíz.** `wrangler pages dev` lo descubre y lo expone como secrets
   locales al Worker (se observó `Using secrets defined in ..\..\.env` en la prueba).
   Es solo local y el archivo está en `.gitignore`, pero implica que en desarrollo
   `env` incluye `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_DATABASE_ID` y `GITHUB_TOKEN`
   sin uso por la app. En Pages desplegado el `env` se define en el panel de
   Cloudflare; ningún secreto se versiona.
7. **D1 real vacía.** Al cierre de P0 la base remota no tiene datos (0/0/0): la
   migración solo aplica DDL. Los datos de ejemplo del Instructivo se cargan por
   la API/tests, no por SQL semilla.

## 8. Consecuencias

- La API P0 puede implementarse contra `env.DB` con las tres tablas listas en local
  y en remoto, sin IDs en el repositorio.
- Cualquier evolución del esquema entra por migraciones nuevas; `0001_init.sql`
  queda inmutable a partir de su aplicación (ADR-002 §3).
- El reporte de la fase debe incluir la salida de verificación remota (arriba) como
  prueba de que el D1 de producción quedó alineado.

---

## 9. Actualización 2026-12-12 — enmienda `database_id` y migración 0002 (P1)

> Se añade al histórico; no se reescriben las secciones 1–8. Las afirmaciones de
> §4/§5 sobre «sin `database_id`» quedan **superadas por ratificación** del
> responsable (ADR-001, «Actualización 2026-12-12»; ADR-007 §D6).

### 9.1 `database_id` literal: decisión vigente

- `wrangler.toml` **mantiene** `database_id = "…"` (introducido en el commit
  `9ab1f79`) además de `database_name = "bfp-db"` y `migrations_dir`. Cloudflare
  Pages lo exige literal en el build y es un identificador público de recurso, no
  un secreto; **DEBE permanecer**. No se revierte a `.env` ni se interpola.
- `account_id`, `BFP_API_TOKEN`, `GITHUB_TOKEN` y `.env` siguen fuera del
  repositorio; los jobs `d1-tests`/`e2e` siguen usando D1 local emulado, sin
  credenciales.
- Se corrigió el comentario de cabecera de `wrangler.toml`, que aún decía «NO
  contiene database_id».
- Nota operativa: wrangler 4.173.1 (instalado en P1) usa el `database_id` como
  clave del estado local y muestra el id al ejecutar `--local`; `--local` y
  `--persist-to` siguen sin tocar la base remota.

### 9.2 Migración 0002 — `migrations/0002_contadores_y_fuente_dato.sql`

**Aditiva**: no edita ni recrea `0001_init.sql`; las tres tablas de P0 se
conservan (solo se añade una columna). Contenido:

| Objeto | Definición | Norma |
|---|---|---|
| `bfp_corrientes.fuente_dato` | `TEXT` (nullable; la obligatoriedad condicional la valida el Worker) | R-5 / ADR-007 D-05; API-P1 §4.2 |
| `bfp_contadores_codigo` | PK `(proyecto_id, prefijo)`; `CHECK prefijo IN ('CAP','ALM','PRE','PRO','TRA','EVA')`; `ultimo_consecutivo INTEGER NOT NULL DEFAULT 0 CHECK (… BETWEEN 0 AND 99)`; FK `proyecto_id → bfp_proyectos(id) ON DELETE CASCADE` | R-9 / A-14 / ADR-007 D2 |
| `bfp_codigos_historicos` | PK `(proyecto_id, codigo)`; `creado_en TEXT NOT NULL DEFAULT (datetime('now'))`; FK `proyecto_id → bfp_proyectos(id) ON DELETE CASCADE` | R-9 / ADR-007 D2 |
| Backfill | histórico = todos los códigos vivos (`INSERT OR IGNORE`); contadores = `MAX(consecutivo)` por proyecto/prefijo (`UPSERT` con `MAX` para no retroceder) — **idempotente** | ADR-007 D1.4 |

No se añaden índices: las PK compuestas ya tienen `proyecto_id` como prefijo
izquierdo (patrón de acceso de la API y de la cascade); `fuente_dato` no se filtra
en P1. `punto_medicion` sigue diferido (ADR-007 D1.1).

### 9.3 Contrato del contador verificado (evidencia para el Worker)

Probado con un Worker desechable en `.tmp` (D1 emulada por wrangler, `batch()` real;
directorio eliminado al terminar) y con `wrangler d1 execute`:

1. **Patrón de ADR-007 D2** — `batch([INSERT OR IGNORE, UPDATE +1, SELECT])` sobre
   prefijo nuevo devuelve `[[],[],[{"ultimo_consecutivo":1}]]`; la segunda reserva
   devuelve `2`.
2. **RETURNING soportado por D1** — `UPDATE … RETURNING ultimo_consecutivo` dentro
   de `batch()` devuelve el valor nuevo (`[{"ultimo_consecutivo":1}]`) sin el
   `SELECT` extra, tanto en local como en remoto (probado remoto con un UPDATE
   no-op `… WHERE 0 RETURNING …`: responde `results: []`, `rows_written: 0`).
   También funciona el patrón de una sola sentencia
   `INSERT … ON CONFLICT(proyecto_id, prefijo) DO UPDATE SET ultimo_consecutivo =
   ultimo_consecutivo + 1 RETURNING ultimo_consecutivo`, que es atómico por sí mismo.
3. **Batch transaccional** — un batch con `UPDATE +50` seguido de otro que viola el
   `CHECK` (100) falla con `D1_ERROR: CHECK constraint failed` y **revierte todo**:
   el contador quedó en su valor previo (6), no en 56 ni 100. El Worker debe
   capturar ese error al llegar a 99 y devolver `400 datos_invalidos` (API-P1 §3.3).
4. **Código explícito** — `INSERT OR IGNORE` en histórico + `INSERT OR IGNORE` del
   contador + `UPDATE … MAX(ultimo_consecutivo, NN)`: con contador 2 y `PRO-20`
   queda en 20; la siguiente reserva autogenerada utiliza 21.
5. **Borrar bloque no decrementa** el contador ni borra el histórico: tras borrar
   `CAP-03` el contador `CAP` siguió en 5 y `CAP-03` permaneció en histórico.
6. **Borrar proyecto limpia contadores e histórico** por cascada (verificado:
   `0/0` para el proyecto borrado).
7. La implementación de `functions/_lib/repositorio.ts` ya usa estos patrones
   (`reservarCodigoAutogenerado` con batch + `UPDATE … WHERE ultimo_consecutivo < 99`
   + `SELECT`; `crearBloqueConCodigo` con `INSERT OR IGNORE`/`MAX` e histórico en el
   mismo batch), coherente con el esquema de esta migración.

### 9.4 Aplicación local y remota (2026-12-12)

- **Local** (`npx wrangler d1 migrations apply bfp-db --local`, wrangler 4.173.1):
  aplicó `0001_init.sql` (10 comandos) y `0002_contadores_y_fuente_dato.sql`
  (6 comandos) sobre estado limpio; `migrations list --local` → al día.
- **Remoto** (`--remote`): `0002_contadores_y_fuente_dato.sql` →
  `Executed 6 commands in 1.48ms`, ✅; `migrations list --remote` → al día;
  `d1_migrations` remoto contiene `0001_init.sql` y `0002_contadores_y_fuente_dato.sql`.
- **Esquema remoto verificado**: `pragma table_info(bfp_corrientes)` termina en
  `fuente_dato TEXT`; `bfp_contadores_codigo` (`proyecto_id` pk1, `prefijo` pk2,
  `ultimo_consecutivo`), `bfp_codigos_historicos` (`proyecto_id` pk1, `codigo` pk2,
  `creado_en`); `pragma foreign_key_list` → `bfp_proyectos(id) ON DELETE CASCADE`.
  Backfill remoto vacío (0 contadores / 0 histórico) porque la base no tenía datos.
- **`_cf_KV`**: tabla interna de D1 (no la crea esta migración) que apareció en el
  remoto; no es consultable por el usuario (`SQLITE_AUTH`, code 7500). No forma
  parte del esquema y debe ignorarse en las verificaciones.

### 9.5 Riesgos y pendientes actualizados

1. ~~Borrado de bloque con corrientes (P0 §7.1)~~ **resuelto en P1 sin migración**:
   el Worker borra primero las corrientes en un batch (ADR-007 D3); las FKs
   `origen_bloque_id`/`destino_bloque_id` siguen sin acción de borrado, por lo que
   cualquier borrado de bloque debe hacerlo el Worker en el mismo batch.
2. ~~No reutilización de códigos (P0 §7.2)~~ **resuelto por 0002**.
3. `justificacion_balance` ya existe y se usa en P1 (verificación/edición); sin
   cambio de esquema.
4. Consecutivo 99: el Worker bloquea con 400 y el `CHECK` de SQL impide el 100
   (defensa en profundidad).
5. `bfp_disenos` (P2) entrará como migración `0003`; no toca 0001/0002.
6. `database_id` queda como identificador público versionado; el riesgo de filtrar
   credenciales sigue limitado a `account_id`/tokens, que no están en el repo.

---

## 10. Actualización 2026-12-12 — migración 0003 `bfp_disenos` (P2)

> Se añade al histórico; las secciones 1–9 no se reescriben.

### 10.1 Decisión

`migrations/0003_disenos.sql` (aditiva: no toca 0001/0002 ni las tablas P0/P1)
crea la persistencia del diseño personalizado según ADR-009 §L3 y
`docs/00/API-P2.md` §1:

```sql
CREATE TABLE bfp_disenos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL UNIQUE REFERENCES bfp_proyectos(id) ON DELETE CASCADE,
  parametros  TEXT    NOT NULL CHECK (json_valid(parametros)),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
```

- **Un diseño por proyecto** (`UNIQUE(proyecto_id)`; el índice único que crea SQLite
  cubre el acceso de la API y el `ON CONFLICT(proyecto_id)`, sin índices extra).
- **`parametros` en JSON** (decisión ratificada, ADR-009 L3): contiene
  `color_linea`, `estilo_cuadro`, `fuente`, `color_fuente` y `tamano_texto:"auto"`
  (`docs/00/API-P2.md` §1). Sustituye a las columnas fijas de Arquitectura §4.2b
  para el diseño del proyecto: el JSON evoluciona sin migraciones por cada
  parámetro nuevo. La validación de dominio (hex `^#[0-9a-fA-F]{6}$`, catálogos de
  estilo/fuente, `tamano_texto === "auto"`) vive en el Worker.
- **`CHECK (json_valid(parametros))` se conserva.** Se probó que D1 lo admite, tanto
  en el emulador local de wrangler 4.173.1 como en el D1 remoto (JSON construido con
  `char()` para evitar artefactos de shell: `json_valid` = 1 para `{}`, `[]`, `null`;
  `json_type`/`json_extract` correctos). No hizo falta degradar a validación solo en
  el Worker.
- **`updated_at` lo actualiza el Worker** en cada PUT (`datetime('now')`), igual que
  hace `guardarDiseno` en `functions/_lib/repositorio.ts`; no se añade trigger en P2.
- **Presets por empresa** (`proyecto_id` NULL, §4.2b) siguen fuera de P2 (P4). Riesgo
  registrado: SQLite no permite relajar el `NOT NULL`/`UNIQUE` existentes in situ;
  si P4 los añade habrá que hacer reconstrucción de tabla (migración 0004 con el
  procedimiento de 12 pasos de SQLite: crear tabla nueva, copiar, renombrar).

### 10.2 Aplicación y verificación (2026-12-12)

- **Local**: `npx wrangler d1 migrations apply bfp-db --local` → `0003_disenos.sql`
  ✅ (2 comandos), sobre el estado que ya tenía 0001+0002; `migrations list --local`
  → al día. Además se probó la ruta de instalación limpia (0001+0002+0003 desde
  cero) en un estado desechable: ✅, y se verificó que `0001`/`0002` siguen
  aplicando sin cambios.
- **Remoto**: `--remote` → `Executed 2 commands in 0.86ms`, ✅;
  `migrations list --remote` → al día; `d1_migrations` = `0001_init.sql`,
  `0002_contadores_y_fuente_dato.sql`, `0003_disenos.sql`.
- **Esquema remoto verificado**: `bfp_disenos` con `id` (pk),
  `proyecto_id INTEGER NOT NULL`, `parametros TEXT NOT NULL`,
  `created_at`/`updated_at TEXT NOT NULL`; índice `sqlite_autoindex_bfp_disenos_1`;
  `pragma foreign_key_list` → `bfp_proyectos(id) ON DELETE CASCADE`.
- **Comportamiento probado (local y remoto)**: insert válido con
  `json_valid(parametros)=1`; JSON inválido → `CHECK constraint failed:
  json_valid(parametros)`; segundo diseño del mismo proyecto → `UNIQUE constraint
  failed: bfp_disenos.proyecto_id`; `proyecto_id` inexistente → `FOREIGN KEY
  constraint failed`; UPSERT por `proyecto_id` conserva el `id` y actualiza
  `parametros`/`updated_at`; borrar el proyecto elimina el diseño por cascada.
- **Limpieza remota**: la fila y el proyecto de prueba (id 9201) se borraron; quedan
  0 proyectos y 0 diseños, y `sqlite_sequence` se restableció (solo conserva el
  contador interno de `d1_migrations`).
- `bfp_disenos` no altera datos ni rutas P0/P1; `functions/_lib/repositorio.ts`
  (`obtenerDiseno`/`guardarDiseno`) ya consume exactamente estas columnas y el
  `ON CONFLICT(proyecto_id)`.
