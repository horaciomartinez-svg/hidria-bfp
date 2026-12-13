import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  importarProyecto,
  listarProyectos,
  mensajeDeError,
  type Proyecto,
} from '../lib/api'
import { etiquetaUnidad } from '../lib/catalogos'
import { formatearFecha, formatearM3d } from '../lib/formato'
import { Aviso, Badge, Cargando, EstadoError } from '../components/ui'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; proyectos: Proyecto[] }
  | { tipo: 'error'; mensaje: string }

function TarjetaProyecto({ proyecto }: { proyecto: Proyecto }) {
  const exportable = Boolean(proyecto.responsable?.trim())
  return (
    <article className="tarjeta flex h-full flex-col p-5 transition hover:border-brand-turquoise/50 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-semibold text-brand-charcoal">
            <Link
              to={`/editar/${proyecto.id}`}
              className="underline-offset-2 hover:text-brand-blue hover:underline"
            >
              {proyecto.empresa}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-sm text-slate-500">
            {proyecto.planta ?? 'Sin planta especificada'}
          </p>
        </div>
        <Badge className="shrink-0 border-brand-blue/20 bg-brand-blue/10 text-brand-blue">
          #{proyecto.id}
        </Badge>
      </div>

      <p className="mt-3 line-clamp-2 text-sm text-slate-600">
        {proyecto.descripcion_proceso}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Año base</dt>
          <dd className="font-medium text-brand-charcoal">{proyecto.anio_base}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-400">Unidad captura</dt>
          <dd className="font-medium text-brand-charcoal">
            {etiquetaUnidad(proyecto.unidad)}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs uppercase tracking-wide text-slate-400">Período</dt>
          <dd className="truncate text-brand-charcoal" title={proyecto.periodo}>
            {proyecto.periodo}
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge
          className={
            exportable
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }
        >
          {exportable ? 'Responsable registrado' : 'Borrador · sin responsable'}
        </Badge>
        <span className="text-xs text-slate-500">Documento siempre en m³/d</span>
      </div>

      <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-400">
        <span>Versión {proyecto.version}</span>
        <span>Actualizado {formatearFecha(proyecto.updated_at)}</span>
      </div>

      <nav aria-label={`Pasos del proyecto ${proyecto.empresa}`} className="mt-3 flex flex-wrap gap-2">
        <Link to={`/editar/${proyecto.id}`} className="boton-mini">
          Datos generales
        </Link>
        <Link to={`/editar/${proyecto.id}/bloques`} className="boton-mini">
          Bloques
        </Link>
        <Link to={`/editar/${proyecto.id}/corrientes`} className="boton-mini">
          Corrientes
        </Link>
        <Link to={`/personalizar/${proyecto.id}`} className="boton-mini">
          Diseño
        </Link>
        <Link to={`/diagrama/${proyecto.id}`} className="boton-mini">
          Diagrama
        </Link>
      </nav>
    </article>
  )
}

export default function ProjectListPage() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)
  const [importando, setImportando] = useState(false)
  const [avisoImportacion, setAvisoImportacion] = useState<
    { tono: 'error' | 'exito'; texto: string } | null
  >(null)
  const navigate = useNavigate()

  const recargar = useCallback(() => {
    setIntento((anterior) => anterior + 1)
  }, [])

  const importarArchivo = async (archivo: File): Promise<void> => {
    setImportando(true)
    setAvisoImportacion(null)
    try {
      const contenido = await archivo.text()
      let documento: unknown
      try {
        documento = JSON.parse(contenido)
      } catch {
        throw new Error('El archivo no es un JSON válido. Usa un JSON exportado por SnapFlowH2O.')
      }
      const meta = (documento as { meta?: { formato?: unknown } } | null)?.meta
      if (!meta || meta.formato !== 'snapflowh2o-bfd-json') {
        throw new Error(
          'El JSON no es un BFD de SnapFlowH2O: falta meta.formato "snapflowh2o-bfd-json".',
        )
      }
      const resultado = await importarProyecto(documento)
      setAvisoImportacion({
        tono: 'exito',
        texto: `Proyecto importado como #${resultado.proyecto.id}. Abriendo su diagrama…`,
      })
      navigate(`/diagrama/${resultado.proyecto.id}`)
    } catch (error) {
      setAvisoImportacion({ tono: 'error', texto: mensajeDeError(error) })
    } finally {
      setImportando(false)
    }
  }

  useEffect(() => {
    let activo = true
    setEstado({ tipo: 'cargando' })

    listarProyectos()
      .then((proyectos) => {
        if (activo) setEstado({ tipo: 'listo', proyectos })
      })
      .catch((error: unknown) => {
        if (activo) setEstado({ tipo: 'error', mensaje: mensajeDeError(error) })
      })

    return () => {
      activo = false
    }
  }, [intento])

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-turquoise">
            Versión 1.0 · BFD
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-brand-blue sm:text-3xl">
            Proyectos BFD
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Cada proyecto es un Diagrama de Bloques de Agua: datos generales, bloques y
            corrientes. Los caudales se rotulan siempre en m³/d.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <label
            data-testid="importar-json"
            className={`boton-secundario cursor-pointer ${importando ? 'pointer-events-none opacity-60' : ''}`}
          >
            {importando ? 'Importando…' : 'Importar JSON'}
            <input
              data-testid="importar-json-input"
              type="file"
              accept="application/json,.json"
              className="sr-only"
              disabled={importando}
              onChange={(evento) => {
                const archivo = evento.target.files?.[0]
                evento.target.value = ''
                if (archivo) void importarArchivo(archivo)
              }}
            />
          </label>
          <Link to="/nuevo" className="boton-primario">
            + Nuevo BFD
          </Link>
        </div>
      </div>

      {avisoImportacion ? (
        <div className="mt-4" data-testid="importar-json-aviso">
          <Aviso
            tono={avisoImportacion.tono === 'exito' ? 'exito' : 'error'}
            titulo={avisoImportacion.tono === 'exito' ? 'Importación completada' : 'No se pudo importar'}
          >
            {avisoImportacion.texto}
          </Aviso>
        </div>
      ) : null}

      <div className="mt-5">
        <Aviso tono="info" titulo="Alcance de la versión 1.0">
          Captura y validación, diagrama BFD, personalización con presets, verificación de 10
          puntos, exportación PNG/PDF/JSON, importación del JSON editable y PWA instalable/offline.
          Abre «Diagrama» para verificar, declarar los puntos manuales y exportar.
        </Aviso>
      </div>

      <div className="mt-6" aria-live="polite">
        {estado.tipo === 'cargando' ? <Cargando texto="Cargando proyectos…" /> : null}
        {estado.tipo === 'error' ? (
          <EstadoError mensaje={estado.mensaje} onReintentar={recargar} />
        ) : null}
        {estado.tipo === 'listo' && estado.proyectos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-turquoise/10">
              <svg
                viewBox="0 0 24 24"
                className="h-7 w-7 text-brand-turquoise"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3.5c3.2 4 5.5 6.9 5.5 9.5a5.5 5.5 0 1 1-11 0c0-2.6 2.3-5.5 5.5-9.5Z"
                />
              </svg>
            </span>
            <h2 className="mt-4 text-base font-semibold text-brand-charcoal">
              Todavía no hay proyectos BFD
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-600">
              Crea el primer proyecto con los datos generales del diagrama; después podrás
              agregar los bloques y las corrientes.
            </p>
            <Link to="/nuevo" className="boton-primario mt-5">
              Crear el primer BFD
            </Link>
          </div>
        ) : null}
        {estado.tipo === 'listo' && estado.proyectos.length > 0 ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {estado.proyectos.map((proyecto) => (
              <li key={proyecto.id}>
                <TarjetaProyecto proyecto={proyecto} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <section className="mt-10 grid gap-4 sm:grid-cols-2">
        <div className="tarjeta p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-charcoal">
            Unidad de captura (R-1)
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            La unidad del proyecto solo aplica a los caudales que captures. El documento y
            la base de datos trabajan siempre en <strong>m³/d</strong>; cada corriente
            guarda además su caudal normalizado (
            <span className="font-mono text-xs">caudal_m3d</span>).
          </p>
        </div>
        <div className="tarjeta p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-charcoal">
            Responsable (R-4)
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Un BFD sin responsable puede guardarse como borrador, pero no será exportable.
            La verificación lo reporta en `motivos_no_exportable` y el candado RB-BFP-15 de la
            pantalla «Diagrama» desactiva la exportación.
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Referencia de ejemplo: {formatearM3d(864)} equivale a 10 L/s.
          </p>
        </div>
      </section>
    </div>
  )
}
