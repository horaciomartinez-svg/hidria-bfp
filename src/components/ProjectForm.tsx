import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  actualizarProyecto,
  crearProyecto,
  mensajeDeError,
  type Proyecto,
  type ProyectoInput,
} from '../lib/api'
import type { UnidadCaudal } from '../lib/bfpUnits'
import { UNIDADES_CAPTURA } from '../lib/catalogos'
import { anioActual } from '../lib/formato'
import { Aviso, Campo } from './ui'

const DESCRIPCION_DEFAULT = 'Diagrama de Bloques de Agua'

interface Formulario {
  empresa: string
  planta: string
  descripcion_proceso: string
  anio_base: string
  periodo: string
  unidad: UnidadCaudal
  frontera_sistema: string
  responsable: string
}

type CampoConError =
  | 'empresa'
  | 'planta'
  | 'descripcion_proceso'
  | 'anio_base'
  | 'periodo'
  | 'frontera_sistema'
  | 'responsable'

type Errores = Partial<Record<CampoConError, string>>

function formularioInicial(proyecto?: Proyecto): Formulario {
  if (!proyecto) {
    return {
      empresa: '',
      planta: '',
      descripcion_proceso: DESCRIPCION_DEFAULT,
      anio_base: anioActual(),
      periodo: '',
      unidad: 'm3/d',
      frontera_sistema: '',
      responsable: '',
    }
  }
  return {
    empresa: proyecto.empresa,
    planta: proyecto.planta ?? '',
    descripcion_proceso: proyecto.descripcion_proceso,
    anio_base: String(proyecto.anio_base),
    periodo: proyecto.periodo,
    unidad: proyecto.unidad,
    frontera_sistema: proyecto.frontera_sistema ?? '',
    responsable: proyecto.responsable ?? '',
  }
}

function validar(formulario: Formulario): Errores {
  const errores: Errores = {}

  const empresa = formulario.empresa.trim()
  if (!empresa) errores.empresa = 'La empresa es obligatoria (API-P1 §2).'
  else if (empresa.length > 200) errores.empresa = 'Máximo 200 caracteres.'

  if (formulario.planta.trim().length > 200) {
    errores.planta = 'Máximo 200 caracteres.'
  }

  if (formulario.descripcion_proceso.trim().length > 300) {
    errores.descripcion_proceso = 'Máximo 300 caracteres.'
  }

  const anioTexto = formulario.anio_base.trim()
  const anio = Number(anioTexto)
  if (!/^\d{4}$/.test(anioTexto) || !Number.isInteger(anio) || anio < 1900 || anio > 2100) {
    errores.anio_base = 'Año base entero entre 1900 y 2100.'
  }

  const periodo = formulario.periodo.trim()
  if (!periodo) errores.periodo = 'El período es obligatorio.'
  else if (periodo.length > 120) errores.periodo = 'Máximo 120 caracteres.'

  if (formulario.frontera_sistema.trim().length > 1000) {
    errores.frontera_sistema = 'Máximo 1000 caracteres.'
  }

  if (formulario.responsable.trim().length > 200) {
    errores.responsable = 'Máximo 200 caracteres.'
  }

  return errores
}

/** Alta y edición de los datos generales del BFD (Arch. §3 paso 1). */
export function ProjectForm({
  proyecto,
  onGuardado,
}: {
  proyecto?: Proyecto
  onGuardado: (proyecto: Proyecto, esNuevo: boolean) => void
}) {
  const [formulario, setFormulario] = useState<Formulario>(() =>
    formularioInicial(proyecto),
  )
  const [errores, setErrores] = useState<Errores>({})
  const [errorServidor, setErrorServidor] = useState<string | null>(null)
  const [mensajeExito, setMensajeExito] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const esEdicion = proyecto !== undefined

  function actualizarTexto(campo: CampoConError, valor: string) {
    setFormulario((anterior) => ({ ...anterior, [campo]: valor }))
    setErrores((anterior) => ({ ...anterior, [campo]: undefined }))
  }

  function actualizarUnidad(valor: UnidadCaudal) {
    setFormulario((anterior) => ({ ...anterior, unidad: valor }))
  }

  async function manejarEnvio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const siguientesErrores = validar(formulario)
    if (Object.keys(siguientesErrores).length > 0) {
      setErrores(siguientesErrores)
      setMensajeExito(null)
      return
    }

    const descripcion = formulario.descripcion_proceso.trim() || DESCRIPCION_DEFAULT
    const input: ProyectoInput = {
      empresa: formulario.empresa.trim(),
      planta: formulario.planta.trim() || null,
      descripcion_proceso: descripcion,
      anio_base: Number(formulario.anio_base.trim()),
      periodo: formulario.periodo.trim(),
      unidad: formulario.unidad,
      frontera_sistema: formulario.frontera_sistema.trim() || null,
      responsable: formulario.responsable.trim() || null,
    }

    setGuardando(true)
    setErrorServidor(null)
    setMensajeExito(null)
    try {
      const guardado = proyecto
        ? await actualizarProyecto(proyecto.id, input)
        : await crearProyecto(input)
      setMensajeExito(
        esEdicion ? 'Datos generales guardados correctamente.' : 'Proyecto creado.',
      )
      onGuardado(guardado, !proyecto)
    } catch (error) {
      setErrorServidor(mensajeDeError(error))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={manejarEnvio} className="space-y-5" noValidate>
      {errorServidor ? (
        <Aviso tono="error" titulo="No se pudo guardar">
          {errorServidor}
        </Aviso>
      ) : null}
      {mensajeExito ? (
        <Aviso tono="exito" titulo="Guardado">
          {mensajeExito}
        </Aviso>
      ) : null}

      <Aviso tono="info" titulo="Unidad de captura vs. documento (R-1 / D-03)">
        El BFD siempre se rotula en <strong>m³/d</strong>. La unidad que elijas aquí solo
        indica en qué unidad capturas los caudales; al guardar cada corriente se muestra su
        equivalencia normalizada.
      </Aviso>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="empresa" etiqueta="Empresa" requerido error={errores.empresa}>
          <input
            id="empresa"
            name="empresa"
            type="text"
            className="campo-input"
            value={formulario.empresa}
            onChange={(evento) => actualizarTexto('empresa', evento.target.value)}
            maxLength={200}
            autoComplete="organization"
            aria-invalid={Boolean(errores.empresa)}
            aria-required="true"
            placeholder="Ej. Central Eléctrica Águila de Altamira"
          />
        </Campo>

        <Campo id="planta" etiqueta="Planta / sitio" error={errores.planta}>
          <input
            id="planta"
            name="planta"
            type="text"
            className="campo-input"
            value={formulario.planta}
            onChange={(evento) => actualizarTexto('planta', evento.target.value)}
            maxLength={200}
            placeholder="Opcional"
          />
        </Campo>

        <Campo
          id="descripcion_proceso"
          etiqueta="Descripción del proceso"
          ayuda="Título del BFD en el documento. Por defecto: «Diagrama de Bloques de Agua»."
          error={errores.descripcion_proceso}
        >
          <input
            id="descripcion_proceso"
            name="descripcion_proceso"
            type="text"
            className="campo-input"
            value={formulario.descripcion_proceso}
            onChange={(evento) =>
              actualizarTexto('descripcion_proceso', evento.target.value)
            }
            maxLength={300}
          />
        </Campo>

        <Campo
          id="anio_base"
          etiqueta="Año base"
          requerido
          ayuda="Año al que corresponden los caudales (Instructivo §3.1)."
          error={errores.anio_base}
        >
          <input
            id="anio_base"
            name="anio_base"
            type="number"
            inputMode="numeric"
            min={1900}
            max={2100}
            step={1}
            className="campo-input"
            value={formulario.anio_base}
            onChange={(evento) => actualizarTexto('anio_base', evento.target.value)}
            aria-invalid={Boolean(errores.anio_base)}
            aria-required="true"
          />
        </Campo>

        <Campo
          id="periodo"
          etiqueta="Período"
          requerido
          ayuda="Ej. «300 días de operación/año»."
          error={errores.periodo}
        >
          <input
            id="periodo"
            name="periodo"
            type="text"
            className="campo-input"
            value={formulario.periodo}
            onChange={(evento) => actualizarTexto('periodo', evento.target.value)}
            maxLength={120}
            aria-invalid={Boolean(errores.periodo)}
            aria-required="true"
            placeholder="Ej. 300 días de operación/año"
          />
        </Campo>

        <Campo
          id="unidad"
          etiqueta="Unidad de captura"
          ayuda="Solo para capturar caudales; el diagrama usa m³/d (DA-BFP-6)."
        >
          <select
            id="unidad"
            name="unidad"
            className="campo-input"
            value={formulario.unidad}
            onChange={(evento) => actualizarUnidad(evento.target.value as UnidadCaudal)}
          >
            {UNIDADES_CAPTURA.map((unidad) => (
              <option key={unidad.valor} value={unidad.valor}>
                {unidad.etiqueta}
              </option>
            ))}
          </select>
        </Campo>

        <Campo
          id="responsable"
          etiqueta="Responsable"
          error={errores.responsable}
          ayuda={
            <>
              Nombre de quien elabora (control documental). Sin responsable el BFD puede
              guardarse como borrador, pero no será exportable (R-4).
            </>
          }
        >
          <input
            id="responsable"
            name="responsable"
            type="text"
            className="campo-input"
            value={formulario.responsable}
            onChange={(evento) => actualizarTexto('responsable', evento.target.value)}
            maxLength={200}
            placeholder="Requisito para exportar"
          />
        </Campo>

        <Campo
          id="frontera_sistema"
          etiqueta="Frontera del sistema"
          ayuda="Qué queda dentro y fuera del BFD (Instructivo §3.1)."
          error={errores.frontera_sistema}
        >
          <textarea
            id="frontera_sistema"
            name="frontera_sistema"
            className="campo-input min-h-[84px] resize-y"
            value={formulario.frontera_sistema}
            onChange={(evento) =>
              actualizarTexto('frontera_sistema', evento.target.value)
            }
            maxLength={1000}
            rows={3}
            placeholder="De la toma de agua a la disposición final…"
          />
        </Campo>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
        <button type="submit" className="boton-primario" disabled={guardando}>
          {guardando
            ? 'Guardando…'
            : esEdicion
              ? 'Guardar cambios'
              : 'Guardar y continuar a bloques'}
        </button>
        <Link to="/" className="boton-secundario">
          Cancelar
        </Link>
        {esEdicion ? (
          <Link to={`/editar/${proyecto.id}/bloques`} className="boton-secundario">
            Ir a bloques ›
          </Link>
        ) : null}
      </div>
    </form>
  )
}
