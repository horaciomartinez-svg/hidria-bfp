# Dictamen P4 — SnapFlowH2O · Cierre final: PWA, paleta, presets, importación y producción

> **ESTADO: EMITIDO (v1.0).**
> **VEREDICTO: SIN VETO (aprobación condicionada al smoke post-merge de producción y al reporte 05).**
> La app, la migración 0004, los presets, la importación 1.0/1.1, la PWA offline real, la paleta
> institucional, H-06/H-07/H-08 y la evidencia P4 están conformes; CI 4/4 y Cloudflare Pages
> check success en `1de2165`. El único paso que no puede verificarse antes del merge es el
> deployment de **producción** `https://hidria-bfp.pages.dev` (hoy sirve P3): el preview
> `https://dd1e4803.hidria-bfp.pages.dev` es el mismo build y pasa el smoke; tras el squash
> merge el lead debe verificar `/`, `/api/health`, `/api/disenos` y añadir la confirmación/
> addendum junto con `reports/coding_team_report05.md`. No hay hallazgos bloqueantes de código.

- **Fase:** P4 (final) — «Cierre» (Arquitectura §10, §11.2 P4, §11.3)
- **Rama:** `p4/cierre-final` · **Base:** `c3ec776` (main tras P3) · **Commit evaluado:**
  `1de21654fbb9cc404df74157439169da802860f5` (remota `github.com/horaciomartinez-svg/hidria-bfp`),
  árbol congelado y limpio.
- **Fecha de apertura:** 2026-12-12 · **Emisión v1.0:** 2026-12-12
- **Revisor:** revisor-especificaciones · bfp_coding_team (sin participación en la implementación)
- **Fuentes:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 §4.2b, §4.3, §6.2, §8, §10, §11.2 P4,
  **§11.3**; `docs/00/Instructivo-BFD-SRHDS.pdf` §3.7/§8.1; `docs/00/ADR/ADR-011-cierre-p4.md`;
  `docs/00/API-P4.md` (vinculante); ADR-004 v1.3; ADR-010/API-P3 y dictamen P3 v1.1; TEAM.md
  §3–§4.

---

## 1. Objeto y método

Revisión normativa final y aceptación v1.0 de: PWA final instalable/offline real; paleta
institucional MD-OHI/SRHDS (vino #611232, categorías, contraste ≥4.5:1, marca); presets
`bfp_disenos` con `proyecto_id` NULL (migración 0004, API, UI, aplicación a proyectos nuevos);
importación/exportación JSON 1.0/1.1 con preservación honesta e idempotencia; H-06/H-07/H-08;
R2 **NO** y dominio propio **NO**; producción `https://hidria-bfp.pages.dev`; checklist §11.3
completo (13 literales + 3 criterios finales P4 = 16) con evidencia por punto.

**Método aplicado:** (1) estática del árbol congelado y cotejo con ADR-011/API-P4/§11.3;
(2) ejecución local (`build`, `lint`, `test:unit`, `test:d1`, `test:e2e`); (3) verificación
documental/visual independiente (pypdf, `validar-pdf-p4.py`, JSON, IHDR, `read_image`, SW/
manifest, smoke HTTP); (4) GitHub API para CI, check de Pages y commits.

**Severidad:** Bloqueante (VETO) · Mayor · Menor · Observación. **Regla aplicada:** SIN VETO
si P4-01…P4-13 están conformes; VETO si falta un requisito de §11.3/ADR-011/API-P4, hay falsa
conformidad, PWA offline incompleta, 0004 con pérdida de datos, importación no honesta, se usa
R2/dominio, quedan deudas ocultas o falla CI/Pages.

---

## 2. Veredicto

# SIN VETO

**Conformidades verificadas:**

- **PWA v3:** manifiesto con `name`/`short_name` SnapFlowH2O, `id`/`scope` `/`, `start_url` `/`,
  `standalone`, `lang es`, tema `#611232`, fondo `#F7F4F5`, iconos 192/512 `any`+`maskable`;
  SW v3 con precache de shell, `sw-assets.json` (assets hasheados), fuentes DejaVu, navegación
  network-first→`/`, estáticos SWR, **`/api/*` sin caché**, `skipWaiting`/`clients.claim`.
  E2E 21/21 verifica instalación, control del SW, offline de `/` y ruta SPA profunda y que
  `/api/health` no se sirve de caché offline. Preview Pages sirve manifest/SW/icons/fuentes/
  sw-assets (200).
- **Paleta final:** vino `#611232` en banda/acentos, 6 categorías oficiales, texto negro sobre
  rellenos y blanco sobre banda con ratios verificados (negro/fill 17.95–19.32; stroke/fill
  4.85–10.94; blanco/vino 12.8), test WCAG, defaults neutros y marca SnapFlowH2O. PDFs y PNGs
  finales muestran la paleta; `P4-pwa-app`/`P4-pwa-offline` muestran logo/marca.
- **Migración 0004:** `bfp_disenos` con `proyecto_id` NULL, `nombre`, JSON CHECK, timestamps,
  `UNIQUE(proyecto_id)` no parcial (NULLs distintos) e `ix_bfp_disenos_presets`; 0001–0003
  intactas. Prueba SQLite independiente: una fila de diseño previa conserva id, proyecto,
  parámetros y timestamps; se permiten varios presets NULL y un solo diseño por proyecto; el
  UPSERT `ON CONFLICT(proyecto_id)` sigue funcionando. Preview `/api/disenos` 200 confirma el
  esquema desplegado; el lead reporta migración remota aplicada sin pendientes.
- **Presets y aplicación:** GET/POST/DELETE `/api/disenos` (solo `proyecto_id IS NULL`;
  DELETE no toca diseños de proyecto), selector de diseño inicial en alta, aplicación/guardado/
  eliminación desde Personalizar; presets no alteran categorías ni datos obligatorios.
- **Importación/exportación JSON:** endpoint `/exportar` 1.1 completa (`contadores`,
  `codigos_historicos`, `diseno`, `verificacion/checklist`); `/importar` valida formato 1.0/1.1
  y todos los campos, crea proyecto nuevo, remapea FKs por código, preserva versión, contadores
  e histórico 1.1, reconstruye 1.0 con MAX/backfill, **no** preserva ids/timestamps, es
  transaccional (batch D1) e idempotente en dominio (N importaciones → N proyectos con dominio
  idéntico al comparar exportaciones sin ids/timestamps). JSON de muestra 1.1 completo.
- **H-06/H-07/H-08:** H-06 deduplicado (captura checklist-only con una sola viñeta del
  checklist + declaraciones); H-07 `P4-candado-checklist-only.png`; H-08 PDFs con DejaVu
  Type0/CIDFontType2 y `/FontFile2` incrustado, Δ/`|Δ%|` y acentos reales, 2 páginas, una sola
  cabecera/pie en página 1, 445–456 KB; `scripts/validar-pdf-p4.py` 3/3.
- **Regresión/tests/CI:** build 0, lint 0, unit **108/108**, D1 **117/117 (20 suites)**, E2E
  **21/21 (58.7 s)**; CI run **49040195093** 4/4 success; Cloudflare Pages check success;
  P0–P3 intactos; sin secretos; sin R2/dominio/Supabase/HIDRIA; migraciones 0001–0004 únicas.

**Condición de cierre (no un defecto de código):** producción `https://hidria-bfp.pages.dev`
todavía sirve el build P3; el preview de Pages del mismo build P4 ya pasa el smoke. Tras el
squash merge el lead debe verificar en producción `/` (título SnapFlowH2O), `/api/health`,
`/api/disenos` (200 y JSON), manifest/SW/iconos, y añadir la confirmación junto con
`reports/coding_team_report05.md`. Si el deployment de producción no actualiza o falla el
smoke, se reabre P4; el código/CI/evidencia ya están aprobados.

---

## 3. Referencia de aceptación

### 3.1 Checklist §11.3 literal (13 ítems, sustancia oficial)

| # | Ítem §11.3 | Evidencia P4 |
|---|---|---|
| 1 | Crear proyecto con datos generales completos | E2E P4 full flow + capturas/PNG; API/local |
| 2 | Reproducir los 3 ejemplos (800/640/9 850 m³/d) y coincidir con Figuras 2–4 | P4 PNG/PDF/JSON de los 3 fixtures; P2/P3 visual aprobado; estructura intacta |
| 3 | Códigos autogenerados por categoría sin reuso | Tests P1/D1 de contadores; import 1.1 con contadores/histórico |
| 4 | Conversión de unidades en línea (L/s → m³/d) | Tests `bfpUnits`/D1 P1; captura P4 |
| 5 | Balance por bloque con semáforo; <5 % justificación; ≥5 % bloquea | Tests P1/P3/P4; panel de balance P4 |
| 6 | Caudal estimado sin método rechazado | Tests P1/D1 P4 (validación import/CRUD) |
| 7 | Convenciones: pérdidas arriba, lodos abajo, entradas izquierda, salidas derecha, recirculación discontinua, último EVA | `bfpLayout` tests; PNG/PDF P4 |
| 8 | PNG 2× 2112×1632, nombre/versión | E-13; E2E P4 dimensión/nombre |
| 9 | Personalizar color/fuente/estilo, defaults negro/Arial/recto, persistencia | E2E P4 full flow; `P4-ejemplo1-quimica.png`/PDF |
| 10 | Diseño extremo no oculta códigos/categorías/caudales | Test `bfpLayout` RB-BFP-17; paleta fija |
| 11 | Ejemplo 1 cabe en lienzo sin solapamientos | Tests `bfpLayout` (10 bloques, colisiones); PNG |
| 12 | Logo en dashboard/encabezados; PWA nombre/icono SnapFlowH2O | `P4-pwa-app/offline`; tests manifest; E2E |
| 13 | Tests Worker/D1/unit/E2E verdes, CI ≥4 checks, sin secretos | E-04/E-02; `git grep` secretos; CI 4/4 (E-02) |

### 3.2 Matriz de 16 (confirmada por el lead)

13 literales §11.3 + **14 PWA final instalable/offline**, **15 paleta institucional/contraste/
marca**, **16 presets/importación JSON/producción Pages**. La sustancia oficial son los 13; los
3 finales están exigidos por ADR-011/API-P4 y se verifican en P4-01/P4-02, P4-03 y P4-04…P4-06/
P4-12.

---

## 4. Evidencia ejecutada por el revisor

| # | Comprobación | Resultado |
|---|---|---|
| E-01 | `git rev-parse HEAD`, `git status`, `git show --stat 1de2165` | HEAD `1de2165…`, rama `p4/cierre-final`, árbol limpio (solo el dictamen del revisor sin trackear); commit P4 de 75 archivos (PWA, paleta, 0004, presets, import/export, tests, evidencias, docs) |
| E-02 | GitHub API run **49040195093** | `head_sha=1de2165…`, `conclusion: success`; jobs build/lint/d1-tests/e2e **4/4 success** (23:27:13→23:28:32Z); check **Cloudflare Pages success** para el SHA |
| E-03 | Ejecución local | build **EXIT 0**; lint **EXIT 0**; unit **108/108** (manifest-pwa 10, paleta 9, bfpUnits 16, bfpGraph 23, bfpChecklist 19, bfpLayout 31); D1 **117/117 (20 suites)**; E2E **21/21 (58.7 s, CI=true)** |
| E-04 | Preview Pages | `https://dd1e4803.hidria-bfp.pages.dev`: `/` 200 `<title>SnapFlowH2O — …</title>`; `/api/health` 200 `{ok:true,app:SnapFlowH2O,db:bfp-db,auth:abierto}`; `/api/disenos` 200 `{"disenos":[]}`; `/manifest.webmanifest` 200, `/sw.js` 200, `/sw-assets.json` 200 (2 assets entry), iconos 192/512 200, fuentes DejaVu 200 |
| E-05 | Producción actual | `https://hidria-bfp.pages.dev` responde 200 en `/`/`manifest`/`/api/health`, pero `/api/disenos` devuelve HTML del build P3: **producción debe desplegarse post-merge**; preview es el mismo build P4 y sí responde JSON |
| E-06 | PWA manifest | JSON parseable; nombre/short_name/id/scope/start/display/lang/theme/background/orientation/categorías; iconos 192/512 `any`+`maskable`; E2E comprueba dimensiones reales; index enlaza manifest y theme #611232 |
| E-07 | SW/offline | `public/sw.js` v3: cache `snapflowh2o-v3`, precache shell + assets de `/sw-assets.json` + fuentes; navegación network-first→`/`; SWR estáticos; **`/api/*` returns early (no caché)**; `skipWaiting`/`clients.claim`; E2E: SW controla, `/` y `/nuevo` cargan offline, `/api/health` falla offline (no caché) |
| E-08 | Paleta/contraste | `paleta.ts` vino #611232, 6 categorías exactas, marca; test WCAG (negro/fill ≥17.95, stroke/fill ≥4.85, blanco/vino 12.8) y `bfpLayout` usa la misma paleta; `P4-pwa-app`/`P4-pwa-offline` muestran marca; PNG/PDF finales muestran colores por categoría y banda vino |
| E-09 | Migración 0004 | SQLite independiente: 0001–0003 + fila de diseño, luego 0004 ⇒ fila conserva id/proyecto/parámetros/timestamps, `nombre='Diseño del proyecto'`; varios presets NULL permitidos; segundo diseño de proyecto rechazado; `ON CONFLICT(proyecto_id)` UPSERT OK; índices `ix_bfp_disenos_presets` y UNIQUE; 0001–0003 intactas. Preview `/api/disenos` 200 confirma esquema remoto; lead reporta remoto sin migraciones pendientes |
| E-10 | Presets/API | GET/POST/DELETE tests D1 (solo presets; 404 en proyecto; validación); selector de diseño inicial y aplicación/guardado/eliminación UI; captura `P4-presets-empresa.png`; E2E presets |
| E-11 | Export 1.1 | JSON samples: `meta` 1.1, control documental completo, proyecto/versión, diseno, bloques 10/11/10, corrientes 19/21/18, `contadores` 6 prefijos, `codigos_historicos` 10/11/10, verificación+checklist; nombres contractuales |
| E-12 | Import 1.0/1.1 | D1 117/117: import 1.1 dominio idéntico; preserva versión/contadores/histórico; 1.0 reconstruye MAX e histórico; doble importación → dos proyectos con dominio idéntico; errores no crean proyectos; batch transaccional; E2E importar JSON + error de archivo ajeno |
| E-13 | PNG/PDF | PNG 3× **2112×1632**; PDFs 3× **2 páginas**, 792×612 pt, 445–456 KB, página 1 con 1 control/pie e imagen BFD 2112×1243 (sin encabezado/pie duplicado), página 2 tabla 10/11/10 bloques + control/numeración; DejaVu Type0/CIDFontType2 `/FontFile2` incrustada; Δ/`|Δ%|` y acentos reales; `scripts/validar-pdf-p4.py` **3/3** |
| E-14 | H-06/H-07/H-08 | `P4-candado-checklist-only.png`: una sola viñeta de checklist + declaraciones, botones deshabilitados; captura checklist-only presente; PDFs con DejaVu/Δ/acentos; H-06/H-07/H-08 cerrados |
| E-15 | 16 puntos §11.3 | 1–13 evidenciados con E2E/tests/PNG/PDF/UX; 14 PWA/offline (E-06/E-07), 15 paleta (E-08), 16 presets/import/producción (E-09…E-12; producción post-merge E-05) |
| E-16 | P0–P3/regresión | D1 20 suites incluye «P0–P3 intactas»; E2E 21 incluye P0/P1/P2/P3/P4; build/lint/unit verdes; migraciones 0001–0003 no modificadas |
| E-17 | Alcance/seguridad | Sin R2/servidor de almacenamiento, sin dominio propio, sin reimport hidden; sin Supabase/HIDRIA; 0 secretos operativos; `jsPDF`/DejaVu con licencias; PWA cachea sólo assets propios |
| E-18 | Documentación | ADR-011/API-P4 finales con `UNIQUE(proyecto_id)` no parcial y H-08 DejaVu; ADR-005 P4; P3-dictamen v1.1; `coding_team_report05.md` **aún no existe** (se emite post-merge, pendiente admitido) |
| E-19 | Límites | Sin renderizador PDF externo (pypdf/content streams/`read_image`); producción post-merge; preview Pages es el mismo build; no se audita D1 remoto directamente, se usa preview `/api/disenos` + migración local/SQL y reporte del lead |

---

## 5. Checklist verificable P4-01…P4-15

Leyenda: `conforme` · `conforme parcial` · `hallazgo` · `no verificable`.

### 5.1 Bloqueantes

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **P4-01** | PWA instalable: manifest final (nombre/iconos 192/512/standalone/scope/id/start/theme/lang/orientation/categorías), link manifest/theme/apple, instalación elegible | **conforme** | E-06; `manifest.webmanifest`, `index.html`, tests manifest-pwa, E2E PWA |
| **P4-02** | Offline real: SW precachea shell + assets hasheados + fuentes; rutas SPA offline; `/api/*` no cacheado; SWR; versión/skipWaiting; degradación | **conforme** | E-07; `sw.js`, `sw-assets.json`, E2E PWA/offline; export lazy excluido según ADR-011 |
| **P4-03** | Paleta institucional/contraste/marca: vino #611232, categorías exactas, ≥4.5:1, defaults RB-BFP-18, marca/logo todas las pantallas | **conforme** | E-08; `paleta.ts`, test WCAG, capturas |
| **P4-04** | Migración 0004: esquema nullable/nombre/JSON/timestamps/índices; 0001–0003 intactas; diseños previos conservados; rollback; remoto aplicado | **conforme** | E-09; prueba SQLite independiente; preview `/api/disenos`; lead remoto |
| **P4-05** | Presets API/UI: GET/POST/DELETE, solo NULL, validación, diseño de proyecto intacto; selector inicial; aplicar/guardar/eliminar; no alteran categorías/datos | **conforme** | E-10; tests D1/E2E; captura |
| **P4-06** | Importación JSON 1.0/1.1: validación estricta, proyecto nuevo, FKs por código, versión/contadores/histórico, no ids/timestamps, transaccional, idempotente, ≤2 MB, UI | **conforme** | E-12; tests D1/E2E; JSON 1.1 |
| **P4-07** | H-06: dedupe de motivos del candado | **conforme** | E-14; captura checklist-only con una viñeta |
| **P4-08** | H-07: captura del caso checklist-only en falla | **conforme** | E-14; `P4-candado-checklist-only.png` |
| **P4-09** | H-08: PDF DejaVu incrustada, Δ/`|Δ%|` y acentos reales, carta, tamaño/legibilidad, fallback | **conforme** | E-13; pypdf/`validar-pdf-p4.py` 3/3; fonts/FontFile2; `read_image` |
| **P4-10** | §11.3 completo (13 + 3 = 16): proyecto, 3 fixtures vs figuras, códigos, unidades, balance, estimado, convenciones, PNG, Personalizar, RB-17, lienzo, logo/PWA, tests/CI/secretos; PWA/paleta/presets-import-producción | **conforme (producción post-merge en P4-12)** | E-15; tests/evidencias/CI y documentación |
| **P4-11** | Regresión P0–P3 y 0001–0003; datos conservados; no reabre ADR-004/§8.1/RB-BFP-15 | **conforme** | E-16; D1 117/117, E2E 21/21, 0004 test, P0–P3 intactas |
| **P4-12** | Producción/CI: SHA CI 4/4; Pages check; deployment producción del SHA de main; smoke `/`, `/api/health`, `/api/disenos`; R2/dominio NO | **conforme en CI/preview; producción post-merge (condición)** | E-02/E-04/E-05; preview mismo build; producción actual P3, lead verificará post-merge |
| **P4-13** | Sin secretos/Supabase/HIDRIA; sin R2/dominio; sin deudas ocultas; fuera de alcance declarado; no P5 | **conforme** | E-17/E-18; grep; ADR-011 §D6/API-P4 §8 |

### 5.2 Mayores / observaciones

| ID | Criterio | Resultado | Evidencia |
|---|---|---|---|
| **P4-14** | Documentación final: ADR-011/API-P4 finales; report05 con checklist §11.3; P3 v1.1; ADR-004 v1.3; docs coherentes; sin promesas P5 | **conforme parcial — report05 post-merge** | E-18; ADR/API finales; report05 ausente (pendiente admitido) |
| **P4-15** | Aceptación global: flujo completo usuario (crear → tablas → personalizar → diagrama → verificar → exportar PNG/PDF/JSON → importar → presets) con 3 fixtures; usabilidad/marca; cierre sin deudas | **conforme** | E2E P4 full flow/importar/presets; capturas; CI; producción post-merge |

---

## 6. Hallazgos

**No hay hallazgos bloqueantes ni mayores activos.** Registro de cierre y observaciones:

| ID | Severidad | Criterio | Estado / hallazgo | Evidencia | Acción |
|---|---|---|---|---|---|
| H-P4-A | Menor documental | ADR-011 D3/API-P4 §1 | Resuelto: docs y migración coinciden en `UNIQUE(proyecto_id)` **no parcial** + `ix_bfp_disenos_presets`; la frase residual de ADR-011 D3 fue corregida («el ON CONFLICT … usa el índice único no parcial») | `ADR-011:72-74`; `API-P4:21-23`; `0004:22-32` | Cerrado; ninguna |
| H-06 | Menor | Candado/mensajes | Cerrado: dedupe de motivos; captura checklist-only muestra una sola viñeta de checklist + declaraciones | `P4-candado-checklist-only.png`; UI/E2E | Cerrado |
| H-07 | Menor | Evidencia | Cerrado: captura del caso checklist-only en falla (grafo válido, exportar bloqueado) | `P4-candado-checklist-only.png`; `P4-resumen.json` | Cerrado |
| H-08 | Mayor (antes) | PDF/R-3 | Cerrado: DejaVu Type0/CIDFontType2 con FontFile2 incrustada, Δ/`|Δ%|` y acentos reales, 2 páginas, 1 control/pie, 445–456 KB | E-13; `validar-pdf-p4.py` 3/3 | Cerrado |
| O-1 | Observación | PWA offline | `sw-assets.json` precachea la entry JS/CSS y las fuentes; los chunks de exportación bajo demanda (jsPDF/html2canvas/purify) quedan fuera del precache, como declara ADR-011 D1; las rutas SPA funcionan offline y la exportación no se promete offline | `vite.config.ts` plugin; `sw-assets.json`; E2E offline | Sin acción; declarado |
| O-2 | Observación | UX offline | `P4-pwa-offline.png` muestra el aviso de presets no disponibles al abrir `/nuevo` sin red: es el comportamiento esperado (API no cacheada, sin cola offline de escrituras), declarado fuera de v1.0 | Captura; SW `/api` no cache; ADR-011 §D1/D6 | Sin acción; declarado |
| O-3 | Observación | Producción | La URL de producción todavía sirve P3; el preview P4 del mismo build pasa el smoke. El merge y el deployment de producción son el paso operativo pendiente | E-04/E-05 | Verificación post-merge y addendum/report05; no bloquea código/CI |

---

## 7. Desviaciones y límites aceptados (sin hallazgo)

1. **Estilo de figuras** (monocromo rojo) vs paleta final de la app/documento: aprobado en P2;
   la paleta final no altera información.
2. **R2, dominio propio, Dexie/offline writes, HIDRIA/IIH/BHE, multiusuario, Excel, desviaciones**:
   fuera de alcance v1.0 declarado en ADR-011 §D6/API-P4 §8; no son deuda oculta.
3. **Producción post-merge:** el deployment de `hidria-bfp.pages.dev` se verifica después del
   squash merge, como fija ADR-011 §D6; preview mismo build ya validado.
4. **Reporte `coding_team_report05.md`** se emite post-merge: pendiente documental admitido
   (igual criterio P0–P3).
5. **PDF sin renderizador externo:** verificación por pypdf/texto/content streams/imagen y
   `read_image`; no pixel a pixel.

---

## 8. Condición de cierre y acciones post-merge

1. Squash merge autorizado por el revisor (**SIN VETO**) conforme a TEAM.md §3.
2. Tras el merge, el lead verifica en **producción** `https://hidria-bfp.pages.dev`:
   - `/` 200 con título SnapFlowH2O y manifest enlazado;
   - `/api/health` 200 `{ok:true,app:SnapFlowH2O,db:bfp-db}`;
   - `/api/disenos` 200 JSON (esquema 0004);
   - `/manifest.webmanifest`, `/sw.js`, iconos 192/512, `/sw-assets.json` y fuentes 200.
3. Emitir `reports/coding_team_report05.md` con checklist §11.3, evidencias y estado de
   producción; el revisor añadirá la confirmación/addendum final.
4. Si producción no sirve el build P4 o falla el smoke, se reabre P4; el código/CI/evidencia
   ya están aprobados y no requieren cambios.

---

## 9. Conformidad resumida (para el lead)

- **PWA:** conforme (manifest, SW v3, offline real de rutas, `/api` sin caché, preview 200).
- **Paleta:** conforme (vino #611232, categorías, contraste, marca, PNG/PDF).
- **0004/presets:** conforme (esquema, datos previos conservados, API/UI, remoto/preview).
- **Importación/exportación 1.0/1.1:** conforme (validación, preservación honesta,
  idempotencia, transacción, JSON 1.1 de muestras).
- **H-06/H-07/H-08:** cerrados (dedupe, captura, PDF DejaVu/Δ/acentos).
- **Checklist §11.3:** 13 literales + 3 finales = 16, con evidencia; **P4-12** conforme en
  CI/preview y **producción pendiente post-merge** (condición operativa, no defecto).
- **Tests/CI:** 108 unit/117 D1/21 E2E; CI 4/4; Pages check success; P0–P3 intactos.
- **Alcance/seguridad:** sin R2/dominio/Supabase/HIDRIA, sin migración extra, sin secretos.
- **Documentación:** ADR-011/API-P4/ADR-005 P4 finales; report05 post-merge.
- **SIN VETO:** merge autorizado con la condición post-merge indicada; el revisor no mergea.

---

## 10. Aprobaciones y control

| Rol | Nombre | Resultado |
|---|---|---|
| revisor-especificaciones | este dictamen (v1.0) | **SIN VETO** — P4-01…P4-13 conformes; P4-12 producción post-merge condicionada; P4-14 parcial por report05; observaciones O-1…O-3 sin bloqueo |
| qa-tester / supervisor | evidencia local/CI/Pages y muestras P4 | conforme; 108/117/21, CI 4/4, Pages check, 3 PDFs válidos |
| supervisor (lead) | squash merge, producción y report05 | autorizado; verifica producción y emite report05/addendum |

| Versión | Fecha | Autor | Cambio |
|---|---|---|---|
| 0.1 | 2026-12-12 | revisor-especificaciones | Apertura: método, §11.3 (13 literales) + matriz 16, protocolo y checklist; sin veredicto |
| 1.0 | 2026-12-12 | revisor-especificaciones | Dictamen final sobre `1de2165`: **SIN VETO**; PWA/offline, paleta, 0004/presets, import 1.0/1.1, H-06/07/08, 108/117/21, CI 4/4 y Pages check conformes; producción post-merge condicionada; report05 pendiente admitido |
