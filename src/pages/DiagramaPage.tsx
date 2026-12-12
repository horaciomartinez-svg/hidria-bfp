import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  mensajeDeError,
  obtenerDiseno,
  obtenerProyecto,
  type ProyectoCompleto,
} from '../lib/api'
import {
  calcularLayout,
  DISENO_POR_DEFECTO,
  disenoEfectivo,
  PALETA_CATEGORIA,
  type ParametrosDiseno,
} from '../lib/bfpLayout'
import { NOMBRE_COLUMNA } from '../lib/bfpGraph'
import { DiagramCanvas } from '../components/DiagramCanvas'
import { ProjectSteps } from '../components/ProjectSteps'
import { Aviso, Badge, Cargando, EstadoError } from '../components/ui'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; datos: ProyectoCompleto; disenoGuardado: boolean }
  | { tipo: 'error'; mensaje: string }

/**
 * `/diagrama/:id` — Paso 5: render del BFD (SVG propio) desde las tablas y el
 * diseño guardado (ADR-009 L5). En P2 no hay exportación ni checklist (P3).
 */
export default function DiagramaPage() {
  const { id } = useParams<{ id: string }>()
  const proyectoId = Number(id)
  const idValido = Number.isInteger(proyectoId) && proyectoId > 0

  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [diseno, setDiseno] = useState<ParametrosDiseno>({ ...DISENO_POR_DEFECTO })
  const [intento, setIntento] = useState(0)
  const [avisoDiseno, setAvisoDiseno] = useState<string | null>(null)

  const recargar = useCallback(() => {
    setIntento((anterior) => anterior + 1)
  }, [])

  useEffect(() => {
    if (!idValido) {
      setEstado({
        tipo: 'error',
        mensaje: 'El identificador del proyecto no es válido.',
      })
      return
    }
    let activo = true
    setEstado({ tipo: 'cargando' })

    void (async () => {
      try {
        const datos = await obtenerProyecto(proyectoId)
        if (!activo) return
        let disenoInicial: ParametrosDiseno = { ...DISENO_POR_DEFECTO }
        let disenoGuardado = false
        try {
          const respuesta = await obtenerDiseno(proyectoId)
          disenoInicial = disenoEfectivo(respuesta.diseno)
          disenoGuardado = respuesta.guardado
          setAvisoDiseno(null)
        } catch (errorDiseno) {
          if (!activo) return
          setAvisoDiseno(
            `No se pudo cargar el diseño guardado (${mensajeDeError(errorDiseno)}). ` +
              'Se usa el diseño por defecto.',
          )
        }
        if (!activo) return
        setDiseno(disenoInicial)
        setEstado({ tipo: 'listo', datos, disenoGuardado })
      } catch (error) {
        if (activo) setEstado({ tipo: 'error', mensaje: mensajeDeError(error) })
      }
    })()

    return () => {
      activo = false
    }
  }, [idValido, proyectoId, intento])

  const layout = useMemo(() => {
    if (estado.tipo !== 'listo') return null
    return calcularLayout({
      proyecto: estado.datos.proyecto,
      bloques: estado.datos.bloques,
      corrientes: estado.datos.corrientes,
      diseno,
    })
  }, [estado, diseno])

  if (estado.tipo === 'cargando') {
    return <Cargando texto="Generando el diagrama del BFD…" />
  }

  if (estado.tipo === 'error') {
    return (
      <div>
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={recargar}
          titulo="No se pudo cargar el diagrama"
        />
        <div className="mt-4">
          <Link to="/" className="boton-secundario">
            ← Volver a proyectos
          </Link>
        </div>
      </div>
    )
  }

  const { datos } = estado
  const { proyecto } = datos
  const sinContenido = datos.bloques.length === 0

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-turquoise">
            Paso 5 · Diagrama
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-brand-blue sm:text-3xl">
            Diagrama de Bloques de Agua
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {proyecto.empresa} · {proyecto.anio_base} · versión {proyecto.version} ·
            caudales en m³/d
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <Link
            to={`/editar/${proyecto.id}/corrientes`}
            className="boton-secundario"
          >
            Editar corrientes
          </Link>
          <Link
            to={`/personalizar/${proyecto.id}`}
            className="boton-primario"
          >
            Personalizar diseño
          </Link>
        </div>
      </div>

      <div className="mt-6">
        <ProjectSteps proyectoId={proyecto.id} activo="diagrama" />
      </div>

      {avisoDiseno ? (
        <div className="mb-4">
          <Aviso tono="advertencia" titulo="Diseño guardado no disponible">
            {avisoDiseno}
          </Aviso>
        </div>
      ) : null}

      <Aviso tono="info" titulo="Alcance de P2: visualización del BFD">
        El diagrama se genera automáticamente desde las tablas (sin arrastrar ni soltar,
        RB-BFP-16). La exportación PNG/PDF/JSON, el checklist completo y el candado de
        exportación son de la fase P3 y todavía no están disponibles en esta pantalla.
      </Aviso>

      {sinContenido ? (
        <div className="mt-4">
          <Aviso tono="advertencia" titulo="El proyecto aún no tiene bloques">
            Agrega bloques y corrientes para poder dibujar el BFD.{' '}
            <Link to={`/editar/${proyecto.id}/bloques`} className="enlace-texto">
              Ir a bloques
            </Link>
            .
          </Aviso>
        </div>
      ) : null}

      <section className="tarjeta mt-4 overflow-hidden" aria-labelledby="bfd-generado-titulo">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
          <div>
            <h3
              id="bfd-generado-titulo"
              className="text-base font-semibold text-brand-charcoal"
            >
              BFD generado
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Documento neutro del Instructivo: la marca de la app permanece en el
              encabezado de la aplicación, no dentro del lienzo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-slate-300 bg-slate-100 text-slate-700">
              {diseno.fuente} · {diseno.estilo_cuadro} · línea {diseno.color_linea}
            </Badge>
            <Badge
              className={
                estado.disenoGuardado
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }
            >
              {estado.disenoGuardado ? 'Diseño guardado' : 'Diseño por defecto'}
            </Badge>
          </div>
        </div>

        {layout ? (
          <div className="bg-slate-100 p-3 sm:p-5">
            <div className="mx-auto max-w-[1200px] rounded-lg bg-white p-2 shadow-sm sm:p-3">
              <DiagramCanvas layout={layout} />
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Categorías
          </span>
          {[1, 2, 3, 4, 5, 6].map((categoria) => {
            const paleta = PALETA_CATEGORIA[categoria] ?? PALETA_CATEGORIA[1]
            const nombre =
              NOMBRE_COLUMNA[categoria as 1 | 2 | 3 | 4 | 5 | 6] ?? `Categoría ${categoria}`
            return (
              <span key={categoria} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span
                  className="h-3 w-3 rounded-sm border"
                  style={{
                    backgroundColor: paleta?.fill,
                    borderColor: paleta?.stroke,
                  }}
                  aria-hidden="true"
                />
                {categoria} · {nombre}
              </span>
            )
          })}
          <span className="ml-auto text-xs text-slate-500">
            {datos.bloques.length} bloques · {datos.corrientes.length} corrientes
          </span>
        </div>
      </section>
    </div>
  )
}
