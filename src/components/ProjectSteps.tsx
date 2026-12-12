import { Link } from 'react-router-dom'

export type PasoProyecto =
  | 'datos'
  | 'bloques'
  | 'corrientes'
  | 'personalizar'
  | 'diagrama'

const PASOS: readonly { clave: PasoProyecto; numero: number; etiqueta: string; ruta: string }[] = [
  { clave: 'datos', numero: 1, etiqueta: 'Datos generales', ruta: '' },
  { clave: 'bloques', numero: 2, etiqueta: 'Bloques', ruta: '/bloques' },
  { clave: 'corrientes', numero: 3, etiqueta: 'Corrientes', ruta: '/corrientes' },
  { clave: 'personalizar', numero: 4, etiqueta: 'Personalizar', ruta: 'personalizar' },
  { clave: 'diagrama', numero: 5, etiqueta: 'Diagrama', ruta: 'diagrama' },
]

function urlPaso(proyectoId: number, paso: { clave: PasoProyecto; ruta: string }): string {
  if (paso.clave === 'personalizar') return `/personalizar/${proyectoId}`
  if (paso.clave === 'diagrama') return `/diagrama/${proyectoId}`
  return `/editar/${proyectoId}${paso.ruta}`
}

export function ProjectSteps({
  proyectoId,
  activo,
}: {
  proyectoId: number
  activo: PasoProyecto
}) {
  const indiceActivo = PASOS.findIndex((paso) => paso.clave === activo)
  return (
    <nav aria-label="Pasos del proyecto BFD" className="mb-6">
      <ol className="flex flex-wrap items-center gap-2">
        {PASOS.map((paso, indice) => {
          const esActivo = indice === indiceActivo
          const anterior = indice < indiceActivo
          return (
            <li key={paso.clave} className="flex items-center gap-2">
              {indice > 0 ? (
                <span className="text-slate-300" aria-hidden="true">
                  ›
                </span>
              ) : null}
              <Link
                to={urlPaso(proyectoId, paso)}
                aria-current={esActivo ? 'step' : undefined}
                className={[
                  'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition',
                  esActivo
                    ? 'border-brand-blue bg-brand-blue text-white shadow-sm'
                    : anterior
                      ? 'border-brand-emerald/30 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-brand-turquoise/60 hover:text-brand-charcoal',
                ].join(' ')}
              >
                <span
                  className={[
                    'flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold',
                    esActivo ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500',
                  ].join(' ')}
                  aria-hidden="true"
                >
                  {paso.numero}
                </span>
                {paso.etiqueta}
              </Link>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
