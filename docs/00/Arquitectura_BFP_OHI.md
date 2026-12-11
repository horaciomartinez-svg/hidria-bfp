# Arquitectura — SnapFlowH2O · App del Diagrama de Bloques (BFD) MD-OHI

**Documento rector de arquitectura**
**Versión:** 2.1 · **Fecha:** 2026-12-08
**Cambios v2.1 (decisión del usuario 2026-12-08):**
- La app se llama **SnapFlowH2O**; logotipo (`SnapFlowH2O-logo.png`) e icono PWA (`SnapFlowH2O-icono.png`) presentes en el dashboard y todas las pantallas; nombre en el manifiesto PWA.
- Nueva pantalla **Personalizar diseño** entre la captura de datos y el dibujo: color de líneas, estilo de cuadros, tipo y color de fuente (defaults: líneas negras, Arial, texto negro de tamaño automático). Permite BFD acordes a los colores institucionales de cada empresa atendida.
- El lienzo del BFD tiene **proporción fija de hoja carta horizontal** y el tamaño del texto se ajusta automáticamente a la densidad del diagrama para que todo quepa en una hoja.
**Cambios v2.0 (decisión del usuario 2026-12-08, con base en el *Instructivo para la Elaboración del Diagrama de Bloques de Agua* SRHDS/SDFI, diciembre 2026):**
- Renombrado del proyecto: la app integra el **Diagrama de Bloques de Agua (BFD — Block Flow Diagram)**; el documento pasa de `Arquitectura_DFP_OHI.md` a **`Arquitectura_BFP_OHI.md`**.
- **Documento normativo fuente:** el Instructivo SRHDS es la especificación de contenido y dibujo; este documento es su traducción a arquitectura de software. Ante discrepancia, manda el Instructivo.
- Modelo de datos rediseñado: **varias salidas por bloque** (el Instructivo exige dibujar todas: tratamiento, producto, evaporación, lodos), tabla de **corrientes**, **codificación de bloques por categoría** (CAP-01…EVA-01), **unidad única m³/d** con conversión, **balance por bloque** con tolerancia <5% justificada, y dibujo por **seis columnas de categoría** con convenciones de bordes (entradas izquierda / salidas derecha / pérdidas arriba / retiros abajo / recirculación discontinua).

**Proyecto:** Circularidad Hídrica Industrial — Metodología de Diagnóstico para la Optimización Hídrica Industrial (MD-OHI) · Programa «Empresas Hídricamente Responsables»
**Área responsable:** SDFI (Subsecretaría de Desarrollo y Fomento Industrial, órgano desconcentrado de la SRHDS)
**Equipo técnico:** UCI — equipo técnico académico
**Equipo de programación:** bfp_coding_team (agentes autónomos de IA en DeepSeek Harness Desktop, modelo DeepSeek-V4.1-Flash-1017)

---

## 1. Objetivo y alcance

### 1.1 Objetivo

Aplicación web sencilla (PWA) llamada **SnapFlowH2O** para la elaboración del **Diagrama de Bloques de Agua** que exige la MD-OHI, siguiendo el Instructivo SRHDS: el usuario **llena dos tablas** (bloques y corrientes), **personaliza el diseño** (colores y fuentes) y la app **genera automáticamente** el BFD rotulado, verifica el balance por bloque y lo exporta como PNG. Nada de arrastrar y soltar: el diagrama es una proyección automática de los datos, exactamente como ordena el Instructivo ("Puede dibujarse a mano, en hoja de cálculo o en un editor de diagramas: importa que se lea").

### 1.2 Qué es y qué no es un bloque (regla del Instructivo §2.3)

Un bloque es una **etapa funcional** del manejo del agua, no un equipo. La prueba: si el agua cambia de función, de calidad requerida o de responsable operativo, hay un bloque nuevo. Dos torres de enfriamiento que comparten entrada y salida son **un solo bloque**. No se dibujan personas, energía, residuos sólidos ni emisiones; no se representa la calidad del agua. Una planta mediana queda en **8 a 12 bloques** (lo que cabe en una página carta).

### 1.3 Principio rector

> **Tablas → Registros → BFD → PNG.** La fuente de verdad son las tablas de bloques y corrientes; el diagrama es una vista derivada y se regenera siempre completo.

### 1.4 Alcance de la v1.0

**Incluye:**

1. Captura de datos generales (empresa, año base, período, unidad, frontera del sistema, responsable).
2. Tabla editable de bloques con **código autogenerado por categoría** (CAP-01, ALM-01, PRE-01, PRO-01, TRA-01, EVA-01…).
3. Tabla editable de corrientes (una renglón por flecha del diagrama).
4. Verificación automática del **balance por bloque** y del checklist del Instructivo (§8.1).
5. Generación automática del BFD al presionar **DIBUJAR BFD**: seis columnas de categoría, convenciones de corrientes, mezclas/derivaciones, recirculación discontinua.
6. Exportación del BFD completo como **PNG** (y, en el roadmap, PDF para lectura/archivo y JSON como formato editable, conforme a la entrega del Instructivo §3.7).

**No incluye (fuera de alcance v1.0):**

- Edición visual del diagrama (posición manual de bloques); el diagrama siempre se regenera desde las tablas.
- Símbolos P&ID, tuberías, válvulas, instrumentación ni calidad del agua.
- Integración directa con la base de datos de HIDRIA-ECT (la correspondencia con IIH/BHE se logra por los **códigos de bloque**, igual que en los documentos del expediente).
- Multiusuario colaborativo en tiempo real.

### 1.5 Correspondencia con el expediente MD-OHI

Los códigos de bloque (CAP-01…) son **los mismos** del Inventario de Infraestructura Hidráulica, del Balance Hídrico Enriquecido y de los planos. La app no duplica esos datos: los cita por código, que es lo que permite conciliar las cifras del expediente y rastrear cualquier corriente (Instructivo §1 y §3.3).

---

## 2. Decisiones de arquitectura (DA-BFP)

| ID | Decisión | Valor | Justificación |
|---|---|---|---|
| DA-BFP-1 | Documento normativo | Instructivo SRHDS *Diagrama de Bloques de Agua* (dic. 2026) | Manda sobre esta arquitectura en contenido y dibujo |
| DA-BFP-2 | Tipo de app | Web app en navegador (PWA instalable) | Sin instalación de escritorio; usable en campo con tablet/laptop |
| DA-BFP-3 | Backend y BD | **Cloudflare: Pages + D1 (SQLite) + R2 (opcional)** | Independencia total de HIDRIA; serverless simple y de bajo costo; dev local con wrangler/miniflare |
| DA-BFP-3b | Seguridad | **Ligera, sin autenticación en v1.0** | La app no maneja datos personales; token simple opcional (`BFP_API_TOKEN`) si el despliegue es público |
| DA-BFP-4 | Render | SVG generado por código (sin librería de diagramación) | Layout determinista por columnas de categoría; exportación nítida |
| DA-BFP-5 | Fuente de verdad | Tablas `bfp_bloques` y `bfp_corrientes` en D1 | El diagrama es una vista derivada |
| DA-BFP-6 | Unidad canónica | **m³/d en todo el diagrama** | Instructivo §4.2: "una sola unidad"; conversión automática al capturar (1 L/s = 86.4 m³/d) |
| DA-BFP-7 | Modelo de agentes | Mismo gobierno: supervisor + agentes por rol, fases con reporte y suspensión | Reutiliza TEAM.md y validación por reportes |
| DA-BFP-8 | Licencias | Solo dependencias MIT/Apache/BSD; REA solo sobre software permisivo (draw.io Desktop, Apache 2.0), nunca copiar código decompilado | Cero riesgo legal |
| DA-BFP-9 | Marca | Nombre comercial **SnapFlowH2O**; logotipo e icono (archivos entregados con esta arquitectura) en dashboard, pantallas y manifiesto PWA; paleta de marca de la app: azul océano #0E4E8A, turquesa agua #23B5D3, esmeralda #1FA97A, antracita #2E3A46 | Identidad propia de la herramienta, independiente de la identidad gráfica de la Secretaría |
| DA-BFP-10 | Personalización del BFD | Parámetros de diseño por proyecto/preset: color de líneas, estilo de cuadro, fuente y color de fuente; **defaults neutros**: líneas negras, cuadros rectos, Arial, texto negro; tamaño de texto **automático** | Los BFD deben poder ajustarse a los colores institucionales de cada empresa atendida sin perder los elementos obligatorios del Instructivo |
| DA-BFP-11 | Formato de salida | Lienzo con **proporción fija carta horizontal** (11 × 8.5 in); el layout y el tamaño del texto se auto-ajustan para que todo quepa en una hoja | RB-BFP-12 (cabe en una página carta) con verificación automática |

**Aislamiento:** repo nuevo público `hidria-bfp`, base D1 nueva, cuenta de Cloudflare separada. Ningún recurso de HIDRIA-ECT, HIDRIA-Kanban ni Supabase es tocado ni referenciado.

**Nota sobre campos heredados de la especificación anterior (estado físico S/L/V):** el Instructivo es deliberadamente austero y no rotula estado físico; esos campos se conservan **opcionales** en el modelo de datos como metadato de apoyo al diagnóstico, pero **no se dibujan** en el BFD. La empresa puede activarlos en la tabla sin que aparezcan en el diagrama.

---

## 3. Especificación funcional — flujo del usuario

### Paso 1 — Datos generales del diagrama

Al crear un BFD nuevo:

| Campo | Tipo | Regla |
|---|---|---|
| `empresa` | alfanumérico, obligatorio | Ej.: "Central Eléctrica Águila de Altamira" |
| `planta` | alfanumérico, opcional | Nombre de la planta/sitio |
| `descripcion_proceso` | alfanumérico | Default **"Diagrama de Bloques de Agua"**, editable |
| `anio_base` | entero, obligatorio | Año base de los caudales (Instructivo §3.1) |
| `periodo` | texto, obligatorio | Período de los caudales, ej. "300 días de operación/año" |
| `unidad` | lista | Default **m³/d**; catálogo: m³/d, l/s, m³/h, gpm — todo se convierte a m³/d para el dibujo |
| `frontera_sistema` | texto | Qué queda dentro/fuera: de la toma de agua a la disposición final (§3.1) |
| `responsable` | texto | Nombre de quien elabora (control documental §3.7) |

### Paso 2 — Tabla de bloques (un renglón = un bloque)

| # | Campo | Tipo | Regla |
|---|---|---|---|
| 1 | `codigo` | autogenerado, no editable | Prefijo de categoría + consecutivo de dos dígitos **por categoría**: CAP-01, CAP-02, ALM-01, PRE-01, PRO-01, PRO-02… (Instructivo §3.3). Único por proyecto |
| 2 | `cat_bloque` | lista 1–6 | 1=Captación, 2=Almacenamiento, 3=Pretratamiento, 4=Proceso, 5=Tratamiento, 6=Evacuación. **Una sola categoría por bloque**; el orden 1→6 es orden de lectura, no secuencia obligatoria (una planta puede tener varios PRO o ningún ALM) |
| 3 | `nombre_bloque` | alfanumérico | **Función, no equipo**, en 2 a 5 palabras: "Torres de enfriamiento", no "TC-1 y TC-2". Dentro del cuadro |
| 4 | `descripcion_bloque` | alfanumérico, opcional | Texto adicional dentro del cuadro |
| 5 | `estado_fisico` | S/L/V, opcional | Metadato heredado (DA-BFP nota); no se dibuja |

Botones: **Agregar bloque** (elige categoría; el código se asigna solo), **Eliminar bloque** (con confirmación; libera el consecutivo solo para bloques nuevos, nunca reutiliza códigos eliminados — histórico del expediente), **GUARDAR**.

### Paso 3 — Tabla de corrientes (un renglón = una flecha del diagrama)

Cada corriente es una flecha con **caudal y procedencia o destino** (Instructivo §4.1):

| # | Campo | Tipo | Regla |
|---|---|---|---|
| 1 | `tipo_corriente` | lista | `entrada_externa` (cruza la frontera por la izquierda) · `salida_bloque` (a otro bloque) · `salida_sistema` (cruza la frontera por la derecha) · `perdida_evap` (hacia arriba: evaporación y arrastre) · `retiro_lodos` (hacia abajo: lodos y retiros) · `recirculacion` (línea discontinua) |
| 2 | `bloque_origen` | lista de bloques o vacío | Vacío solo si es `entrada_externa` |
| 3 | `origen_texto` | alfanumérico | Procedencia para entradas externas: "Red municipal", "Pozo profundo", "Río"… |
| 4 | `bloque_destino` | lista de bloques o vacío | Vacío para salidas del sistema, pérdidas y retiros |
| 5 | `destino_texto` | alfanumérico | Destino para salidas externas: "a tratamiento", "Descarga cuerpo receptor", "Producto — agua incorporada", "Atmósfera — evaporación", "Conf. autorizado"… |
| 6 | `caudal` | numérico, ≥0 | Se captura en la unidad elegida |
| 7 | `unidad` | lista | Catálogo DA-BFP-6; la app **convierte a m³/d** y muestra ambos valores |
| 8 | `es_estimado` | checkbox | Si no hay medición (Instructivo §2.2: un caudal estimado **y declarado** es aceptable; uno inventado no) |
| 9 | `metodo_estimacion` | texto, obligatorio si `es_estimado` | Método declarado: "horas de bombeo × caudal de placa", "capacidad de cisterna × llenados", "recibo de agua del período"… |
| 10 | `estado_fisico` | S/L/V, opcional | Metadato; no se dibuja |

### Paso 4 — Personalizar diseño (opcional)

Pantalla entre la captura de datos y el dibujo, con **vista previa en vivo** del BFD. Parámetros (el default reproduce el estilo neutro del Instructivo):

| Parámetro | Opciones | Default |
|---|---|---|
| Color de líneas y flechas | selector de color libre | **negro** (#000000) |
| Estilo de los cuadros de bloque | recto · esquinas redondeadas · con sombra sutil | recto |
| Fuente de los textos | Arial · Helvetica · Calibri · Times New Roman · Georgia · Liberation Sans (catálogo web-safe) | **Arial** |
| Color de la fuente | selector de color libre | **negro** (#000000) |
| Tamaño del texto | automático (ajustado a la densidad para caber en carta horizontal) | automático |

La personalización permite que el BFD combine con los **colores institucionales de la empresa atendida**; puede guardarse como **preset reutilizable** por empresa (`bfp_disenos`). Los colores por categoría de bloque (§6.2) se conservan siempre: distinguen categorías, no áreas, y la personalización nunca los elimina (RB-BFP-17).

### Paso 5 — DIBUJAR BFD

Al presionar **DIBUJAR BFD** (habilitado solo con datos guardados y válidos):

- **Seis columnas** de izquierda a derecha: 1·Captación, 2·Almacenamiento, 3·Pretratamiento, 4·Proceso, 5·Tratamiento, 6·Evacuación; cada bloque en la columna de su categoría, apilados en orden de código.
- **Anatomía del bloque** (Figura 1 del Instructivo): cuadro con código + nombre dentro; flecha de entrada con caudal y procedencia; **todas** las flechas de salida con caudal y destino (un bloque puede tener varias y todas se dibujan: ej. 180 a tratamiento + 96 al producto + 24 evaporados).
- **Convenciones de corrientes**: entradas externas por el borde izquierdo; salidas del sistema por el derecho; pérdidas hacia arriba; lodos y retiros hacia abajo; recirculación con **línea discontinua** rotulada como tal (no suma al balance); mezclas con nodo y una sola flecha con la suma a partir del nodo; derivaciones con la bifurcación y el caudal de cada rama.
- **Encabezado del documento**: título, planta, año base, unidad, versión y fecha (§4.2); pie: "Caudales en m³/d".
- **Sin cifras no hay bloque**: toda flecha lleva caudal; ningún bloque puede quedar sin entrada o sin salida declarada.

### Paso 6 — Verificación y exportación

- Panel de **balance por bloque**: entradas = salidas. Diferencia <5% aceptada **solo con justificación** registrada en el bloque (§3.5); si no cierra, la app señala el bloque y sugiere buscar la corriente faltante (purgas, fugas, conexiones no documentadas) — **nunca ajustar el número a la fuerza**.
- **Checklist de verificación** (los 10 puntos del Instructivo §8.1) ejecutado automáticamente, con semáforo por punto.
- Botón **EXPORTAR**: PNG completo del BFD a 2×, nombre `{empresa}_BFD_{anio_base}_v{version}.png`. (Roadmap: PDF para archivo y JSON como formato editable, §3.7 del Instructivo.)

---

## 4. Modelo de datos

### 4.1 Diagrama de entidades

```
bfp_proyectos 1───∞ bfp_bloques 1───∞ bfp_corrientes
bfp_bloques 1───∞ bfp_corrientes (bloque_origen) ; bfp_bloques 1───∞ bfp_corrientes (bloque_destino)
```

### 4.2 DDL — D1 (SQLite en el edge; esqueleto que el equipo completa y valida)

```sql
-- Proyectos BFD (un proyecto = un diagrama)
create table bfp_proyectos (
  id                  integer primary key autoincrement,
  empresa             text not null,
  planta              text,
  descripcion_proceso text not null default 'Diagrama de Bloques de Agua',
  anio_base           integer not null,
  periodo             text not null,               -- ej. '300 días de operación/año'
  unidad              text not null default 'm3/d',
  frontera_sistema    text,
  responsable         text,
  version             integer not null default 1, -- control documental §3.7
  created_at          text not null default (datetime('now')),
  updated_at          text not null default (datetime('now'))
);

-- Bloques (un renglón de la tabla = un bloque; código único por proyecto)
create table bfp_bloques (
  id                  integer primary key autoincrement,
  proyecto_id         integer not null references bfp_proyectos(id) on delete cascade,
  codigo              text not null,                -- CAP-01, ALM-01, PRE-01, PRO-01...
  cat_bloque          integer not null check (cat_bloque between 1 and 6),
  nombre_bloque       text not null,              -- función, 2 a 5 palabras
  descripcion_bloque  text,
  estado_fisico       text check (estado_fisico is null or estado_fisico in ('S','L','V')),
  justificacion_balance text,                       -- obligatoria si |Δ|>5%
  unique (proyecto_id, codigo)
);

-- Corrientes (un renglón = una flecha del diagrama)
create table bfp_corrientes (
  id                integer primary key autoincrement,
  proyecto_id       integer not null references bfp_proyectos(id) on delete cascade,
  tipo              text not null check (tipo in
                    ('entrada_externa','salida_bloque','salida_sistema',
                     'perdida_evap','retiro_lodos','recirculacion')),
  origen_bloque_id  integer references bfp_bloques(id),   -- null solo si entrada_externa
  origen_texto      text,
  destino_bloque_id integer references bfp_bloques(id),   -- null en salidas/pérdidas/retiros
  destino_texto     text,
  caudal            real not null check (caudal >= 0),
  unidad            text not null default 'm3/d',
  caudal_m3d        real not null,                        -- normalizado (DA-BFP-6)
  es_estimado       integer not null default 0,
  metodo_estimacion text,                                 -- obligatorio si es_estimado=1
  estado_fisico     text check (estado_fisico is null or estado_fisico in ('S','L','V'))
);
```

### 4.2b Diseños personalizados (presets de la pantalla Personalizar)

```sql
-- Diseños personalizados del BFD. proyecto_id null = preset reutilizable por empresa.
create table bfp_disenos (
  id            integer primary key autoincrement,
  proyecto_id   integer references bfp_proyectos(id) on delete cascade,
  nombre        text not null,              -- ej. "Institucional Valia"
  color_linea   text not null default '#000000',
  estilo_cuadro text not null default 'recto' check (estilo_cuadro in ('recto','redondeado','sombra')),
  fuente        text not null default 'Arial',
  color_fuente  text not null default '#000000',
  tamano_texto  text not null default 'auto'
);
```

Un proyecto usa el diseño por defecto (todos los defaults neutros) hasta que se le asigna un `bfp_disenos` (propio o preset). El parámetro `tamano_texto` solo admite `'auto'` en v1.0 (ajuste automático según densidad, DA-BFP-11).

**Notas:** la validación de dominio (longitudes, catálogos, formato de código, coherencia origen/destino según tipo, valores hex de color) se hace en el **Worker** (TypeScript), no en CHECK de SQL. Los códigos eliminados no se reutilizan (control documental del expediente).

### 4.3 API (Cloudflare Pages Functions / Worker REST)

- `GET/POST /api/proyectos` · `GET/PUT/DELETE /api/proyectos/:id`
- `GET/POST /api/proyectos/:id/bloques` · `PUT/DELETE /api/proyectos/:id/bloques/:codigo`
- `GET/POST /api/proyectos/:id/corrientes` · `PUT/DELETE /api/proyectos/:id/corrientes/:id`
- `GET/PUT /api/proyectos/:id/diseno` · `GET/POST /api/disenos` (presets) · `DELETE /api/disenos/:id`
- `GET /api/proyectos/:id/diagrama` → grafo resuelto (bloques con posición de columna, corrientes normalizadas a m³/d). **El motor de dibujo consume únicamente este endpoint.**
- `POST /api/proyectos/:id/verificar` → balance por bloque + checklist del Instructivo §8.1 (devuelve semáforo por bloque y por punto del checklist).
- La lógica de resolución, conversión de unidades y verificación vive en módulos puros `src/lib/bfpGraph.ts` y `src/lib/bfpUnits.ts` (compartidos con tests; mismo patrón que el motor de layout).

### 4.4 Acceso y seguridad (deliberadamente ligera — decisión del usuario)

- **Sin autenticación de usuarios en v1.0.** La app no captura datos personales.
- Token simple (`BFP_API_TOKEN`) como Bearer **solo si** el despliegue es público; si va en intranet o detrás de Zero Trust, no aplica.
- Validación de entradas en el Worker para evitar basura en la BD y payloads malformados; sin rate limiting ni auditoría en v1.0.

### 4.5 Despliegue

- **Cloudflare Pages** sirve el build con **Pages Functions** sobre **D1** (binding); dev local con `wrangler pages dev` (D1 emulado, CI reproducible).
- **R2** (opcional, fase P4): bucket `bfp-exports` para PNG con historial por versión.
- Dominio propio o `*.pages.dev`.

---

## 5. Reglas de negocio (RB-BFP)

Todas derivadas del Instructivo; son las que el equipo implementa y el qa-tester verifica:

| ID | Regla | Tipo |
|---|---|---|
| RB-BFP-1 | Un bloque es una etapa funcional, no un equipo: nombres por función (2–5 palabras). Varias unidades con la misma función = un solo bloque | Dura |
| RB-BFP-2 | Código único por proyecto: prefijo de categoría (CAP/ALM/PRE/PRO/TRA/EVA) + consecutivo de dos dígitos **por categoría**. Los códigos eliminados no se reutilizan | Dura |
| RB-BFP-3 | Cada bloque tiene **exactamente una** categoría 1–6; toda corriente tiene exactamente un tipo del catálogo §3 | Dura |
| RB-BFP-4 | **Unidad única en el diagrama: m³/d.** Los caudales capturados en otra unidad se convierten automáticamente (1 L/s = 86.4 m³/d) y se muestran ambos valores en la tabla | Dura |
| RB-BFP-5 | **Sin cifras no hay bloque:** toda corriente lleva caudal > 0; ningún bloque puede quedar sin entrada o sin salida declarada | Dura |
| RB-BFP-6 | **Balance por bloque:** Σ entradas = Σ salidas en m³/d. Diferencia <5% aceptada solo con `justificacion_balance`; ≥5% o sin justificación = bloque marcado en rojo y BFD bloqueado para exportar | Dura |
| RB-BFP-7 | Caudal estimado obliga a `metodo_estimacion` declarado (horas de bombeo × placa, llenados × capacidad, recibo del período). Un estimado y declarado es aceptable; uno inventado no | Dura |
| RB-BFP-8 | Convenciones de dibujo: entradas externas por el borde izquierdo; salidas del sistema por el derecho; pérdidas (evaporación/arrastre) hacia arriba; lodos y retiros hacia abajo | Dura |
| RB-BFP-9 | Recirculación y reuso: línea discontinua rotulada; la recirculación interna **no es entrada nueva y no se suma dos veces** al balance | Dura |
| RB-BFP-10 | Mezclas: nodo de mezcla y una sola flecha con la suma a partir del nodo. Derivaciones: bifurcación con el caudal de cada rama | Dura |
| RB-BFP-11 | **El último bloque del recorrido es siempre una evacuación** (EVA): si el diagrama termina en proceso, no muestra el agua que sale | Dura |
| RB-BFP-12 | El diagrama cabe en una página carta: si excede ~12 bloques, la app sugiere agrupar bloques de proceso que comparten entrada y salida — **nunca recortar información** (§4.2) | Dura |
| RB-BFP-13 | Control documental: cada BFD lleva título, planta, año base, unidad, versión, fecha y responsable; el Instructivo §3.7 exige actualizarlo cuando cambia el proceso | Dura |
| RB-BFP-14 | No se dibujan personas, energía, residuos sólidos, emisiones ni aguas pluviales no integradas; no se representa calidad del agua | Dura |
| RB-BFP-15 | El botón DIBUJAR BFD queda deshabilitado hasta que balance y checklist pasen sin errores rojos | Dura |
| RB-BFP-16 | El diagrama se genera siempre completo (auto-layout); el usuario no posiciona bloques | Dura |
| RB-BFP-17 | La personalización **nunca elimina la información obligatoria** del Instructivo: códigos, categorías, caudales y rotulados siempre se dibujan; el color nunca sustituye a un dato. Los colores por categoría de bloque se mantienen en todo diseño | Dura |
| RB-BFP-18 | Defaults de diseño: líneas **negras**, cuadros **rectos**, fuente **Arial**, texto **negro**, tamaño **automático**. Todo diseño no personalizado usa exactamente estos defaults | Dura |
| RB-BFP-19 | El BFD completo (encabezado, columnas, bloques, leyendas y pie) debe caber en la proporción de hoja carta horizontal; el tamaño del texto se ajusta automáticamente y tiene un mínimo legible (9 px lógicos) — por debajo, la app sugiere agrupar bloques (RB-BFP-12), jamás recorta información | Dura |

---

## 6. Motor de dibujo (BFD SVG)

### 6.1 Layout por columnas de categoría (Instructivo §3.6)

0. **Lienzo carta horizontal**: proporción fija 11 × 8.5 in (1056 × 816 px lógicos). El layout se escala dentro de este lienzo; el tamaño del texto se calcula automáticamente según la densidad (número de bloques y longitud de rotulados) con mínimo legible de 9 px lógicos (RB-BFP-19). En pantalla el lienzo se muestra con zoom/pan; la exportación respeta la proporción carta.
1. **Columnas fijas**: seis columnas etiquetadas 1·Captación … 6·Evacuación (encabezado de columna, como las Figuras 2–4 del Instructivo).
2. **Posición de bloques**: cada bloque en la columna de su categoría, apilado en orden de código con separación fija. La posición vertical se optimiza para acortar rutas (criterio: minimizar cruces; si hay empate, orden de código).
3. **Ruteo ortogonal** con reglas de borde según `tipo` de corriente:
   - `entrada_externa` → llega por el **borde izquierdo** del bloque destino (a cualquier columna), rotulada con caudal + procedencia ("Red municipal — 620 m³/d").
   - `salida_bloque` → sale por el borde derecho del origen, entra por el izquierdo del destino; etiqueta = caudal + código y nombre del destino si hay espacio.
   - `salida_sistema` → sale por el **borde derecho**, etiqueta caudal + destino ("Descarga cuerpo receptor — 342 m³/d").
   - `perdida_evap` → flecha **hacia arriba** del bloque ("Evaporación (pérdida) — 24 m³/d").
   - `retiro_lodos` → flecha **hacia abajo** ("Retiro a confinamiento — 20 m³/d").
   - `recirculacion` → **línea discontinua**, rotulada "recirculación/reuso"; conecta destino→origen.
4. **Mezclas y derivaciones** (RB-BFP-10): al detectar ≥2 corrientes internas con el mismo destino, dibujar nodo de mezcla previo al bloque y una sola flecha con la suma; al detectar una corriente interna con múltiples salidas, dibujar nodo de bifurcación con cada caudal.
5. **Anatomía del bloque** (Figura 1): cuadro con `codigo` (negrita, arriba-izquierda dentro) + `nombre_bloque` centrado + `descripcion_bloque`; sin equipos, válvulas ni instrumentos dentro; color por categoría (DA de paleta abajo); insignia de categoría solo si difiere del encabezado de columna.
6. **Panel de balance**: bajo cada bloque, la ecuación "300 = 180 + 96 + 24" con semáforo (✓ verde / ⚠ ámbar con justificación / ✗ rojo).
7. **Encabezado y pie**: título (`descripcion_proceso`), planta/empresa, año base, unidad, versión y fecha; pie "Caudales en m³/d".

### 6.2 Paletas

**Marca de la app (UI de SnapFlowH2O):** azul océano #0E4E8A, turquesa agua #23B5D3, esmeralda #1FA97A, antracita #2E3A46 (DA-BFP-9). Se usa en dashboard, pantallas, botones y manifiesto PWA — es la identidad de la herramienta, no del documento.

**Del diagrama (el BFD):** tonos distintos por categoría — el color distingue categorías, nunca áreas o equipos (§4.1) — más los parámetros personalizables del `bfp_disenos` activo (líneas, cuadros, fuente, color de fuente; defaults neutros RB-BFP-18). Contraste de texto ≥4.5:1 en toda combinación personalizada. La paleta por categoría se fija en P4 contra la identidad MD-OHI vigente.

### 6.3 Implementación técnica

- Componente React `DiagramCanvas` que construye el SVG a partir del grafo del endpoint `/api/proyectos/:id/diagrama` (previa verificación `/verificar`) **y del diseño activo** (`/diseno`, defaults si no existe).
- Layout en módulo puro `src/lib/bfpLayout.ts` (bloques+posiciones, rutas, nodos de mezcla/bifurcación, cálculo de tamaño de texto automático, inyección de parámetros de diseño): funciones puras, sin DOM, totalmente unit-testeable.
- Zoom y pan solo como ayuda de visualización; no alteran el layout.

---

## 7. Exportación PNG

1. Serializar el SVG completo del BFD (encabezado, columnas, bloques, pie) con estilos inline.
2. Dibujar en `<canvas>` a escala 2× sobre el lienzo carta horizontal (2112 × 1632 px de salida).
3. `canvas.toBlob('image/png')` → descarga `{empresa}_BFD_{anio_base}_v{version}.png`, lista para imprimir en carta horizontal.
4. **Opcional P4**: además subir a bucket R2 y registrar historial por versión.

La serialización SVG→canvas es determinista (sin dependencias de captura DOM). El Instructivo §3.7 pide entregar también **PDF y formato editable**: ambos van al roadmap (§9) — el JSON del proyecto ya sirve como formato editable desde v1.0.

---

## 8. Arquitectura de la interfaz

```
/                     Lista de proyectos BFD (crear / abrir / duplicar / eliminar)
/nuevo                Paso 1: datos generales
/editar/:id/bloques   Paso 2: tabla de bloques
/editar/:id/corrientes Paso 3: tabla de corrientes (conversión de unidad en línea)
/personalizar/:id     Paso 4: Personalizar diseño (vista previa en vivo, presets por empresa)
/diagrama/:id         Paso 5–6: BFD generado + panel de balance + checklist + EXPORTAR
```

Componentes clave: `ProjectForm`, `BlocksTable` (código autogenerado, catálogo de categorías), `StreamsTable` (conversión m³/d en línea, método de estimación condicional), `DesignPanel` (personalización con preview), `DiagramCanvas`, `BalancePanel`, `ChecklistPanel`, `ExportButton`. Marca: logotipo SnapFlowH2O en el dashboard y el encabezado de cada pantalla. Cola offline opcional con Dexie (sincroniza al reconectar).

---

## 9. Hoja de ruta (post-v1.0)

1. **PDF y SVG** como entregables del §3.7 del Instructivo (PDF para lectura/archivo; JSON ya es el formato editable).
2. **Plantilla de Excel** con las dos tablas (bloques/corrientes) para captura en campo e importación.
3. **Sugerencias IIH/BHE:** autocompletar `nombre_bloque` con activos del IIH y contrastar caudales con el BHE por código de bloque.
4. **Vista de desviaciones:** comparar dos versiones del BFD de la misma planta.
5. **Integración HIDRIA-ECT** cuando la plataforma madure: el BFD como documento más del expediente del diagnóstico (nunca antes de la fase piloto).

---

## 10. Plan de fases de programación

Misma disciplina que los proyectos anteriores del equipo: fases cerradas con reporte, suspensión al terminar y espera de autorización expresa para la siguiente. Sin límite de tiempo por fase.

| Fase | Nombre | Contenido | Criterio de salida |
|---|---|---|---|
| **P0** | Scaffold + referencia | Repo público `hidria-bfp`, ruleset proteccion-main, scaffold React+TS+Vite+Tailwind+PWA, D1 `bfp-db` (migración §4.2) + Pages Functions con bindings, CI (build, lint, d1-tests, e2e), **(opcional)** REA sobre draw.io Desktop (Apache 2.0) — evidencia por función | CI verde; `wrangler pages dev` levanta app+D1; smoke test; reporte P0 |
| **P1** | Modelo de datos + tablas | Migración D1 (§4.2), API REST §4.3 (guardado atómico, códigos por categoría sin reuso), `bfpUnits.ts` (conversión a m³/d), `bfpGraph.ts` (resolución de grafo, balance RB-BFP-6, checklist §8.1); UI: formulario de datos generales + `BlocksTable` + `StreamsTable` con validación en línea | Tests Worker/D1 ≥ 30; E2E flujo tablas; reporte P1 |
| **P2** | Motor de dibujo + personalización | `bfpLayout.ts`: seis columnas por categoría, lienzo carta horizontal con texto de tamaño automático (RB-BFP-19), rutas ortogonales con convenciones de borde (RB-BFP-8), mezclas/derivaciones (RB-BFP-10), recirculación discontinua (RB-BFP-9), inyección de parámetros de diseño (color líneas, estilo cuadro, fuente/color fuente; defaults RB-BFP-18); `DiagramCanvas` SVG + `DesignPanel` con vista previa en vivo; marca SnapFlowH2O en UI (logo en dashboard y pantallas, manifiesto PWA) | Layout unit-tested; E2E "tablas → personalizar → BFD" con el Ejemplo 1 del Instructivo; reporte P2 |
| **P3** | Verificación + exportación | `POST /verificar` completo, `BalancePanel`, `ChecklistPanel` con semáforo, RB-BFP-15 (bloqueo de exportar con rojos), EXPORTAR PNG 2× con nombre y versión | E2E exportación; PNG verificado; reporte P3 |
| **P4** | Cierre | PWA instalable con nombre e icono SnapFlowH2O, paletas finales (marca + categorías), presets `bfp_disenos`, subida opcional a R2, dump/export JSON, documentación, checklist de aceptación §11.3 | Aceptación final; reporte P4 |

**Ingeniería inversa (P0, opcional):** funciones a estudiar en draw.io Desktop: render de canvas, conectores ortogonales, serialización del grafo, exportación SVG/PNG. Implementación propia; evidencia verificable por función (DA-BFP-8).

**Marca:** logotipo horizontal oficial `Logotipo_SnapFlowH2O.png` (Nano Banana, aprobado por el responsable 2026-12-08) con sus dos variantes ya generadas: `SnapFlowH2O-logo-transparente.png` (mismo lockup, fondo transparente, subíndice "2" con aire) y `SnapFlowH2O-icono-512.png` (solo la gota, cuadrada, con márgenes para máscaras de icono). Los tres archivos se colocan en `public/` y `public/icons/`, el manifiesto PWA usa el nombre "SnapFlowH2O" con el icono, y el logo horizontal aparece en el dashboard y encabezados de pantalla.

---

## 11. Prompts para el equipo DSH (bfp_coding_team)

### 11.1 Prompt de arranque — Fase P0 (supervisor)

```text
Eres el supervisor del equipo bfp_coding_team. Inicia la FASE P0 del proyecto
"App BFD MD-OHI" según el documento rector Arquitectura_BFP_OHI.md v2.0 (colócalo
en docs/00 del workspace). Alcance de esta fase SOLAMENTE:
1. Crear el repo público "hidria-bfp" con ruleset proteccion-main (sin force push,
   sin bypass; checks: build, lint, d1-tests, e2e).
2. Scaffold: React 18 + TypeScript + Vite + Tailwind + PWA, repo limpio, CI verde. Nombre
   comercial de la app: SnapFlowH2O (manifiesto PWA, títulos). Coloca los activos de marca
   entregados (SnapFlowH2O-logo.png en public/ para el dashboard y pantallas,
   SnapFlowH2O-icono.png como icono PWA 512/192 con fondo adecuado para máscaras).
3. Backend Cloudflare: base D1 nueva "bfp-db" (migración docs/00 §4.2: bfp_proyectos,
   bfp_bloques, bfp_corrientes), Pages Functions con bindings. TOTALMENTE independiente:
   no tocar Supabase, hidria-ect ni hidria-kanban. Seguridad ligera según §4.4
   (sin auth de usuarios; BFP_API_TOKEN opcional vía variable de entorno).
4. SMOKE TEST: script reproducible (cubierto por d1-tests) que crea un proyecto con
   empresa "Industria Química Ejemplo", año base 2026, inserta 2 bloques (CAP-01,
   ALM-01) y 2 corrientes vía API, y verifica persistencia y conversión a m3/d.
5. OPCIONAL — REA: si existe el plugin REA, ingeniería inversa dirigida sobre
   draw.io Desktop (Apache 2.0) limitada a: render de canvas, conectores
   ortogonales, serialización del grafo, exportación SVG/PNG. Evidencia por función;
   PROHIBIDO copiar código decompilado; hallazgos en docs/00/REA-findings.md.
Al terminar: CI 4/4 verde en main, emite reports/coding_team_report01.md
(estructura: resumen, evidencias, ADR, hallazgos REA, simplificaciones, riesgos,
pendientes) y SUSPENDE. No inicies P1 sin autorización explícita.
Modelo: DeepSeek-V4.1-Flash-1017. Invariables: CI verde antes de mergear, nunca
secretos en prompts ni repo, reporte honesto.
```

### 11.2 Prompt de fase genérico — P1 a P4

```text
Equipo bfp_coding_team: autorizada la FASE P{n} del proyecto App BFD MD-OHI según
Arquitectura_BFP_OHI.md v2.0, sección 10. Lee docs/00 y los reportes anteriores.
Alcance EXCLUSIVO de P{n}: {contenido de la fase}. Requisitos: decisiones
vinculantes en ADR ante ambigüedad (ante discrepancia con el contenido/dibujo,
manda el Instructivo SRHDS citado en docs/00); tests antes que implementación
visible (tests Worker/D1 contra D1 emulado, unitarias para bfpUnits/bfpGraph/
bfpLayout, E2E con los ejemplos del Instructivo); reglas RB-BFP-1..16 como check
de aceptación; sin límite de tiempo. Al cerrar: reporte de fase con evidencias y
SUSPENDE hasta nueva autorización.
```

**Contenido por fase** (para el placeholder `{contenido}`):

- **P1:** "Migración D1 §4.2; API REST §4.3 (guardado atómico, códigos CAP/ALM/PRE/PRO/TRA/EVA + consecutivo por categoría sin reuso, borrado en cascada de corrientes); bfpUnits.ts (catálogo de unidades y conversión a m³/d, 1 L/s = 86.4); bfpGraph.ts (grafo, balance por bloque RB-BFP-6, checklist §8.1 del Instructivo); UI: formulario de datos generales (empresa, año base, período, unidad default m³/d, frontera, responsable), BlocksTable con código autogenerado, StreamsTable con conversión en línea y método de estimación condicional a `es_estimado`."
- **P2:** "bfpLayout.ts: seis columnas 1·Captación…6·Evacuación sobre lienzo carta horizontal, bloques apilados por código con optimización anti-cruces, tamaño de texto automático según densidad (mínimo 9px lógicos), rutas ortogonales con convenciones de borde (entradas izquierda, salidas sistema derecha, pérdidas arriba, lodos abajo, recirculación discontinua), nodos de mezcla (suma) y bifurcación (cada ruta), inyección de diseño (color de líneas, estilo de cuadro, fuente y color de fuente; defaults negro/Arial/recto/auto); DiagramCanvas SVG + DesignPanel con vista previa en vivo; marca SnapFlowH2O (logo en dashboard y pantallas). Fixture obligatorio: Ejemplo 1 del Instructivo (industria química, 10 bloques, 800 m³/d)."
- **P3:** "POST /verificar completo con semáforo por bloque y por punto del checklist §8.1; BalancePanel y ChecklistPanel en UI; RB-BFP-15 (exportar bloqueado con rojos, ámbar requiere justificacion_balance); EXPORTAR PNG 2× con nombre {empresa}_BFD_{anio_base}_v{version}.png. E2E que abra el PNG y verifique contenido no vacío."
- **P4:** "PWA instalable, paleta institucional (rojo vino SRHDS, tonos por categoría, contraste ≥4.5:1) validada contra identidad MD-OHI, subida opcional a R2 con historial por versión, export JSON del proyecto (formato editable §3.7), documentación docs/00 completa, checklist §11.3 y reporte de cierre."

### 11.3 Checklist de aceptación final (P4)

- [ ] Crear proyecto con los datos generales completos (año base, período, frontera, responsable).
- [ ] Reproducir **los tres ejemplos del Instructivo** (industria química 800 m³/d, maquiladora 640 m³/d, central termoeléctrica 9,850 m³/d): el BFD generado coincide con las Figuras 2–4.
- [ ] Códigos autogenerados correctos por categoría (PRO-01, PRO-02…), sin reuso tras eliminación.
- [ ] Conversión de unidades en línea (captura en L/s → dibujo en m³/d).
- [ ] Balance por bloque con semáforo; diferencia <5% exige justificación; ≥5% bloquea exportar.
- [ ] Caudal estimado sin método de estimación es rechazado.
- [ ] Convenciones visibles: pérdidas arriba, lodos abajo, entradas izquierda, salidas derecha, recirculación discontinua, último bloque EVA.
- [ ] EXPORTAR descarga PNG completo a 2× (2112×1632 px, proporción carta horizontal) con nombre y versión correctos.
- [ ] Pantalla Personalizar: cambiar color de líneas/fuente y estilo de cuadro actualiza la vista previa; defaults = negro/Arial/recto; el resultado se persiste y reaparece al reabrir el proyecto.
- [ ] Diseño personalizado extremo (p. ej. fuente Georgia, líneas azules) nunca oculta códigos, categorías ni caudales (RB-BFP-17).
- [ ] Con el Ejemplo 1 completo, todo el BFD cabe en el lienzo carta horizontal sin solapamientos.
- [ ] Logotipo visible en dashboard y encabezado de pantallas; PWA instalable muestra nombre e icono SnapFlowH2O.
- [ ] Tests Worker/D1, unitarias y E2E en verde; CI ≥ 4 checks; sin secretos en repo.

---

## 12. Plan de pruebas (resumen — el detalle va en Plan-de-Pruebas aparte)

| Suite | Tipo | Área | Mínimo |
|---|---|---|---|
| T-BFP-01 | Worker/D1 (node:test + miniflare) | Migración, constraints, CRUD proyectos/bloques/corrientes | 15 tests |
| T-BFP-02 | Worker/D1 | bfpUnits (conversión, redondeo) y bfpGraph (grafo, balance, cascada) | 15 tests |
| T-BFP-03 | Unitarias (Vitest) | bfpLayout: columnas, anti-cruces, convenciones de borde, mezclas/bifurcaciones, recirculación, auto-fit de texto a lienzo carta, inyección de parámetros de diseño (defaults y personalizados) | 25 tests |
| E2E-BFP-01..10 | Playwright | flujo completo + los tres ejemplos del Instructivo como fixtures | 10 escenarios |

**Gate de fase:** tests Worker/D1 + unitarias + E2E en verde antes de reportar cierre.

---

## 13. Gobierno, suspensiones y riesgos

- **Gobierno:** patrón TEAM.md (supervisor, arquitecto-d1, dev-frontend, dev-worker, qa-tester, revisor-especificaciones, devops). Cuórum especificación+QA antes de merge; squash solo por el supervisor; control por auditoría de reportes.
- **Suspensión:** el equipo congela al cerrar cada fase y pide autorización expresa.
- **PARO:** secretos en repo/prompts, intento de usar Supabase o recursos de HIDRIA, o ambigüedad que comprometa integridad. Reportar y esperar.
- **Riesgos principales:** (1) rutas con muchas ramificaciones (mitigación: fixtures de los tres ejemplos del Instructivo); (2) ambigüedad entre Instructivo y esta arquitectura (mitigación: manda el Instructivo, DA-BFP-1); (3) duplicación de esfuerzo si HIDRIA-ECT integra el BFD después (mitigación: aislamiento + export JSON de migración).
