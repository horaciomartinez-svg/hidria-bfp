import { Fragment, useState } from 'react'
import type { FormEvent } from 'react'
import {
  actualizarBloque,
  crearBloque,
  eliminarBloque,
  mensajeDeError,
  type Advertencia,
  type Bloque,
} from '../lib/api'
import {
  CATEGORIAS_BLOQUE,
  CLASE_BADGE_CATEGORIA,
  nombreCategoria,
  prefijoCategoria,
} from '../lib/catalogos'
import { Aviso, Badge, Campo } from './ui'

interface Props {
  proyectoId: number
  bloques: Bloque[]
  onRefrescar: () => Promise<void>
}

interface FormularioNuevo {
  catBloque: string
  nombre: string
  descripcion: string
  justificacion: string
}

interface FormularioEdicion {
  nombre: string
  descripcion: string
  justificacion: string
}

const NUEVO_VACIO: FormularioNuevo = {
  catBloque: '1',
  nombre: '',
  descripcion: '',
  justificacion: '',
}

function validarBloque(
  nombre: string,
  descripcion: string,
  justificacion: string,
): string | null {
  if (nombre.trim().length < 2) return 'El nombre del bloque debe tener al menos 2 caracteres.'
  if (nombre.trim().length > 120) return 'El nombre del bloque admite máximo 120 caracteres.'
  if (descripcion.trim().length > 300) return 'La descripción admite máximo 300 caracteres.'
  if (justificacion.trim().length > 500) {
    return 'La justificación del balance admite máximo 500 caracteres.'
  }
  return null
}

/** Paso 2 · Tabla de bloques (Arch. §3 paso 2; API-P1 §3). */
export function BlocksTable({ proyectoId, bloques, onRefrescar }: Props) {
  const [agregando, setAgregando] = useState(false)
  const [nuevo, setNuevo] = useState<FormularioNuevo>(NUEVO_VACIO)
  const [editandoCodigo, setEditandoCodigo] = useState<string | null>(null)
  const [edicion, setEdicion] = useState<FormularioEdicion>({
    nombre: '',
    descripcion: '',
    justificacion: '',
  })
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)
  const [advertencias, setAdvertencias] = useState<Advertencia[]>([])

  const bloqueEnEdicion =
    editandoCodigo === null
      ? null
      : (bloques.find((bloque) => bloque.codigo === editandoCodigo) ?? null)

  function limpiarMensajes() {
    setError(null)
    setExito(null)
    setAdvertencias([])
  }

  async function manejarCrear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    limpiarMensajes()
    const problema = validarBloque(nuevo.nombre, nuevo.descripcion, nuevo.justificacion)
    if (problema) {
      setError(problema)
      return
    }
    setGuardando(true)
    try {
      const { dato, advertencias: nuevasAdvertencias } = await crearBloque(proyectoId, {
        cat_bloque: Number(nuevo.catBloque),
        nombre_bloque: nuevo.nombre.trim(),
        descripcion_bloque: nuevo.descripcion.trim() || null,
        justificacion_balance: nuevo.justificacion.trim() || null,
      })
      setExito(
        `Bloque ${dato.codigo} creado con código autogenerado por el servidor (${
          prefijoCategoria(dato.cat_bloque)
        }-NN, sin reutilizar códigos históricos).`,
      )
      setAdvertencias(nuevasAdvertencias)
      setNuevo(NUEVO_VACIO)
      setAgregando(false)
      await onRefrescar()
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido))
    } finally {
      setGuardando(false)
    }
  }

  function iniciarEdicion(bloque: Bloque) {
    limpiarMensajes()
    setConfirmando(null)
    setEditandoCodigo(bloque.codigo)
    setEdicion({
      nombre: bloque.nombre_bloque,
      descripcion: bloque.descripcion_bloque ?? '',
      justificacion: bloque.justificacion_balance ?? '',
    })
  }

  async function manejarEdicion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!bloqueEnEdicion) return
    limpiarMensajes()
    const problema = validarBloque(edicion.nombre, edicion.descripcion, edicion.justificacion)
    if (problema) {
      setError(problema)
      return
    }
    setGuardando(true)
    try {
      const { advertencias: nuevasAdvertencias } = await actualizarBloque(
        proyectoId,
        bloqueEnEdicion.codigo,
        {
          codigo: bloqueEnEdicion.codigo,
          cat_bloque: bloqueEnEdicion.cat_bloque,
          nombre_bloque: edicion.nombre.trim(),
          descripcion_bloque: edicion.descripcion.trim() || null,
          justificacion_balance: edicion.justificacion.trim() || null,
        },
      )
      setExito(`Bloque ${bloqueEnEdicion.codigo} actualizado.`)
      setAdvertencias(nuevasAdvertencias)
      setEditandoCodigo(null)
      await onRefrescar()
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido))
    } finally {
      setGuardando(false)
    }
  }

  async function confirmarEliminacion(bloque: Bloque) {
    limpiarMensajes()
    setGuardando(true)
    try {
      const resultado = await eliminarBloque(proyectoId, bloque.codigo)
      setExito(
        `Bloque ${resultado.eliminado} eliminado. Corrientes eliminadas en cascada: ${
          resultado.corrientesEliminadas
        }. El código queda en el histórico y no se reutilizará (R-9).`,
      )
      setConfirmando(null)
      setEditandoCodigo(null)
      await onRefrescar()
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section className="tarjeta overflow-hidden" aria-labelledby="bloques-titulo">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="bloques-titulo" className="text-lg font-semibold text-brand-charcoal">
            Tabla de bloques
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {bloques.length === 0
              ? 'Aún no hay bloques. Cada renglón es una etapa funcional del diagrama.'
              : `${bloques.length} bloque(s) registrados. Un renglón = una etapa funcional (no un equipo).`}
          </p>
        </div>
        <button
          type="button"
          className="boton-primario self-start sm:self-auto"
          onClick={() => {
            limpiarMensajes()
            setConfirmando(null)
            setAgregando((anterior) => !anterior)
          }}
        >
          {agregando ? 'Cerrar formulario' : '+ Agregar bloque'}
        </button>
      </div>

      <div className="space-y-3 p-5">
        {exito ? (
          <Aviso tono="exito" titulo="Listo">
            {exito}
          </Aviso>
        ) : null}
        {error ? (
          <Aviso tono="error" titulo="No se pudo completar la operación">
            {error}
          </Aviso>
        ) : null}
        {advertencias.length > 0 ? (
          <Aviso tono="advertencia" titulo="Advertencias de la API (no bloqueantes)">
            <ul className="list-disc space-y-1 pl-4">
              {advertencias.map((advertencia, indice) => (
                <li key={`${advertencia.codigo}-${indice}`}>
                  <span className="font-mono text-xs">{advertencia.codigo}</span>{' '}
                  {advertencia.mensaje}
                </li>
              ))}
            </ul>
          </Aviso>
        ) : null}

        {agregando ? (
          <form
            onSubmit={manejarCrear}
            className="rounded-xl border border-brand-turquoise/30 bg-cyan-50/40 p-4"
            noValidate
          >
            <h3 className="text-sm font-semibold uppercase tracking-wide text-brand-blue">
              Nuevo bloque
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Campo
                id="nuevo-bloque-categoria"
                etiqueta="Categoría"
                requerido
                ayuda="El código se autogenera por categoría (CAP, ALM, PRE, PRO, TRA, EVA)."
              >
                <select
                  id="nuevo-bloque-categoria"
                  className="campo-input"
                  value={nuevo.catBloque}
                  onChange={(evento) =>
                    setNuevo((anterior) => ({
                      ...anterior,
                      catBloque: evento.target.value,
                    }))
                  }
                >
                  {CATEGORIAS_BLOQUE.map((categoria) => (
                    <option key={categoria.valor} value={categoria.valor}>
                      {categoria.valor} · {categoria.nombre} ({categoria.prefijo})
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo
                id="nuevo-bloque-nombre"
                etiqueta="Nombre del bloque"
                requerido
                ayuda="Función, no equipo; se recomiendan 2 a 5 palabras (ej. «Torres de enfriamiento»)."
              >
                <input
                  id="nuevo-bloque-nombre"
                  type="text"
                  className="campo-input"
                  value={nuevo.nombre}
                  onChange={(evento) =>
                    setNuevo((anterior) => ({ ...anterior, nombre: evento.target.value }))
                  }
                  maxLength={120}
                  placeholder="Ej. Torres de enfriamiento"
                  aria-required="true"
                />
              </Campo>

              <Campo
                id="nuevo-bloque-descripcion"
                etiqueta="Descripción (opcional)"
                ayuda="Texto adicional que aparecerá dentro del cuadro del BFD."
              >
                <input
                  id="nuevo-bloque-descripcion"
                  type="text"
                  className="campo-input"
                  value={nuevo.descripcion}
                  onChange={(evento) =>
                    setNuevo((anterior) => ({
                      ...anterior,
                      descripcion: evento.target.value,
                    }))
                  }
                  maxLength={300}
                />
              </Campo>

              <Campo
                id="nuevo-bloque-justificacion"
                etiqueta="Justificación del balance (opcional)"
                ayuda="Solo se usa si el balance del bloque tiene una diferencia mayor a 0% y menor a 5% (RB-BFP-6)."
              >
                <input
                  id="nuevo-bloque-justificacion"
                  type="text"
                  className="campo-input"
                  value={nuevo.justificacion}
                  onChange={(evento) =>
                    setNuevo((anterior) => ({
                      ...anterior,
                      justificacion: evento.target.value,
                    }))
                  }
                  maxLength={500}
                />
              </Campo>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="submit" className="boton-primario" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar bloque'}
              </button>
              <button
                type="button"
                className="boton-secundario"
                onClick={() => {
                  setAgregando(false)
                  setNuevo(NUEVO_VACIO)
                  setError(null)
                }}
              >
                Cancelar
              </button>
              <p className="text-xs text-slate-500">
                Código estimado al guardar:{' '}
                <span className="font-mono font-semibold text-brand-blue">
                  {prefijoCategoria(Number(nuevo.catBloque))}-NN
                </span>{' '}
                — lo asigna el servidor y no se reutiliza (R-9).
              </p>
            </div>
          </form>
        ) : null}

        {bloques.length === 0 && !agregando ? (
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
            <p className="text-sm font-semibold text-brand-charcoal">
              Todavía no hay bloques
            </p>
            <p className="mt-1 max-w-md text-sm text-slate-600">
              Agrega la primera etapa funcional del diagrama. El código se asigna
              automáticamente según la categoría.
            </p>
            <button
              type="button"
              className="boton-primario mt-4"
              onClick={() => setAgregando(true)}
            >
              + Agregar el primer bloque
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla-datos min-w-[760px]">
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Categoría</th>
                  <th scope="col">Nombre y descripción</th>
                  <th scope="col">Justificación de balance</th>
                  <th scope="col" className="text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {bloques.map((bloque) => (
                  <Fragment key={bloque.codigo}>
                    <tr>
                      <td>
                        <Badge className={CLASE_BADGE_CATEGORIA[bloque.cat_bloque]}>
                          {bloque.codigo}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap text-slate-700">
                        {nombreCategoria(bloque.cat_bloque)}
                      </td>
                      <td>
                        <p className="font-medium text-brand-charcoal">
                          {bloque.nombre_bloque}
                        </p>
                        {bloque.descripcion_bloque ? (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {bloque.descripcion_bloque}
                          </p>
                        ) : null}
                      </td>
                      <td className="max-w-[220px]">
                        {bloque.justificacion_balance ? (
                          <span
                            className="line-clamp-2 text-xs text-slate-600"
                            title={bloque.justificacion_balance}
                          >
                            {bloque.justificacion_balance}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">
                            — (solo si |Δ%| &lt; 5)
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            className="boton-mini"
                            onClick={() => iniciarEdicion(bloque)}
                            aria-label={`Editar bloque ${bloque.codigo}`}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="boton-peligro"
                            onClick={() => {
                              limpiarMensajes()
                              setEditandoCodigo(null)
                              setConfirmando(bloque.codigo)
                            }}
                            aria-label={`Eliminar bloque ${bloque.codigo}`}
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>

                    {editandoCodigo === bloque.codigo && bloqueEnEdicion ? (
                      <tr>
                        <td colSpan={5} className="bg-cyan-50/40">
                          <form onSubmit={manejarEdicion} className="space-y-3" noValidate>
                            <p className="text-sm font-semibold text-brand-blue">
                              Editando {bloqueEnEdicion.codigo} ·{' '}
                              {nombreCategoria(bloqueEnEdicion.cat_bloque)} (código y
                              categoría inmutables)
                            </p>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <Campo
                                id={`editar-nombre-${bloqueEnEdicion.codigo}`}
                                etiqueta="Nombre del bloque"
                                requerido
                              >
                                <input
                                  id={`editar-nombre-${bloqueEnEdicion.codigo}`}
                                  type="text"
                                  className="campo-input"
                                  value={edicion.nombre}
                                  onChange={(evento) =>
                                    setEdicion((anterior) => ({
                                      ...anterior,
                                      nombre: evento.target.value,
                                    }))
                                  }
                                  maxLength={120}
                                  aria-required="true"
                                />
                              </Campo>
                              <Campo
                                id={`editar-descripcion-${bloqueEnEdicion.codigo}`}
                                etiqueta="Descripción (opcional)"
                              >
                                <input
                                  id={`editar-descripcion-${bloqueEnEdicion.codigo}`}
                                  type="text"
                                  className="campo-input"
                                  value={edicion.descripcion}
                                  onChange={(evento) =>
                                    setEdicion((anterior) => ({
                                      ...anterior,
                                      descripcion: evento.target.value,
                                    }))
                                  }
                                  maxLength={300}
                                />
                              </Campo>
                              <div className="sm:col-span-2">
                                <Campo
                                  id={`editar-justificacion-${bloqueEnEdicion.codigo}`}
                                  etiqueta="Justificación del balance (opcional)"
                                  ayuda="Obligatoria si el balance del bloque difiere menos de 5% (RB-BFP-6)."
                                >
                                  <textarea
                                    id={`editar-justificacion-${bloqueEnEdicion.codigo}`}
                                    className="campo-input min-h-[72px] resize-y"
                                    value={edicion.justificacion}
                                    onChange={(evento) =>
                                      setEdicion((anterior) => ({
                                        ...anterior,
                                        justificacion: evento.target.value,
                                      }))
                                    }
                                    maxLength={500}
                                    rows={2}
                                  />
                                </Campo>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="submit"
                                className="boton-primario"
                                disabled={guardando}
                              >
                                {guardando ? 'Guardando…' : 'Guardar cambios'}
                              </button>
                              <button
                                type="button"
                                className="boton-secundario"
                                onClick={() => setEditandoCodigo(null)}
                              >
                                Cancelar
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    ) : null}

                    {confirmando === bloque.codigo ? (
                      <tr>
                        <td colSpan={5} className="bg-rose-50/70">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-sm text-rose-900">
                              ¿Eliminar el bloque <strong>{bloque.codigo}</strong>? Se
                              eliminarán en cascada sus corrientes asociadas y el código
                              quedará en el histórico: <strong>no se reutilizará</strong>{' '}
                              (R-9).
                            </p>
                            <div className="flex shrink-0 gap-2">
                              <button
                                type="button"
                                className="boton-peligro-solido"
                                onClick={() => void confirmarEliminacion(bloque)}
                                disabled={guardando}
                              >
                                Sí, eliminar
                              </button>
                              <button
                                type="button"
                                className="boton-secundario"
                                onClick={() => setConfirmando(null)}
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
