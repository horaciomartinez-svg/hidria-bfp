# Contrato API y cierre — Fase P4 (SnapFlowH2O / BFD MD-OHI)

**Estado:** vinculante para P4 · **Fecha:** 2026-12-12 · **Decisor:** supervisor
**Base:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 §4.2b, §4.3, §6.2, §8, §10–§11.3 · Instructivo §3.7/§8.1 · ADR-011.
**Compatibilidad:** se conservan rutas y campos P0–P3. P4 añade presets, importación/exportación 1.1 y
PWA final; **no toca** 0001–0003 ni reabre A-02b, ADR-004 v1.3, checklist §8.1 ni candado RB-BFP-15.

## 1. Migración 0004 — presets en `bfp_disenos`

Reconstruye `bfp_disenos` (SQLite) conservando los diseños existentes:

```sql
id            INTEGER PRIMARY KEY AUTOINCREMENT,
proyecto_id   INTEGER NULL REFERENCES bfp_proyectos(id) ON DELETE CASCADE,
nombre        TEXT NOT NULL DEFAULT 'Diseño del proyecto',
parametros    TEXT NOT NULL CHECK (json_valid(parametros)),
created_at    TEXT NOT NULL DEFAULT (datetime('now')),
updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
```

- `proyecto_id IS NULL` ⇒ **preset reutilizable por empresa**; `proyecto_id` no nulo ⇒ diseño del proyecto.
- `UNIQUE(proyecto_id)` **no parcial** (SQLite considera distintos los NULL: conviven varios presets y se conserva el UPSERT `ON CONFLICT(proyecto_id)`), lo que garantiza un diseño por proyecto.
- Índice `ix_bfp_disenos_presets` sobre `proyecto_id` para presets.
- `parametros` conserva el JSON P2 `{color_linea, estilo_cuadro, fuente, color_fuente, tamano_texto}`;
  el Worker valida (hex, catálogos, `tamano_texto = "auto"`).
- 0001–0003 no se modifican. La migración es reversible copiando de nuevo la tabla (documentado).

## 2. Presets — `/api/disenos`

| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| GET | `/api/disenos` | — | `{disenos: [{id, nombre, parametros, created_at, updated_at}]}` (solo `proyecto_id IS NULL`, orden `id`) |
| POST | `/api/disenos` | `{nombre: string (1–80), parametros: ParametrosDiseno}` | `201 {diseno: {...}}`; 400 si nombre/parametros inválidos |
| DELETE | `/api/disenos/:id` | — | `204`; 404 si no existe o es diseño de proyecto (no se borran diseños de proyecto por esta ruta) |

- `nombre` no vacío, sin secretos; puede repetirse (no hay unicidad de nombre en el esquema).
- `GET/PUT /api/proyectos/:id/diseno` se mantiene exactamente como P2 (un diseño por proyecto).
- Al crear un proyecto la UI puede aplicar un preset: `crearProyecto` + `PUT /api/proyectos/:id/diseno`
  con los parámetros del preset (diseño inicial). Sin preset ⇒ defaults neutros RB-BFP-18.

## 3. Exportación e importación JSON

### 3.1 Formato `snapflowh2o-bfd-json` 1.1 (retrocompatible con 1.0)

```json
{
  "meta": {
    "formato": "snapflowh2o-bfd-json",
    "version_formato": "1.1",
    "generado_en": "ISO-8601",
    "control_documental": { "titulo", "empresa", "planta", "anio_base", "periodo", "unidad", "version", "fecha", "responsable" }
  },
  "proyecto": { "id", "empresa", "planta", "descripcion_proceso", "anio_base", "periodo", "unidad", "frontera_sistema", "responsable", "version", "created_at", "updated_at" },
  "diseno": { "color_linea", "estilo_cuadro", "fuente", "color_fuente", "tamano_texto" },
  "bloques": [ { "id", "proyecto_id", "codigo", "cat_bloque", "nombre_bloque", "descripcion_bloque", "estado_fisico", "justificacion_balance" } ],
  "corrientes": [ { "id", "proyecto_id", "tipo", "origen_bloque_id", "destino_bloque_id", "origen_texto", "destino_texto", "caudal", "unidad", "caudal_m3d", "es_estimado", "metodo_estimacion", "fuente_dato", "estado_fisico" } ],
  "contadores": [ { "prefijo": "CAP|ALM|PRE|PRO|TRA|EVA", "ultimo_consecutivo": 0 } ],
  "codigos_historicos": [ { "codigo": "CAP-01", "creado_en": "..." } ],
  "verificacion": { "...respuesta completa de /verificar, incluido checklist..." }
}
```

- `GET /api/proyectos/:id/exportar` devuelve exactamente este objeto (sin generar el PDF/PNG) para que
  la UI construya el JSON editable 1.1 con contadores e histórico. `exportarJSON` del cliente usa estos
  datos; si el endpoint fallara, el JSON se construye localmente con los datos disponibles y se marca
  `version_formato: "1.0"` (degradación honesta).
- El PNG/PDF no cambian de nombres: `{empresa-slug}_BFD_{anio}_v{version}.{png|pdf|json}`.

### 3.2 Importación — `POST /api/proyectos/importar`

Cuerpo: el objeto JSON exportado (1.0 o 1.1). Respuesta: `201 {proyecto, bloques, corrientes, diseno,
contadores, codigos_historicos, verificacion}` con los ids nuevos.

Reglas de validación (Worker, sin confiar en el JSON):
- `meta.formato === "snapflowh2o-bfd-json"`; `version_formato` ∈ {`1.0`, `1.1`}.
- proyecto: mismos campos/reglas que `POST /api/proyectos` + `version` entero ≥1; bloque/corriente: mismas
  reglas que el CRUD (código `^(CAP|ALM|PRE|PRO|TRA|EVA)-[0-9]{2}$`, categoría 1–6, m³/d, coherencia,
  `fuente_dato`/`metodo_estimacion`, longitudes, colores/preset válidos).
- Unicidad de códigos; referencias por `codigo`; no se aceptan ids de origen para las FKs.
- `contadores`/`codigos_historicos` (1.1): validar prefijos, 0–99, códigos canónicos; si faltan (1.0),
  reconstruir contadores con MAX por prefijo e histórico desde los códigos vivos (backfill 0002).
- Todo en batch transaccional D1; si algo falla, no queda proyecto parcial.
- **Preservación:** versión sí (desde `proyecto.version`); contadores e histórico sí en 1.1, reconstruidos
  en 1.0; ids internos y timestamps **no**; `diseno` sí si es válido; `proyecto_id` de bloques/corrientes
  se remapea al nuevo proyecto.
- **Idempotencia de dominio:** N importaciones del mismo JSON producen N proyectos con el mismo dominio
  (empresa, planta, año, período, frontera, responsable, versión, bloques, corrientes, diseño, contadores,
  histórico); comparar exportaciones ignorando ids/timestamps.
- Sin ejecución de código del JSON, sin URLs externas, sin secretos; tamaño máximo razonable (≤ 2 MB).

## 4. PWA final

- `public/manifest.webmanifest`: `name`/`short_name` SnapFlowH2O, `id`/`scope` `/`, `start_url` `/`,
  `display: standalone`, `lang: es`, `theme_color #611232`, `background_color #F7F4F5`, iconos 192/512
  `any` + `maskable`, `orientation: landscape-primary`, categorías.
- `public/sw.js` v3: precache shell + `sw-assets.json` (assets hasheados generados por Vite) + fuentes;
  navegación network-first con fallback `/`; estáticos stale-while-revalidate; `/api/*` sin caché;
  `skipWaiting`/`clients.claim`.
- `vite.config.ts` genera `dist/sw-assets.json` con los assets del build (plugin propio, sin dependencia
  PWA externa).
- `index.html` mantiene meta de manzana/tema; splash compuesto por icono/fondo del manifiesto.
- Offline real: tras la primera carga, las rutas SPA (`/`, `/nuevo`, `/editar/:id/...`, `/personalizar/:id`,
  `/diagrama/:id`) cargan sin red; las escrituras API no se encolan (fuera de v1.0, declarado).

## 5. Paleta final

- App: azul océano `#0E4E8A`, turquesa `#23B5D3`, esmeralda `#1FA97A`, antracita `#2E3A46`.
- Institucional SRHDS: vino `#611232` en banda de columnas/acentos del documento y paleta de personalización.
- Categorías definitivas (fijas, RB-BFP-17, contraste texto ≥4.5:1):
  Captación `#F6EAF0`/`#611232`; Almacenamiento `#E8F2FA`/`#0E4E8A`; Pretratamiento `#E6F6FA`/`#0F6E7E`;
  Proceso `#EAF8F1`/`#157A58`; Tratamiento `#FFF4E5`/`#8A5300`; Evacuación `#EEF1F4`/`#2E3A46`.
- Módulo puro `src/lib/paleta.ts`; un test unitario calcula los ratios WCAG y falla si <4.5 (texto/fondo
  de bloque y blanco/banda).

## 6. Pulido

- H-06: motivos del candado deduplicados por texto en la UI (un aviso por causa).
- H-07: evidencia P4 con captura del caso checklist-only bloqueado, además de Balance/Checklist/candado.
- H-08: PDF con DejaVu Sans incrustada (normal y negrita) desde `public/fonts/`; acentos y `Δ`/`|Δ%|`
  reales; fallback ASCII saneado si la fuente no está disponible; pypdf valida y tamaño ≤ ~3 MB.

## 7. Producción y cierre

- URL: `https://hidria-bfp.pages.dev` (Pages project `hidria-bfp`; sin dominio propio).
- R2: **no se implementa** (no solicitado). Sin Supabase/HIDRIA.
- Tras el squash merge: migración 0004 aplicada en remoto; check Cloudflare Pages verde; smoke de `/`,
  `/api/health` y `GET /api/disenos`; reporte `reports/coding_team_report05.md` con checklist §11.3 y
  suspensión definitiva.

## 8. Fuera de alcance v1.0 (declarado, no deuda oculta)

R2, dominio propio, cola offline de escrituras (Dexie), integración HIDRIA/IIH/BHE, sincronización
multiusuario, importación de Excel y vista de desviaciones. P4 no inicia P5 (no existe) ni reabre fases.
