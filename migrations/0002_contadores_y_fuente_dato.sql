-- =====================================================================
-- SnapFlowH2O · BFD MD-OHI · D1 `bfp-db`
-- Migración 0002 — contadores persistentes de código, histórico de
--                  códigos usados y fuente del dato (fase P1)
-- ---------------------------------------------------------------------
-- ADITIVA: no modifica ni recrea 0001_init.sql; las tres tablas de P0
-- se conservan tal cual (solo se añade una columna a bfp_corrientes).
--
-- Base normativa : docs/00/API-P1.md §3.3/§3.4/§4.2
--                  docs/00/ADR/ADR-007-api-datos-p1.md §D1–D2
--                  docs/00/ADR/ADR-004 (R-5, R-9 ratificadas; A-14)
--                  Instructivo SRHDS §3.3, §8.1-9 (códigos estables)
--
-- Qué resuelve:
--   * R-5  / D-05: trazabilidad del dato medido -> `fuente_dato`.
--   * R-9  / A-14 / RB-BFP-2: un código eliminado jamás se reutiliza.
--     El contador por (proyecto, prefijo) nunca decrece ni se reinicia
--     al borrar bloques; el histórico conserva todo código asignado.
--
-- La obligatoriedad de `fuente_dato` (solo si el dato es medido), el
-- formato ^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$ y la reserva atómica de
-- consecutivos viven en el Worker (API-P1 §1 y §3.3); aquí solo se
-- declaran invariantes estructurales, coherente con §4.2 «notas».
--
-- Backfill idempotente: se puede re-ejecutar sin duplicar ni retroceder
-- (histórico con INSERT OR IGNORE; contadores con MAX contra el valor
-- ya guardado). D1 aplica las FK por defecto, así que las cascadas de
-- proyecto funcionan sin PRAGMA.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Fuente del dato medido (R-5)
--    Referencia libre: «Medidor M-12», «Recibo CFE 2026-03»,
--    «Bitácora de operación p. 14». La regla «obligatorio si
--    es_estimado = 0» la valida el Worker, no un CHECK.
-- ---------------------------------------------------------------------
ALTER TABLE bfp_corrientes ADD COLUMN fuente_dato TEXT;

-- ---------------------------------------------------------------------
-- 2) Contador persistente por (proyecto, prefijo de categoría)
--    ultimo_consecutivo es el último número asignado (0 = ninguno);
--    el siguiente autogenerado es ultimo_consecutivo + 1.
--    CHECK 0..99: el consecutivo es de dos dígitos (RB-BFP-2); al
--    llegar a 99 el Worker devuelve 400 (API-P1 §3.3).
-- ---------------------------------------------------------------------
CREATE TABLE bfp_contadores_codigo (
  proyecto_id       INTEGER NOT NULL REFERENCES bfp_proyectos(id) ON DELETE CASCADE,
  prefijo           TEXT    NOT NULL CHECK (prefijo IN ('CAP','ALM','PRE','PRO','TRA','EVA')),
  ultimo_consecutivo INTEGER NOT NULL DEFAULT 0 CHECK (ultimo_consecutivo BETWEEN 0 AND 99),
  PRIMARY KEY (proyecto_id, prefijo)
);

-- ---------------------------------------------------------------------
-- 3) Histórico de códigos usados en el proyecto
--    Conserva el código aunque el bloque se elimine (no reutilización).
--    La PK (proyecto_id, codigo) también cubre las consultas por
--    proyecto y la cascade de borrado del proyecto.
-- ---------------------------------------------------------------------
CREATE TABLE bfp_codigos_historicos (
  proyecto_id INTEGER NOT NULL REFERENCES bfp_proyectos(id) ON DELETE CASCADE,
  codigo      TEXT    NOT NULL,
  creado_en   TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (proyecto_id, codigo)
);

-- ---------------------------------------------------------------------
-- 4) Backfill idempotente desde los bloques ya existentes
-- ---------------------------------------------------------------------
-- 4.1 Histórico: todo código vivo desde P0 es un código ya usado.
INSERT OR IGNORE INTO bfp_codigos_historicos (proyecto_id, codigo)
SELECT proyecto_id, codigo FROM bfp_bloques;

-- 4.2 Contadores: máximo consecutivo por (proyecto, prefijo). Solo se
--     consideran códigos con el formato canónico para no violar el
--     CHECK del prefijo con datos heredados o de prueba.
--     El UPSERT evita retroceder el contador si esta sentencia se
--     re-ejecuta sobre una base con contadores ya avanzados.
INSERT INTO bfp_contadores_codigo (proyecto_id, prefijo, ultimo_consecutivo)
SELECT proyecto_id,
       substr(codigo, 1, 3)              AS prefijo,
       MAX(CAST(substr(codigo, 5, 2) AS INTEGER)) AS ultimo
FROM bfp_bloques
WHERE substr(codigo, 1, 3) IN ('CAP','ALM','PRE','PRO','TRA','EVA')
  AND codigo GLOB '[A-Z][A-Z][A-Z]-[0-9][0-9]'
GROUP BY proyecto_id, substr(codigo, 1, 3)
ON CONFLICT (proyecto_id, prefijo) DO UPDATE SET
  ultimo_consecutivo = MAX(ultimo_consecutivo, excluded.ultimo_consecutivo);

-- ---------------------------------------------------------------------
-- 5) Índices
--    No se añaden índices nuevos: las PK compuestas
--    (proyecto_id, prefijo) y (proyecto_id, codigo) ya tienen a
--    proyecto_id como prefijo izquierdo, que es el patrón de acceso
--    de la API (siempre por proyecto) y el que usa la cascade de FK.
--    bfp_corrientes.fuente_dato no se filtra ni ordena en P1.
-- ---------------------------------------------------------------------
