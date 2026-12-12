import { memo } from 'react'
import {
  COLOR_BANDA_COLUMNA,
  GEOMETRIA_LIENZO,
  type CorrienteLayout,
  type LayoutBFD,
  type PuntoLayout,
} from '../lib/bfpLayout'

/**
 * DiagramCanvas — pinta un `LayoutBFD` con SVG propio (sin librerías de
 * diagramación, DA-BFP-4 / ADR-009 L4).
 *
 * - Aplica el diseño activo: color de líneas, estilo de cuadro
 *   (recto/redondeado/sombra), fuente y color de fuente.
 * - Flechas y punteros propios; `stroke-dasharray` para recirculación.
 * - Responsive: el SVG escala al ancho del contenedor sin perder la
 *   proporción carta horizontal (1056 × 816).
 * - Atributos estables para E2E: `data-testid="bfd-svg"`, `data-codigo`,
 *   `data-cat`, `data-tipo-corriente`, `data-corriente-id`.
 * - Sin drag-and-drop ni edición: es una proyección de las tablas (RB-BFP-16).
 */

const FUENTE_FALLBACK = 'Arial, Helvetica, sans-serif'

function familiaFuente(fuente: string): string {
  return `${fuente}, ${FUENTE_FALLBACK}`
}

/** Puntero de flecha calculado a mano para no depender de `<marker>`. */
function puntaFlecha(anterior: PuntoLayout, fin: PuntoLayout): string {
  const dx = fin.x - anterior.x
  const dy = fin.y - anterior.y
  const longitud = Math.hypot(dx, dy) || 1
  const ux = dx / longitud
  const uy = dy / longitud
  const largo = 8
  const medioAncho = 3.6
  const baseX = fin.x - ux * largo
  const baseY = fin.y - uy * largo
  const px = -uy * medioAncho
  const py = ux * medioAncho
  const puntos = [
    `${fin.x},${fin.y}`,
    `${baseX + px},${baseY + py}`,
    `${baseX - px},${baseY - py}`,
  ].join(' ')
  return puntos
}

function LineasTexto({
  lineas,
  x,
  y,
  anchor,
  fontSize,
  lineHeight,
  fontFamily,
  fill,
  weight,
  corrienteId,
  halo = false,
}: {
  lineas: readonly string[]
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  fontSize: number
  lineHeight: number
  fontFamily: string
  fill: string
  weight?: number
  /** Para evidencia/E2E: identifica la corriente dueña de la etiqueta. */
  corrienteId?: number
  /** Halo blanco de seguridad en rótulos sobre líneas (H-01). */
  halo?: boolean
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontFamily={fontFamily}
      fontSize={fontSize}
      fill={fill}
      fontWeight={weight}
      data-corriente-id={corrienteId}
      stroke={halo ? '#FFFFFF' : undefined}
      strokeWidth={halo ? 3 : undefined}
      strokeLinejoin={halo ? 'round' : undefined}
      paintOrder={halo ? 'stroke' : undefined}
    >
      {lineas.map((linea, indice) => (
        <tspan
          key={`${indice}-${linea}`}
          x={x}
          dy={indice === 0 ? 0 : lineHeight}
        >
          {linea}
        </tspan>
      ))}
    </text>
  )
}

function CorrienteSvg({
  corriente,
  fuente,
  colorTexto,
}: {
  corriente: CorrienteLayout
  fuente: string
  colorTexto: string
}) {
  const puntos = corriente.puntos
  const textoPuntos = puntos.map((punto) => `${punto.x},${punto.y}`).join(' ')
  const ultimo = puntos[puntos.length - 1]
  const anterior = puntos[puntos.length - 2]
  const lineHeight = corriente.etiqueta.fontSize * 1.25

  return (
    <g
      data-tipo-corriente={corriente.tipo}
      data-corriente-id={corriente.id}
      data-dashed={corriente.dashed ? 'true' : 'false'}
    >
      <polyline
        points={textoPuntos}
        data-corriente-id={corriente.id}
        fill="none"
        stroke={corriente.color}
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={corriente.dashed ? '7 4' : undefined}
        vectorEffect="non-scaling-stroke"
      />
      {ultimo !== undefined && anterior !== undefined ? (
        <polygon
          points={puntaFlecha(anterior, ultimo)}
          fill={corriente.color}
        />
      ) : null}
      <LineasTexto
        lineas={corriente.etiqueta.lineas}
        x={corriente.etiqueta.x}
        y={corriente.etiqueta.y}
        anchor={corriente.etiqueta.anchor}
        fontSize={corriente.etiqueta.fontSize}
        lineHeight={lineHeight}
        fontFamily={familiaFuente(fuente)}
        fill={colorTexto}
        corrienteId={corriente.id}
        halo
      />
    </g>
  )
}

export const DiagramCanvas = memo(function DiagramCanvas({
  layout,
  className = '',
  descripcion,
}: {
  layout: LayoutBFD
  className?: string
  descripcion?: string
}) {
  const { encabezado, diseno } = layout
  const familia = familiaFuente(diseno.fuente)
  const fontTitulo = encabezado.fontSize + 5
  const fontBanda = Math.max(9, encabezado.fontSize - 1)
  const fontPie = Math.max(9, encabezado.fontSize - 1)

  return (
    <div className={`w-full overflow-x-auto ${className}`}>
      <svg
        data-testid="bfd-svg"
        viewBox={`0 0 ${layout.ancho} ${layout.alto}`}
        width="100%"
        role="img"
        aria-labelledby="bfd-titulo bfd-descripcion"
        preserveAspectRatio="xMidYMid meet"
        className="block h-auto w-full min-w-[720px] bg-white"
      >
        <title id="bfd-titulo">
          {encabezado.titulo} — Diagrama de Bloques de Agua
        </title>
        <desc id="bfd-descripcion">
          {descripcion ??
            'Diagrama de Bloques de Agua con seis columnas de categoría, bloques y corrientes rotuladas en m³/d.'}
        </desc>

        <defs>
          <filter id="bfd-sombra" x="-8%" y="-8%" width="116%" height="120%">
            <feDropShadow dx="1.5" dy="2" stdDeviation="1.6" floodOpacity="0.28" />
          </filter>
        </defs>

        {/* Fondo del documento */}
        <rect x={0} y={0} width={layout.ancho} height={layout.alto} fill="#FFFFFF" />

        {/* Encabezado documental RB-BFP-13 */}
        <g data-testid="bfd-encabezado">
          <text
            x={GEOMETRIA_LIENZO.margen}
            y={GEOMETRIA_LIENZO.tituloY}
            fontFamily={familia}
            fontSize={fontTitulo}
            fontWeight={700}
            fill={encabezado.colorTexto}
          >
            {encabezado.titulo}
          </text>
          <LineasTexto
            lineas={encabezado.lineasMeta}
            x={GEOMETRIA_LIENZO.margen}
            y={GEOMETRIA_LIENZO.metaY}
            anchor="start"
            fontSize={encabezado.fontSize}
            lineHeight={GEOMETRIA_LIENZO.lineaMeta}
            fontFamily={familia}
            fill={encabezado.colorTexto}
          />
        </g>

        {/* Barras de encabezado de las seis columnas */}
        <g data-testid="bfd-columnas">
          {layout.columnas.map((columna) => (
            <g key={columna.categoria} data-categoria={columna.categoria}>
              <rect
                x={columna.x + 1}
                y={GEOMETRIA_LIENZO.bandaY}
                width={columna.ancho - 2}
                height={GEOMETRIA_LIENZO.bandaAlto}
                rx={2}
                fill={COLOR_BANDA_COLUMNA}
              />
              <text
                x={columna.x + columna.ancho / 2}
                y={GEOMETRIA_LIENZO.bandaY + 17}
                textAnchor="middle"
                fontFamily={familia}
                fontSize={fontBanda}
                fontWeight={700}
                fill="#FFFFFF"
              >
                {columna.etiqueta}
              </text>
            </g>
          ))}
        </g>

        {/* Bloques por categoría */}
        <g data-testid="bfd-bloques">
          {layout.bloques.map((bloque) => {
            const lineHeight = bloque.fontSize * 1.2
            const altoTexto = bloque.nombreLineas.length * lineHeight
            const inicioNombre =
              bloque.y + 20 + Math.max(0, (bloque.alto - 20 - altoTexto) / 2) + bloque.fontSize
            return (
              <g
                key={bloque.codigo}
                data-codigo={bloque.codigo}
                data-cat={bloque.cat_bloque}
                data-testid={`bfd-bloque-${bloque.codigo}`}
              >
                <rect
                  x={bloque.x}
                  y={bloque.y}
                  width={bloque.ancho}
                  height={bloque.alto}
                  rx={bloque.rx}
                  fill={bloque.fill}
                  stroke={bloque.stroke}
                  strokeWidth={1.5}
                  filter={bloque.sombra ? 'url(#bfd-sombra)' : undefined}
                />
                <text
                  x={bloque.x + 6}
                  y={bloque.y + 14}
                  fontFamily={familia}
                  fontSize={bloque.fontSize}
                  fontWeight={700}
                  fill={diseno.color_fuente}
                >
                  {bloque.codigo}
                </text>
                <LineasTexto
                  lineas={bloque.nombreLineas}
                  x={bloque.x + bloque.ancho / 2}
                  y={inicioNombre}
                  anchor="middle"
                  fontSize={bloque.fontSize}
                  lineHeight={lineHeight}
                  fontFamily={familia}
                  fill={diseno.color_fuente}
                />
              </g>
            )
          })}
        </g>

        {/* Corrientes: rutas ortogonales, flechas y etiquetas */}
        <g data-testid="bfd-corrientes">
          {layout.corrientes.map((corriente) => (
            <CorrienteSvg
              key={corriente.id}
              corriente={corriente}
              fuente={diseno.fuente}
              colorTexto={diseno.color_fuente}
            />
          ))}
        </g>

        {/* Pie del documento */}
        <text
          data-testid="bfd-pie"
          x={layout.ancho / 2}
          y={GEOMETRIA_LIENZO.pieY}
          textAnchor="middle"
          fontFamily={familia}
          fontSize={fontPie}
          fill={diseno.color_fuente}
        >
          {layout.pie}
        </text>
      </svg>
    </div>
  )
})

export default DiagramCanvas
