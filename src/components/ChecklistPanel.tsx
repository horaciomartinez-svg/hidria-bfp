import type { PuntoChecklist, ResumenChecklist } from '../lib/api'
import { Aviso } from './ui'

const ESTADOS = ['pasa', 'falla', 'manual', 'no_aplica'] as const

function clasesEstado(estado: PuntoChecklist['estado']): string {
  switch (estado) {
    case 'pasa':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800'
    case 'falla':
      return 'border-rose-200 bg-rose-50 text-rose-800'
    case 'manual':
      return 'border-sky-200 bg-sky-50 text-sky-800'
    default:
      return 'border-slate-200 bg-slate-100 text-slate-600'
  }
}

function textoEstado(estado: PuntoChecklist['estado']): string {
  switch (estado) {
    case 'pasa':
      return 'Pasa'
    case 'falla':
      return 'Falla'
    case 'manual':
      return 'Manual'
    default:
      return 'No aplica'
  }
}

export interface ChecklistPanelProps {
  checklist?: PuntoChecklist[]
  resumen?: ResumenChecklist
  /** Declaraciones de los puntos manuales; clave = `clave` del punto. */
  declaraciones: Record<string, boolean>
  onDeclaracion: (clave: string, revisado: boolean) => void
}

/**
 * Checklist oficial de 10 puntos (Instructivo §8.1, Tabla 6) con estados
 * pasa/falla/manual/no_aplica. Los puntos 7 y 9 son manuales: la casilla de
 * declaración SOLO habilita la exportación (R-6); su estado nunca pasa a verde.
 */
export function ChecklistPanel({
  checklist,
  resumen,
  declaraciones,
  onDeclaracion,
}: ChecklistPanelProps) {
  const puntos = checklist ?? []
  const manuales = puntos.filter((punto) => !punto.automatico || punto.estado === 'manual')
  const conteo = resumen ?? {
    pasa: puntos.filter((punto) => punto.estado === 'pasa').length,
    falla: puntos.filter((punto) => punto.estado === 'falla').length,
    manual: puntos.filter((punto) => punto.estado === 'manual').length,
    no_aplica: puntos.filter((punto) => punto.estado === 'no_aplica').length,
  }
  const faltan = manuales.filter((punto) => !declaraciones[punto.clave]).length

  return (
    <section className="tarjeta mt-4 p-4 sm:p-5" aria-labelledby="checklist-titulo">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id="checklist-titulo" className="text-base font-semibold text-brand-charcoal">
            Checklist de verificación · 10 puntos
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Instructivo §8.1 (Tabla 6). Los puntos manuales se declaran antes de exportar; su
            estado permanece «Manual» (R-6).
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="Resumen del checklist">
          {ESTADOS.map((estado) => (
            <span
              key={estado}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${clasesEstado(estado)}`}
            >
              {textoEstado(estado)} {conteo[estado]}
            </span>
          ))}
        </div>
      </div>

      {puntos.length === 0 ? (
        <div className="mt-4">
          <Aviso tono="advertencia" titulo="Checklist P3 no disponible">
            La API `/verificar` aún no devuelve `checklist`. La exportación permanecerá bloqueada
            hasta que la verificación P3 esté desplegada (las declaraciones manuales no son
            deducibles por el cliente).
          </Aviso>
        </div>
      ) : (
        <ol className="mt-4 space-y-2">
          {puntos.map((punto) => {
            const esManual = !punto.automatico || punto.estado === 'manual'
            const declarado = Boolean(declaraciones[punto.clave])
            return (
              <li
                key={`${punto.numero}-${punto.clave}`}
                className="rounded-lg border border-slate-200 p-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-brand-charcoal">
                      {punto.numero}. {punto.punto}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">{punto.criterio}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${clasesEstado(punto.estado)}`}
                    >
                      {textoEstado(punto.estado)}
                    </span>
                    <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {esManual ? 'Manual' : 'Automático'}
                    </span>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-line text-xs text-slate-600">{punto.detalle}</p>
                {esManual ? (
                  <label className="mt-2 flex items-start gap-2 rounded-md bg-sky-50 p-2 text-xs text-sky-900">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0"
                      checked={declarado}
                      onChange={(evento) => onDeclaracion(punto.clave, evento.target.checked)}
                    />
                    <span>
                      He revisado este punto
                      {punto.numero === 7 || punto.numero === 9
                        ? ' (obligatorio para exportar)'
                        : ''}
                      . La declaración no cambia el estado del checklist.
                    </span>
                  </label>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}

      <p
        className={`mt-3 text-xs font-medium ${
          faltan > 0 ? 'text-amber-800' : 'text-emerald-800'
        }`}
        role="status"
      >
        {faltan > 0
          ? `Faltan ${faltan} declaración(es) de puntos manuales para habilitar la exportación.`
          : manuales.length > 0
            ? 'Declaraciones manuales completas.'
            : 'Sin puntos manuales pendientes.'}
      </p>
    </section>
  )
}
