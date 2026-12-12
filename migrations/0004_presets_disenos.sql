-- =====================================================================
-- SnapFlowH2O · BFD MD-OHI · D1 `bfp-db`
-- Migración 0004 — presets de diseño por empresa en `bfp_disenos` (P4)
-- ---------------------------------------------------------------------
-- ADITIVA respecto a 0001/0002/0003 (ninguna se modifica). Reconstruye
-- SOLO `bfp_disenos` porque SQLite no permite quitar el NOT NULL de una
-- columna in situ; el resto del esquema queda intacto.
--
-- Base normativa : docs/00/ADR/ADR-011-cierre-p4.md §D3
--                  docs/00/API-P4.md §1 y §3
--                  Arquitectura §4.2b (presets reutilizables por empresa)
--
-- Cambios:
--   1. `proyecto_id` pasa a NULLABLE: NULL = preset reutilizable por
--      empresa (sin proyecto); no NULL = diseño del proyecto (como P2).
--   2. Nueva columna `nombre` (NOT NULL DEFAULT 'Diseño del proyecto')
--      para identificar los presets; los diseños de proyecto existentes
--      se copian con ese nombre por defecto.
--   3. Se conservan `id`, `parametros` (JSON con `CHECK json_valid`),
--      `created_at` y `updated_at`, y TODAS las filas existentes.
--
-- Restricción de unicidad — decisión ratificada por el lead:
--   `UNIQUE (proyecto_id)` es NO parcial (a nivel de tabla). SQLite
--   considera distintos los NULL, por lo que varios presets
--   (`proyecto_id IS NULL`) conviven, y se conserva el destino de
--   conflicto `ON CONFLICT(proyecto_id)` que usa desde P2/P3
--   `functions/_lib/repositorio.ts` (un índice único parcial no sirve
--   como conflict-target sin repetir su WHERE). Además se crea el
--   índice parcial `ix_bfp_disenos_presets` para listar presets.
--   (ADR-011 §D3 y API-P4 §1 describen el índice como parcial; ver la
--   nota de desviación documental en el informe P4: funcionalmente la
--   unicidad por proyecto se mantiene y el UPSERT sigue funcionando.)
--
-- Reconstrucción (procedimiento de SQLite): crear tabla nueva con el
-- esquema definitivo → copiar filas → borrar la antigua → renombrar.
-- No hay vistas ni triggers que dependan de `bfp_disenos` y ninguna
-- otra tabla referencia esta tabla (solo es hija de `bfp_proyectos`),
-- por lo que el DROP + RENAME no afecta a otros objetos.
--
-- ROLLBACK documentado (solo si fuera necesario volver al esquema 0003):
--   1. CREATE TABLE bfp_disenos_v3 (id, proyecto_id NOT NULL UNIQUE,
--      parametros, created_at, updated_at);
--   2. INSERT INTO bfp_disenos_v3 SELECT id, proyecto_id, parametros,
--      created_at, updated_at FROM bfp_disenos
--      WHERE proyecto_id IS NOT NULL;   -- los presets (NULL) se pierden:
--                                        -- el esquema 0003 no los admite
--   3. DROP TABLE bfp_disenos; ALTER TABLE bfp_disenos_v3 RENAME TO
--      bfp_disenos; CREATE INDEX si aplica.
--   El rollback es sin pérdida para los diseños de proyecto; los
--   presets creados en P4 no pueden representarse en 0003 (limitación
--   intencional del esquema anterior). Además habría que borrar la fila
--   de `d1_migrations` correspondiente a 0004 para poder re-aplicar.
--   No se ejecuta automáticamente: es un procedimiento manual.
-- =====================================================================

-- 1) Tabla nueva con el esquema definitivo (proyecto_id NULLABLE + nombre).
CREATE TABLE bfp_disenos_nuevo (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER REFERENCES bfp_proyectos(id) ON DELETE CASCADE,
  nombre      TEXT    NOT NULL DEFAULT 'Diseño del proyecto',
  parametros  TEXT    NOT NULL CHECK (json_valid(parametros)),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (proyecto_id)
);

-- 2) Copia íntegra de los diseños existentes (P2/P3): mismo id, proyecto,
--    parámetros y timestamps; nombre por defecto para diseños de proyecto.
INSERT INTO bfp_disenos_nuevo (id, proyecto_id, nombre, parametros, created_at, updated_at)
SELECT id, proyecto_id, 'Diseño del proyecto', parametros, created_at, updated_at
FROM bfp_disenos;

-- 3) Reemplaza la tabla antigua (0003) por la nueva.
DROP TABLE bfp_disenos;
ALTER TABLE bfp_disenos_nuevo RENAME TO bfp_disenos;

-- 4) Índice parcial para listar presets (`GET /api/disenos`): solo filas
--    con proyecto_id NULL. El índice único de `UNIQUE(proyecto_id)` ya
--    cubre el acceso por proyecto y el UPSERT.
CREATE INDEX ix_bfp_disenos_presets ON bfp_disenos (proyecto_id) WHERE proyecto_id IS NULL;
