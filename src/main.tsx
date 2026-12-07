import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import './index.css'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider } from './context/DataContext'
import { ToastProvider } from './context/ToastContext'
import { Layout } from './components/Layout'
import { AddBook, EditBook } from './pages/AddBook'
import { BookDetail } from './pages/BookDetail'
import { Home } from './pages/Home'
import { Login, NewPassword, SetupNeeded } from './pages/Login'
import { Notes } from './pages/Notes'
import { Settings } from './pages/Settings'
import { Shelf } from './pages/Shelf'
import { Stats } from './pages/Stats'
import { Complete } from './pages/Complete'
import { Yearbook } from './pages/Yearbook'
import { Invite } from './pages/Invite'
import { SeriesPage } from './pages/Series'
import { isConfigured } from './lib/supabase'
import { syncThemeColor } from './lib/theme'
import { registerSW } from 'virtual:pwa-register'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function App() {
  const { session, recovering } = useAuth()
  if (recovering) return <NewPassword />
  if (!session) return <Login />
  return (
    <DataProvider key={session.user.id}>
      <HashRouter>
        <ScrollToTop />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="estante" element={<Shelf />} />
            <Route path="livro/:id" element={<BookDetail />} />
            <Route path="livro/:id/editar" element={<EditBook />} />
            <Route path="adicionar" element={<AddBook />} />
            <Route path="notas" element={<Notes />} />
            <Route path="numeros" element={<Stats />} />
            <Route path="ajustes" element={<Settings />} />
            <Route path="anuario/:year" element={<Yearbook />} />
            <Route path="completar" element={<Complete />} />
            <Route path="serie/:key" element={<SeriesPage />} />
            <Route path="convite/:key" element={<Invite />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </DataProvider>
  )
}

syncThemeColor()

// New versions of the app install on their own; check again whenever the app comes back to the screen
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void registration.update()
    })
  },
})
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isConfigured ? (
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    ) : (
      <SetupNeeded />
    )}
  </StrictMode>,
)
