import { useCallback, useEffect, useState } from 'react'

/** Proyecto BFD según el contrato docs/00/API-P0.md (GET /api/proyectos). */
interface Proyecto {
  id: number
  empresa: string
  planta: string | null
  descripcion_proceso: string
  anio_base: number
  periodo: string
  unidad: string
  frontera_sistema: string | null
  responsable: string | null
  version: number
  created_at: string
  updated_at: string
}

type EstadoCarga =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; proyectos: Proyecto[] }
  | { tipo: 'sin-api'; mensaje: string }

const API_PROYECTOS = '/api/proyectos'

function esListaDeProyectos(valor: unknown): valor is { proyectos: Proyecto[] } {
  if (typeof valor !== 'object' || valor === null) return false
  return Array.isArray((valor as { proyectos?: unknown }).proyectos)
}

async function obtenerProyectos(signal: AbortSignal): Promise<Proyecto[]> {
  const respuesta = await fetch(API_PROYECTOS, {
    headers: { Accept: 'application/json' },
    signal,
  })

  if (respuesta.status === 401) {
    throw new Error(
      'La API exige el token BFP_API_TOKEN; revisa la configuración del despliegue.',
    )
  }

  if (!respuesta.ok) {
    throw new Error(`La API respondió ${respuesta.status} ${respuesta.statusText}`.trim())
  }

  const datos: unknown = await respuesta.json()
  if (!esListaDeProyectos(datos)) {
    throw new Error('La respuesta de la API no tiene el formato esperado.')
  }

  return datos.proyectos
}

function esAborto(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  )
}

function mensajeDeError(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'No fue posible conectar con la API.'
}

function formatearFecha(valor: string): string {
  const normalizada = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(valor)
    ? `${valor.replace(' ', 'T')}Z`
    : valor
  const fecha = new Date(normalizada)
  if (Number.isNaN(fecha.getTime())) return valor
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(fecha)
}

function Cargando() {
  return (
    <div className="grid gap-4 sm:grid-cols-2" aria-label="Cargando proyectos">
      {[0, 1].map((indice) => (
        <div
          key={indice}
          className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="h-4 w-1/2 rounded bg-slate-200" />
          <div className="mt-3 h-3 w-1/3 rounded bg-slate-100" />
          <div className="mt-6 h-3 w-full rounded bg-slate-100" />
          <div className="mt-2 h-3 w-2/3 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  )
}

function EstadoVacio() {
  return (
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
      <h3 className="mt-4 text-base font-semibold text-brand-charcoal">
        Todavía no hay proyectos BFD
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">
        Cuando exista al menos un proyecto en D1 aparecerá aquí. La captura de datos
        generales, bloques y corrientes llega en la fase P1.
      </p>
    </div>
  )
}

function AvisoSinApi({
  mensaje,
  onReintentar,
}: {
  mensaje: string
  onReintentar: () => void
}) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <div className="flex items-start gap-3">
        <span
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 font-bold text-amber-700"
          aria-hidden="true"
        >
          !
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-amber-900">La API aún no está disponible</h3>
          <p className="mt-1 text-sm text-amber-800">
            El dashboard tolera la ausencia del backend: si <code>npm run dev:cf</code> no
            está levantado, se muestra este aviso en lugar de romper la aplicación.
          </p>
          <p className="mt-2 break-words rounded-lg bg-amber-100/70 px-3 py-2 font-mono text-xs text-amber-900">
            {mensaje}
          </p>
          <button
            type="button"
            onClick={onReintentar}
            className="mt-3 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-800"
          >
            Reintentar
          </button>
        </div>
      </div>
    </div>
  )
}

function TarjetaProyecto({ proyecto }: { proyecto: Proyecto }) {
  return (
    <article className="h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-turquoise/50 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-semibold text-brand-charcoal">
            {proyecto.empresa}
          </h3>
          <p className="mt-0.5 truncate text-sm text-slate-500">
            {proyecto.planta ?? 'Sin planta especificada'}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-brand-blue/10 px-2.5 py-1 text-xs font-semibold text-brand-blue">
          #{proyecto.id}
        </span>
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
          <dt className="text-xs uppercase tracking-wide text-slate-400">Unidad</dt>
          <dd className="font-medium text-brand-charcoal">{proyecto.unidad}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs uppercase tracking-wide text-slate-400">Período</dt>
          <dd className="truncate text-brand-charcoal" title={proyecto.periodo}>
            {proyecto.periodo}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-400">
        <span>Versión {proyecto.version}</span>
        <span>Actualizado {formatearFecha(proyecto.updated_at)}</span>
      </div>
    </article>
  )
}

function NotaFaseP0() {
  return (
    <section
      aria-labelledby="fase-titulo"
      className="mt-10 overflow-hidden rounded-2xl border border-brand-turquoise/25 bg-white shadow-sm"
    >
      <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <h2 id="fase-titulo" className="text-lg font-semibold text-brand-charcoal">
            Alcance de la fase P0
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Scaffold React 18 + TypeScript + Vite + Tailwind + PWA con la identidad
            SnapFlowH2O, API P0 en Cloudflare Pages Functions y base D1 <code>bfp-db</code>.
            La captura de tablas, el balance y el diagrama se construyen en las fases
            siguientes.
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-blue" />
              Lista de proyectos desde <code>GET /api/proyectos</code> (estado vacío tolerado).
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-turquoise" />
              PWA instalable: manifiesto, service worker propio e iconos 192/512.
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-emerald" />
              Unidad canónica del diagrama: m³/d (DA-BFP-6).
            </li>
          </ul>
        </div>
        <figure className="mx-auto w-44 shrink-0 sm:mx-0">
          <img
            src="/logo-snapflowh2o.png"
            alt="Logotipo oficial de SnapFlowH2O"
            className="h-20 w-full rounded-xl border border-slate-200 bg-white object-cover p-1 shadow-sm"
            width={1200}
            height={675}
          />
          <figcaption className="mt-2 text-center text-[10px] uppercase tracking-[0.18em] text-slate-400">
            Marca SnapFlowH2O
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

export default function App() {
  const [recarga, setRecarga] = useState(0)
  const [estado, setEstado] = useState<EstadoCarga>({ tipo: 'cargando' })

  const recargar = useCallback(() => {
    setRecarga((intento) => intento + 1)
  }, [])

  useEffect(() => {
    const control = new AbortController()
    setEstado({ tipo: 'cargando' })

    obtenerProyectos(control.signal)
      .then((proyectos) => {
        setEstado({ tipo: 'listo', proyectos })
      })
      .catch((error: unknown) => {
        if (esAborto(error)) return
        setEstado({ tipo: 'sin-api', mensaje: mensajeDeError(error) })
      })

    return () => {
      control.abort()
    }
  }, [recarga])

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-slate-50 via-white to-cyan-50/40">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <img
              src="/logo-snapflowh2o-transparente.png"
              alt="Logotipo de SnapFlowH2O"
              className="h-12 w-auto sm:h-14"
              width={1200}
              height={800}
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-turquoise">
                MD-OHI
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-brand-blue sm:text-3xl">
                SnapFlowH2O
              </h1>
              <p className="text-sm text-slate-600">Diagrama de Bloques de Agua</p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="rounded-full border border-brand-emerald/30 bg-brand-emerald/10 px-3 py-1 text-xs font-semibold text-brand-emerald">
              Fase P0 · Scaffold
            </span>
          </div>
        </div>
        <div className="h-1 w-full bg-gradient-to-r from-brand-blue via-brand-turquoise to-brand-emerald" />
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        <section aria-labelledby="proyectos-titulo">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="proyectos-titulo"
                className="text-xl font-semibold text-brand-charcoal"
              >
                Proyectos BFD
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Datos leídos de{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-brand-blue">
                  GET /api/proyectos
                </code>
                .
              </p>
            </div>
            <button
              type="button"
              onClick={recargar}
              className="self-start rounded-lg border border-brand-blue/20 bg-white px-3 py-1.5 text-sm font-semibold text-brand-blue shadow-sm transition hover:border-brand-blue/40 hover:bg-brand-blue/5 sm:self-auto"
            >
              Actualizar
            </button>
          </div>

          <div className="mt-6" aria-live="polite">
            {estado.tipo === 'cargando' && <Cargando />}
            {estado.tipo === 'sin-api' && (
              <AvisoSinApi mensaje={estado.mensaje} onReintentar={recargar} />
            )}
            {estado.tipo === 'listo' && estado.proyectos.length === 0 && <EstadoVacio />}
            {estado.tipo === 'listo' && estado.proyectos.length > 0 && (
              <ul className="grid gap-4 sm:grid-cols-2">
                {estado.proyectos.map((proyecto) => (
                  <li key={proyecto.id}>
                    <TarjetaProyecto proyecto={proyecto} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <NotaFaseP0 />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-6 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            SnapFlowH2O · Metodología de Diagnóstico para la Optimización Hídrica
            Industrial (MD-OHI)
          </p>
          <div className="flex items-center gap-3">
            <span className="font-medium text-brand-charcoal">Caudales en m³/d</span>
            <div
              className="flex items-center gap-1.5"
              role="img"
              aria-label="Paleta de marca: azul océano, turquesa agua, esmeralda y antracita"
            >
              <span className="h-3 w-3 rounded-full bg-brand-blue" title="Azul océano #0E4E8A" />
              <span
                className="h-3 w-3 rounded-full bg-brand-turquoise"
                title="Turquesa agua #23B5D3"
              />
              <span
                className="h-3 w-3 rounded-full bg-brand-emerald"
                title="Esmeralda #1FA97A"
              />
              <span
                className="h-3 w-3 rounded-full bg-brand-charcoal"
                title="Antracita #2E3A46"
              />
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
