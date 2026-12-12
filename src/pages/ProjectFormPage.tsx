import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  mensajeDeError,
  obtenerProyecto,
  type Proyecto,
} from '../lib/api'
import { ProjectForm } from '../components/ProjectForm'
import { ProjectSteps } from '../components/ProjectSteps'
import { Cargando, EstadoError } from '../components/ui'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; proyecto: Proyecto | null }
  | { tipo: 'error'; mensaje: string }

export default function ProjectFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const esEdicion = id !== undefined
  const proyectoId = esEdicion ? Number(id) : null

  const [estado, setEstado] = useState<Estado>(() =>
    esEdicion ? { tipo: 'cargando' } : { tipo: 'listo', proyecto: null },
  )
  const [intento, setIntento] = useState(0)

  const recargar = useCallback(() => {
    setIntento((anterior) => anterior + 1)
  }, [])

  useEffect(() => {
    if (!esEdicion) {
      setEstado({ tipo: 'listo', proyecto: null })
      return
    }
    if (
      proyectoId === null ||
      !Number.isInteger(proyectoId) ||
      proyectoId <= 0
    ) {
      setEstado({
        tipo: 'error',
        mensaje: 'El identificador del proyecto no es válido.',
      })
      return
    }

    let activo = true
    setEstado({ tipo: 'cargando' })
    obtenerProyecto(proyectoId)
      .then((datos) => {
        if (activo) setEstado({ tipo: 'listo', proyecto: datos.proyecto })
      })
      .catch((error: unknown) => {
        if (activo) setEstado({ tipo: 'error', mensaje: mensajeDeError(error) })
      })

    return () => {
      activo = false
    }
  }, [esEdicion, proyectoId, intento])

  const manejarGuardado = useCallback(
    (proyecto: Proyecto, esNuevo: boolean) => {
      if (esNuevo) {
        navigate(`/editar/${proyecto.id}/bloques`, {
          state: {
            aviso: `Proyecto «${proyecto.empresa}» creado. Ahora agrega los bloques del BFD.`,
          },
        })
        return
      }
      setEstado({ tipo: 'listo', proyecto })
    },
    [navigate],
  )

  if (estado.tipo === 'cargando') {
    return (
      <div>
        <Cargando texto="Cargando datos del proyecto…" />
      </div>
    )
  }

  if (estado.tipo === 'error') {
    return (
      <div>
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={recargar}
          titulo="No se pudo cargar el proyecto"
        />
        <div className="mt-4">
          <Link to="/" className="boton-secundario">
            ← Volver a proyectos
          </Link>
        </div>
      </div>
    )
  }

  const proyecto = estado.proyecto

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-turquoise">
            {esEdicion ? 'Paso 1 · Datos generales' : 'Nuevo proyecto BFD'}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-brand-blue sm:text-3xl">
            {proyecto ? proyecto.empresa : 'Datos generales del BFD'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {proyecto
              ? 'Edita los datos generales del diagrama. Los cambios se guardan en la base D1.'
              : 'Captura la empresa, el año base, el período y el responsable del diagrama.'}
          </p>
        </div>
        {proyecto ? (
          <Link
            to={`/editar/${proyecto.id}/bloques`}
            className="boton-secundario self-start sm:self-auto"
          >
            Ir a bloques ›
          </Link>
        ) : null}
      </div>

      {proyecto ? (
        <div className="mt-6">
          <ProjectSteps proyectoId={proyecto.id} activo="datos" />
        </div>
      ) : null}

      <div className="tarjeta mt-2 p-5 sm:p-6">
        <ProjectForm
          proyecto={proyecto ?? undefined}
          onGuardado={manejarGuardado}
        />
      </div>
    </div>
  )
}
