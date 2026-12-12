import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProjectListPage from './pages/ProjectListPage'
import ProjectFormPage from './pages/ProjectFormPage'
import BlocksPage from './pages/BlocksPage'
import StreamsPage from './pages/StreamsPage'
import PersonalizarPage from './pages/PersonalizarPage'
import DiagramaPage from './pages/DiagramaPage'
import NotFoundPage from './pages/NotFoundPage'

/**
 * Rutas P1/P2 (ADR-008 G3, ADR-009 L5):
 * lista → datos → bloques → corrientes → personalizar → diagrama.
 * `/personalizar/:id` y `/diagrama/:id` son rutas de primer nivel (contrato).
 */
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<ProjectListPage />} />
        <Route path="nuevo" element={<ProjectFormPage />} />
        <Route path="editar/:id" element={<ProjectFormPage />} />
        <Route path="editar/:id/bloques" element={<BlocksPage />} />
        <Route path="editar/:id/corrientes" element={<StreamsPage />} />
        <Route path="personalizar/:id" element={<PersonalizarPage />} />
        <Route path="diagrama/:id" element={<DiagramaPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
