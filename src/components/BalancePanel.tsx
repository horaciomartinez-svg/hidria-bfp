import type { BalanceBloque, Verificacion } from '../lib/api'
import { formatearM3d, formatearNumero, formatearPct } from '../lib/formato'
import { Aviso } from './ui'

function chipEstado(estado: BalanceBloque['estado']): string {
  if (estado === 'incumplido') return 'border-rose-200 bg-rose-50 text-rose-800'
  if (estado === 'justificado') return 'border-amber-200 bg-amber-50 text-amber-800'
  return 'border-emerald-200 bg-emerald-50 text-emerald-800'
}

function etiquetaEstado(estado: BalanceBloque['estado']): string {
  if (estado === 'incumplido') return 'Incumplido'
  if (estado === 'justificado') return 'Justificado'
  return 'OK'
}

/**
 * Panel de balance hídrico (API-P3 §3): resumen global y tabla por bloque con
 * entradas, salidas, Δ m³/d, |Δ%|, estado y justificación (RB-BFP-6).
 */
export function BalancePanel({ verificacion }: { verificacion: Verificacion }) {
  const global = verificacion.balance_global
  const cierra = global.cierra
  const tarjetas = [
    { etiqueta: 'Entradas globales', valor: formatearM3d(global.entradas_m3d) },
    { etiqueta: 'Salidas globales', valor: formatearM3d(global.salidas_m3d) },
    { etiqueta: 'Δ global', valor: formatearM3d(global.delta_m3d) },
    { etiqueta: '|Δ%| global', valor: formatearPct(Math.abs(global.delta_pct)) },
  ]

  return (
    <section className="tarjeta mt-4 p-4 sm:p-5" aria-labelledby="balance-titulo">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id="balance-titulo" className="text-base font-semibold text-brand-charcoal">
            Balance hídrico por bloque
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            RB-BFP-6: Δ dentro de tolerancia o justificación registrada. |Δ%| en valor absoluto.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
            cierra
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {cierra ? 'Balance global cerrado' : 'Balance global no cierra'}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tarjetas.map((tarjeta) => (
          <div key={tarjeta.etiqueta} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {tarjeta.etiqueta}
            </p>
            <p className="mt-1 text-lg font-semibold text-brand-charcoal">{tarjeta.valor}</p>
          </div>
        ))}
      </div>

      {verificacion.bloques.length === 0 ? (
        <div className="mt-4">
          <Aviso tono="advertencia" titulo="Sin datos de balance">
            La verificación no devolvió el balance por bloque.
          </Aviso>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="px-2 py-2">Bloque</th>
                <th className="px-2 py-2">Cat.</th>
                <th className="px-2 py-2 text-right">Entradas</th>
                <th className="px-2 py-2 text-right">Salidas</th>
                <th className="px-2 py-2 text-right">Δ m³/d</th>
                <th className="px-2 py-2 text-right">|Δ%|</th>
                <th className="px-2 py-2">Estado</th>
                <th className="px-2 py-2">Justificación</th>
              </tr>
            </thead>
            <tbody>
              {verificacion.bloques.map((fila) => (
                <tr key={fila.codigo} className="border-b border-slate-100 align-top">
                  <td className="px-2 py-2 font-medium text-brand-charcoal">{fila.codigo}</td>
                  <td className="px-2 py-2 text-slate-600">{fila.cat_bloque}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {formatearM3d(fila.entradas_m3d)}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {formatearM3d(fila.salidas_m3d)}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {formatearM3d(fila.delta_m3d)}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {formatearPct(Math.abs(fila.delta_pct))}
                  </td>
                  <td className="px-2 py-2">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${chipEstado(fila.estado)}`}
                    >
                      {etiquetaEstado(fila.estado)}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-xs text-slate-600">
                    {fila.justificacion_balance?.trim() || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-xs text-slate-500">
        {verificacion.bloques.length} bloques · Δ global {formatearNumero(global.delta_m3d)} m³/d ·
        tolerancia y estados calculados por la verificación del Worker.
      </p>
    </section>
  )
}
