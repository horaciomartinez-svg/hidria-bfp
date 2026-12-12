import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  crearDisenoPreset,
  eliminarDisenoPreset,
  guardarDiseno,
  listarDisenos,
  mensajeDeError,
  obtenerDiseno,
  obtenerProyecto,
  type DisenoPreset,
  type ProyectoCompleto,
} from '../lib/api'
import { ACENTOS_INSTITUCIONALES } from '../lib/paleta'
import {
  calcularLayout,
  DISENO_POR_DEFECTO,
  disenoEfectivo,
  ESTILOS_CUADRO,
  FUENTES_DISENO,
  type EstiloCuadro,
  type FuenteDiseno,
  type ParametrosDiseno,
} from '../lib/bfpLayout'
import { DiagramCanvas } from '../components/DiagramCanvas'
import { ProjectSteps } from '../components/ProjectSteps'
import { Aviso, Badge, Cargando, Campo, EstadoError } from '../components/ui'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; datos: ProyectoCompleto; disenoGuardado: boolean }
  | { tipo: 'error'; mensaje: string }

const ETIQUETA_ESTILO: Record<EstiloCuadro, string> = {
  recto: 'Recto (default)',
  redondeado: 'Esquinas redondeadas',
  sombra: 'Con sombra sutil',
}

/**
 * `/personalizar/:id` — Paso 4: personalizar el diseño del BFD con vista
 * previa en vivo (ADR-009 L5 / API-P2 §3). El tamaño del texto es automático
 * (RB-BFP-19); la paleta por categoría no es personalizable (RB-BFP-17).
 */
export default function PersonalizarPage() {
  const { id } = useParams<{ id: string }>()
  const proyectoId = Number(id)
  const idValido = Number.isInteger(proyectoId) && proyectoId > 0

  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [diseno, setDiseno] = useState<ParametrosDiseno>({ ...DISENO_POR_DEFECTO })
  const [intento, setIntento] = useState(0)
  const [avisoCarga, setAvisoCarga] = useState<string | null>(null)
  const [mensajeExito, setMensajeExito] = useState<string | null>(null)
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [cambiosSinGuardar, setCambiosSinGuardar] = useState(false)
  const [presets, setPresets] = useState<DisenoPreset[]>([])
  const [presetSeleccionado, setPresetSeleccionado] = useState('')
  const [nombrePreset, setNombrePreset] = useState('')
  const [mensajePreset, setMensajePreset] = useState<string | null>(null)
  const [errorPreset, setErrorPreset] = useState<string | null>(null)
  const [guardandoPreset, setGuardandoPreset] = useState(false)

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
          setAvisoCarga(null)
        } catch (errorDiseno) {
          if (!activo) return
          setAvisoCarga(
            `No se pudo cargar el diseño guardado (${mensajeDeError(errorDiseno)}). ` +
              'Se muestran los valores por defecto.',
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

  useEffect(() => {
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
  }, [])

  const layout = useMemo(() => {
    if (estado.tipo !== 'listo') return null
    return calcularLayout({
      proyecto: estado.datos.proyecto,
      bloques: estado.datos.bloques,
      corrientes: estado.datos.corrientes,
      diseno,
    })
  }, [estado, diseno])

  function actualizarDiseno(cambios: Partial<ParametrosDiseno>) {
    setDiseno((anterior) => disenoEfectivo({ ...anterior, ...cambios }))
    setCambiosSinGuardar(true)
    setMensajeExito(null)
    setErrorGuardado(null)
  }

  async function manejarGuardar() {
    if (estado.tipo !== 'listo') return
    setGuardando(true)
    setMensajeExito(null)
    setErrorGuardado(null)
    try {
      const respuesta = await guardarDiseno(proyectoId, diseno)
      setDiseno(disenoEfectivo(respuesta.diseno))
      setCambiosSinGuardar(false)
      setEstado({ tipo: 'listo', datos: estado.datos, disenoGuardado: true })
      setMensajeExito(
        'Diseño guardado. El diagrama y la vista previa usarán estos parámetros.',
      )
    } catch (error) {
      setErrorGuardado(mensajeDeError(error))
    } finally {
      setGuardando(false)
    }
  }

  function restablecer() {
    setDiseno({ ...DISENO_POR_DEFECTO })
    setCambiosSinGuardar(true)
    setMensajeExito(null)
    setErrorGuardado(null)
  }

  async function recargarPresets(): Promise<void> {
    try {
      setPresets(await listarDisenos())
    } catch (error) {
      setErrorPreset(`No se pudieron cargar los presets (${mensajeDeError(error)}).`)
    }
  }

  function aplicarPreset(preset: DisenoPreset): void {
    setDiseno(disenoEfectivo(preset.parametros))
    setCambiosSinGuardar(true)
    setMensajeExito(null)
    setErrorGuardado(null)
    setMensajePreset(`Preset «${preset.nombre}» aplicado a la vista previa. Guarda el diseño para fijarlo.`)
  }

  async function guardarComoPreset(): Promise<void> {
    const nombre = nombrePreset.trim()
    if (nombre.length === 0) {
      setErrorPreset('Escribe un nombre para el preset de empresa.')
      return
    }
    setGuardandoPreset(true)
    setErrorPreset(null)
    setMensajePreset(null)
    try {
      const creado = await crearDisenoPreset(nombre, diseno)
      await recargarPresets()
      setNombrePreset('')
      setMensajePreset(`Preset «${creado.nombre}» guardado para reutilizarlo en proyectos nuevos.`)
    } catch (error) {
      setErrorPreset(mensajeDeError(error))
    } finally {
      setGuardandoPreset(false)
    }
  }

  async function borrarPreset(preset: DisenoPreset): Promise<void> {
    setGuardandoPreset(true)
    setErrorPreset(null)
    setMensajePreset(null)
    try {
      await eliminarDisenoPreset(preset.id)
      await recargarPresets()
      if (presetSeleccionado === String(preset.id)) setPresetSeleccionado('')
      setMensajePreset(`Preset «${preset.nombre}» eliminado.`)
    } catch (error) {
      setErrorPreset(mensajeDeError(error))
    } finally {
      setGuardandoPreset(false)
    }
  }

  function aplicarPaletaInstitucional(colorLinea: string, colorFuente: string): void {
    actualizarDiseno({ color_linea: colorLinea, color_fuente: colorFuente })
  }

  if (estado.tipo === 'cargando') {
    return <Cargando texto="Cargando proyecto y diseño…" />
  }

  if (estado.tipo === 'error') {
    return (
      <div>
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={recargar}
          titulo="No se pudo cargar la personalización"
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

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-turquoise">
            Paso 4 · Personalizar diseño
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-brand-blue sm:text-3xl">
            Personalizar el BFD
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {proyecto.empresa} · {proyecto.anio_base} · los colores de categoría y los
            datos obligatorios no cambian (RB-BFP-17).
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <Link
            to={`/editar/${proyecto.id}/corrientes`}
            className="boton-secundario"
          >
            ‹ Corrientes
          </Link>
          <Link to={`/diagrama/${proyecto.id}`} className="boton-secundario">
            Ir al diagrama ›
          </Link>
        </div>
      </div>

      <div className="mt-6">
        <ProjectSteps proyectoId={proyecto.id} activo="personalizar" />
      </div>

      {avisoCarga ? (
        <div className="mb-4">
          <Aviso tono="advertencia" titulo="Diseño guardado no disponible">
            {avisoCarga}
          </Aviso>
        </div>
      ) : null}
      {mensajeExito ? (
        <div className="mb-4">
          <Aviso tono="exito" titulo="Guardado">
            {mensajeExito}
          </Aviso>
        </div>
      ) : null}
      {errorGuardado ? (
        <div className="mb-4">
          <Aviso tono="error" titulo="No se pudo guardar el diseño">
            {errorGuardado}
          </Aviso>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <section className="tarjeta h-fit p-5 xl:sticky xl:top-28" aria-labelledby="controles-titulo">
          <div className="flex items-center justify-between gap-2">
            <h3 id="controles-titulo" className="text-base font-semibold text-brand-charcoal">
              Parámetros del diseño
            </h3>
            <Badge
              className={
                estado.disenoGuardado
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-slate-100 text-slate-600'
              }
            >
              {estado.disenoGuardado ? 'Guardado' : 'Defaults / sin guardar'}
            </Badge>
          </div>

          <div
            className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
            data-testid="presets-empresa"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-brand-charcoal">Presets de empresa</h4>
              <Badge className="border-slate-300 bg-white text-slate-600">{presets.length}</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Diseños reutilizables (§4.2b) que pueden aplicarse a proyectos nuevos como diseño inicial.
            </p>
            {presets.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500" data-testid="presets-vacio">
                Aún no hay presets. Guarda este diseño con un nombre para reutilizarlo.
              </p>
            ) : (
              <ul className="mt-2 space-y-2" data-testid="presets-lista">
                {presets.map((preset) => (
                  <li
                    key={preset.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5"
                  >
                    <span className="min-w-0 truncate text-xs text-brand-charcoal" title={preset.nombre}>
                      {preset.nombre}
                    </span>
                    <span className="flex gap-1">
                      <button
                        type="button"
                        className="boton-secundario px-2 py-1 text-xs"
                        data-testid={`aplicar-preset-${preset.id}`}
                        onClick={() => aplicarPreset(preset)}
                      >
                        Aplicar
                      </button>
                      <button
                        type="button"
                        className="boton-secundario px-2 py-1 text-xs text-red-700"
                        data-testid={`eliminar-preset-${preset.id}`}
                        onClick={() => void borrarPreset(preset)}
                        disabled={guardandoPreset}
                      >
                        Eliminar
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 space-y-2">
              <input
                className="campo-input"
                type="text"
                maxLength={80}
                placeholder="Nombre del preset (p. ej. Institucional Valia)"
                value={nombrePreset}
                onChange={(evento) => setNombrePreset(evento.target.value)}
                data-testid="preset-nombre"
                aria-label="Nombre del preset"
              />
              <button
                type="button"
                className="boton-secundario w-full"
                onClick={() => void guardarComoPreset()}
                disabled={guardandoPreset || nombrePreset.trim().length === 0}
                data-testid="guardar-preset"
              >
                {guardandoPreset ? 'Guardando preset…' : 'Guardar diseño actual como preset'}
              </button>
            </div>
            {mensajePreset ? (
              <p className="mt-2 text-xs text-emerald-700" data-testid="preset-mensaje">
                {mensajePreset}
              </p>
            ) : null}
            {errorPreset ? (
              <p className="mt-2 text-xs text-red-700" data-testid="preset-error">
                {errorPreset}
              </p>
            ) : null}
          </div>

          <div className="mt-4 space-y-4">
            <Campo
              id="diseno-color-linea"
              etiqueta="Color de líneas y flechas"
              ayuda="Default: negro #000000 (RB-BFP-18)."
            >
              <div className="flex items-center gap-3">
                <input
                  id="diseno-color-linea"
                  type="color"
                  className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                  value={diseno.color_linea}
                  onChange={(evento) =>
                    actualizarDiseno({ color_linea: evento.target.value })
                  }
                />
                <code className="rounded bg-slate-100 px-2 py-1 font-mono text-xs text-brand-charcoal">
                  {diseno.color_linea}
                </code>
              </div>
            </Campo>

            <Campo
              id="diseno-paleta"
              etiqueta="Paleta institucional"
              ayuda="Acentos MD-OHI/SRHDS; la paleta por categoría sigue fija (RB-BFP-17)."
            >
              <div className="flex flex-wrap gap-2" data-testid="paleta-institucional">
                {ACENTOS_INSTITUCIONALES.map((acento) => (
                  <button
                    key={acento.nombre}
                    type="button"
                    className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-brand-charcoal hover:border-brand-turquoise"
                    onClick={() =>
                      aplicarPaletaInstitucional(acento.color_linea, acento.color_fuente)
                    }
                    title={`Aplicar ${acento.nombre}`}
                    data-testid={`paleta-${acento.nombre}`}
                  >
                    <span
                      className="h-4 w-4 rounded-sm border border-slate-300"
                      style={{ backgroundColor: acento.color_linea }}
                      aria-hidden="true"
                    />
                    {acento.nombre}
                  </button>
                ))}
              </div>
            </Campo>

            <Campo
              id="diseno-estilo"
              etiqueta="Estilo de los cuadros"
              ayuda="Afecta a los bloques; el contenido obligatorio no cambia."
            >
              <select
                id="diseno-estilo"
                className="campo-input"
                value={diseno.estilo_cuadro}
                onChange={(evento) =>
                  actualizarDiseno({
                    estilo_cuadro: evento.target.value as EstiloCuadro,
                  })
                }
              >
                {ESTILOS_CUADRO.map((estilo) => (
                  <option key={estilo} value={estilo}>
                    {ETIQUETA_ESTILO[estilo]}
                  </option>
                ))}
              </select>
            </Campo>

            <Campo
              id="diseno-fuente"
              etiqueta="Fuente de los textos"
              ayuda="Catálogo web-safe. Default: Arial."
            >
              <select
                id="diseno-fuente"
                className="campo-input"
                value={diseno.fuente}
                onChange={(evento) =>
                  actualizarDiseno({ fuente: evento.target.value as FuenteDiseno })
                }
              >
                {FUENTES_DISENO.map((fuente) => (
                  <option key={fuente} value={fuente}>
                    {fuente}
                  </option>
                ))}
              </select>
            </Campo>

            <Campo
              id="diseno-color-fuente"
              etiqueta="Color de la fuente"
              ayuda="Default: negro #000000. Debe mantener contraste legible (≥ 4.5:1)."
            >
              <div className="flex items-center gap-3">
                <input
                  id="diseno-color-fuente"
                  type="color"
                  className="h-10 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                  value={diseno.color_fuente}
                  onChange={(evento) =>
                    actualizarDiseno({ color_fuente: evento.target.value })
                  }
                />
                <code className="rounded bg-slate-100 px-2 py-1 font-mono text-xs text-brand-charcoal">
                  {diseno.color_fuente}
                </code>
              </div>
            </Campo>

            <Campo
              id="diseno-tamano"
              etiqueta="Tamaño del texto"
              ayuda="Automático según la densidad del diagrama, mínimo 9 px lógicos (RB-BFP-19 / DA-BFP-11)."
            >
              <input
                id="diseno-tamano"
                type="text"
                className="campo-input"
                value="Automático (auto)"
                readOnly
                disabled
              />
            </Campo>

            <Aviso tono="info" titulo="Paleta por categoría fija">
              El relleno y borde de los bloques y las barras de columna distinguen
              categorías y no son personalizables (RB-BFP-17). La personalización aplica
              solo a líneas, estilo de cuadro, fuente y color de fuente.
            </Aviso>
          </div>

          <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              className="boton-primario"
              onClick={() => void manejarGuardar()}
              disabled={guardando || !cambiosSinGuardar}
            >
              {guardando ? 'Guardando…' : 'Guardar diseño'}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                className="boton-secundario flex-1"
                onClick={restablecer}
                disabled={guardando}
              >
                Restablecer defaults
              </button>
              <Link to={`/diagrama/${proyecto.id}`} className="boton-secundario flex-1">
                Ir al diagrama
              </Link>
            </div>
            {cambiosSinGuardar ? (
              <p className="text-xs text-amber-700">
                Hay cambios sin guardar: la vista previa ya los muestra, pero el diagrama
                guardado aún no los usa.
              </p>
            ) : null}
          </div>
        </section>

        <section className="tarjeta overflow-hidden" aria-labelledby="vista-previa-titulo">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
            <div>
              <h3
                id="vista-previa-titulo"
                className="text-base font-semibold text-brand-charcoal"
              >
                Vista previa en vivo
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Lienzo carta horizontal 1056 × 816 px · el diagrama se regenera siempre
                desde las tablas.
              </p>
            </div>
            <Badge className="border-brand-turquoise/40 bg-brand-turquoise/10 text-cyan-800">
              {datos.bloques.length} bloques · {datos.corrientes.length} corrientes
            </Badge>
          </div>
          {layout ? (
            <div className="bg-slate-100 p-3 sm:p-4">
              <div className="rounded-lg bg-white shadow-sm">
                <DiagramCanvas layout={layout} />
              </div>
            </div>
          ) : null}
          <p className="border-t border-slate-100 p-4 text-xs text-slate-500">
            La verificación completa, el checklist y la exportación PNG/PDF/JSON (con PDF Unicode)
            están disponibles en «Diagrama»; esta pantalla previsualiza y guarda el diseño activo.
            Los presets de empresa se pueden aplicar aquí o al crear un proyecto nuevo.
          </p>
        </section>
      </div>
    </div>
  )
}
