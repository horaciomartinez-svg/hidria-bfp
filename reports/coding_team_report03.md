# Reporte de fase — P2 · SnapFlowH2O (App del Diagrama de Bloques de Agua · MD-OHI)

**Equipo:** `bfp_coding_team` (agentes autónomos DeepSeek Harness) · **Fase:** P2 — «Motor de dibujo + personalización»
**Fecha de cierre:** 2026-12-12 · **Documento rector:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 · **Normativo:** `docs/00/Instructivo-BFD-SRHDS.pdf` (DA-BFP-1)
**Modelo:** DeepSeek-V4.1-Flash-1017 (harness `deepseek-flash`); **prohibido GLM — no se utilizó**.

---

## 1. Resumen ejecutivo

P2 quedó **cerrada y verificada**: motor de layout `bfpLayout`, `DiagramCanvas` en SVG propio, pantallas
`/personalizar/:id` y `/diagrama/:id`, persistencia del diseño en `bfp_disenos` (migración 0003), correcciones
O-01/O-02 y **verificación visual contra las Figuras 2–4 del Instructivo** con los 3 fixtures.

- **Commit de cierre en `main`:** `cabd1e201e11f40e71d0ecb2d917148c2db709f3` (squash merge del PR #6).
- **CI en `main`:** run `49027298700` → `build` ✅ `lint` ✅ `d1-tests` ✅ `e2e` ✅ (4/4).
- **CI en la rama `p2/dibujo-personalizacion`:** runs `49021997601` (inicial), `49026643545` (fix H-01/H-02),
  `49027156082` (dictamen) → **success 4/4**.
- **Dictamen independiente:** `docs/00/P2-dictamen.md` v1.1 — **SIN VETO**; un **VETO v1.0** previo por
  legibilidad de rótulos (H-01/H-02) fue **corregido y re-verificado** en el SHA final.
- **Pruebas:** 89 Worker/D1 · 70 unitarias Vitest · 10 E2E (3 P0 + 4 P1 + 3 P2); **0 colisiones/cruces/asociaciones
  erróneas** en las 6 métricas de legibilidad de los 3 fixtures.
- **Sin secretos en el repo** (base D1 con `database_id` público ratificado; `account_id`/tokens fuera).
  **Sin Supabase ni recursos HIDRIA.** Se inició **ni P3 ni R2**.

### Constitución del equipo (TEAM.md §2 — 7 roles, modelo único DeepSeek-V4.1-Flash-1017)

| Agente | Rol | Aporte en P2 |
|---|---|---|
| **supervisor** (`lead`) | Coordinación y cierre | Contrato API-P2, ADR-009, integración, CI, PR/squash, verificación visual, reporte y suspensión |
| **arquitecto-d1** | Base de datos | Migración 0003 `bfp_disenos` (JSON, UNIQUE por proyecto, FK cascada), aplicada local y remoto |
| **dev-frontend** | UI | `bfpLayout.ts`, `DiagramCanvas`, `/personalizar/:id`, `/diagrama/:id`, O-02 y corrección de legibilidad H-01/H-02 |
| **dev-worker** | API | `GET/PUT /api/proyectos/:id/diseno` + validación/persistencia JSON |
| **qa-tester** | Calidad | 31 tests de layout, tests D1 `/diseno`, 3 E2E P2, detector de legibilidad y evidencia visual |
| **revisor-especificaciones** | Fidelidad normativa | ADR-004 v1.3 (O-01), verificación visual independiente vs Figuras 2–4, dictamen v1.0 VETO → v1.1 SIN VETO |
| **devops** | CI/CD | CI 4/4 con P2, pureza de `bfpLayout`, verificación de build/lint/unit/d1 |

---

## 2. Estado por objetivo de P2

| # | Objetivo P2 | Estado | Evidencia |
|---|---|---|---|
| 0a | A-02b ratificada («agua incorporada al producto») | **Conservada** | `salida_sistema` desde no-EVA solo con destino producto; fixtures validados |
| 0b | O-01: adenda A-03 en ADR-004 v1.3 | **Completado** | ADR-004 §12, control de cambios 1.3 |
| 0c | O-02: ayuda de BlocksTable «\|Δ%\| < 5» | **Completado** | `BlocksTable.tsx` (texto y tabla) |
| 0d | Migración 0002 / CRUD P1 intactos | **Completado** | sin cambios salvo correcciones de layout/UI; tests P1 en verde |
| 1 | Motor `bfpLayout`: 6 columnas, rutas ortogonales, lienzo 1056×816, etiquetado y convenciones | **Completado** | `src/lib/bfpLayout.ts`; 31 tests; evidencia visual |
| 2 | `DiagramCanvas` React+SVG propio, sin drag-and-drop, ruta `/diagrama/:id` | **Completado** | `src/components/DiagramCanvas.tsx`, `DiagramaPage.tsx` |
| 3 | Personalización `/personalizar/:id` + `bfp_disenos` (JSON) + defaults | **Completado** | migración 0003, API `/diseno`, `PersonalizarPage.tsx`, E2E persistencia |
| 4 | Verificación visual de los 3 fixtures vs Figuras 2–4 | **Completado** (ver §4) | PNG 2112×1632 + SVG en `reports/evidencias/` |
| 5 | Unit de layout + E2E captura→personalizar→dibujo | **Completado** | 31 unit layout; 3 E2E P2 (10 total) |

---

## 3. Evidencias técnicas

### 3.1 D1 y migración 0003

- `migrations/0003_disenos.sql` (aditiva): `bfp_disenos` con `id`, `proyecto_id NOT NULL UNIQUE REFERENCES
  bfp_proyectos(id) ON DELETE CASCADE`, `parametros TEXT NOT NULL CHECK (json_valid(parametros))`,
  `created_at`/`updated_at`. Un diseño por proyecto; JSON validado en el Worker (hex, catálogos, `tamano_texto:"auto"`).
- Aplicada **local** y **remota** (`wrangler d1 migrations apply bfp-db`); `json_valid` confirmado en D1
  remoto; UNIQUE y cascada probados; instalación limpia 0001+0002+0003 verificada. Limpieza de filas de prueba.
- API `GET/PUT /api/proyectos/:id/diseno`: GET defaults (`guardado:false`) o guardado (`guardado:true`,
  `actualizado_en`); PUT valida y hace upsert; 400/404/405 conforme; JSON persistido corrupto → 500.

### 3.2 `bfpLayout.ts` (módulo puro)

- Lienzo **1056 × 816** (carta horizontal), encabezado RB-BFP-13 (título, empresa/planta, año base, unidad
  m³/d, versión, fecha, período, responsable) y pie «Caudales en m³/d».
- 6 columnas fijas 1 Captación … 6 Evacuación; bloques en su columna, ordenados por código, sin solapamientos,
  alturas dinámicas cuando el bloque tiene muchas entradas/salidas; paleta fija por categoría.
- Rutas ortogonales por tipo: entrada externa izquierda; salida de bloque derecha→izquierda; salida del sistema
  al borde derecho; pérdida hacia arriba; retiro hacia abajo; recirculación **discontinua** y rotulada; sin
  drag-and-drop; determinista.
- Etiquetado automático: código y nombre dentro del bloque; corriente con caudal m³/d y, en externas, origen/destino
  (R-7). Las etiquetas de corrientes internas se colocan **junto al origen** (primer tramo horizontal), lo que
  evita la congestión de fan-in en bloques como TRA-01/EVA y cumple «el caudal junto a la línea»; halo blanco
  para legibilidad; texto auto ≥9 px.

### 3.3 UI y personalización

- `/personalizar/:id`: color de línea, estilo de cuadro (recto/redondeado/sombra), fuente y color de fuente,
  tamaño automático fijo; vista previa en vivo, Guardar (PUT), Restablecer defaults, Ir al diagrama.
- `/diagrama/:id`: render SVG del BFD desde las tablas y el diseño guardado; enlaces a personalizar/editar;
  no se simulan funciones P3.
- Flujo de pasos actualizado Datos → Bloques → Corrientes → Personalizar → Diagrama; badge P2; marca
  SnapFlowH2O en todas las pantallas. Rutas de primer nivel `/personalizar/:id` y `/diagrama/:id` (las rutas
  anidadas antiguas eliminadas).

### 3.4 Pruebas ejecutadas (local y CI)

| Suite | Resultado | Evidencia |
|---|---|---|
| `npm run build` | EXIT 0 (app + vite config + **functions** + vite build, 60 módulos) | CI `build` success |
| `npm run lint` | EXIT 0 | CI `lint` success |
| `npm run test:unit` | **70/70** (bfpUnits 16 + bfpGraph 23 + bfpLayout 31) | CI `d1-tests` (paso unit) success |
| `npm run test:d1` | **89/89** (14 suites; P0+P1+P2 `/diseno` + esquema 0003) | CI `d1-tests` success |
| `npm run test:e2e` | **10/10** (3 P0 + 4 P1 + 3 P2) | CI `e2e` success |
| Evidencia visual | 3 PNG **2112×1632** + 3 SVG; 6 métricas de legibilidad a **0** | `reports/evidencias/`, `P2-solapes.json` |

---

## 4. Verificación visual contra las Figuras 2–4 del Instructivo

**Método:** los 3 fixtures del Instructivo cargados por API, renderizados en `/diagrama/:id` con el diseño por
defecto, capturados a 2× (2112×1632) y en SVG con `scripts/evidencias-p2.mjs`. Cotejo estructural y de
convenciones contra las Figuras 2–4; medición automática con `getBBox` y `getPointAtLength` de: etiqueta↔bloque,
etiqueta↔etiqueta, etiqueta↔banda de encabezado, etiquetas fuera del lienzo, **etiqueta↔línea** y **etiqueta mal
asociada a corriente ajena**. El revisor repitió el cotejo de forma independiente (incluido el análisis de los SVG).

**Resultados (0 en las seis métricas en los tres fixtures):**

| Fixture | Bloques | Corrientes | Etiquetas | Solapes bloque/etiqueta/banda/fuera | Cruces etiqueta↔línea | Mal asociadas |
|---|---|---|---|---|---|---|
| 1 · Industria química (800 m³/d) | 10 | 19 | 19 | 0/0/0/0 | 0 | 0 |
| 2 · Maquiladora (640 m³/d) | 11 | 21 | 21 | 0/0/0/0 | 0 | 0 |
| 3 · Central termoeléctrica (9 850 m³/d) | 10 | 18 | 18 | 0/0/0/0 | 0 | 0 |

**Evidencias (en el repositorio):**

![Ejemplo 1 — industria química](reports/evidencias/P2-ejemplo1-quimica.png)

![Ejemplo 2 — maquiladora](reports/evidencias/P2-ejemplo2-maquiladora.png)

![Ejemplo 3 — central termoeléctrica](reports/evidencias/P2-ejemplo3-central.png)

También disponibles los SVG [ejemplo 1](reports/evidencias/P2-ejemplo1-quimica.svg),
[ejemplo 2](reports/evidencias/P2-ejemplo2-maquiladora.svg), [ejemplo 3](reports/evidencias/P2-ejemplo3-central.svg)
y la medición cruda [P2-solapes.json](reports/evidencias/P2-solapes.json).

**Conformidad observada:** 6 columnas de categoría; bloques en su columna (10/11/10); entradas externas por la
izquierda; salidas del sistema por la derecha (incluido el agua incorporada al producto del Ejemplo 1, A-02b);
pérdidas hacia arriba; retiros hacia abajo; flechas ortogonales; recirculación discontinua cuando aplica; último
bloque EVA; códigos, nombres y caudales en m³/d legibles; encabezado documental y pie; lienzo carta horizontal.

**Desviaciones declaradas y aceptadas:** (a) estilo visual de marca/categorías (azul/tintas) frente al
monocromo rojo de las figuras del documento SRHDS; (b) las figuras no muestran encabezado documental (se añade
por RB-BFP-13); (c) las figuras dibujan el retiro de lodos hacia la derecha, mientras el texto §4.2 manda
«hacia abajo» (DA-BFP-1: se implementa hacia abajo); (d) la ecuación de balance bajo el bloque y el panel de
balance son P3; (e) no se dibujan nodos explícitos de mezcla/bifurcación (cada corriente es una flecha; la suma
se refleja en el balance); (f) alturas de bloque variables en bloques con muchas entradas/salidas, para
preservar legibilidad con el lienzo fijo.

---

## 5. ADRs de la fase

| ADR | Tema | Estado |
|---|---|---|
| ADR-001 | Bootstrap/entorno + enmienda `database_id` (P1) | Aceptado |
| ADR-002 | Migración D1; §9 P1 y §10 **migración 0003 `bfp_disenos`** | Aceptado |
| ADR-003 | Seguridad ligera (sin cambios) | Aceptado |
| ADR-004 **v1.3** | Ratificación R/A + A-02b + **§12 adenda A-03 (O-01)** | Aceptado / ratificado |
| ADR-005 (secciones P1/P2) | Estrategia de pruebas: fixtures, unit Vitest, layout, E2E dibujo, legibilidad 0/0 | Aceptado |
| ADR-006 | Endpoints anidados mínimos de P0 | Aceptado (histórico) |
| ADR-007 | Datos/API P1 (sin cambios) | Aceptado |
| ADR-008 | Verificación/captura P1 (sin cambios) | Aceptado |
| **ADR-009** | Layout, lienzo, paleta, personalización JSON, `DiagramCanvas`, verificación visual y correcciones O | Aceptado |

Dictamen: `docs/00/P2-dictamen.md` v1.1 — **SIN VETO**; VETO v1.0 (H-01 legibilidad/rotulación, H-02 evidencia
incompleta) corregido en `6646947` y re-verificado. H-03 (asociación/troncos compartidos) queda como observación
no bloqueante (simplificación ADR-009 L1: sin nodos de mezcla). `reports/coding_team_report03.md` cierra P2-12.

---

## 6. Simplificaciones (declaradas)

1. **Etiquetas internas junto al origen**: en lugar de junto al destino (las Figuras suelen rotular cerca del
   destino), se colocan sobre el primer tramo horizontal del origen. Cumple el Instructivo («el caudal se escribe
   junto a la línea») y elimina la congestión de fan-in en TRA/EVA dentro del lienzo carta fijo; la asociación
   etiqueta↔corriente se verifica a 0 errores.
2. **Etiquetas de corriente interna en una línea** («180 m³/d»); recirculación con segunda línea
   «recirculación / reúso». Entradas/salidas externas con dos/tres líneas, sin recortar texto.
3. **Alturas de bloque dinámicas** en bloques con muchas entradas/salidas para conservar texto ≥9 px y evitar
   solapamientos en 1056×816; no se recorta información.
4. **Sin nodos gráficos de mezcla/bifurcación** (ADR-009 L1): cada fila de `bfp_corrientes` es una flecha; los
   ejemplos del Instructivo dibujan flechas separadas y la suma se refleja en `/verificar`. Extensión posible a futuro.
5. **Presets de empresa** (`proyecto_id` NULL, §4.2b) fuera de P2 (P4); un diseño por proyecto.
6. **`punto_medicion`** diferido (R-5 opcional); `bfp_disenos` usa JSON con parámetros validados en Worker.
7. **Evidencia visual generada localmente** con `scripts/evidencias-p2.mjs` (no corre en CI): requiere Chromium y
   `dist`; los PNG/SVG se versionan en `reports/evidencias/`.
8. **Sin P3**: no hay checklist de 10 puntos, `BalancePanel`/`ChecklistPanel`, candado RB-BFP-15, exportación
   PNG/PDF/JSON ni tabla por bloque; no se simulan.

---

## 7. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación / estado |
|---|---|---|
| E2E acoplado a rutas/`data-*`/labels de la UI P2 | Ruido al rediseñar en P3/P4 | Tests actualizados en P2; ADR-005; mantener `data-*` estables |
| Evidencia visual fuera del CI | Regresión no detectada por CI | Script local `evidencias-p2.mjs` + tests unit de colisiones 0/0 + dictamen del revisor |
| Layout con alturas dinámicas | Diagramas visualmente no uniformes | Determinismo y no solapamiento verificados; P4 puede pulir estilo |
| Congestión en fixture muy denso (>21 corrientes) | Futuras plantas más grandes podrían requerir otro lienzo | RB-BFP-12 sugiere agrupar bloques; P4/P3 pueden revisar; texto mínimo 9 px |
| Rutas anidadas antiguas eliminadas | Enlaces externos antiguos romperían | Rutas de contrato `/personalizar/:id` y `/diagrama/:id`; 404 SPA verificado |
| `bfpLayout` complejo (1400+ líneas) | Mantenimiento | Módulo puro, determinista, 31 tests + helper de colisiones |
| Lock de `test:d1` y puertos fijos | Fallo si dos corridas concurren | Cerradura y mensaje claro; CI aislado |
| CI e2e más largo (timeout 30 min) | Coste | Margen holgado; evidencia no corre en CI |
| Medidor de líneas por muestreo (2 px) | Falsos negativos puntuales | Cobertura combinada con helper de distancia exacta y revisión del revisor |

---

## 8. Pendientes para fases siguientes (NO iniciadas)

**P3** (requiere autorización expresa): `/verificar` completo con checklist §8.1 (`pasa/falla/manual/no_aplica`),
`BalancePanel`/`ChecklistPanel`, candado RB-BFP-15, EXPORTAR PNG 2× (2112×1632), PDF/JSON y tabla de entradas/salidas
por bloque (R-2/R-3). **P4:** PWA final, paletas institucionales definitivas, presets `bfp_disenos`, R2 opcional,
despliegue Pages/dominio, dump JSON. **Refinamientos opcionales:** nodos de mezcla/bifurcación, uniformidad de
alturas de bloque, cotejo pixel a pixel de Figuras 2–4.

---

## 9. Declaración de cierre y suspensión

- Criterios P2 cumplidos: migración 0003 y APIs, `bfpLayout` + `DiagramCanvas`, personalización persistida y
  defaults, verificación visual de los 3 fixtures, **89 D1 + 70 unit + 10 E2E**, O-01/O-02 aplicados,
  dictamen **SIN VETO** y **CI 4/4 verde en `main`** (run `49027298700`, commit `cabd1e2`).
- Sin secretos en repo/historial; sin Supabase ni recursos HIDRIA; P3/R2 no iniciados.
- **El equipo `bfp_coding_team` SUSPENDE** su operación al cierre de este reporte. **No se inicia P3** ni otra
  fase sin autorización explícita del responsable.

*Reporte generado por el supervisor con evidencia verificable; runs de CI, PR #6, ADR, dictamen y capturas/SVG
quedan en el repositorio como respaldo.*
