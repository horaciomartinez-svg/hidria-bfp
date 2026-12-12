import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
      <p className="text-6xl font-bold text-brand-turquoise">404</p>
      <h2 className="mt-3 text-xl font-semibold text-brand-charcoal">
        Esta página no existe
      </h2>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">
        La ruta solicitada no pertenece a SnapFlowH2O. Revisa la dirección o vuelve a la
        lista de proyectos.
      </p>
      <Link to="/" className="boton-primario mt-6">
        Volver a proyectos
      </Link>
    </div>
  )
}
