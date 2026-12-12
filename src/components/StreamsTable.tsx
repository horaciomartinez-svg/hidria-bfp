import { Fragment, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  actualizarCorriente,
  crearCorriente,
  eliminarCorriente,
  mensajeDeError,
  type Advertencia,
  type Bloque,
  type Corriente,
  type CorrienteInput,
  type EstadoFisico,
  type TipoCorriente,
} from '../lib/api'
import { convertirAM3d, type UnidadCaudal } from '../lib/bfpUnits'
import {
  CLASE_BADGE_TIPO,
  ESTADOS_FISICOS,
  TIPOS_CORRIENTE,
  infoTipoCorriente,
  nombreCategoria,
  reglasDeTipo,
  UNIDADES_CAPTURA,
  type ReglasCorriente,
} from '../lib/catalogos'
import { formatearM3d, formatearNumero } from '../lib/formato'
import { Aviso, Badge, Campo } from './ui'

interface Props {
  proyectoId: number
  bloques: Bloque[]
  corrientes: Corriente[]
  onRefrescar: () => Promise<void>
}

interface FormularioCorriente {
  tipo: TipoCorriente
  origenBloqueId: string
  origenTexto: string
  destinoBloqueId: string
  destinoTexto: string
  caudal: string
  unidad: UnidadCaudal
  esEstimado: boolean
  metodoEstimacion: string
  fuenteDato: string
  estadoFisico: '' | EstadoFisico
}

type CampoCorriente = keyof FormularioCorriente
type ErroresCorriente = Partial<Record<CampoCorriente, string>>

const FORMULARIO_VACIO: FormularioCorriente = {
  tipo: 'entrada_externa',
  origenBloqueId: '',
  origenTexto: '',
  destinoBloqueId: '',
  destinoTexto: '',
  caudal: '',
  unidad: 'm3/d',
  esEstimado: false,
  metodoEstimacion: '',
  fuenteDato: '',
  estadoFisico: '',
}

function formularioDesdeCorriente(corriente: Corriente): FormularioCorriente {
  const estadoFisico =
    corriente.estado_fisico === 'S' ||
    corriente.estado_fisico === 'L' ||
    corriente.estado_fisico === 'V'
      ? corriente.estado_fisico
      : ''
  return {
    tipo: corriente.tipo,
    origenBloqueId: corriente.origen_bloque_id
      ? String(corriente.origen_bloque_id)
      : '',
    origenTexto: corriente.origen_texto ?? '',
    destinoBloqueId: corriente.destino_bloque_id
      ? String(corriente.destino_bloque_id)
      : '',
    destinoTexto: corriente.destino_texto ?? '',
    caudal: String(corriente.caudal),
    unidad: corriente.unidad,
    esEstimado: Boolean(corriente.es_estimado),
    metodoEstimacion: corriente.metodo_estimacion ?? '',
    fuenteDato: corriente.fuente_dato ?? '',
    estadoFisico,
  }
}

function validarCorriente(
  formulario: FormularioCorriente,
  reglas: ReglasCorriente,
): ErroresCorriente {
  const errores: ErroresCorriente = {}

  const caudal = Number(formulario.caudal)
  if (!formulario.caudal.trim() || !Number.isFinite(caudal) || caudal <= 0) {
    errores.caudal = 'El caudal debe ser un número mayor que 0 (A-13 / RB-BFP-5).'
  }

  if (reglas.usaOrigenBloque && !formulario.origenBloqueId) {
    errores.origenBloqueId = 'Selecciona el bloque de origen.'
  }
  if (reglas.usaDestinoBloque && !formulario.destinoBloqueId) {
    errores.destinoBloqueId = 'Selecciona el bloque de destino.'
  }
  if (reglas.requiereOrigenTexto && !formulario.origenTexto.trim()) {
    errores.origenTexto = 'La procedencia externa es obligatoria (R-7).'
  }
  if (reglas.requiereDestinoTexto && !formulario.destinoTexto.trim()) {
    errores.destinoTexto = 'El destino externo es obligatorio (R-7).'
  }

  if (formulario.esEstimado) {
    if (!formulario.metodoEstimacion.trim()) {
      errores.metodoEstimacion =
        'Declara el método de estimación (horas × placa, llenados × capacidad…) (RB-BFP-7).'
    }
    if (formulario.metodoEstimacion.trim().length > 500) {
      errores.metodoEstimacion = 'Máximo 500 caracteres.'
    }
  } else if (!formulario.fuenteDato.trim()) {
    errores.fuenteDato =
      'Registra la fuente del dato medido: medidor, recibo o bitácora (R-5).'
  }
  if (formulario.fuenteDato.trim().length > 500) {
    errores.fuenteDato = 'Máximo 500 caracteres.'
  }

  if (formulario.origenTexto.trim().length > 500) {
    errores.origenTexto = 'Máximo 500 caracteres.'
  }
  if (formulario.destinoTexto.trim().length > 500) {
    errores.destinoTexto = 'Máximo 500 caracteres.'
  }

  return errores
}

function construirInput(
  formulario: FormularioCorriente,
  reglas: ReglasCorriente,
): CorrienteInput {
  return {
    tipo: formulario.tipo,
    origen_bloque_id:
      reglas.usaOrigenBloque && formulario.origenBloqueId
        ? Number(formulario.origenBloqueId)
        : null,
    origen_texto: formulario.origenTexto.trim() || null,
    destino_bloque_id:
      reglas.usaDestinoBloque && formulario.destinoBloqueId
        ? Number(formulario.destinoBloqueId)
        : null,
    destino_texto: formulario.destinoTexto.trim() || null,
    caudal: Number(formulario.caudal),
    unidad: formulario.unidad,
    es_estimado: formulario.esEstimado,
    metodo_estimacion: formulario.esEstimado
      ? formulario.metodoEstimacion.trim()
      : null,
    fuente_dato: formulario.fuenteDato.trim() || null,
    estado_fisico: formulario.estadoFisico || null,
  }
}

function describirBloque(bloques: Bloque[], id: number | null): string {
  if (id === null) return '—'
  const bloque = bloques.find((candidato) => candidato.id === id)
  return bloque ? `${bloque.codigo} · ${bloque.nombre_bloque}` : `Bloque #${id}`
}

/** Paso 3 · Tabla de corrientes (Arch. §3 paso 3; API-P1 §4). */
export function StreamsTable({ proyectoId, bloques, corrientes, onRefrescar }: Props) {
  const [agregando, setAgregando] = useState(false)
  const [nuevo, setNuevo] = useState<FormularioCorriente>(FORMULARIO_VACIO)
  const [erroresNuevo, setErroresNuevo] = useState<ErroresCorriente>({})
  const [editandoId, setEditandoId] = useState<number | null>(null)
  const [edicion, setEdicion] = useState<FormularioCorriente>(FORMULARIO_VACIO)
  const [erroresEdicion, setErroresEdicion] = useState<ErroresCorriente>({})
  const [confirmando, setConfirmando] = useState<number | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)
  const [advertencias, setAdvertencias] = useState<Advertencia[]>([])

  function limpiarMensajes() {
    setError(null)
    setExito(null)
    setAdvertencias([])
  }

  function aplicarCambios(
    formulario: FormularioCorriente,
    cambios: Partial<FormularioCorriente>,
  ): FormularioCorriente {
    return { ...formulario, ...cambios }
  }

  function cambiarNuevo(cambios: Partial<FormularioCorriente>) {
    setNuevo((anterior) => aplicarCambios(anterior, cambios))
    setErroresNuevo((anteriores) => {
      const siguientes = { ...anteriores }
      for (const clave of Object.keys(cambios) as CampoCorriente[]) delete siguientes[clave]
      return siguientes
    })
  }

  function cambiarEdicion(cambios: Partial<FormularioCorriente>) {
    setEdicion((anterior) => aplicarCambios(anterior, cambios))
    setErroresEdicion((anteriores) => {
      const siguientes = { ...anteriores }
      for (const clave of Object.keys(cambios) as CampoCorriente[]) delete siguientes[clave]
      return siguientes
    })
  }

  function cambiarTipo(
    actual: FormularioCorriente,
    tipo: TipoCorriente,
  ): FormularioCorriente {
    const reglas = reglasDeTipo(tipo)
    return {
      ...actual,
      tipo,
      origenBloqueId: reglas.usaOrigenBloque ? actual.origenBloqueId : '',
      origenTexto: reglas.requiereOrigenTexto ? actual.origenTexto : '',
      destinoBloqueId: reglas.usaDestinoBloque ? actual.destinoBloqueId : '',
      destinoTexto: reglas.requiereDestinoTexto ? actual.destinoTexto : '',
    }
  }

  async function manejarCrear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    limpiarMensajes()
    const reglas = reglasDeTipo(nuevo.tipo)
    const errores = validarCorriente(nuevo, reglas)
    if (Object.keys(errores).length > 0) {
      setErroresNuevo(errores)
      return
    }
    setGuardando(true)
    try {
      const { dato, advertencias: nuevasAdvertencias } = await crearCorriente(
        proyectoId,
        construirInput(nuevo, reglas),
      )
      setExito(
        `Corriente #${dato.id} creada: ${formatearM3d(dato.caudal_m3d)} normalizados (${infoTipoCorriente(dato.tipo).etiqueta}).`,
      )
      setAdvertencias(nuevasAdvertencias)
      setNuevo(FORMULARIO_VACIO)
      setAgregando(false)
      await onRefrescar()
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido))
    } finally {
      setGuardando(false)
    }
  }

  function iniciarEdicion(corriente: Corriente) {
    limpiarMensajes()
    setConfirmando(null)
    setAgregando(false)
    setEditandoId(corriente.id)
    setEdicion(formularioDesdeCorriente(corriente))
    setErroresEdicion({})
  }

  async function manejarEdicion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (editandoId === null) return
    limpiarMensajes()
    const reglas = reglasDeTipo(edicion.tipo)
    const errores = validarCorriente(edicion, reglas)
    if (Object.keys(errores).length > 0) {
      setErroresEdicion(errores)
      return
    }
    setGuardando(true)
    try {
      const { dato, advertencias: nuevasAdvertencias } = await actualizarCorriente(
        proyectoId,
        editandoId,
        construirInput(edicion, reglas),
      )
      setExito(`Corriente #${dato.id} actualizada: ${formatearM3d(dato.caudal_m3d)}.`)
      setAdvertencias(nuevasAdvertencias)
      setEditandoId(null)
      await onRefrescar()
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido))
    } finally {
      setGuardando(false)
    }
  }

  async function confirmarEliminacion(corriente: Corriente) {
    limpiarMensajes()
    setGuardando(true)
    try {
      await eliminarCorriente(proyectoId, corriente.id)
      setExito(
        `Corriente #${corriente.id} (${infoTipoCorriente(corriente.tipo).etiqueta}) eliminada.`,
      )
      setConfirmando(null)
      if (editandoId === corriente.id) setEditandoId(null)
      await onRefrescar()
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido))
    } finally {
      setGuardando(false)
    }
  }

  function renderCampos(
    prefijo: string,
    formulario: FormularioCorriente,
    errores: ErroresCorriente,
    onCambio: (cambios: Partial<FormularioCorriente>) => void,
  ) {
    const reglas = reglasDeTipo(formulario.tipo)
    const conversion =
      formulario.caudal.trim() === ''
        ? null
        : convertirAM3d(Number(formulario.caudal), formulario.unidad)
    const bloqueOrigen = bloques.find(
      (bloque) => String(bloque.id) === formulario.origenBloqueId,
    )
    const esSalidaDesdeNoEva =
      (formulario.tipo === 'salida_sistema' || formulario.tipo === 'retiro_lodos') &&
      bloqueOrigen !== undefined &&
      bloqueOrigen.cat_bloque !== 6
    const excepcionProducto =
      formulario.tipo === 'salida_sistema' &&
      esSalidaDesdeNoEva &&
      /producto|incorporad[oa]s?/i.test(formulario.destinoTexto)

    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          id={`${prefijo}-tipo`}
          etiqueta="Tipo de corriente"
          requerido
          ayuda={infoTipoCorriente(formulario.tipo).descripcion}
        >
          <select
            id={`${prefijo}-tipo`}
            className="campo-input"
            value={formulario.tipo}
            onChange={(evento) =>
              onCambio(
                cambiarTipo(formulario, evento.target.value as TipoCorriente),
              )
            }
          >
            {TIPOS_CORRIENTE.map((tipo) => (
              <option key={tipo.valor} value={tipo.valor}>
                {tipo.etiqueta}
              </option>
            ))}
          </select>
        </Campo>

        {reglas.usaOrigenBloque ? (
          <Campo
            id={`${prefijo}-origen-bloque`}
            etiqueta="Bloque de origen"
            requerido
            error={errores.origenBloqueId}
            ayuda={
              formulario.tipo === 'entrada_externa'
                ? undefined
                : 'Debe ser un bloque del proyecto.'
            }
          >
            <select
              id={`${prefijo}-origen-bloque`}
              className="campo-input"
              value={formulario.origenBloqueId}
              onChange={(evento) =>
                onCambio({ origenBloqueId: evento.target.value })
              }
              aria-required="true"
            >
              <option value="">Selecciona un bloque…</option>
              {bloques.map((bloque) => (
                <option key={bloque.id} value={bloque.id}>
                  {bloque.codigo} · {bloque.nombre_bloque} (
                  {nombreCategoria(bloque.cat_bloque)})
                </option>
              ))}
            </select>
          </Campo>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Bloque de origen
            </p>
            <p className="mt-1 text-sm text-slate-600">
              — (cruza la frontera del sistema)
            </p>
          </div>
        )}

        {reglas.requiereOrigenTexto ? (
          <Campo
            id={`${prefijo}-origen-texto`}
            etiqueta="Procedencia externa"
            requerido
            error={errores.origenTexto}
            ayuda="Ej. Red municipal, pozo profundo, río (R-7)."
          >
            <input
              id={`${prefijo}-origen-texto`}
              type="text"
              className="campo-input"
              value={formulario.origenTexto}
              onChange={(evento) => onCambio({ origenTexto: evento.target.value })}
              maxLength={500}
              aria-required="true"
              placeholder="Ej. Red municipal"
            />
          </Campo>
        ) : null}

        {reglas.usaDestinoBloque ? (
          <Campo
            id={`${prefijo}-destino-bloque`}
            etiqueta="Bloque de destino"
            requerido
            error={errores.destinoBloqueId}
            ayuda={
              formulario.tipo === 'recirculacion'
                ? 'Línea discontinua que regresa al bloque; no suma como entrada nueva (RB-BFP-9).'
                : undefined
            }
          >
            <select
              id={`${prefijo}-destino-bloque`}
              className="campo-input"
              value={formulario.destinoBloqueId}
              onChange={(evento) =>
                onCambio({ destinoBloqueId: evento.target.value })
              }
              aria-required="true"
            >
              <option value="">Selecciona un bloque…</option>
              {bloques.map((bloque) => (
                <option key={bloque.id} value={bloque.id}>
                  {bloque.codigo} · {bloque.nombre_bloque} (
                  {nombreCategoria(bloque.cat_bloque)})
                </option>
              ))}
            </select>
          </Campo>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Bloque de destino
            </p>
            <p className="mt-1 text-sm text-slate-600">
              — (sale del sistema)
            </p>
          </div>
        )}

        {reglas.requiereDestinoTexto ? (
          <Campo
            id={`${prefijo}-destino-texto`}
            etiqueta="Destino externo"
            requerido
            error={errores.destinoTexto}
            ayuda="Ej. Descarga a cuerpo receptor, Confinamiento autorizado, Atmósfera — evaporación, Producto — agua incorporada (R-7)."
          >
            <input
              id={`${prefijo}-destino-texto`}
              type="text"
              className="campo-input"
              value={formulario.destinoTexto}
              onChange={(evento) => onCambio({ destinoTexto: evento.target.value })}
              maxLength={500}
              aria-required="true"
              placeholder="Ej. Descarga a cuerpo receptor"
            />
          </Campo>
        ) : null}

        <Campo
          id={`${prefijo}-caudal`}
          etiqueta="Caudal"
          requerido
          error={errores.caudal}
          ayuda={
            conversion === null
              ? 'Ingresa un caudal para ver su equivalencia en m³/d.'
              : `Equivale a ${formatearM3d(conversion)} (unidad canónica del BFD).`
          }
        >
          <input
            id={`${prefijo}-caudal`}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            className="campo-input"
            value={formulario.caudal}
            onChange={(evento) => onCambio({ caudal: evento.target.value })}
            aria-required="true"
            placeholder="Ej. 10"
          />
        </Campo>

        <Campo
          id={`${prefijo}-unidad`}
          etiqueta="Unidad del caudal"
          ayuda="El servidor normaliza a m³/d; 1 L/s = 86.4 m³/d, 1 m³/h = 24 m³/d."
        >
          <select
            id={`${prefijo}-unidad`}
            className="campo-input"
            value={formulario.unidad}
            onChange={(evento) =>
              onCambio({ unidad: evento.target.value as UnidadCaudal })
            }
          >
            {UNIDADES_CAPTURA.map((unidad) => (
              <option key={unidad.valor} value={unidad.valor}>
                {unidad.etiqueta}
              </option>
            ))}
          </select>
        </Campo>

        <div className="sm:col-span-2">
          <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-brand-charcoal">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-blue focus:ring-brand-turquoise"
              checked={formulario.esEstimado}
              onChange={(evento) =>
                onCambio({ esEstimado: evento.target.checked })
              }
            />
            <span>
              Caudal <strong>estimado</strong> (sin medición directa). Un caudal
              estimado y declarado es aceptable; uno inventado no (Instructivo §2.2).
            </span>
          </label>
        </div>

        {formulario.esEstimado ? (
          <Campo
            id={`${prefijo}-metodo`}
            etiqueta="Método de estimación"
            requerido
            error={errores.metodoEstimacion}
            ayuda="Ej. horas de bombeo × caudal de placa, capacidad de cisterna × llenados."
          >
            <input
              id={`${prefijo}-metodo`}
              type="text"
              className="campo-input"
              value={formulario.metodoEstimacion}
              onChange={(evento) =>
                onCambio({ metodoEstimacion: evento.target.value })
              }
              maxLength={500}
              aria-required="true"
            />
          </Campo>
        ) : (
          <Campo
            id={`${prefijo}-fuente`}
            etiqueta="Fuente del dato medido"
            requerido
            error={errores.fuenteDato}
            ayuda="Medidor, recibo de agua o bitácora que respalda el dato (R-5)."
          >
            <input
              id={`${prefijo}-fuente`}
              type="text"
              className="campo-input"
              value={formulario.fuenteDato}
              onChange={(evento) => onCambio({ fuenteDato: evento.target.value })}
              maxLength={500}
              aria-required="true"
              placeholder="Ej. Medidor de línea 3, lectura mensual"
            />
          </Campo>
        )}

        <Campo
          id={`${prefijo}-estado`}
          etiqueta="Estado físico (opcional)"
          ayuda="Metadato de apoyo al diagnóstico; no se dibuja en el BFD (A-12)."
        >
          <select
            id={`${prefijo}-estado`}
            className="campo-input"
            value={formulario.estadoFisico}
            onChange={(evento) =>
              onCambio({
                estadoFisico: evento.target.value as '' | EstadoFisico,
              })
            }
          >
            {ESTADOS_FISICOS.map((estado) => (
              <option key={estado.valor || 'ninguno'} value={estado.valor}>
                {estado.etiqueta}
              </option>
            ))}
          </select>
        </Campo>

        {esSalidaDesdeNoEva ? (
          <div className="sm:col-span-2">
            <Aviso
              tono={excepcionProducto ? 'info' : 'advertencia'}
              titulo={
                formulario.tipo === 'retiro_lodos'
                  ? 'El retiro de lodos debe partir de un bloque EVA (categoría 6)'
                  : excepcionProducto
                    ? 'Excepción normativa: agua incorporada al producto'
                    : 'La salida del sistema debe partir de un bloque EVA (categoría 6)'
              }
            >
              {formulario.tipo === 'salida_sistema' ? (
                excepcionProducto ? (
                  <>
                    Se acepta una salida del sistema desde un bloque que no es EVA solo
                    si el destino declara producto/agua incorporada (ADR-007 D5, Ejemplo
                    1 del Instructivo).
                  </>
                ) : (
                  <>
                    La API rechazará esta corriente (400) salvo que el destino declare
                    «producto» o «agua incorporada». Cambia el bloque de origen a uno EVA
                    o ajusta el destino externo.
                  </>
                )
              ) : (
                <>Selecciona un bloque de categoría Evacuación (EVA) como origen.</>
              )}
            </Aviso>
          </div>
        ) : null}
      </div>
    )
  }

  const sinBloques = bloques.length === 0

  return (
    <section className="tarjeta overflow-hidden" aria-labelledby="corrientes-titulo">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="corrientes-titulo" className="text-lg font-semibold text-brand-charcoal">
            Tabla de corrientes
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {corrientes.length === 0
              ? 'Un renglón = una flecha del diagrama, con caudal y procedencia o destino.'
              : `${corrientes.length} corriente(s) registradas. La unidad canónica del BFD es m³/d.`}
          </p>
        </div>
        <button
          type="button"
          className="boton-primario self-start sm:self-auto"
          disabled={sinBloques}
          title={
            sinBloques
              ? 'Agrega primero al menos un bloque para poder capturar corrientes'
              : undefined
          }
          onClick={() => {
            limpiarMensajes()
            setEditandoId(null)
            setConfirmando(null)
            setAgregando((anterior) => !anterior)
          }}
        >
          {agregando ? 'Cerrar formulario' : '+ Agregar corriente'}
        </button>
      </div>

      <div className="space-y-3 p-5">
        {sinBloques ? (
          <Aviso tono="advertencia" titulo="Primero necesitas bloques">
            Toda corriente conecta o cruza bloques. Agrega los bloques del BFD en el paso 2
            antes de capturar las corrientes.{' '}
            <Link to={`/editar/${proyectoId}/bloques`} className="enlace-texto">
              Ir a bloques
            </Link>
            .
          </Aviso>
        ) : null}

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
              Nueva corriente
            </h3>
            <div className="mt-3">{renderCampos('nueva', nuevo, erroresNuevo, cambiarNuevo)}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="submit" className="boton-primario" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar corriente'}
              </button>
              <button
                type="button"
                className="boton-secundario"
                onClick={() => {
                  setAgregando(false)
                  setNuevo(FORMULARIO_VACIO)
                  setErroresNuevo({})
                  setError(null)
                }}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : null}

        {corrientes.length === 0 && !agregando ? (
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
            <p className="text-sm font-semibold text-brand-charcoal">
              Todavía no hay corrientes
            </p>
            <p className="mt-1 max-w-md text-sm text-slate-600">
              Captura cada flecha del diagrama: entradas externas, internas, salidas,
              pérdidas y recirculación. Sin cifras no hay bloque (RB-BFP-5).
            </p>
            {!sinBloques ? (
              <button
                type="button"
                className="boton-primario mt-4"
                onClick={() => setAgregando(true)}
              >
                + Agregar la primera corriente
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabla-datos min-w-[980px]">
              <thead>
                <tr>
                  <th scope="col">Tipo</th>
                  <th scope="col">Origen</th>
                  <th scope="col">Destino</th>
                  <th scope="col">Caudal capturado</th>
                  <th scope="col">m³/d (canónico)</th>
                  <th scope="col">Dato</th>
                  <th scope="col">Estado físico</th>
                  <th scope="col" className="text-right">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {corrientes.map((corriente) => {
                  const reglas = reglasDeTipo(corriente.tipo)
                  const origen =
                    corriente.tipo === 'entrada_externa'
                      ? corriente.origen_texto?.trim() || 'Procedencia sin rótulo'
                      : describirBloque(bloques, corriente.origen_bloque_id)
                  const destino = reglas.esSalidaExterna
                    ? corriente.destino_texto?.trim() || 'Destino sin rótulo'
                    : describirBloque(bloques, corriente.destino_bloque_id)
                  const esEstimado = Boolean(corriente.es_estimado)
                  return (
                    <Fragment key={corriente.id}>
                      <tr>
                        <td>
                          <Badge className={CLASE_BADGE_TIPO[corriente.tipo]}>
                            {infoTipoCorriente(corriente.tipo).etiqueta}
                          </Badge>
                        </td>
                        <td className="max-w-[220px]">{origen}</td>
                        <td className="max-w-[220px]">{destino}</td>
                        <td className="whitespace-nowrap">
                          {formatearNumero(corriente.caudal)} {corriente.unidad}
                        </td>
                        <td className="whitespace-nowrap font-semibold text-brand-blue">
                          {formatearM3d(corriente.caudal_m3d)}
                        </td>
                        <td className="max-w-[220px]">
                          <Badge
                            className={
                              esEstimado
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            }
                          >
                            {esEstimado ? 'Estimado' : 'Medido'}
                          </Badge>
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                            {esEstimado
                              ? corriente.metodo_estimacion || 'Sin método declarado'
                              : corriente.fuente_dato || 'Sin fuente declarada'}
                          </p>
                        </td>
                        <td className="whitespace-nowrap text-slate-600">
                          {corriente.estado_fisico || '—'}
                        </td>
                        <td className="whitespace-nowrap text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              className="boton-mini"
                              onClick={() => iniciarEdicion(corriente)}
                              aria-label={`Editar corriente ${corriente.id}`}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="boton-peligro"
                              onClick={() => {
                                limpiarMensajes()
                                setEditandoId(null)
                                setConfirmando(corriente.id)
                              }}
                              aria-label={`Eliminar corriente ${corriente.id}`}
                            >
                              Eliminar
                            </button>
                          </div>
                        </td>
                      </tr>

                      {editandoId === corriente.id ? (
                        <tr>
                          <td colSpan={8} className="bg-cyan-50/40">
                            <form
                              onSubmit={manejarEdicion}
                              className="space-y-3"
                              noValidate
                            >
                              <p className="text-sm font-semibold text-brand-blue">
                                Editando corriente #{corriente.id} ·{' '}
                                {infoTipoCorriente(corriente.tipo).etiqueta}
                              </p>
                              <div>
                                {renderCampos(
                                  'editar',
                                  edicion,
                                  erroresEdicion,
                                  cambiarEdicion,
                                )}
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
                                  onClick={() => setEditandoId(null)}
                                >
                                  Cancelar
                                </button>
                              </div>
                            </form>
                          </td>
                        </tr>
                      ) : null}

                      {confirmando === corriente.id ? (
                        <tr>
                          <td colSpan={8} className="bg-rose-50/70">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <p className="text-sm text-rose-900">
                                ¿Eliminar la corriente{' '}
                                <strong>#{corriente.id}</strong> (
                                {infoTipoCorriente(corriente.tipo).etiqueta})? Esta
                                acción no se puede deshacer. Los caudales dejarán de
                                contar en el balance.
                              </p>
                              <div className="flex shrink-0 gap-2">
                                <button
                                  type="button"
                                  className="boton-peligro-solido"
                                  onClick={() => void confirmarEliminacion(corriente)}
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
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
