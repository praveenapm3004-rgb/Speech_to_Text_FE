import { Routes, Route, Navigate } from 'react-router-dom'
import Sidebar from './components/layout/Sidebar'
import { ToastProvider } from './components/ui/ToastProvider'
import Studio from './pages/Studio'
import Dashboard from './pages/Dashboard'
import History from './pages/History'

export default function App() {
  return (
    <ToastProvider>
      <div className="flex flex-col md:flex-row h-dvh overflow-hidden bg-mesh-dark">
        <Sidebar />
        <main className="flex-1 min-w-0 w-full overflow-y-auto overflow-x-hidden">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/studio" element={<Studio />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/history" element={<History />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </ToastProvider>
  )
}
