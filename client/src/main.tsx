import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import App from './App'
import { LoginPage } from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import { RequireAuth } from './components/auth/RequireAuth'
import { ErrorBoundary } from './components/status/ErrorBoundary'
// Шрифты лежат на нашем сайте (пакеты @fontsource), а не у Google: IP посетителей не уходит в Google (GDPR),
// не нужно соединение с чужими серверами, CSP проще. Файлы шрифтов попадают в /assets/ с хэшем в имени.
// Браузер скачивает только нужные наборы символов (unicode-range): латиницу, латиницу-ext (польский), кириллицу.
// DM Sans и Instrument Serif — без кириллицы; для UA её берём из Manrope и Cormorant (см. --font-sans/--font-serif).
import '@fontsource-variable/dm-sans/opsz.css'
import '@fontsource-variable/dm-sans/opsz-italic.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource-variable/cormorant/wght.css'
import '@fontsource-variable/cormorant/wght-italic.css'
import '@fontsource-variable/manrope/wght.css'
import './styles/globals.css'
import './styles/transitions.css'
import './styles/status.css'
import './styles/signature.css'
import { LanguageProvider } from './hooks/useLanguage'
import { initPopTransitions, loadProjectPage } from './utils/navigation'
import { RouterBridge } from './components/ui/RouterBridge'
import { initLinkNavigation } from './utils/linkNavigation'
import { initImageFallback } from './utils/images'
import { initLeaveGuard } from './utils/leaveGuard'

initLinkNavigation()
// «Назад» с непримененными изменениями в окне админки: спрашиваем раньше анимаций переходов и роутера
initLeaveGuard()
initPopTransitions()
// Уменьшенная копия картинки не загрузилась (старый сервер): показываем оригинал
initImageFallback()

// Код админки грузится только когда вы открываете /admin, посетители его не скачивают
// Страница проекта тоже грузится отдельно; при наведении на проект она подгружается заранее (utils/prefetch.ts)
const ProjectPage = lazy(() => loadProjectPage() as Promise<{ default: React.ComponentType }>)

const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })))

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <LanguageProvider>
      <RouterBridge />
      <ErrorBoundary>
      <Routes>
        <Route path="/" element={<App />} />
        <Route
          path="/project/:slug"
          element={
            <Suspense fallback={null}>
              <ProjectPage />
            </Suspense>
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/admin/*"
          element={
            <RequireAuth>
              <Suspense fallback={null}>
                <AdminPage />
              </Suspense>
            </RequireAuth>
          }
        />
        {/* Неизвестный адрес: страница 404 (раньше молча переходили на главную) */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </ErrorBoundary>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>,
)

// Пока посетитель смотрит главную, код страницы проекта тихо подгружается: первый переход не ждёт загрузки
const idle = (cb: () => void) =>
  'requestIdleCallback' in window ? (window as any).requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 2000)
window.addEventListener('load', () => idle(() => void loadProjectPage()))
