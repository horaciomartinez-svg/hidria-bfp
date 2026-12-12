-- =====================================================================
-- SnapFlowH2O · BFD MD-OHI · D1 `bfp-db`
-- Migración 0003 — diseños personalizados por proyecto (fase P2)
-- ---------------------------------------------------------------------
-- ADITIVA: no modifica 0001_init.sql ni 0002_contadores_y_fuente_dato.sql.
-- No toca bfp_proyectos, bfp_bloques, bfp_corrientes, bfp_contadores_codigo
-- ni bfp_codigos_historicos.
--
-- Base normativa : docs/00/API-P2.md §1 (parámetros y rutas /diseno)
--                  docs/00/ADR/ADR-009-layout-canvas-personalizacion-p2.md §L3
--                  Arquitectura §4.2b (diseños) y §6.2 (paletas/defaults)
--
-- Decisión (ADR-009 L3, ratificada): una fila por proyecto con los
-- parámetros de presentación en **JSON** (`parametros`), en lugar de las
-- columnas fijas de §4.2b. El JSON contiene
--   { color_linea, estilo_cuadro, fuente, color_fuente, tamano_texto }
-- y su validación de dominio (hex ^#[0-9a-fA-F]{6}$, catálogos de estilo
-- y fuente, tamano_texto === "auto") vive en el Worker, no en CHECK.
--
-- Aquí solo se declara la invariante estructural: `json_valid(parametros)`.
-- Se verificó que D1 (emulador local de wrangler y D1 remoto) admite
-- `json_valid` en un CHECK y rechaza el texto que no es JSON válido, por
-- lo que se mantiene el CHECK en lugar de degradar a validación solo en
-- el Worker.
--
-- Un proyecto tiene como máximo un diseño (`UNIQUE(proyecto_id)`); el PUT
-- /api/proyectos/:id/diseno hace UPSERT por `proyecto_id`.
-- Los **presets de empresa** (`proyecto_id` nulo, §4.2b) quedan fuera de
-- P2 (P4): añadirlos exigirá una migración nueva con reconstrucción de
-- tabla (SQLite no permite quitar el NOT NULL/UNIQUE existentes in situ).
--
-- `updated_at`: lo actualiza el Worker en cada PUT con datetime('now').
-- No se añade trigger en P2 para mantener el esquema mínimo y explícito.
-- =====================================================================

CREATE TABLE bfp_disenos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id INTEGER NOT NULL UNIQUE REFERENCES bfp_proyectos(id) ON DELETE CASCADE,
  parametros  TEXT    NOT NULL CHECK (json_valid(parametros)),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Sin índices adicionales: el índice único que crea `UNIQUE(proyecto_id)`
-- cubre la búsqueda por proyecto (siempre el patrón de acceso de la API)
-- y el UPSERT `ON CONFLICT(proyecto_id)`.
