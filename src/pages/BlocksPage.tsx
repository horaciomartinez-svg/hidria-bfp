import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  mensajeDeError,
  obtenerProyecto,
  type ProyectoCompleto,
} from '../lib/api'
import { BlocksTable } from '../components/BlocksTable'
import { ProjectSteps } from '../components/ProjectSteps'
import { Aviso, Cargando, EstadoError } from '../components/ui'
import { etiquetaUnidad } from '../lib/catalogos'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; datos: ProyectoCompleto }
  | { tipo: 'error'; mensaje: string }

interface EstadoNavegacion {
  aviso?: string
}

export default function BlocksPage() {
  const { id } = useParams<{ id: string }>()
  const ubicacion = useLocation()
  const proyectoId = Number(id)
  const idValido = Number.isInteger(proyectoId) && proyectoId > 0
  const avisoInicial = (ubicacion.state as EstadoNavegacion | null)?.aviso ?? null

  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)
  const [aviso, setAviso] = useState<string | null>(avisoInicial)

  const cargar = useCallback(async () => {
    if (!idValido) return
    const datos = await obtenerProyecto(proyectoId)
    setEstado({ tipo: 'listo', datos })
  }, [idValido, proyectoId])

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
    obtenerProyecto(proyectoId)
      .then((datos) => {
        if (activo) setEstado({ tipo: 'listo', datos })
      })
      .catch((error: unknown) => {
        if (activo) setEstado({ tipo: 'error', mensaje: mensajeDeError(error) })
      })
    return () => {
      activo = false
    }
  }, [idValido, proyectoId, intento])

  const recargarPantalla = useCallback(() => {
    setIntento((anterior) => anterior + 1)
  }, [])

  if (estado.tipo === 'cargando') {
    return <Cargando texto="Cargando bloques del proyecto…" />
  }

  if (estado.tipo === 'error') {
    return (
      <div>
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={recargarPantalla}
          titulo="No se pudieron cargar los bloques"
        />
        <div className="mt-4">
          <Link to="/" className="boton-secundario">
            ← Volver a proyectos
          </Link>
        </div>
      </div>
    )
  }

  const { proyecto, bloques, corrientes } = estado.datos

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-turquoise">
            Paso 2 · Bloques
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-brand-blue sm:text-3xl">
            Bloques del BFD
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {proyecto.empresa} · {proyecto.anio_base} · unidad de captura{' '}
            {etiquetaUnidad(proyecto.unidad)} (el BFD se rotula en m³/d)
          </p>
        </div>
        <Link
          to={`/editar/${proyecto.id}/corrientes`}
          className="boton-secundario self-start sm:self-auto"
        >
          Continuar a corrientes ›
        </Link>
      </div>

      <div className="mt-6">
        <ProjectSteps proyectoId={proyecto.id} activo="bloques" />
      </div>

      {aviso ? (
        <div className="mb-4">
          <Aviso tono="exito" titulo="Proyecto creado">
            {aviso}
          </Aviso>
        </div>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="tarjeta p-4">
          <p className="text-xs uppercase tracking-wide text-slate-400">Bloques</p>
          <p className="mt-1 text-2xl font-bold text-brand-blue">{bloques.length}</p>
          <p className="text-xs text-slate-500">Etapas funcionales capturadas</p>
        </div>
        <div className="tarjeta p-4">
          <p className="text-xs uppercase tracking-wide text-slate-400">Corrientes</p>
          <p className="mt-1 text-2xl font-bold text-brand-turquoise">{corrientes.length}</p>
          <p className="text-xs text-slate-500">Flechas registradas</p>
        </div>
        <div className="tarjeta p-4">
          <p className="text-xs uppercase tracking-wide text-slate-400">Responsable</p>
          <p className="mt-1 truncate text-sm font-semibold text-brand-charcoal">
            {proyecto.responsable?.trim() || 'Sin responsable (borrador)'}
          </p>
          <p className="text-xs text-slate-500">Requisito para exportar (R-4)</p>
        </div>
      </div>

      <Aviso tono="info" titulo="Regla de negocio: un bloque es una etapa funcional, no un equipo">
        Si dos equipos comparten entrada y salida y cumplen la misma función, son un solo
        bloque (RB-BFP-1). Una planta mediana queda en 8 a 12 bloques. El código se
        autogenera por categoría y los códigos eliminados nunca se reutilizan (R-9).
      </Aviso>

      <div className="mt-4">
        <BlocksTable
          proyectoId={proyecto.id}
          bloques={bloques}
          onRefrescar={async () => {
            await cargar()
            setAviso(null)
          }}
        />
      </div>
    </div>
  )
}
