import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'

function claseNav({ isActive }: { isActive: boolean }): string {
  return [
    'rounded-lg px-3 py-1.5 text-sm font-semibold transition',
    isActive
      ? 'bg-brand-blue/10 text-brand-blue'
      : 'text-slate-600 hover:bg-slate-100 hover:text-brand-charcoal',
  ].join(' ')
}

export default function Layout() {
  const ubicacion = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [ubicacion.pathname])

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-slate-50 via-white to-cyan-50/40">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-lg focus-visible:outline-none"
            aria-label="SnapFlowH2O — ir a la lista de proyectos"
          >
            <img
              src="/logo-snapflowh2o-transparente.png"
              alt="Logotipo de SnapFlowH2O"
              className="h-10 w-auto sm:h-12"
              width={1200}
              height={800}
            />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-turquoise">
                MD-OHI
              </p>
              <h1 className="text-xl font-bold tracking-tight text-brand-blue sm:text-2xl">
                SnapFlowH2O
              </h1>
              <p className="text-xs text-slate-600 sm:text-sm">
                Diagrama de Bloques de Agua
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <nav aria-label="Navegación principal" className="flex items-center gap-1">
              <NavLink to="/" end className={claseNav}>
                Proyectos
              </NavLink>
              <NavLink to="/nuevo" className={claseNav}>
                Nuevo BFD
              </NavLink>
            </nav>
            <span className="rounded-full border border-brand-emerald/30 bg-brand-emerald/10 px-3 py-1 text-xs font-semibold text-brand-emerald">
              P1 · Captura
            </span>
          </div>
        </div>
        <div className="h-1 w-full bg-gradient-to-r from-brand-blue via-brand-turquoise to-brand-emerald" />
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            SnapFlowH2O · Metodología de Diagnóstico para la Optimización Hídrica
            Industrial (MD-OHI)
          </p>
          <div className="flex items-center gap-3">
            <span className="font-medium text-brand-charcoal">Caudales en m³/d</span>
            <div
              className="flex items-center gap-1.5"
              role="img"
              aria-label="Paleta de marca: azul océano, turquesa agua, esmeralda y antracita"
            >
              <span className="h-3 w-3 rounded-full bg-brand-blue" title="Azul océano #0E4E8A" />
              <span
                className="h-3 w-3 rounded-full bg-brand-turquoise"
                title="Turquesa agua #23B5D3"
              />
              <span
                className="h-3 w-3 rounded-full bg-brand-emerald"
                title="Esmeralda #1FA97A"
              />
              <span
                className="h-3 w-3 rounded-full bg-brand-charcoal"
                title="Antracita #2E3A46"
              />
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
