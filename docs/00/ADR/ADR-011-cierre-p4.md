# ADR-011 — Cierre P4: PWA final, paleta institucional, presets, importación JSON y producción

- **Fecha:** 2026-12-12 · **Estado:** aceptado
- **Decisor:** supervisor (lead) · `bfp_coding_team`
- **Ámbito:** fase P4 (final) — PWA instalable/offline, paleta definitiva MD-OHI/SRHDS, presets de
  diseño por empresa, importación del JSON editable, pulido H-06/H-07/H-08, CI/Pages y aceptación v1.0.
- **Norma de precedencia:** Instructivo SRHDS > Arquitectura v2.1 (DA-BFP-1). Vinculantes: A-02b
  (producto desde no-EVA solo con `destino_texto`), ADR-004 v1.3 (adenda A-03), migraciones 0001–0003
  intactas y checklist §8.1/candado RB-BFP-15 validados (no se reabren).

## Contexto

P3 dejó la app funcional con BFD, verificación, candado y exportación, pero: el service worker no
precacheaba los assets hasheados del build (offline solo del HTML), la paleta por categoría era
provisional, `bfp_disenos` no admitía presets (`proyecto_id NOT NULL`), el JSON exportado no se podía
reimportar y quedaban H-06 (motivo duplicado), H-07 (evidencia incompleta) y H-08 (PDF con etiquetas
ASCII por falta de fuente Unicode). P4 es la fase final: no se dejan deudas técnicas declaradas sin
resolver ni se inicia R2/dominio propio.

## Decisiones

### D1 — PWA final: instalable y offline real

- **Manifiesto** definitivo: `name`/`short_name` SnapFlowH2O, `id` y `scope` `/`, `start_url` `/`,
  `display: standalone`, `lang: es`, `theme_color #611232`, `background_color #F7F4F5`, iconos
  **192 y 512** con `purpose` `any` y `maskable`, `orientation: landscape-primary`, categorías.
- **Service worker propio** (`public/sw.js`) con versión de caché explícita:
  - `install`: precachea el shell (`/`, manifiesto, iconos, logos, fuentes DejaVu) **y** todos los
    assets hasheados del build mediante `dist/sw-assets.json`, generado por un plugin de Vite
    (nombres estables de `index-*.js`, `*.css` y chunks); si el manifiesto faltara, degrada leyendo
    los `<script>/<link>` del HTML.
  - `navigate`: network-first con caída a `/` cacheado (profundidad de rutas SPA: `/editar/:id/...`,
    `/diagrama/:id`, etc.).
  - Estáticos (`/assets/*`, iconos, fuentes): cache-first con actualización en segundo plano
    (stale-while-revalidate).
  - `/api/*`: **nunca** se cachea (datos del BFD frescos); sin sincronización offline de escrituras
    (la cola Dexie queda fuera de v1.0 y se declara).
- **Splash/marca**: fondo/`theme-color` y iconos coherentes con la marca; `apple-touch-icon`,
  `apple-mobile-web-app-*` y `theme-color` en `index.html`; sin splash images específicas (el
  navegador compone el splash con icono/fondo del manifiesto).
- Elegibilidad de instalación verificada por E2E: manifiesto con iconos 192/512 y `display
  standalone`, SW registrado y controlando la página, y navegación offline tras primera carga.

### D2 — Paleta definitiva MD-OHI/SRHDS

- **Marca de la app** (UI, sin cambios DA-BFP-9): azul océano `#0E4E8A`, turquesa agua `#23B5D3`,
  esmeralda `#1FA97A`, antracita `#2E3A46`.
- **Acento institucional SRHDS/MD-OHI**: rojo vino **`#611232`**, usado en la banda de columnas y
  acentos del documento BFD y como color institucional de la paleta de personalización.
- **Paleta final por categoría** (fija, RB-BFP-17; contraste de texto ≥ 4.5:1):

| # | Categoría | Relleno | Borde/acento |
|---|---|---|---|
| 1 | Captación | `#F6EAF0` | `#611232` (vino) |
| 2 | Almacenamiento | `#E8F2FA` | `#0E4E8A` (azul océano) |
| 3 | Pretratamiento | `#E6F6FA` | `#0F6E7E` (petróleo) |
| 4 | Proceso | `#EAF8F1` | `#157A58` (esmeralda) |
| 5 | Tratamiento | `#FFF4E5` | `#8A5300` (ámbar) |
| 6 | Evacuación | `#EEF1F4` | `#2E3A46` (antracita) |

- La personalización permite elegir línea/fuente con la paleta institucional (vino/azul/antracita)
  y mantiene los defaults neutros RB-BFP-18 (negro/Arial/recto). La paleta de categorías y los
  elementos obligatorios nunca se ocultan (RB-BFP-17); contraste comprobado por test unitario.
- La marca SnapFlowH2O (logo/nombre) se mantiene en todas las pantallas; los documentos usan la
  paleta institucional.

### D3 — Presets de diseño por empresa (`bfp_disenos`, §4.2b)

- **Migración 0004** (0001–0003 intactas): reconstruye `bfp_disenos` para `proyecto_id` **nullable**
  (preset por empresa) y añade `nombre` (`NOT NULL DEFAULT 'Diseño del proyecto'` para compatibilidad
  con diseños de proyecto existentes). Se conserva `parametros` JSON (decisión P2/ADR-009) y
  `created_at`/`updated_at`; **UNIQUE(proyecto_id) no parcial** (SQLite trata los NULL como distintos, así conviven varios presets y el UPSERT `ON CONFLICT(proyecto_id)` de P2/P3 sigue funcionando) y
  índice parcial `ix_bfp_disenos_presets` para listar presets. Los diseños por proyecto existentes se copian sin
  pérdida; el `ON CONFLICT` del proyecto usa el índice único no parcial.
- **API** (API-P4): `GET /api/disenos` (lista presets), `POST /api/disenos` (`{nombre, parametros}`),
  `DELETE /api/disenos/:id` (solo presets). `/api/proyectos/:id/diseno` sigue igual (GET/PUT).
- **Aplicación**: el alta de proyecto permite elegir un preset como **diseño inicial** (por defecto
  neutro RB-BFP-18); al crear el proyecto se persiste con `PUT /diseno`. En Personalizar se pueden
  aplicar presets, guardar el diseño actual como preset y eliminar presets. Presets globales
  identificados por `nombre` (la arquitectura §4.2b no define columna `empresa`).
- Ningún preset puede alterar la paleta de categorías ni los datos obligatorios.

### D4 — Importación del JSON editable (formato 1.0/1.1)

- Se publica el formato **`snapflowh2o-bfd-json` 1.1**, retrocompatible con 1.0:
  `meta` (formato, version_formato, generado_en, control_documental), `proyecto`, `diseno`,
  `bloques`, `corrientes`, `verificacion`, más `contadores` (`prefijo`, `ultimo_consecutivo`) y
  `codigos_historicos` (`codigo`, `creado_en`).
- **Importación** `POST /api/proyectos/importar` (JSON del archivo, no multipart):
  - Valida formato/version y todos los campos con las mismas reglas del CRUD (códigos, categorías,
    m³/d, coherencia origen/destino, fuente/método, longitudes).
  - Crea **un proyecto nuevo** (nunca sobrescribe), remapea `origen_bloque_id`/`destino_bloque_id` por
    `codigo`, conserva `proyecto.version` del documento y `diseno` si viene.
  - **1.1**: restaura `contadores` y `codigos_historicos` explícitos; **1.0**: reconstruye contadores
    desde los bloques (MAX por prefijo) e histórico desde los códigos vivos (misma lógica del backfill
    0002) y lo documenta.
  - Idempotente en **datos de dominio**: importar el mismo JSON N veces produce N proyectos con
    dominio idéntico; exportar cada uno y comparar (ignorando ids/timestamps) da el mismo contenido.
    No se preservan ids internos ni timestamps del origen (documentado).
  - La UI ofrece «Importar JSON» en la lista de proyectos; al terminar navega al proyecto importado.
- **No** se guarda el JSON ni se sube a R2; sin secretos.

### D5 — Pulido H-06/H-07/H-08

- **H-06**: el aviso del candado deduplica motivos (API + UI) por texto; un solo mensaje por causa.
- **H-07**: la evidencia P4 incluye **captura del caso checklist-only en falla** (grafo válido,
  exportar bloqueado) además de las capturas de Balance/Checklist y candado existentes.
- **H-08**: se incrusta **DejaVu Sans** (licencia permisiva, archivos en `public/fonts/` con su
  `LICENSE_DEJAVU.txt`) en el PDF con jsPDF; se usan textos con acentos y `Δ`/`|Δ%|` reales en el
  control documental y la tabla; si la fuente no pudiera cargarse (offline sin precache), se degrada
  al texto ASCII saneado sin corromper el PDF. Tamaño/legibilidad verificados con pypdf y revisión
  visual; el PDF sigue en carta apaisada.

### D6 — Cierre, producción y alcance excluido

- **R2 no se implementa** (no solicitado por el responsable) y **no se usa dominio propio**: la URL de
  producción es `https://hidria-bfp.pages.dev` (Pages project `hidria-bfp`, integración Git).
- Tras el squash merge se aplica la migración 0004 en remoto y se verifica: check **Cloudflare Pages**
  verde en el commit de `main`, deployment de producción y smoke de `/` y `/api/health`; además
  smoke de lectura de presets (`GET /api/disenos`).
- **P4 no deja deudas declaradas sin resolver** dentro del alcance: PWA, paleta, presets, importación,
  H-06/H-07/H-08, CI/Pages. Quedan explícitamente **fuera** de v1.0: R2, dominio propio, cola offline
  de escrituras (Dexie), integración HIDRIA/IIH/BHE y sincronización multiusuario; no son deuda
  técnica oculta, están declaradas en el reporte 05.
- La aceptación final usa el checklist §11.3 de la Arquitectura y el Instructivo §8.1.

## Consecuencias y riesgos

- La migración 0004 reconstruye una tabla (SQLite); se copian todos los diseños y se prueba en local y
  remoto; rollback documentado (migración aditiva, sin pérdida).
- El precache de todos los assets aumenta el almacenamiento del SW (~2–3 MB con fuentes); se excluye
  jsPDF/html2canvas del precache inicial si el manifiesto lo permite (carga bajo demanda) para no
  penalizar la primera instalación; el resto de rutas funciona offline.
- La importación acepta datos de terceros: se valida todo en el Worker y no se ejecuta nada del JSON;
  sin secretos ni URLs externas.
- El PDF con fuente incrustada crece (~1–2 MB); se mantiene carta apaisada y legibilidad.
- PWA offline no sincroniza escrituras; se informa en UI y reporte.
- Producción depende de la integración Git de Cloudflare Pages; CI 4/4 no sustituye el smoke de Pages.

## Evidencia prevista

- `docs/00/API-P4.md`, migración 0004, tests P4 (D1/unit/E2E), `reports/evidencias/P4-*` (PWA,
  paleta, presets, importación, PDF Unicode, checklist-only), `docs/00/P4-dictamen.md` y
  `reports/coding_team_report05.md`.
