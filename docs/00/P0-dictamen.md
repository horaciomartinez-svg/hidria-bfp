# Dictamen P0 — SnapFlowH2O · App del Diagrama de Bloques de Agua (MD-OHI)

> **ESTADO: EN REVISIÓN — ESQUELETO DE TRABAJO.**
> **NO EMITE VETO NI SIN VETO.** El veredicto se emitirá en el segundo turno, cuando el lead
> declare el código y las pruebas completos y congelados (commit/rama identificados). Este
> documento se llena con evidencia verificada; hoy sólo fija el checklist y el método.

- **Fase:** P0 — «Scaffold + referencia» (Arquitectura §10; prompt §11.1)
- **Rama:** `p0/scaffold` · **Commit evaluado:** *pendiente de fijar por el lead*
- **Fecha de apertura:** 2026-12-11 · **Cierre:** *pendiente (turno 2)*
- **Revisor:** revisor-especificaciones · bfp_coding_team
- **Independencia:** este revisor no modifica código, no hace commits y no participa en la
  implementación; su único producto son documentos de dictamen.
- **Insumos normativos:** `docs/00/Arquitectura_BFP_OHI.md` v2.1; `docs/00/API-P0.md`;
  `bfp_coding_team/TEAM.md`; Instructivo SRHDS (dic. 2026); `docs/00/ADR/ADR-004-…` (este
  turno); plan de pruebas (Arquitectura §12); arranque P0 (§11.1).

---

## 1. Objeto

Emitir un dictamen formal e independiente sobre la fase P0: verificar que el entregable cumple
el alcance comprometido en la Arquitectura §10/§11.1 y el contrato `API-P0.md`, sin secretos en
archivos versionados, sin recursos de HIDRIA ni Supabase, con la unidad canónica m³/d (1 L/s =
86.4), migración conforme a §4.2, PWA/marca SnapFlowH2O, tests y CI acordes al plan, y las ADR
del equipo coherentes. Resultado: **VETO** o **SIN VETO**, con hallazgos y severidad.

---

## 2. Base de aceptación

| Fuente | Qué se verifica |
|---|---|
| Arquitectura §10 (fila P0) | Alcance y criterio de salida: repo público + ruleset, scaffold React 18+TS+Vite+Tailwind+PWA, D1 `bfp-db` (migración §4.2) + Pages Functions con bindings, CI (build, lint, d1-tests, e2e), REA opcional; **CI verde; `wrangler pages dev` levanta app+D1; smoke test; reporte P0** |
| Arquitectura §11.1 (prompt P0) | Detalle: repo `hidria-bfp` con ruleset 4 checks; marca SnapFlowH2O (manifiesto, títulos, logo, icono 512/192); D1 nueva y aislamiento total de Supabase/HIDRIA; seguridad ligera §4.4; smoke reproducible con «Industria Química Ejemplo», 2026, CAP-01/ALM-01, 2 corrientes y conversión a m³/d; reporte `reports/coding_team_report01.md` |
| `docs/00/API-P0.md` | Contrato vinculante de la API P0: rutas, modelos, validaciones, normalización de caudal, token opcional, smoke §4 |
| Arquitectura §4.2 / §4.2b / §4.4 | DDL de migración, diferimiento de `bfp_disenos`, validación de dominio en Worker, token opcional |
| Arquitectura §6.2, §10 (Marca), DA-BFP-9 | Nombre «SnapFlowH2O» en manifiesto PWA; logo horizontal en dashboard/pantallas; icono 512/192 |
| Plan de pruebas §12 + prompt §11.1 | CI 4/4: `build`, `lint`, `d1-tests` (Worker/D1 y smoke), `e2e` (Playwright smoke) |
| TEAM.md §3–§4 | Invariables: CI verde antes de mergear, prohibido Supabase/HIDRIA, nunca secretos, reporte honesto, manda el Instructivo |
| `docs/00/ADR/ADR-004-…` | Fidelidad normativa: en P0 no hay discrepancia material; resoluciones D-01…D-07 / A-01…A-14 son para P1–P4 y no condicionan la aceptación de P0 |

---

## 3. Método

1. **Lectura archivo por archivo** del árbol versionado (`git ls-files`) y de los archivos de
   configuración, sin modificar nada. Toda afirmación del dictamen se ancla a una ruta, a una
   línea o a una salida de comando.
2. **Verificación en tres capas:** (a) estática (contenido vs. contrato/norma); (b) ejecución
   local cuando el entorno lo permita (`npm ci`, `npm run build`, `npm run lint`, migración D1
   local, smoke, tests); (c) evidencia de CI (run de GitHub Actions y reporte P0) cuando la
   ejecución local no sea posible o no baste.
3. **Búsquedas adversariales:** secretos (`git grep` de patrones, sin imprimir valores),
   referencias a Supabase/HIDRIA en código y dependencias, artefactos no versionables,
   validaciones ausentes (SQL no parametrizado, token mal aplicado), atajos de CI
   (`continue-on-error`, tests omitidos), inconsistencias entre API-P0 y la implementación.
4. **Severidad de hallazgos:**

   | Severidad | Significado |
   |---|---|
   | **Bloqueante** | Incumple un criterio de la fase o una invariable del equipo → fundamento de VETO |
   | **Mayor** | Incumple una expectativa normativa/arquitectónica pero no compromete la fase → corrección recomendada antes del merge; el lead decide |
   | **Menor** | Desviación de forma, documentación o higiene sin impacto funcional |
   | **Observación** | Aclaración o recomendación sin incumplimiento |

5. **Regla de veredicto:** se emite **SIN VETO** sólo si **todos** los criterios bloqueantes
   están verificados con evidencia y los mayores están corregidos o aceptados explícitamente
   por el lead. Se emite **VETO** si falla un criterio bloqueante o si la evidencia es
   insuficiente para verificarlo (no se firma a ciegas). Todo VETO se acompaña del criterio y
   del mínimo para levantarlo.

---

## 4. Checklist verificable

Leyenda de estado: `pendiente` (no verificado aún) · `conforme` · `hallazgo` · `no verificable`
(con causa). La columna «Evidencia» se llena en el turno 2 con ruta:línea, comando y resultado.

### 4.1 Criterios bloqueantes (un fallo ⇒ VETO)

| ID | Criterio | Fuente | Evidencia a exigir | Estado |
|---|---|---|---|---|
| **C-01** | Repo correcto y flujo de gobierno: repo público `hidria-bfp`, rama de trabajo `p0/scaffold`, rama por defecto `main`, ruleset `proteccion-main` con los 4 contexts (`build`, `lint`, `d1-tests`, `e2e`) y sin bypass; sin force push; squash sólo del supervisor | Arq. §10, §11.1-1; TEAM.md §3 | `git remote -v`; `git branch -a`; `.github/workflows/ci.yml` (nombres de job = contexts); ADR-001; evidencia del ruleset en el reporte P0 (la configuración de GitHub no es auditable desde el árbol: se acepta evidencia documental del supervisor) | pendiente |
| **C-02** | Scaffold P0: React 18 + TypeScript + Vite + Tailwind + PWA, app levanta y build de producción genera `dist/`; sin librería de diagramación; sin framework distinto; estructura `src/` clara | Arq. §10; TEAM.md §5; §11.1-2 | `package.json` (dependencias y scripts), `vite.config.*`, `tailwind.config.*`, `index.html`, `src/main.tsx`; `npm ci` + `npm run build` verdes; `dist/index.html` generado | pendiente |
| **C-03** | PWA y marca: manifiesto con **name/short_name «SnapFlowH2O»**, iconos 192/512 (y favicon/apple-touch si aplica), logo horizontal de marca visible en dashboard y encabezado de pantallas, título de la app correcto; activos de marca tomados de `docs/00/marca/` | Arq. §10 (párrafo Marca), DA-BFP-9, §11.1-2 | `public/manifest*.webmanifest` o `vite-plugin-pwa` config; `public/icons/*192*`, `*512*`; componente de encabezado/dashboard con el logo; `index.html`; verificación de que los binarios no se alteraron arbitrariamente | pendiente |
| **C-04** | D1/migración conforme a §4.2: `migrations/0001_init.sql` crea `bfp_proyectos`, `bfp_bloques`, `bfp_corrientes` con columnas, defaults, `CHECK cat_bloque 1–6`, `UNIQUE(proyecto_id, codigo)`, FKs con `ON DELETE CASCADE`, `estado_fisico` S/L/V, `caudal_m3d`; `bfp_disenos` correctamente diferido a P2; `wrangler.toml` con binding `DB` → `bfp-db` y `migrations_dir`, **sin** `database_id`/`account_id` ni secretos; migración aplica en D1 local | Arq. §4.2, §4.2b, §4.5; API-P0 §5; ADR-001/ADR-002 | `migrations/*.sql` (cotejo campo por campo vs §4.2); `wrangler.toml`; `npx wrangler d1 migrations apply bfp-db --local` → OK; `sqlite3`/`wrangler d1 execute --local` para `.schema`; `GET /api/health` → `db` OK | pendiente |
| **C-05** | API P0 conforme al contrato `API-P0.md`: prefijo `/api`; rutas §2 exactas (health, proyectos GET/POST/GET id/PUT/DELETE, bloques GET/POST, corrientes GET/POST); códigos 200/201/400/401/404/405/500; formato de error `{"error","mensaje"}`; seguridad §1 (token opcional aplicado **a todas** las rutas delante del router; 401 si falta/es inválido; abierto si la variable no existe o está vacía); modelos y validaciones §3 (longitudes, tipos, `cat_bloque` 1–6, `nombre_bloque` 2–120, regex de `codigo` y coherencia prefijo/categoría, unicidad por proyecto, coherencia origen/destino por tipo, FKs del mismo proyecto); SQL **siempre parametrizado**; `caudal_m3d` calculado en el Worker y persistido; catálogo de unidades y factores §3; normalización `m³/d`→`m3/d` | API-P0 §1–§3; Arq. §4.3, §4.4 | `functions/api/**` (lectura completa); tests `d1-tests` que cubran rutas, validaciones, auth y factores; peticiones manuales al servidor local si se levanta; revisión de que no hay concatenación de SQL ni eco de valores sensibles | pendiente |
| **C-06** | Seguridad ligera y ausencia de secretos: sin autenticación de usuarios; `BFP_API_TOKEN` sólo por variable de entorno; `.env` y `.dev.vars` **no versionados**; `.env.example` sin valores; ningún token/clave/ID de cuenta en archivos versionados ni en historial; el token nunca se registra en logs ni en respuestas; no se imprime en este dictamen | Arq. §4.4, DA-BFP-3b; TEAM.md §4; ADR-001; API-P0 §1 | `git ls-files` (sin `.env`/`.dev.vars`); `git check-ignore .env .dev.vars`; `.gitignore`; `.env.example`; `git grep` de patrones de secretos (reportando sólo archivo:línea, sin valores); revisión de logs/errores del Worker; `git log --all --stat` (sin secretos en el único commit de bootstrap) | pendiente |
| **C-07** | Smoke test P0 reproducible y verde: los 7 pasos de `API-P0 §4` (health; crear proyecto «Industria Química Ejemplo», 2026, periodo, unidad m3/d; bloques CAP-01/ALM-01; corrientes —entrada externa **10 L/s → caudal_m3d 864** y salida de bloque 864 m³/d—; persistencia; DELETE + 404; token opcional 401/200); ejecutado por `d1-tests` o script reproducible | API-P0 §4; Arq. §10, §11.1-4 | Archivo del test (`tests/…`), comando documentado, salida verde; si el entorno local no permite levantar `wrangler pages dev`, evidencia del run de CI + lectura del test | pendiente |
| **C-08** | CI acorde al plan: 4 jobs con nombres **exactos** `build`, `lint`, `d1-tests`, `e2e` en `.github/workflows/ci.yml`; sin `continue-on-error`, `if: false` ni pasos críticos omitidos; sin secretos de Cloudflare (D1 local); e2e ejecuta un smoke de la app; **CI verde en la rama** (evidencia del run) | Arq. §10, §12; TEAM.md §4; ADR-001 | Lectura completa de `ci.yml`; `npm run build`/`lint` locales; logs del run de CI (URL o salida) aportados por devops/qa; comprobación de que los contexts coinciden con el ruleset | pendiente |
| **C-09** | Aislamiento total: **ninguna referencia operativa** a Supabase ni a HIDRIA-ECT/HIDRIA-Kanban (URLs, claves, bindings, imports, dependencias, servicios); base D1 nueva `bfp-db`; repo nuevo; no se comparten recursos. Las menciones en documentación que declaran la independencia **no** cuentan como uso | Arq. §2 (Aislamiento), DA-BFP-3; TEAM.md §4; §11.1-3 | `git grep -i` de `supabase`, `hidria`, `hidria-ect`, `hidria-kanban`, `supabase.co`, `supabase-js` sobre archivos versionados (excluyendo docs que declaran independencia, que se revisan uno por uno); `package.json`/lockfile sin SDK de Supabase; `wrangler.toml` sólo binding `DB`; sin `.env` con credenciales ajenas (sólo se verifica presencia, sin imprimir) | pendiente |

### 4.2 Criterios mayores (corrección recomendada; el lead decide si bloquea el merge)

| ID | Criterio | Fuente | Evidencia a exigir | Estado |
|---|---|---|---|---|
| **C-10** | Fidelidad de unidades y modelo: m³/d como unidad canónica del diagrama; factores 1 / 86.4 / 24 / 5.45099296896 (galón US) en el Worker/`bfpUnits`; `caudal_m3d` con redondeo declarado; campos del modelo sin invenciones respecto de §4.2; `estado_fisico` presente pero **no** usado en UI de dibujo (P0 no dibuja); normalización `m³/d`→`m3/d` | Arq. DA-BFP-6, §3 Paso 1/3, §4.2; API-P0 §3; Instructivo §4.2 | Código de unidades (función pura), tests de conversión (incl. 10 L/s = 864), valores por defecto, ausencia de `m³` unicode en valores persistidos | pendiente |
| **C-11** | Documentación y reporte: `README.md` con stack y comandos; ADR del equipo (001…006) presentes y coherentes con el árbol; `reports/coding_team_report01.md` con estructura exigida (resumen, evidencias, ADR, hallazgos REA, simplificaciones, riesgos, pendientes) y **estado honesto** (completado/simplificado/no completado con causa); ADR-004 reconocido (resoluciones pendientes de ratificación, sin contradicción) | Arq. §11.1 (cierre); TEAM.md §3-§4; ADR-004 | Archivos existentes; lectura del reporte; cotejo de sus afirmaciones contra el árbol (no basta con que lo diga: se verifica) | pendiente |
| **C-12** | Higiene del repositorio: sólo archivos previstos versionados; sin `node_modules/`, `dist/`, `.wrangler/`, `coverage/`, `.env`, `.tmp/`, `bfp_coding_team/`; `.gitignore` correcto; sin binarios innecesarios; sin rutas absolutas personales en configuración; sin temporales de depuración | ADR-001; TEAM.md §4 | `git ls-files` completo; `git status --ignored --short`; revisión de `.gitignore`; tamaños de binarios; búsqueda de rutas `C:\` en archivos versionados | pendiente |
| **C-13** | Fidelidad normativa de la fase: ADR-004 presente; el árbol no introduce contradicciones con las resoluciones R-1…R-9 (unidad del documento siempre m³/d; no prometer checklist automático total; responsable/trazabilidad como pendientes P1); el reporte declara las deudas normativas conocidas en lugar de ocultarlas | ADR-004; TEAM.md §4 (manda el Instructivo); Arq. §11.2 | ADR-004 (este turno); docs/00 y reporte; búsqueda de afirmaciones contradictorias | pendiente |

### 4.3 Criterio menor / opcional

| ID | Criterio | Fuente | Evidencia | Estado |
|---|---|---|---|---|
| **C-14** | REA (opcional): si se ejecutó, `docs/00/REA-findings.md` con evidencia por función y límites (sin copiar código decompilado); si no, declaración explícita de «no realizado» en el reporte | Arq. §10, §11.1-5, DA-BFP-8 | Existencia y contenido del archivo o declaración honesta en el reporte | pendiente |

---

## 5. Riesgos que este dictamen vigilará especialmente

1. **Secretos por accidente** en `.env`, `.dev.vars`, `wrangler.toml`, fixtures, logs o
   workflow (invariable del equipo; VETO).
2. **Supabase/HIDRIA residual** en dependencias, imports, endpoints, comentarios con URLs o
   copia de configuraciones (VETO).
3. **API que difiere del contrato** en rutas/estados/auth: es el punto donde P1 se apoya; una
   desviación en P0 se propaga.
4. **Migración que no aplica en limpio** o que se aparta de §4.2 (campos, CHECK, UNIQUE, FK).
5. **CI aparente**: jobs verdes que no ejecutan el smoke real, tests omitidos o `e2e` sin
   levantar la app (build/lint/e2e vacíos). Se verifica el contenido, no sólo el color.
6. **Falsa conformidad**: afirmaciones del reporte que no coinciden con el árbol.
7. **Fidelidad normativa diferida**: si P0 documentara como completas materias de P1–P4
   (PDF, checklist automático total, trazabilidad), sería una inexactitud que este dictamen
   marcaría como hallazgo Mayor aunque no bloquee P0.

---

## 6. Estado del árbol en la apertura (turno 1, 2026-12-11)

Observado al redactar este esqueleto (no es el estado final y no forma parte del veredicto):

- Presentes: `wrangler.toml` (binding `DB` → `bfp-db`, sin IDs), `migrations/0001_init.sql`,
  `.github/workflows/ci.yml`, `docs/00/ADR/ADR-001`, `docs/00/API-P0.md`, `docs/00/marca/`.
- En construcción: scaffold `src/`, `functions/`, `tests/`, `package.json`, reporte P0.
- Rama activa `p0/scaffold`; un commit de bootstrap en `main`; sin cambios versionados aún
  (los entregables estaban como archivos no rastreados).
- **No se emitió veredicto**: el código y las pruebas no estaban completos, y el lead pidió
  expresamente no emitir VETO/SIN VETO en este turno.

---

## 7. Hallazgos

*(Se completa en el turno 2.)*

| ID | Severidad | Criterio | Hallazgo | Evidencia | Corrección mínima |
|---|---|---|---|---|---|
| — | — | — | Sin hallazgos registrados: dictamen en revisión | — | — |

---

## 8. Evidencia recolectada

*(Se completa en el turno 2.)*

| # | Comando / archivo | Resultado | Criterio |
|---|---|---|---|
| — | — | — | — |

---

## 9. Veredicto

**PENDIENTE — sin VETO ni SIN VETO en este turno.**

El veredicto se emitirá cuando el lead confirme que el entregable P0 está completo y congelado y
aporte (o permita obtener) la evidencia de CI. Criterio de cierre de este dictamen:

- **SIN VETO** ⇔ C-01…C-09 verificados conformes con evidencia + C-10…C-13 conformes o
  aceptados por el lead + C-14 declarado.
- **VETO** ⇔ cualquier criterio bloqueante falla, hay secretos, aparece Supabase/HIDRIA, la
  migración o la API no cumplen el contrato, el smoke no pasa o el CI no está verde / no es
  verificable.

---

## 10. Insumos necesarios para el dictamen final

1. **Señal de cierre**: el código y las pruebas están completos, congelados y listos; commit y
   rama exactos a evaluar (idealmente hash).
2. **Evidencia de CI**: URL o logs de los 4 checks (`build`, `lint`, `d1-tests`, `e2e`) en el
   último commit de la rama; confirmación de que el ruleset exige esos contexts.
3. **Reporte P0** (`reports/coding_team_report01.md`) y ADR-002…ADR-006 finales (ADR-006
   referenciado por API-P0 aún no estaba en el árbol al redactar).
4. **Decisión sobre ADR-004**: ratificación de R-1…R-9 o decisión alternativa; sólo afecta a
   C-13 (mayor), no a los bloqueantes.
5. **Declaración de REA**: ejecutado (con `docs/00/REA-findings.md`) o no realizado.
6. **Permiso/entorno para verificación local** (opcional pero preferible): `npm ci`,
   `npm run build`, `npm run lint`, migración D1 local y smoke. Si el revisor no puede ejecutar
   por entorno, bastará la evidencia de CI más la lectura del test, y el dictamen lo hará
   constar como limitación.

---

## 11. Anexo — verificación planificada (se ejecutará y registrará en el turno 2)

1. `git ls-files`, `git status --ignored --short`, `git remote -v`, `git branch -a`,
   `git log --oneline --all`.
2. Lectura íntegra de: `package.json`, `vite.config.*`, `tailwind.config.*`, `index.html`,
   `public/manifest*`, `wrangler.toml`, `migrations/*.sql`, `functions/**`, `src/**`,
   `tests/**`, `.github/workflows/ci.yml`, `.gitignore`, `README.md`, ADR y reporte.
3. `git grep -n -i -E "supabase|hidria|api[_-]?key|secret|token|password"` sobre lo versionado,
   **sin imprimir valores**; revisión manual de coincidencias.
4. `git check-ignore -v .env .dev.vars` y lectura de `.env.example` (sólo nombres de variables).
5. Build/lint/tests locales según scripts del `package.json`; migración D1 local; smoke.
6. Cotejo de la API implementada contra `API-P0.md` ruta por ruta y validación por validación.
7. Cotejo de la migración contra §4.2 campo por campo (columnas, tipos, defaults, CHECK,
   UNIQUE, FK/cascada).
8. Cotejo de marca/PWA: nombre del manifiesto, iconos, logo en dashboard/encabezados.
9. Registro de cada resultado como `conforme`/`hallazgo`/`no verificable` con rutas y líneas.
10. Redacción final del veredicto y entrega al lead con hallazgos ordenados por severidad.

---

## 12. Control de cambios

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-11 | revisor-especificaciones | Apertura: método, checklist y estado «en revisión»; sin veredicto por instrucción del lead |
