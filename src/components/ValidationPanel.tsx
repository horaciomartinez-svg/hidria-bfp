import { useCallback, useEffect, useState } from 'react'
import { mensajeDeError, verificarBFD, type Verificacion } from '../lib/api'
import { nombreCategoria } from '../lib/catalogos'
import { formatearM3d, formatearNumero, formatearPct } from '../lib/formato'
import { Aviso, Badge, Cargando, ChipBalance } from './ui'

type Estado =
  | { tipo: 'inicial' }
  | { tipo: 'validando' }
  | { tipo: 'ok'; datos: Verificacion }
  | { tipo: 'error'; mensaje: string }

interface Props {
  proyectoId: number
  /** Cambia cuando la tabla de corrientes se recarga (dispara revalidación). */
  claveDatos: number
  hayDatos: boolean
}

function TarjetaResumen({
  etiqueta,
  valor,
  detalle,
}: {
  etiqueta: string
  valor: string
  detalle?: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-slate-400">{etiqueta}</p>
      <p className="mt-1 text-xl font-bold text-brand-charcoal">{valor}</p>
      {detalle ? <p className="text-xs text-slate-500">{detalle}</p> : null}
    </div>
  )
}

/** Panel «Validación del BFD» — subconjunto P1 del /verificar (ADR-008 G2). */
export function ValidationPanel({ proyectoId, claveDatos, hayDatos }: Props) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'inicial' })

  const validar = useCallback(async () => {
    setEstado({ tipo: 'validando' })
    try {
      const datos = await verificarBFD(proyectoId)
      setEstado({ tipo: 'ok', datos })
    } catch (error) {
      setEstado({ tipo: 'error', mensaje: mensajeDeError(error) })
    }
  }, [proyectoId])

  useEffect(() => {
    if (!hayDatos) {
      setEstado({ tipo: 'inicial' })
      return
    }
    let activo = true
    setEstado({ tipo: 'validando' })
    verificarBFD(proyectoId)
      .then((datos) => {
        if (activo) setEstado({ tipo: 'ok', datos })
      })
      .catch((error: unknown) => {
        if (activo) setEstado({ tipo: 'error', mensaje: mensajeDeError(error) })
      })
    return () => {
      activo = false
    }
  }, [proyectoId, claveDatos, hayDatos])

  const datos = estado.tipo === 'ok' ? estado.datos : null

  return (
    <section className="tarjeta overflow-hidden" aria-labelledby="validacion-titulo">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="validacion-titulo"
            className="text-lg font-semibold text-brand-charcoal"
          >
            Validación del BFD
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Balance global, balance por bloque y hallazgos de las reglas P1. Se recalcula
            al modificar las corrientes.
          </p>
        </div>
        <button
          type="button"
          className="boton-primario self-start sm:self-auto"
          onClick={() => void validar()}
          disabled={estado.tipo === 'validando'}
        >
          {estado.tipo === 'validando' ? 'Validando…' : 'Validar BFD'}
        </button>
      </div>

      <div className="space-y-4 p-5" aria-live="polite">
        {estado.tipo === 'inicial' ? (
          <Aviso tono="info" titulo="Sin corrientes que validar">
            Captura al menos una corriente en la tabla superior y presiona «Validar BFD»
            para calcular el balance.
          </Aviso>
        ) : null}

        {estado.tipo === 'validando' ? (
          <Cargando texto="Calculando balance global y por bloque…" />
        ) : null}

        {estado.tipo === 'error' ? (
          <div>
            <Aviso tono="error" titulo="No se pudo validar el BFD">
              {estado.mensaje}
            </Aviso>
            <button
              type="button"
              className="boton-secundario mt-3"
              onClick={() => void validar()}
            >
              Reintentar validación
            </button>
          </div>
        ) : null}

        {datos ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                className={
                  datos.valido
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }
              >
                {datos.valido ? '✓ BFD válido' : '✕ BFD con hallazgos'}
              </Badge>
              <Badge
                className={
                  datos.exportable
                    ? 'border-brand-blue/20 bg-brand-blue/10 text-brand-blue'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }
              >
                {datos.exportable
                  ? 'Exportable en P1 (valido + responsable)'
                  : 'No exportable todavía'}
              </Badge>
              {!datos.exportable && datos.valido ? (
                <span className="text-xs text-slate-500">
                  Falta el responsable del BFD (R-4).
                </span>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <TarjetaResumen
                etiqueta="Entradas externas"
                valor={formatearM3d(datos.balance_global.entradas_m3d)}
              />
              <TarjetaResumen
                etiqueta="Salidas externas"
                valor={formatearM3d(datos.balance_global.salidas_m3d)}
              />
              <TarjetaResumen
                etiqueta="Δ global"
                valor={formatearM3d(datos.balance_global.delta_m3d)}
              />
              <TarjetaResumen
                etiqueta="Δ global %"
                valor={formatearPct(datos.balance_global.delta_pct)}
              />
              <TarjetaResumen
                etiqueta="¿Cierra?"
                valor={datos.balance_global.cierra ? 'Sí' : 'No'}
                detalle={
                  datos.balance_global.cierra
                    ? 'Entradas = salidas externas'
                    : 'Revisa las corrientes externas'
                }
              />
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Balance por bloque
              </h3>
              {datos.bloques.length === 0 ? (
                <p className="mt-2 text-sm text-slate-600">
                  No hay bloques en el proyecto.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="tabla-datos min-w-[820px]">
                    <thead>
                      <tr>
                        <th scope="col">Bloque</th>
                        <th scope="col">Categoría</th>
                        <th scope="col">Entradas</th>
                        <th scope="col">Salidas</th>
                        <th scope="col">Δ m³/d</th>
                        <th scope="col">Δ %</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Justificación</th>
                      </tr>
                    </thead>
                    <tbody>
                      {datos.bloques.map((bloque) => (
                        <tr key={bloque.codigo}>
                          <td className="font-mono text-xs font-semibold text-brand-charcoal">
                            {bloque.codigo}
                          </td>
                          <td className="whitespace-nowrap text-slate-600">
                            {nombreCategoria(bloque.cat_bloque)}
                          </td>
                          <td className="whitespace-nowrap">
                            {formatearNumero(bloque.entradas_m3d)}
                          </td>
                          <td className="whitespace-nowrap">
                            {formatearNumero(bloque.salidas_m3d)}
                          </td>
                          <td className="whitespace-nowrap">
                            {formatearNumero(bloque.delta_m3d)}
                          </td>
                          <td className="whitespace-nowrap">
                            {formatearPct(bloque.delta_pct)}
                          </td>
                          <td>
                            <ChipBalance estado={bloque.estado} />
                          </td>
                          <td className="max-w-[220px] text-xs text-slate-600">
                            {bloque.justificacion_balance || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Hallazgos ({datos.hallazgos.length})
                </h3>
                {datos.hallazgos.length === 0 ? (
                  <div className="mt-2">
                    <Aviso tono="exito">Sin hallazgos de error en la validación P1.</Aviso>
                  </div>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {datos.hallazgos.map((hallazgo, indice) => (
                      <li
                        key={`${hallazgo.codigo}-${hallazgo.bloque ?? ''}-${hallazgo.corriente_id ?? ''}-${indice}`}
                      >
                        <Aviso
                          tono={hallazgo.severidad === 'error' ? 'error' : 'advertencia'}
                          titulo={`${hallazgo.codigo}${
                            hallazgo.bloque ? ` · ${hallazgo.bloque}` : ''
                          }`}
                        >
                          {hallazgo.mensaje}
                        </Aviso>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Advertencias ({datos.advertencias.length})
                </h3>
                {datos.advertencias.length === 0 ? (
                  <div className="mt-2">
                    <Aviso tono="info">Sin advertencias adicionales.</Aviso>
                  </div>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {datos.advertencias.map((advertencia, indice) => (
                      <li key={`${advertencia.codigo}-${indice}`}>
                        <Aviso
                          tono="advertencia"
                          titulo={`${advertencia.codigo} (no bloqueante)`}
                        >
                          {advertencia.mensaje}
                        </Aviso>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Subconjunto P1 de la verificación del grafo. El checklist completo de 10 puntos,
              el balance por bloque y el candado de exportación están en la pantalla «Diagrama»
              (P3, ADR-010).
            </p>
          </>
        ) : null}
      </div>
    </section>
  )
}
