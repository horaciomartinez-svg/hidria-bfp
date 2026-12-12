import type { ReactNode } from 'react'

export type TonoAviso = 'error' | 'advertencia' | 'exito' | 'info'

interface EstiloAviso {
  contenedor: string
  titulo: string
  icono: string
  simbolo: string
}

const ESTILOS_AVISO: Record<TonoAviso, EstiloAviso> = {
  error: {
    contenedor: 'border-rose-200 bg-rose-50',
    titulo: 'text-rose-900',
    icono: 'bg-rose-100 text-rose-700',
    simbolo: '✕',
  },
  advertencia: {
    contenedor: 'border-amber-200 bg-amber-50',
    titulo: 'text-amber-900',
    icono: 'bg-amber-100 text-amber-700',
    simbolo: '!',
  },
  exito: {
    contenedor: 'border-emerald-200 bg-emerald-50',
    titulo: 'text-emerald-900',
    icono: 'bg-emerald-100 text-emerald-700',
    simbolo: '✓',
  },
  info: {
    contenedor: 'border-brand-turquoise/30 bg-cyan-50/60',
    titulo: 'text-brand-blue',
    icono: 'bg-brand-turquoise/15 text-brand-blue',
    simbolo: 'i',
  },
}

export function Aviso({
  tono = 'info',
  titulo,
  children,
}: {
  tono?: TonoAviso
  titulo?: string
  children: ReactNode
}) {
  const estilo = ESTILOS_AVISO[tono]
  return (
    <div
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${estilo.contenedor}`}
      role={tono === 'error' ? 'alert' : 'status'}
    >
      <span
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${estilo.icono}`}
        aria-hidden="true"
      >
        {estilo.simbolo}
      </span>
      <div className="min-w-0 flex-1">
        {titulo ? <p className={`font-semibold ${estilo.titulo}`}>{titulo}</p> : null}
        <div className={titulo ? 'mt-1 text-slate-700' : 'text-slate-700'}>{children}</div>
      </div>
    </div>
  )
}

export function Campo({
  id,
  etiqueta,
  requerido = false,
  ayuda,
  error,
  children,
}: {
  id: string
  etiqueta: string
  requerido?: boolean
  ayuda?: ReactNode
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-brand-charcoal">
        {etiqueta}
        {requerido ? (
          <span className="ml-0.5 text-rose-600" aria-hidden="true">
            *
          </span>
        ) : null}
        {requerido ? <span className="sr-only"> (obligatorio)</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      ) : ayuda ? (
        <p className="text-xs leading-5 text-slate-500">{ayuda}</p>
      ) : null}
    </div>
  )
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div
      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600"
      role="status"
    >
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-brand-turquoise border-t-transparent"
        aria-hidden="true"
      />
      {texto}
    </div>
  )
}

export function EstadoError({
  mensaje,
  onReintentar,
  titulo = 'No se pudo cargar la información',
}: {
  mensaje: string
  onReintentar: () => void
  titulo?: string
}) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
      <h2 className="font-semibold text-rose-900">{titulo}</h2>
      <p className="mt-1 break-words text-sm text-rose-800">{mensaje}</p>
      <p className="mt-2 text-xs text-rose-700">
        Verifica que la API esté levantada con <code>npm run dev:cf</code> y vuelve a
        intentar.
      </p>
      <button type="button" onClick={onReintentar} className="boton-primario mt-4">
        Reintentar
      </button>
    </div>
  )
}

export function Badge({
  children,
  className = 'border-slate-300 bg-slate-100 text-slate-700',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}
    >
      {children}
    </span>
  )
}

export function ChipBalance({ estado }: { estado: 'ok' | 'justificado' | 'incumplido' }) {
  if (estado === 'ok') {
    return <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">✓ ok</Badge>
  }
  if (estado === 'justificado') {
    return <Badge className="border-amber-200 bg-amber-50 text-amber-800">⚠ justificado</Badge>
  }
  return <Badge className="border-rose-200 bg-rose-50 text-rose-800">✕ incumplido</Badge>
}
