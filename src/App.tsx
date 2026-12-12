import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProjectListPage from './pages/ProjectListPage'
import ProjectFormPage from './pages/ProjectFormPage'
import BlocksPage from './pages/BlocksPage'
import StreamsPage from './pages/StreamsPage'
import NotFoundPage from './pages/NotFoundPage'

/** Rutas P1 (ADR-008 G3): lista, alta/edición de datos, bloques y corrientes. */
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<ProjectListPage />} />
        <Route path="nuevo" element={<ProjectFormPage />} />
        <Route path="editar/:id" element={<ProjectFormPage />} />
        <Route path="editar/:id/bloques" element={<BlocksPage />} />
        <Route path="editar/:id/corrientes" element={<StreamsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
