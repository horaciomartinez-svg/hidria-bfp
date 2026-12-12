# ADR-001 — Bootstrap del repositorio y manejo de entorno (P0)

- **Fecha:** 2026-12-11
- **Estado:** aceptado
- **Decisor:** supervisor (lead) · bfp_coding_team
- **Ámbito:** repo `hidria-bfp`, workspace `C:\Proyectos\bfp`, fase P0

## Contexto

1. El repositorio remoto `github.com/horaciomartinez-svg/hidria-bfp` estaba vacío
   (sin commits, sin rama `main`) pero con el ruleset `proteccion-main` ya activo:
   bloquea *deletions* y *force pushes* sobre la rama por defecto y exige los checks
   `build`, `lint`, `d1-tests`, `e2e` (`do_not_enforce_on_create = false`, sin bypass).
2. El primer `git push origin main` fue rechazado: *"4 of 4 required status checks
   are expected"*. La rama por defecto no existía, por lo que ningún PR tenía base.
3. El workspace provisionado es `C:\Proyectos\bfp` y contiene `bfp_coding_team\`
   (gobierno: TEAM.md, docs/00, reports/) y `.env` con
   `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_DATABASE_ID`, `BFP_API_TOKEN` (vacío) y
   `GITHUB_TOKEN` (vacío; la autenticación Git usa el credential manager de Windows).
4. Wrangler **no interpola** variables de entorno dentro de `wrangler.toml`
   (probado con wrangler 4.162.0: `${CLOUDFLARE_DATABASE_ID}` llega literal a la API
   de Cloudflare → `Invalid property: databaseId`). La premisa del arranque
   ("el wrangler.toml los interpola") no es viable.

## Decisiones

1. **Raíz del repo = `C:\Proyectos\bfp`.** `docs/00/` se copió desde
   `bfp_coding_team\docs\00\`; `reports/` se creó en la raíz. `bfp_coding_team/`
   queda excluido de git (materiales de gobierno internos del equipo).
2. **Bootstrap de `main`:** al no existir rama base y estar bloqueado el push
   directo, se publicó una rama `bootstrap` con el commit inicial (solo docs) y se
   creó `refs/heads/main` apuntando a ese commit mediante la API de Git de GitHub.
   No se modificó ni desactivó el ruleset en ningún momento. A partir de ahí todo
   cambio entra por rama + PR + squash del supervisor, con CI verde en la rama.
3. **`.env`:** por indicación del arranque vive en `C:\Proyectos\bfp\.env`.
   Como la raíz es el repo, se excluye explícitamente en `.gitignore` (nunca se
   añade, ni con `git add -A`). No se copia a ramas, artefactos ni prompts. El
   archivo `.env.example` documenta las variables sin valores.
4. **D1 con `database_id` literal (enmienda 2026-12-12):** decisión original de P0: el
   `wrangler.toml` declaraba `DB` → `database_name = "bfp-db"` **sin** `database_id` ni
   `account_id`, resolviendo por nombre. El responsable ratificó el 2026-12-12 que el
   `database_id` literal es aceptable y **debe permanecer** (Cloudflare Pages lo exige
   en el build y no es un secreto); ver «Actualización 2026-12-12 — enmienda
   database_id» al final. `account_id` sigue fuera del repo.
5. **CI sin secretos de Cloudflare:** los jobs `d1-tests` y `e2e` usan D1 local
   (emulado por wrangler/miniflare), por lo que no requieren credenciales.

## Consecuencias

- No hay credenciales de Cloudflare en el repositorio. El `database_id` de D1 es un
  identificador público exigido por Pages (enmienda 2026-12-12); `account_id` y cualquier
  token siguen fuera del repo. El ruleset permanece intacto y el flujo de PR es el único
  camino a `main` desde el segundo commit.
- El bootstrap deja un primer commit en `main` con solo documentación. La rama
  auxiliar `bootstrap` se eliminó al corregir H-01 (ver «Actualización» abajo).
- Si en P4 se despliega a Pages, el ID de D1 se inyectará por entorno
  (`CLOUDFLARE_DATABASE_ID`) en el paso de despliegue, nunca en el archivo
  versionado.
- Riesgo residual: `.env` coexistente con el repo; mitigado por `.gitignore` y por
  la verificación previa a cada commit (`git status --ignored`).

## Evidencia

- `git push origin main` rechazado por GH013 (4/4 checks esperados), 2026-12-11.
- `POST /repos/.../git/refs {ref:"refs/heads/main"}` → creada sobre el commit inicial.
- `wrangler d1 execute bfp-db --remote --command "select 1"` → OK resolviendo por
  nombre sin `database_id` en el config.

## Actualización 2026-12-11 — corrección de H-01 (dictamen del revisor)

El dictamen independiente de `revisor-especificaciones` detectó que el ruleset
`proteccion-main` usaba la condición `~DEFAULT_BRANCH` y que la rama por defecto
seguía siendo `bootstrap` (GitHub la tomó como default al ser la primera rama
publicada). Consecuencia: `main` aparecía **sin** las 4 comprobaciones, sin bloqueo
de force-push ni de borrado. Corrección aplicada por el supervisor (solo settings,
sin tocar código):

1. `PATCH /repos/horaciomartinez-svg/hidria-bfp` → `default_branch = "main"`.
2. Ruleset 29296563 → `conditions.ref_name.include = ["~DEFAULT_BRANCH", "refs/heads/main"]`,
   conservando `deletion`, `non_fast_forward` y `required_status_checks` con los
   4 contextos exactos (`build`, `lint`, `d1-tests`, `e2e`), `bypass_actors = []`.
3. Verificado por API: `branches/main.protected = true`; rama `bootstrap` eliminada;
   ramas remotas: `main` y `p0/scaffold`.
4. H-02 (reporte P0) queda como pendiente documental que se cierra en el PR de
   cierre, inmediatamente después del squash merge de P0.

Este ADR se corrige porque el estado documentado originalmente (ruleset protegiendo
`main`) no era cierto en el remoto; el código y los tests no requirieron cambios.

## Actualización 2026-12-12 — enmienda `database_id` (ratificación del responsable)

**Decisión ratificada:** el `database_id` de D1 en `wrangler.toml` **es aceptable y
DEBE permanecer** (Cloudflare Pages lo exige literal en el build; no es un secreto).
No se revierte a `.env`, no se interpola y no se elimina.

Implementación en P1:

- `wrangler.toml` conserva `database_id = "…"` (el commit `9ab1f79`, «Add database_id
  to wrangler.toml configuration», ya lo había introducido por PR). Se corrigen los
  comentarios del archivo, que aún decían «NO contiene database_id».
- `account_id` y los tokens (`BFP_API_TOKEN`, `GITHUB_TOKEN`) siguen fuera del repo;
  `.env` continúa gitignored y no versionado.
- Se actualiza ADR-002 en consecuencia y se registra en el reporte P1 (corrección de
  la decisión D4 de este ADR).
- Consecuencia operativa: el build de Pages puede usar el ID literal sin secretos de
  CI; los jobs `d1-tests`/`e2e` siguen usando D1 local emulado.
