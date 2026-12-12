# ADR-007 — Datos y API de la fase P1

- **Fecha:** 2026-12-12 · **Estado:** aceptado
- **Decisor:** supervisor (lead) · `bfp_coding_team`
- **Ámbito:** migración D1 0002, CRUD anidado completo, validaciones del Instructivo y contadores de código (P1).
- **Norma de precedencia:** Instructivo SRHDS > Arquitectura v2.1 (DA-BFP-1). Ratificaciones del responsable
  del 2026-12-12: R-1…R-9 y A-01…A-14 de `ADR-004` (v1.2) implementadas en esta fase.

## Contexto

P0 dejó el esquema §4.2, la API de proyectos y los `GET/POST` anidados mínimos. P1 debe cerrar el CRUD
anidado, aplicar las validaciones del Instructivo y resolver las ambigüedades ratificadas que tocan datos:
trazabilidad del dato medido (`fuente_dato`, R-5/D-05), no reutilización de códigos (R-9/A-14), rótulos de
corrientes externas (R-7/D-07), caudal > 0 (A-13), salidas externas desde EVA (A-02) y venteos/vapor como
`perdida_evap` (A-01). Además, el responsable ratificó que `database_id` en `wrangler.toml` es aceptable y
debe permanecer (enmienda ADR-001), y ordenó corregir H-03/H-04/H-06 dentro de P1.

## Decisiones

### D1 — Migración 0002 (aditiva)

1. `ALTER TABLE bfp_corrientes ADD COLUMN fuente_dato TEXT;` (R-5; sin CHECK de obligatoriedad: la regla de
   dominio vive en el Worker, coherente con §4.2 «notas»). `punto_medicion` opcional queda **diferido** en
   esta fase (la ratificación lo mantiene opcional; sin uso en P1).
2. `bfp_contadores_codigo(proyecto_id, prefijo, ultimo_consecutivo)` con PK `(proyecto_id, prefijo)`,
   `CHECK prefijo IN (...)`, `CHECK ultimo_consecutivo BETWEEN 0 AND 99`, FK al proyecto `ON DELETE CASCADE`.
3. `bfp_codigos_historicos(proyecto_id, codigo, creado_en)` con PK `(proyecto_id, codigo)` y FK al proyecto
   `ON DELETE CASCADE`; conserva todo código asignado aunque el bloque se elimine.
4. Backfill de contadores e histórico desde `bfp_bloques` existentes (idempotente).
5. Aplicada local y remota con `wrangler d1 migrations apply bfp-db`; se mantiene el `database_id` literal
   de `wrangler.toml` (enmienda ADR-001).

### D2 — Contador y no reutilización (R-9 / A-14 / RB-BFP-2)

- **Autogenerado**: batch transaccional D1 (`INSERT OR IGNORE` del contador + `UPDATE ... + 1` + `SELECT`)
  para reservar el consecutivo; nunca se calcula sobre códigos existentes (P0 reutilizaba tras borrar).
- **Código explícito**: se rechaza si ya existe en el proyecto **o** en `bfp_codigos_historicos`; si es nuevo,
  el contador avanza a `max(actual, consecutivo)`.
- **Borrado de bloque**: conserva fila de histórico y contador; el consecutivo no se libera.
- **Borrado de proyecto**: borra histórico y contadores (el expediente completo desaparece; no aplica reuso).
- Alternativa descartada: usar `MAX(codigo)+1` sobre bloques vivos (P0) — reutiliza códigos eliminados y
  rompe la conciliación con el inventario (Instructivo §3.3/§8.1-9).

### D3 — CRUD anidado completo

- `PUT/DELETE /api/proyectos/:id/bloques/:codigo` y `PUT/DELETE /api/proyectos/:id/corrientes/:id`
  (Arquitectura §4.3). `codigo` y `cat_bloque` son inmutables en el bloque: cambiarlos exige eliminar y crear
  (el código pertenece a la categoría; RB-BFP-2).
- Borrar un bloque elimina en cascada sus corrientes (Arch. §11 P1) en un batch transaccional; el código
  permanece en el histórico. Alternativa de rechazar el borrado (409) se descarta por contradecir §11.
- `PUT` de corriente revalida todo el `CorrienteInput` (no hay actualizaciones parciales silenciosas de caudal
  sin revalidar unidad/fuente/coherencia).
- `POST`/`PUT` responden `advertencias` no bloqueantes (nombre de 1 palabra I-01, entrada externa a categoría
  distinta de 1 A-08).

### D4 — Validaciones de corrientes (Instructivo)

- Catálogo de tipos sin cambios (v1.0): la recirculación y el reúso se modelan como `recirculacion`; el producto
  incorporado como `salida_sistema` con excepción declarada (D5).
- `salida_sistema` solo desde categoría 6 (A-02) y `retiro_lodos` solo desde categoría 6; `perdida_evap` desde
  cualquier bloque (A-01: evaporación, arrastre, venteos y vapor = toda salida atmosférica).
- Rótulos obligatorios (R-7): `origen_texto` en `entrada_externa`; `destino_texto` en `salida_sistema`,
  `perdida_evap` y `retiro_lodos`. Las etiquetas de `recirculacion` se derivan del tipo.
- `caudal > 0` (A-13; RB-BFP-5) aunque el CHECK del DDL admita ≥ 0 como cota estructural.
- `fuente_dato` obligatorio cuando `es_estimado = false` (dato medido con medidor/recibo/bitácora, R-5);
  `metodo_estimacion` obligatorio cuando `es_estimado = true`; ambos ≤ 500 caracteres.
- `estado_fisico` opcional, nunca se dibuja ni entra al balance/checklist (A-12).

### D5 — Excepción «agua incorporada al producto» (DA-BFP-1)

El Instructivo (Ejemplo 1, Tabla 3) declara 96 m³/d de agua incorporada al producto **saliendo del bloque de
proceso PRO-01**. La regla «salida_sistema solo desde EVA» (A-02) aplicada literalmente rechazaría un ejemplo
normativo. Decisión: `salida_sistema` desde categoría ≠ 6 se acepta cuando `destino_texto` declara producto o
agua incorporada (`/producto|incorporad[oa]s?/i`); en cualquier otro caso es 400. Se documenta como
interpretación ratificable en el reporte P1 (no cambia el catálogo ni la migración). El agua incorporada
cuenta como salida del bloque y del sistema, nunca como pérdida atmosférica.

### D6 — `database_id` en `wrangler.toml` (enmienda ADR-001)

El responsable ratificó (2026-12-12) que `database_id` literal en `wrangler.toml` es aceptable y **debe
permanecer**: Cloudflare Pages lo exige en el build y no es un secreto. Se corrigen los comentarios del
archivo y ADR-001/ADR-002; no se revierte a `.env`. `account_id` sigue fuera del repo.

### D7 — Verificación P1 (subconjunto del `/verificar` de P3)

- `POST /api/proyectos/:id/verificar` devuelve grafo de 6 columnas, balance por bloque y hallazgos
  (contrato `docs/00/API-P1.md` §5). El checklist completo de 10 puntos, estados `manual` y el candado de
  exportación son P3 (R-6); no se adelantan.
- Balance: Δ% = |Σentradas − Σsalidas| / Σentradas × 100 (A-04); Δ = 0 `ok`; 0 < Δ% < 5 con
  `justificacion_balance` → `justificado`; Δ% ≥ 5 o 0 < Δ% < 5 sin justificación o sin entradas → `incumplido`.
- `exportable` P1 = `valido && responsable` (R-4; P3 añade el candado definitivo). La recirculación se excluye
  del balance global y se cuenta una sola vez por bloque (si origen = destino, se excluye).
- La regla «todo camino termina en EVA o en salida atmosférica» (A-03/RB-BFP-11) se implementa en `bfpGraph`.

## Consecuencias

- Tests Worker/D1 deben cubrir: migración 0002 (columnas/tablas), contador tras borrado, código histórico
  explícito rechazado, `fuente_dato`, reglas por tipo, producto, balance y verificación.
- La API P1 es compatible hacia atrás con API-P0 salvo dos endurecimientos deliberados: `caudal > 0` y
  `fuente_dato` obligatorio para datos medidos. Las pruebas P0 que envían caudal 0 o no envían `fuente_dato`
  deben actualizarse (los fixtures del Instructivo declaran la fuente).
- Los ejemplos del Instructivo requieren la excepción D5 (Ejemplo 1) y `perdida_evap` para venteos (Ejemplo 3).

## Evidencia

- `docs/00/Instructivo-BFD-SRHDS.pdf` §2.2, §3.3–§3.5, §4.2, §5–§7 (Tablas 3–5), §8.1-8/9.
- `docs/00/ADR/ADR-004` D-05/D-07, A-01/A-02/A-03/A-04/A-13/A-14, R-5/R-7/R-9.
- `docs/00/API-P1.md` (contrato vinculante).

## Adendas de implementación (ratificadas por el supervisor, 2026-12-12)

Decisiones tomadas al integrar P1, coherentes con lo anterior:

1. **A-03 (rutas terminales)**: un camino interno puede terminar en un bloque distinto de EVA si ese
   bloque emite una salida externa (atmósfera o producto). `RB-BFP-11` se marca solo ante un
   *dead-end* interno sin ninguna salida declarada o ante un ciclo; no se exige que todo camino
   termine en un bloque EVA. Es la lectura que mantiene válidos los Ejemplos 2 y 3 (evaporaciones y
   venteos de bloques PRO).
2. **Justificación del balance**: la tolerancia se evalúa con `|Δ%|` (A-04). Cualquier diferencia
   distinta de cero con `|Δ%| < 5` exige `justificacion_balance` (también si es negativa); `|Δ%| ≥ 5`
   es `incumplido`. Corregido en `API-P1.md` §5.2.
3. **Consecutivo de código**: solo `01`–`99`. El código explícito con consecutivo `00` se rechaza
   (400 `datos_invalidos`) y el contador nunca reserva `00`; si se supera 99 → 400.
4. **RB-BFP-9 (recirculación)**: no se emite hallazgo propio; la corrección se garantiza en la
   matemática (el balance global excluye `recirculacion`, el balance por bloque la cuenta una vez y
   el self-loop se excluye), de modo que no puede contarse como entrada nueva.
5. **Límite y huecos del contador**: el límite de 99 tiene doble guarda (UPDATE y reserva). Si un
   INSERT falla tras reservar el consecutivo, el contador deja un hueco: se acepta porque el
   invariante es **no reutilizar jamás**, no la contigüidad perfecta.
6. **`es_estimado`** se devuelve como booleano en JSON (BD 0/1), continuidad de API-P0.

Estas adendas no cambian el esquema ni el contrato; solo precisan la implementación y deben quedar
reflejadas en la suite de pruebas (los tests de balance/justificación usan `|Δ%|` y el rechazo de
`-00`).
