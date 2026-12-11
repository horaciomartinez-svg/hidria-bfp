-- =====================================================================
-- SnapFlowH2O · BFD MD-OHI · D1 `bfp-db`
-- Migración 0001 — esquema inicial de la fase P0
-- ---------------------------------------------------------------------
-- Base normativa : docs/00/Arquitectura_BFP_OHI.md §4.2 (DDL) y §4.2b
--                  docs/00/API-P0.md (columnas que consume la API P0)
-- Decisiones     : docs/00/ADR/ADR-002-migracion-d1-p0.md
--
-- Alcance P0: las 3 tablas del modelo de datos y sus índices.
--   bfp_proyectos 1──∞ bfp_bloques 1──∞ bfp_corrientes
--
-- bfp_disenos NO se crea en P0 (§4.2b): la pantalla Personalizar y los
-- presets son P2, la exportación con diseño es P4. Se añadirá en una
-- migración posterior sin tocar estas tablas (es una tabla nueva).
--
-- La validación de dominio (longitudes, catálogos, formato de código
-- ^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$, coherencia origen/destino por
-- tipo de corriente, valores hex) vive en el Worker (§4.2b "Notas" y
-- API-P0 §3); aquí solo se declaran invariantes estructurales.
--
-- Nota sobre foreign_keys: D1 aplica las FOREIGN KEY por defecto; un
-- `PRAGMA foreign_keys = ON` dentro de una migración no persistiría
-- porque cada sentencia se ejecuta en una llamada independiente. La
-- integridad referencial se verifica empíricamente con las pruebas de
-- ADR-002 (§Evidencia) y con los tests d1-tests de P0.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Proyectos BFD (un proyecto = un diagrama)
-- ---------------------------------------------------------------------
CREATE TABLE bfp_proyectos (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  empresa             TEXT    NOT NULL,
  planta              TEXT,
  descripcion_proceso TEXT    NOT NULL DEFAULT 'Diagrama de Bloques de Agua',
  anio_base           INTEGER NOT NULL,
  periodo             TEXT    NOT NULL,               -- ej. '300 días de operación/año'
  unidad              TEXT    NOT NULL DEFAULT 'm3/d',
  frontera_sistema    TEXT,
  responsable         TEXT,
  version             INTEGER NOT NULL DEFAULT 1,     -- control documental §3.7
  created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------------
-- 2) Bloques (un renglón de la tabla = un bloque)
--    Código único por proyecto (UNIQUE(proyecto_id, codigo), RB-BFP-2).
-- ---------------------------------------------------------------------
CREATE TABLE bfp_bloques (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id           INTEGER NOT NULL REFERENCES bfp_proyectos(id) ON DELETE CASCADE,
  codigo                TEXT    NOT NULL,             -- CAP-01, ALM-01, PRE-01, PRO-01…
  cat_bloque            INTEGER NOT NULL CHECK (cat_bloque BETWEEN 1 AND 6),
  nombre_bloque         TEXT    NOT NULL,             -- función, 2 a 5 palabras
  descripcion_bloque    TEXT,
  estado_fisico         TEXT    CHECK (estado_fisico IS NULL OR estado_fisico IN ('S','L','V')),
  justificacion_balance TEXT,                         -- obligatoria si |Δ|>5% (RB-BFP-6)
  UNIQUE (proyecto_id, codigo)
);

-- ---------------------------------------------------------------------
-- 3) Corrientes (un renglón = una flecha del diagrama)
--    caudal_m3d lo calcula y persiste el Worker (DA-BFP-6 / API-P0 §3).
-- ---------------------------------------------------------------------
CREATE TABLE bfp_corrientes (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id       INTEGER NOT NULL REFERENCES bfp_proyectos(id) ON DELETE CASCADE,
  tipo              TEXT    NOT NULL CHECK (tipo IN
                      ('entrada_externa','salida_bloque','salida_sistema',
                       'perdida_evap','retiro_lodos','recirculacion')),
  origen_bloque_id  INTEGER REFERENCES bfp_bloques(id),   -- null solo si entrada_externa
  origen_texto      TEXT,
  destino_bloque_id INTEGER REFERENCES bfp_bloques(id),   -- null en salidas/pérdidas/retiros
  destino_texto     TEXT,
  caudal            REAL    NOT NULL CHECK (caudal >= 0),
  unidad            TEXT    NOT NULL DEFAULT 'm3/d',
  caudal_m3d        REAL    NOT NULL,                    -- normalizado (DA-BFP-6)
  es_estimado       INTEGER NOT NULL DEFAULT 0,
  metodo_estimacion TEXT,                                -- obligatorio si es_estimado=1
  estado_fisico     TEXT    CHECK (estado_fisico IS NULL OR estado_fisico IN ('S','L','V'))
);

-- ---------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------
-- Listado de bloques de un proyecto y orden dentro de la columna de su
-- categoría (§6.1): cubre también la búsqueda del siguiente consecutivo.
CREATE INDEX idx_bfp_bloques_proyecto     ON bfp_bloques (proyecto_id);
CREATE INDEX idx_bfp_bloques_proyecto_cat ON bfp_bloques (proyecto_id, cat_bloque);
-- El UNIQUE(proyecto_id, codigo) ya crea un índice que sirve a las
-- consultas por proyecto; este cubre búsquedas globales por código
-- (soporte/depuración), no la operación normal de la API.
CREATE INDEX idx_bfp_bloques_codigo       ON bfp_bloques (codigo);

-- Corrientes por proyecto (GET /api/proyectos/:id/corrientes) y por los
-- bloques que referencia (necesario para validar FKs y para cascadas).
CREATE INDEX idx_bfp_corrientes_proyecto ON bfp_corrientes (proyecto_id);
CREATE INDEX idx_bfp_corrientes_origen   ON bfp_corrientes (origen_bloque_id);
CREATE INDEX idx_bfp_corrientes_destino  ON bfp_corrientes (destino_bloque_id);
