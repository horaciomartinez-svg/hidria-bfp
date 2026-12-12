import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  guardarDiseno,
  listarDisenos,
  mensajeDeError,
  obtenerProyecto,
  type DisenoPreset,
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
  const [presets, setPresets] = useState<DisenoPreset[]>([])
  const [presetSeleccionado, setPresetSeleccionado] = useState('')
  const [errorPreset, setErrorPreset] = useState<string | null>(null)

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

  useEffect(() => {
    if (esEdicion) return
    let activo = true
    listarDisenos()
      .then((lista) => {
        if (activo) setPresets(lista)
      })
      .catch((error: unknown) => {
        if (activo) setErrorPreset(`No se pudieron cargar los presets (${mensajeDeError(error)}).`)
      })
    return () => {
      activo = false
    }
  }, [esEdicion])

  const manejarGuardado = useCallback(
    (proyecto: Proyecto, esNuevo: boolean) => {
      if (!esNuevo) {
        setEstado({ tipo: 'listo', proyecto })
        return
      }
      void (async () => {
        let aviso = `Proyecto «${proyecto.empresa}» creado. Ahora agrega los bloques del BFD.`
        const preset = presets.find((item) => String(item.id) === presetSeleccionado)
        if (preset) {
          try {
            await guardarDiseno(proyecto.id, preset.parametros)
            aviso += ` Diseño inicial «${preset.nombre}» aplicado.`
          } catch (error) {
            aviso += ` No se pudo aplicar el preset «${preset.nombre}» (${mensajeDeError(error)}). Puedes elegirlo en Personalizar.`
          }
        }
        navigate(`/editar/${proyecto.id}/bloques`, { state: { aviso } })
      })()
    },
    [navigate, presets, presetSeleccionado],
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

      {!esEdicion ? (
        <div className="tarjeta mt-6 p-5 sm:p-6">
          <h3 className="text-base font-semibold text-brand-charcoal">Diseño inicial del BFD</h3>
          <p className="mt-1 text-sm text-slate-600">
            Opcional: aplica un preset de empresa al proyecto nuevo. Sin selección se usan los
            defaults neutros (líneas negras, cuadros rectos, Arial, texto negro; RB-BFP-18).
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="flex-1 text-sm font-medium text-brand-charcoal" htmlFor="preset-inicial">
              Preset de diseño
              <select
                id="preset-inicial"
                className="campo-input mt-1"
                value={presetSeleccionado}
                onChange={(evento) => setPresetSeleccionado(evento.target.value)}
                data-testid="preset-inicial"
              >
                <option value="">Neutro (defaults RB-BFP-18)</option>
                {presets.map((preset) => (
                  <option key={preset.id} value={String(preset.id)}>
                    {preset.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {errorPreset ? (
            <p className="mt-2 text-xs text-amber-700" data-testid="preset-inicial-error">
              {errorPreset}
            </p>
          ) : null}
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
