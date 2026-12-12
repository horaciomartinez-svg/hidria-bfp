import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  mensajeDeError,
  obtenerProyecto,
  type ProyectoCompleto,
} from '../lib/api'
import { ProjectSteps } from '../components/ProjectSteps'
import { StreamsTable } from '../components/StreamsTable'
import { ValidationPanel } from '../components/ValidationPanel'
import { Aviso, Cargando, EstadoError } from '../components/ui'
import { etiquetaUnidad, reglasDeTipo } from '../lib/catalogos'
import { formatearM3d } from '../lib/formato'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; datos: ProyectoCompleto }
  | { tipo: 'error'; mensaje: string }

interface EstadoNavegacion {
  aviso?: string
}

export default function StreamsPage() {
  const { id } = useParams<{ id: string }>()
  const ubicacion = useLocation()
  const proyectoId = Number(id)
  const idValido = Number.isInteger(proyectoId) && proyectoId > 0
  const avisoInicial = (ubicacion.state as EstadoNavegacion | null)?.aviso ?? null

  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)
  const [aviso, setAviso] = useState<string | null>(avisoInicial)
  const [versionDatos, setVersionDatos] = useState(0)

  const cargar = useCallback(async () => {
    if (!idValido) return
    const datos = await obtenerProyecto(proyectoId)
    setEstado({ tipo: 'listo', datos })
    setVersionDatos((anterior) => anterior + 1)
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
        if (activo) {
          setEstado({ tipo: 'listo', datos })
          setVersionDatos((anterior) => anterior + 1)
        }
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
    return <Cargando texto="Cargando corrientes del proyecto…" />
  }

  if (estado.tipo === 'error') {
    return (
      <div>
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={recargarPantalla}
          titulo="No se pudieron cargar las corrientes"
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

  const entradasExternas = corrientes
    .filter((corriente) => corriente.tipo === 'entrada_externa')
    .reduce((total, corriente) => total + corriente.caudal_m3d, 0)

  const salidasExternas = corrientes
    .filter((corriente) => reglasDeTipo(corriente.tipo).esSalidaExterna)
    .reduce((total, corriente) => total + corriente.caudal_m3d, 0)

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-turquoise">
            Paso 3 · Corrientes y validación
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-brand-blue sm:text-3xl">
            Corrientes del BFD
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {proyecto.empresa} · {proyecto.anio_base} · unidad de captura{' '}
            {etiquetaUnidad(proyecto.unidad)} (el BFD se rotula en m³/d)
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <Link
            to={`/editar/${proyecto.id}/bloques`}
            className="boton-secundario"
          >
            ‹ Volver a bloques
          </Link>
          <Link to="/" className="boton-secundario">
            Proyectos
          </Link>
        </div>
      </div>

      <div className="mt-6">
        <ProjectSteps proyectoId={proyecto.id} activo="corrientes" />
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
          <p className="text-xs uppercase tracking-wide text-slate-400">Corrientes</p>
          <p className="mt-1 text-2xl font-bold text-brand-turquoise">
            {corrientes.length}
          </p>
          <p className="text-xs text-slate-500">Flechas registradas</p>
        </div>
        <div className="tarjeta p-4">
          <p className="text-xs uppercase tracking-wide text-slate-400">
            Entradas externas
          </p>
          <p className="mt-1 text-lg font-bold text-brand-blue">
            {formatearM3d(entradasExternas)}
          </p>
          <p className="text-xs text-slate-500">Suma de entrada_externa</p>
        </div>
        <div className="tarjeta p-4">
          <p className="text-xs uppercase tracking-wide text-slate-400">
            Salidas externas
          </p>
          <p className="mt-1 text-lg font-bold text-brand-charcoal">
            {formatearM3d(salidasExternas)}
          </p>
          <p className="text-xs text-slate-500">
            Salida de sistema, pérdidas y retiros
          </p>
        </div>
      </div>

      <Aviso tono="info" titulo="Cada corriente es una flecha del diagrama">
        Entradas externas por la izquierda, salidas del sistema por la derecha, pérdidas
        hacia arriba, lodos hacia abajo y recirculación con línea discontinua. La
        recirculación no suma como entrada nueva del sistema (RB-BFP-9).
      </Aviso>

      <div className="mt-4">
        <StreamsTable
          proyectoId={proyecto.id}
          bloques={bloques}
          corrientes={corrientes}
          onRefrescar={async () => {
            await cargar()
            setAviso(null)
          }}
        />
      </div>

      <div className="mt-6">
        <ValidationPanel
          proyectoId={proyecto.id}
          claveDatos={versionDatos}
          hayDatos={corrientes.length > 0 && bloques.length > 0}
        />
      </div>

      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-brand-turquoise/30 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-brand-charcoal">
            Paso siguiente: personalizar el diseño
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Ajusta líneas, cuadros y fuente con vista previa en vivo y luego revisa el
            diagrama completo.
          </p>
        </div>
        <Link
          to={`/personalizar/${proyecto.id}`}
          className="boton-primario shrink-0 self-start sm:self-auto"
        >
          Continuar a personalizar ›
        </Link>
      </div>
    </div>
  )
}
