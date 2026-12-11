# ADR-006 — Endpoints anidados de bloques/corrientes en P0

- **Fecha:** 2026-12-11
- **Estado:** aceptado
- **Decisor:** supervisor (lead) · bfp_coding_team
- **Ámbito:** alcance de la API P0 (`functions/api/proyectos/[id]/*`)
- **Referencias:** Arquitectura `docs/00/Arquitectura_BFP_OHI.md` §4.3 ·
  contrato `docs/00/API-P0.md` §2 y §5 · smoke test §4

## Contexto

La arquitectura §4.3 define la API REST objetivo de la aplicación, que incluye
CRUD completo de proyectos y de sus hijos:

- `GET/POST /api/proyectos`
- `GET/PUT/DELETE /api/proyectos/:id`
- `GET/POST /api/proyectos/:id/bloques` · `PUT/DELETE /api/proyectos/:id/bloques/:codigo`
- `GET/POST /api/proyectos/:id/corrientes` · `PUT/DELETE /api/proyectos/:id/corrientes/:id`
- diseños, diagrama y verificación (P1–P4)

El contrato vinculante de P0 (`docs/00/API-P0.md` §2) recorta ese universo a 10
rutas. El **smoke test obligatorio** (§4) necesita, además de crear el proyecto:

1. insertar 2 bloques vía API (`CAP-01` cat 1 y `ALM-01` cat 2),
2. insertar 2 corrientes vía API (10 l/s → `caudal_m3d` 864 y 864 m3/d),
3. **leer** el proyecto con sus bloques y corrientes para verificar la
   persistencia y la normalización a m³/d,
4. borrar el proyecto y comprobar el `404` posterior.

Sin rutas anidadas de escritura no se puede montar el escenario; sin rutas
anidadas de lectura la verificación del paso 3 depende de un único `GET`
agregado, lo que dificulta depurar y reutilizar la API desde el frontend.

## Decisión

P0 implementa el siguiente **superset mínimo** del contrato, siempre dentro de
las rutas ya previstas en §4.3 (no se inventan endpoints):

| Ruta | P0 | Uso |
|---|---|---|
| `GET /api/proyectos/:id/bloques` | ✅ | verificación y consumo por la UI |
| `POST /api/proyectos/:id/bloques` | ✅ | smoke test (2 bloques) |
| `GET /api/proyectos/:id/corrientes` | ✅ | verificación y consumo por la UI |
| `POST /api/proyectos/:id/corrientes` | ✅ | smoke test (2 corrientes) |
| `PUT/DELETE /api/proyectos/:id/bloques/:codigo` | ❌ P1 | edición/borrado de bloques |
| `PUT/DELETE /api/proyectos/:id/corrientes/:id` | ❌ P1 | edición/borrado de corrientes |

El `GET /api/proyectos/:id` agregado (`proyecto + bloques + corrientes`) se
mantiene como lectura compuesta para la pantalla de captura.

## Justificación

- El smoke test es **criterio de aceptación de la fase** (CI `d1-tests`); sin
  `POST` anidados no puede ejecutarse.
- Las rutas de lectura anidadas permiten que QA y el frontend verifiquen el
  estado real de la base sin acoplarse al `GET` agregado y facilitan el
  diagnóstico de fallos.
- Son un **subconjunto** de §4.3: no amplían el modelo de datos ni el contrato
  de campos, no requieren lógica nueva (reutilizan los mismos validadores que
  los `POST` de creación) y no adelantan decisiones de UI.
- El CRUD anidado completo (PUT/DELETE de hijos) exige reglas de negocio que
  todavía no están en P0: reasignación de corrientes al borrar un bloque,
  política de códigos eliminados no reutilizables (contador persistente P1) y
  validación de balance. Implementarlo ahora forzaría decisiones de P1.

## Consecuencias

- P0 queda con 10 rutas: `health`, `proyectos` (GET/POST), `proyectos/:id`
  (GET/PUT/DELETE), `bloques` (GET/POST) y `corrientes` (GET/POST).
- El frontend de P0 puede crear el diagrama completo (proyecto + bloques +
  corrientes) mediante la API, aunque todavía no pueda editar ni borrar hijos
  individuales.
- **Deuda explícita para P1:** `PUT/DELETE` anidados, contador persistente de
  códigos por categoría (no reutilización de códigos eliminados), guardado
  atómico del diagrama y endpoints de verificación/diagrama.
- El contrato `docs/00/API-P0.md` permanece como fuente de verdad; este ADR solo
  documenta el alcance implementado y su justificación.
