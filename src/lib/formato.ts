const FORMATO_NUMERO = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 6 })

/** Formatea un número con hasta 6 decimales; `—` si no es válido. */
export function formatearNumero(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '—'
  return FORMATO_NUMERO.format(valor)
}

/** Formatea un caudal normalizado en m³/d (unidad canónica, DA-BFP-6). */
export function formatearM3d(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '—'
  return `${FORMATO_NUMERO.format(valor)} m³/d`
}

/** Formatea un porcentaje con hasta 2 decimales. */
export function formatearPct(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '—'
  return `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(valor)} %`
}

/** Fecha de D1 (`datetime('now')`, UTC sin zona) o ISO, en formato local es-MX. */
export function formatearFecha(valor: string | null | undefined): string {
  if (!valor) return '—'
  const normalizada = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(valor)
    ? `${valor.replace(' ', 'T')}Z`
    : valor
  const fecha = new Date(normalizada)
  if (Number.isNaN(fecha.getTime())) return valor
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(fecha)
}

/** Año actual como texto para el valor por defecto del formulario. */
export function anioActual(): string {
  return String(new Date().getFullYear())
}
