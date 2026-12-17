import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  createBrowserRouter,
  RouterProvider,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './styles.css'
import './product.css'
import './surfaces.css'
import { api, Brand, message, Loading, useStored } from './common'
import { PublicSite } from './PublicSite'
import { Account } from './Account'

const Workspace = lazy(() => import('./Workspace').then((m) => ({ default: m.Workspace })))
const Dashboard = lazy(() => import('./Dashboard'))

function App() {
  const [user, setUser] = useState()
  const [error, setError] = useState('')
  const [theme, setTheme] = useStored('theme', 'dark')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    api
      .get('/auth/me')
      .then(({ data }) => setUser(data))
      .catch((err) => setError(message(err)))
    const id = api.interceptors.response.use(
      (r) => r,
      (err) => {
        if (err.response?.status === 401 && !err.config.url.includes('/login')) setUser(null)
        return Promise.reject(err)
      },
    )
    return () => api.interceptors.response.eject(id)
  }, [])
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const pages = {
      '': 'Build and test APIs',
      app: 'Workspace',
      docs: 'Documentation',
      features: 'Features',
      login: 'Sign in',
      register: 'Create account',
    }
    document.title = (pages[location.pathname.split('/')[1]] || 'Page not found') + ' · APIForge'
    document.querySelector('.site-scroll')?.scrollTo(0, 0)
  }, [location.pathname])
  async function logout() {
    await api.post('/auth/logout')
    await navigate('/', { replace: true, flushSync: true })
    setUser(null)
  }
  if (error && !/^\/(?:features|docs(?:\/[^/]+)?)?\/?$/.test(location.pathname))
    return (
      <main className="login">
        <div>
          <Brand />
          <p>{error}</p>
          <button className="btn" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </main>
    )
  if (user === undefined && !error) return <Loading />
  const props = { user, setUser, theme, setTheme, logout }
  const protect = (screen) =>
    user ? screen : <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  const from = /^\/app(?:\/|$)/.test(location.state?.from) ? location.state.from : '/app'
  const account = (register) =>
    user && !user.guest ? (
      <Navigate to={from} replace />
    ) : (
      <Account {...props} from={from} register={register} key={String(register)} />
    )
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={account(false)} />
        <Route path="/register" element={account(true)} />
        <Route
          path="/app/workspace/:workspaceId/:section?"
          element={protect(<Workspace key={user?.id} {...props} />)}
        />
        <Route path="/app/:page?" element={protect(<Dashboard key={user?.id} {...props} />)} />
        <Route path="*" element={<PublicSite {...props} />} />
      </Routes>
    </Suspense>
  )
}

const router = createBrowserRouter([{ path: '*', element: <App /> }])
createRoot(document.getElementById('root')).render(<RouterProvider router={router} />)
