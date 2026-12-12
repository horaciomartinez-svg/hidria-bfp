# Contrato de API y layout — Fase P2 (SnapFlowH2O / BFD MD-OHI)

**Estado:** vinculante para P2 · **Fecha:** 2026-12-12 · **Decisor:** supervisor
**Base:** `docs/00/Arquitectura_BFP_OHI.md` v2.1 §3 Paso 4, §4.2b, §4.3, §6, §7, §8 · `docs/00/Instructivo-BFD-SRHDS.pdf` Figuras 1–4 · `docs/00/ADR/ADR-009-layout-canvas-personalizacion-p2.md`.
**Compatibilidad:** todas las rutas P0/P1 se conservan. P2 añade `GET/PUT /api/proyectos/:id/diseno`; no toca `bfp_proyectos`, `bfp_bloques`, `bfp_corrientes`, `bfp_contadores_codigo` ni `bfp_codigos_historicos`.

## 1. Diseño personalizado — parámetros (DA-BFP-10)

```ts
export type EstiloCuadro = "recto" | "redondeado" | "sombra";
export type FuenteDiseno =
  | "Arial" | "Helvetica" | "Calibri" | "Times New Roman" | "Georgia" | "Liberation Sans";

export interface ParametrosDiseno {
  color_linea: string;      // #RRGGBB (hex) — default "#000000"
  estilo_cuadro: EstiloCuadro;   // default "recto"
  fuente: FuenteDiseno;          // default "Arial"
  color_fuente: string;     // #RRGGBB (hex) — default "#000000"
  tamano_texto: "auto";     // v1.0: solo "auto" (RB-BFP-19 / DA-BFP-11)
}

export const DISENO_POR_DEFECTO: ParametrosDiseno = {
  color_linea: "#000000",
  estilo_cuadro: "recto",
  fuente: "Arial",
  color_fuente: "#000000",
  tamano_texto: "auto",
};
```

La **paleta por categoría** (relleno/borde/encabezado de columna) la fija la app y **no** es
personalizable: el color distingue categorías y nunca sustituye información (RB-BFP-17). La
personalización solo controla líneas, estilo de cuadro, fuente y color de fuente; el tamaño del texto
es automático.

### 1.1 Rutas

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/proyectos/:id/diseno` | `200 {"diseno": ParametrosDiseno, "guardado": boolean}`. Si no hay fila, devuelve los defaults con `guardado:false`. `404` si el proyecto no existe |
| PUT | `/api/proyectos/:id/diseno` | Cuerpo `ParametrosDiseno` (completo) → `200 {"diseno": ParametrosDiseno, "guardado": true, "actualizado_en": "<iso/texto>"}`; valida y hace upsert por proyecto. `400 datos_invalidos`, `404` |

Validaciones P2: `color_linea`/`color_fuente` cumplen `^#[0-9a-fA-F]{6}$`; `estilo_cuadro` y `fuente` en
catálogo; `tamano_texto === "auto"`. Los campos son obligatorios en el PUT (no actualización parcial).
Seguridad ligera sin cambios. Un proyecto tiene como máximo un diseño (UNIQUE por `proyecto_id`).

## 2. Contrato de `src/lib/bfpLayout.ts` (módulo puro)

Módulo TypeScript **puro** (sin DOM, sin Node, sin Cloudflare), consumido por `DiagramCanvas`, la pantalla
de personalización y los tests unitarios. Entrada: proyecto, bloques, corrientes y diseño; salida: geometría
lista para pintar.

```ts
export interface ProyectoLayout {
  empresa: string;
  planta: string | null;
  descripcion_proceso: string;
  anio_base: number;
  periodo: string;
  unidad: string;         // unidad de captura (el lienzo rotula m³/d)
  version: number;
  responsable: string | null;
}

export interface PuntoLayout { x: number; y: number }

export interface ColumnaLayout {
  categoria: number;      // 1..6
  nombre: string;         // Captación … Evacuación
  x: number;              // borde izquierdo
  ancho: number;
  etiqueta: string;       // "1 · Captación"
}

export interface BloqueLayout {
  codigo: string;
  nombre_bloque: string;
  cat_bloque: number;
  x: number; y: number; ancho: number; alto: number;
  rx: number;             // 0 recto; >0 redondeado
  sombra: boolean;
  fill: string; stroke: string;
  fontSize: number;       // >= 9 (RB-BFP-19)
  nombreLineas: string[]; // nombre partido en líneas
}

export interface EtiquetaLayout {
  texto: string;          // una línea completa (por accesibilidad/tests)
  lineas: string[];
  x: number; y: number;
  anchor: "start" | "middle" | "end";
  fontSize: number;
}

export interface CorrienteLayout {
  id: number;
  tipo: string;
  puntos: PuntoLayout[];  // polilínea ortogonal (segmentos H o V)
  dashed: boolean;        // true solo para recirculacion
  etiqueta: EtiquetaLayout;
  color: string;          // color_linea del diseño
}

export interface LayoutBFD {
  ancho: 1056;            // lienzo carta horizontal (DA-BFP-11)
  alto: 816;
  encabezado: {
    titulo: string;
    lineasMeta: string[];
    fontFamily: string;
    colorTexto: string;
    fontSize: number;
  };
  columnas: ColumnaLayout[];
  bloques: BloqueLayout[];
  corrientes: CorrienteLayout[];
  pie: string;            // "Caudales en m³/d"
  diseno: ParametrosDiseno;
}

export function disenoEfectivo(parcial?: Partial<ParametrosDiseno>): ParametrosDiseno;

export function calcularLayout(entrada: {
  proyecto: ProyectoLayout;
  bloques: readonly BloqueBFD[];       // de src/lib/bfpGraph.ts
  corrientes: readonly CorrienteBFD[]; // de src/lib/bfpGraph.ts
  diseno?: Partial<ParametrosDiseno>;
  fecha?: string;                      // fecha de emisión (default: hoy es-ES)
}): LayoutBFD;
```

### 2.1 Reglas geométricas obligatorias

- Lienzo **1056 × 816** exactos; márgenes internos; encabezado con título, empresa/planta, año base,
  unidad **m³/d**, versión, fecha, período y responsable (RB-BFP-13); pie «Caudales en m³/d».
- **Seis columnas** iguales de izquierda a derecha: 1 Captación, 2 Almacenamiento, 3 Pretratamiento,
  4 Proceso, 5 Tratamiento, 6 Evacuación; cada bloque en la columna de su categoría, apilado en orden de
  código; sin solapamientos entre bloques.
- **Rutas ortogonales** (`puntos` con segmentos exclusivamente horizontales o verticales):
  - `entrada_externa`: desde el borde izquierdo del lienzo hasta el borde izquierdo del bloque destino.
  - `salida_bloque`: borde derecho del origen → canal entre columnas → borde izquierdo del destino.
  - `salida_sistema`: borde derecho del bloque (EVA, o producto por A-02b) → borde derecho del lienzo.
  - `perdida_evap`: borde superior del bloque → hacia arriba (flecha hacia la atmósfera).
  - `retiro_lodos`: borde inferior del bloque (EVA) → hacia abajo.
  - `recirculacion`: línea **discontinua** (`dashed: true`), rotulada como recirculación/reúso; nunca se
    cuenta como entrada nueva del sistema (RB-BFP-9). Se dibuja desde el bloque origen al destino en el
    sentido de flujo del registro.
- **Etiquetado automático**: cada bloque muestra `codigo` y `nombre_bloque`; cada corriente lleva su
  etiqueta con el caudal en m³/d y, según R-7, `origen_texto` (entradas externas) o `destino_texto`
  (salidas del sistema, pérdidas y retiros). Las etiquetas no pueden quedar fuera del lienzo.
- Texto **tamaño automático** según densidad; mínimo 9 px lógicos (RB-BFP-19); si no cabe, reducir tamaño
  antes que recortar información.
- **Sin drag-and-drop**: el layout es determinista y se regenera siempre desde las tablas (RB-BFP-16);
  misma entrada → mismo `LayoutBFD`.

## 3. Personalización (UI) y alcance

- Pantalla `/personalizar/:id` entre captura y dibujo, con vista previa en vivo del BFD y controles de
  `color_linea`, `estilo_cuadro`, `fuente`, `color_fuente`; «tamaño automático» fijo. Botones: Guardar,
  Restablecer defaults, Ir al diagrama.
- Pantalla `/diagrama/:id` renderiza el BFD en SVG propio (sin librerías de diagramación) a partir de
  `/api/proyectos/:id` (bloques/corrientes) + `/diseno` + `bfpLayout`.
- La marca SnapFlowH2O permanece en el encabezado de todas las pantallas; el lienzo del BFD es el
  documento (neutro según Instructivo) y no lleva publicidad.

## 4. Fuera de alcance P2 (P3/P4)

`POST /verificar` completo con checklist §8.1 (P3), BalancePanel/ChecklistPanel, candado RB-BFP-15,
exportación PNG/PDF/JSON y tabla por bloque (P3), R2/despliegue/presets de empresa (P4). No se implementa
drag-and-drop ni edición manual de posiciones.
