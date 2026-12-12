import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  mensajeDeError,
  obtenerDiseno,
  obtenerProyecto,
  verificarBFD,
  type ProyectoCompleto,
  type Verificacion,
} from '../lib/api'
import {
  calcularLayout,
  DISENO_POR_DEFECTO,
  disenoEfectivo,
  PALETA_CATEGORIA,
  type ParametrosDiseno,
} from '../lib/bfpLayout'
import { NOMBRE_COLUMNA } from '../lib/bfpGraph'
import { exportarJSON, exportarPDF, exportarPNG } from '../lib/exportarBfd'
import { DiagramCanvas } from '../components/DiagramCanvas'
import { BalancePanel } from '../components/BalancePanel'
import { ChecklistPanel } from '../components/ChecklistPanel'
import { ProjectSteps } from '../components/ProjectSteps'
import { Aviso, Badge, Cargando, EstadoError } from '../components/ui'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'listo'; datos: ProyectoCompleto; disenoGuardado: boolean }
  | { tipo: 'error'; mensaje: string }

type MensajeExportacion = { tono: 'exito' | 'error'; titulo: string; texto: string } | null

/**
 * `/diagrama/:id` — Paso 5: BFD (SVG) + verificación P3 + exportación
 * PNG/PDF/JSON con candado RB-BFP-15 (ADR-010 §C2–C4, API-P3 §3).
 */
export default function DiagramaPage() {
  const { id } = useParams<{ id: string }>()
  const proyectoId = Number(id)
  const idValido = Number.isInteger(proyectoId) && proyectoId > 0

  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [diseno, setDiseno] = useState<ParametrosDiseno>({ ...DISENO_POR_DEFECTO })
  const [intento, setIntento] = useState(0)
  const [avisoDiseno, setAvisoDiseno] = useState<string | null>(null)
  const [verificacion, setVerificacion] = useState<Verificacion | null>(null)
  const [errorVerificacion, setErrorVerificacion] = useState<string | null>(null)
  const [cargandoVerificacion, setCargandoVerificacion] = useState(false)
  const [declaraciones, setDeclaraciones] = useState<Record<string, boolean>>({})
  const [exportando, setExportando] = useState<'png' | 'pdf' | 'json' | null>(null)
  const [mensajeExportacion, setMensajeExportacion] = useState<MensajeExportacion>(null)

  const recargar = useCallback(() => {
    setIntento((anterior) => anterior + 1)
  }, [])

  useEffect(() => {
    if (!idValido) {
      setEstado({
        tipo: 'error',
        mensaje: 'El identificador del proyecto no es válido.',
      })
      return
    }
    let activo = true
    setEstado({ tipo: 'cargando' })

    void (async () => {
      try {
        const datos = await obtenerProyecto(proyectoId)
        if (!activo) return
        let disenoInicial: ParametrosDiseno = { ...DISENO_POR_DEFECTO }
        let disenoGuardado = false
        try {
          const respuesta = await obtenerDiseno(proyectoId)
          disenoInicial = disenoEfectivo(respuesta.diseno)
          disenoGuardado = respuesta.guardado
          setAvisoDiseno(null)
        } catch (errorDiseno) {
          if (!activo) return
          setAvisoDiseno(
            `No se pudo cargar el diseño guardado (${mensajeDeError(errorDiseno)}). ` +
              'Se usa el diseño por defecto.',
          )
        }
        if (!activo) return
        setDiseno(disenoInicial)
        setEstado({ tipo: 'listo', datos, disenoGuardado })
      } catch (error) {
        if (activo) setEstado({ tipo: 'error', mensaje: mensajeDeError(error) })
      }
    })()

    return () => {
      activo = false
    }
  }, [idValido, proyectoId, intento])

  useEffect(() => {
    if (estado.tipo !== 'listo') return
    let activo = true
    setCargandoVerificacion(true)
    setErrorVerificacion(null)
    setDeclaraciones({})
    setMensajeExportacion(null)
    void (async () => {
      try {
        const respuesta = await verificarBFD(proyectoId)
        if (activo) setVerificacion(respuesta)
      } catch (error) {
        if (!activo) return
        setVerificacion(null)
        setErrorVerificacion(mensajeDeError(error))
      } finally {
        if (activo) setCargandoVerificacion(false)
      }
    })()
    return () => {
      activo = false
    }
  }, [estado, proyectoId])

  const layout = useMemo(() => {
    if (estado.tipo !== 'listo') return null
    return calcularLayout({
      proyecto: estado.datos.proyecto,
      bloques: estado.datos.bloques,
      corrientes: estado.datos.corrientes,
      diseno,
    })
  }, [estado, diseno])

  if (estado.tipo === 'cargando') {
    return <Cargando texto="Generando el diagrama del BFD…" />
  }

  if (estado.tipo === 'error') {
    return (
      <div>
        <EstadoError
          mensaje={estado.mensaje}
          onReintentar={recargar}
          titulo="No se pudo cargar el diagrama"
        />
        <div className="mt-4">
          <Link to="/" className="boton-secundario">
            ← Volver a proyectos
          </Link>
        </div>
      </div>
    )
  }

  const { datos } = estado
  const { proyecto } = datos
  const sinContenido = datos.bloques.length === 0

  const puntosManuales =
    verificacion?.checklist?.filter((punto) => !punto.automatico || punto.estado === 'manual') ?? []
  const fallasChecklist =
    verificacion?.checklist?.filter((punto) => punto.estado === 'falla') ?? []
  const motivosApi = verificacion?.motivos_no_exportable ?? []
  const faltanDeclaraciones = puntosManuales.filter((punto) => !declaraciones[punto.clave])
  const sinChecklistP3 = verificacion !== null && !verificacion.checklist
  const apiValida = Boolean(verificacion?.valido && verificacion?.exportable)
  // Defensa en profundidad (H-01): valido/exportable + sin motivos pendientes y
  // sin ningún punto automático del checklist en falla.
  const puedeExportar =
    apiValida &&
    !sinChecklistP3 &&
    faltanDeclaraciones.length === 0 &&
    motivosApi.length === 0 &&
    fallasChecklist.length === 0 &&
    !cargandoVerificacion

  const motivos: string[] = []
  for (const motivo of motivosApi) {
    if (!motivo.mensaje.trim()) continue
    // H-06: si la UI ya detalla el/los puntos en falla, se omite el motivo
    // genérico `checklist_falla` de la API para no mostrar viñetas casi iguales.
    if (fallasChecklist.length > 0 && motivo.codigo === 'checklist_falla') continue
    motivos.push(motivo.mensaje)
  }
  if (fallasChecklist.length > 0) {
    motivos.push(
      `El checklist tiene ${fallasChecklist.length} punto(s) en falla: ${fallasChecklist
        .map((punto) => `${punto.numero} ${punto.punto}`)
        .join('; ')}.`,
    )
  }
  if (verificacion && !verificacion.valido) motivos.push('El BFD no es válido según la verificación del grafo.')
  if (verificacion && !verificacion.exportable) {
    if (motivos.length === 0) motivos.push('La verificación marcó el BFD como no exportable (R-4).')
  }
  if (sinChecklistP3) {
    motivos.push(
      'La API /verificar aún no devuelve el checklist P3; no es posible declarar los puntos manuales 7 y 9.',
    )
  }
  if (faltanDeclaraciones.length > 0) {
    motivos.push(
      `Declara los puntos manuales ${faltanDeclaraciones.map((punto) => punto.numero).join(' y ')} antes de exportar (R-6).`,
    )
  }
  if (errorVerificacion) {
    motivos.push(`No se pudo cargar la verificación: ${errorVerificacion}`)
  }
  // H-06: un solo aviso por causa (dedupe API + UI por texto normalizado).
  const motivosUnicos = [
    ...new Map(
      motivos
        .map((motivo) => motivo.trim())
        .filter(Boolean)
        .map((motivo) => [motivo.toLowerCase().replace(/\s+/g, ' '), motivo] as const),
    ).values(),
  ]

  const manejarDeclaracion = (clave: string, revisado: boolean): void => {
    setDeclaraciones((previas) => ({ ...previas, [clave]: revisado }))
  }

  const svgDelDiagrama = (): SVGSVGElement => {
    const svg = document.querySelector<SVGSVGElement>('[data-testid="bfd-svg"]')
    if (!svg) throw new Error('El diagrama aún no está renderizado; espera un momento e inténtalo de nuevo.')
    return svg
  }

  const ejecutarExportacion = async (formato: 'png' | 'pdf' | 'json'): Promise<void> => {
    if (!puedeExportar || !verificacion) return
    setExportando(formato)
    setMensajeExportacion(null)
    try {
      let nombre = ''
      if (formato === 'png') nombre = await exportarPNG(svgDelDiagrama(), proyecto)
      else if (formato === 'pdf') {
        nombre = await exportarPDF(datos, verificacion, svgDelDiagrama(), proyecto, diseno)
      } else {
        nombre = await exportarJSON(datos, verificacion, diseno, proyecto)
      }
      setMensajeExportacion({
        tono: 'exito',
        titulo: 'Descarga iniciada',
        texto: `Se generó ${nombre} con el control documental RB-BFP-13.`,
      })
    } catch (error) {
      setMensajeExportacion({
        tono: 'error',
        titulo: 'No se pudo exportar',
        texto: mensajeDeError(error),
      })
    } finally {
      setExportando(null)
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-turquoise">
            Paso 5 · Diagrama
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-brand-blue sm:text-3xl">
            Diagrama de Bloques de Agua
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {proyecto.empresa} · {proyecto.anio_base} · versión {proyecto.version} ·
            caudales en m³/d
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <Link
            to={`/editar/${proyecto.id}/corrientes`}
            className="boton-secundario"
          >
            Editar corrientes
          </Link>
          <Link
            to={`/personalizar/${proyecto.id}`}
            className="boton-primario"
          >
            Personalizar diseño
          </Link>
        </div>
      </div>

      <div className="mt-6">
        <ProjectSteps proyectoId={proyecto.id} activo="diagrama" />
      </div>

      {avisoDiseno ? (
        <div className="mb-4">
          <Aviso tono="advertencia" titulo="Diseño guardado no disponible">
            {avisoDiseno}
          </Aviso>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge
          className={
            verificacion?.valido
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-slate-300 bg-slate-100 text-slate-700'
          }
        >
          {cargandoVerificacion
            ? 'Verificando…'
            : verificacion?.valido
              ? 'BFD válido'
              : 'BFD no válido'}
        </Badge>
        <Badge
          className={
            puedeExportar
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }
        >
          {puedeExportar ? 'Exportación habilitada' : 'Exportación bloqueada'}
        </Badge>
        {verificacion ? (
          <Badge className="border-slate-300 bg-slate-100 text-slate-700">
            {verificacion.hallazgos.length} hallazgos · {verificacion.advertencias.length} advertencias
          </Badge>
        ) : null}
        <Link to={`/editar/${proyecto.id}/bloques`} className="enlace-texto text-xs">
          Corregir bloques
        </Link>
      </div>

      <Aviso tono="info" titulo="P3: verificación y exportación">
        El documento se exporta en el navegador: PNG 2112×1632, PDF carta apaisada con la tabla de
        entradas/salidas por bloque y JSON editable, todos con control documental RB-BFP-13. La
        exportación se habilita solo si el BFD es válido y exportable y están declarados los puntos
        manuales 7 y 9 (RB-BFP-15 / R-6).
      </Aviso>

      {sinContenido ? (
        <div className="mt-4">
          <Aviso tono="advertencia" titulo="El proyecto aún no tiene bloques">
            Agrega bloques y corrientes para poder dibujar el BFD.{' '}
            <Link to={`/editar/${proyecto.id}/bloques`} className="enlace-texto">
              Ir a bloques
            </Link>
            .
          </Aviso>
        </div>
      ) : null}

      <section className="tarjeta mt-4 overflow-hidden" aria-labelledby="bfd-generado-titulo">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
          <div>
            <h3
              id="bfd-generado-titulo"
              className="text-base font-semibold text-brand-charcoal"
            >
              BFD generado
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Documento neutro del Instructivo: la marca de la app permanece en el
              encabezado de la aplicación, no dentro del lienzo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="border-slate-300 bg-slate-100 text-slate-700">
              {diseno.fuente} · {diseno.estilo_cuadro} · línea {diseno.color_linea}
            </Badge>
            <Badge
              className={
                estado.disenoGuardado
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }
            >
              {estado.disenoGuardado ? 'Diseño guardado' : 'Diseño por defecto'}
            </Badge>
          </div>
        </div>

        {layout ? (
          <div className="bg-slate-100 p-3 sm:p-5">
            <div className="mx-auto max-w-[1200px] rounded-lg bg-white p-2 shadow-sm sm:p-3">
              <DiagramCanvas layout={layout} />
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Categorías
          </span>
          {[1, 2, 3, 4, 5, 6].map((categoria) => {
            const paleta = PALETA_CATEGORIA[categoria] ?? PALETA_CATEGORIA[1]
            const nombre =
              NOMBRE_COLUMNA[categoria as 1 | 2 | 3 | 4 | 5 | 6] ?? `Categoría ${categoria}`
            return (
              <span key={categoria} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span
                  className="h-3 w-3 rounded-sm border"
                  style={{
                    backgroundColor: paleta?.fill,
                    borderColor: paleta?.stroke,
                  }}
                  aria-hidden="true"
                />
                {categoria} · {nombre}
              </span>
            )
          })}
          <span className="ml-auto text-xs text-slate-500">
            {datos.bloques.length} bloques · {datos.corrientes.length} corrientes
          </span>
        </div>
      </section>

      <section className="tarjeta mt-4 p-4 sm:p-5" aria-labelledby="exportacion-titulo">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 id="exportacion-titulo" className="text-base font-semibold text-brand-charcoal">
              Exportar entrega documental
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              PNG 2112×1632 · PDF carta apaisada (encabezado + BFD + tabla por bloque) · JSON
              editable. Candado RB-BFP-15.
            </p>
          </div>
          <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
              puedeExportar
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {puedeExportar ? 'Listo para exportar' : 'Faltan requisitos'}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              { formato: 'png' as const, etiqueta: 'Descargar PNG' },
              { formato: 'pdf' as const, etiqueta: 'Descargar PDF' },
              { formato: 'json' as const, etiqueta: 'Descargar JSON editable' },
            ] as const
          ).map(({ formato, etiqueta }) => (
            <button
              key={formato}
              type="button"
              data-testid={`exportar-${formato}`}
              className="boton-primario disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!puedeExportar || exportando !== null}
              onClick={() => void ejecutarExportacion(formato)}
            >
              {exportando === formato ? 'Generando…' : etiqueta}
            </button>
          ))}
        </div>

        {motivos.length > 0 ? (
          <div className="mt-4" data-testid="candado-exportacion">
            <Aviso tono="advertencia" titulo="Exportación bloqueada (RB-BFP-15)">
              <ul className="list-disc space-y-1 pl-4">
                {motivosUnicos.map((motivo) => (
                  <li key={motivo}>{motivo}</li>
                ))}
              </ul>
            </Aviso>
          </div>
        ) : cargandoVerificacion ? (
          <div className="mt-4" data-testid="candado-exportacion">
            <Aviso tono="advertencia" titulo="Exportación bloqueada (RB-BFP-15)">
              <p>Verificando el BFD y el checklist…</p>
            </Aviso>
          </div>
        ) : !puedeExportar ? (
          <div className="mt-4" data-testid="candado-exportacion">
            <Aviso tono="advertencia" titulo="Exportación bloqueada (RB-BFP-15)">
              <p>Corrige la verificación y declara los puntos manuales para exportar.</p>
            </Aviso>
          </div>
        ) : null}

        {puedeExportar ? (
          <p className="mt-3 text-xs text-emerald-800" role="status">
            Requisitos completos: el BFD es válido y exportable, sin motivos pendientes ni puntos
            del checklist en falla, y las declaraciones manuales están registradas.
          </p>
        ) : null}

        {mensajeExportacion ? (
          <div className="mt-4">
            <Aviso
              tono={mensajeExportacion.tono === 'exito' ? 'exito' : 'error'}
              titulo={mensajeExportacion.titulo}
            >
              {mensajeExportacion.texto}
            </Aviso>
          </div>
        ) : null}
      </section>

      {verificacion ? (
        <>
          <BalancePanel verificacion={verificacion} />
          <ChecklistPanel
            checklist={verificacion.checklist}
            resumen={verificacion.resumen_checklist}
            declaraciones={declaraciones}
            onDeclaracion={manejarDeclaracion}
          />
        </>
      ) : (
        <div className="mt-4">
          <Aviso tono="advertencia" titulo="Verificación no disponible">
            {errorVerificacion ??
              'No se pudo cargar la verificación del BFD; la exportación permanece bloqueada.'}
          </Aviso>
        </div>
      )}
    </div>
  )
}
