import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './styles.css'
import { api, Brand, Input, Spinner, message, Loading, useStored } from './common'
import { Workspace } from './Workspace'

function Account({ register, onLogin, user }) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()
  async function submit(e) {
    e.preventDefault()
    setPending(true)
    try {
      const { data } = await api.post(
        '/auth/' + (register ? 'register' : 'login'),
        Object.fromEntries(new FormData(e.target)),
      )
      onLogin(data)
      localStorage.removeItem('signedOut')
      navigate('/')
    } catch (err) {
      setError(message(err))
    } finally {
      setPending(false)
    }
  }
  return (
    <main className="login">
      <form onSubmit={submit}>
        <Brand />
        <h1>{register ? 'Create your account' : 'Sign in to APIForge'}</h1>
        {user?.guest && register && <p>Keep your current workspace by registering here.</p>}
        {register && <Input label="Name" name="name" autoComplete="name" required />}
        <Input label="Email" type="email" name="email" autoComplete="email" required />
        <Input
          label="Password"
          type="password"
          minLength={8}
          name="password"
          autoComplete={register ? 'new-password' : 'current-password'}
          required
        />
        {error && (
          <p role="alert" className="red">
            {error}
          </p>
        )}
        <button className="btn primary" disabled={pending}>
          {pending ? <Spinner /> : register ? 'Create account' : 'Sign in'}
        </button>
        <Link to={register ? '/login' : '/register'}>
          {register ? 'Already registered? Sign in' : 'Create an account'}
        </Link>
        {user && <Link to="/">Return to workspace</Link>}
      </form>
    </main>
  )
}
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
      .then(async ({ data }) => {
        if (!data && import.meta.env.DEV && location.pathname === '/' && !localStorage.signedOut)
          data = (await api.post('/auth/guest')).data
        setUser(data)
      })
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
  if (error)
    return (
      <main className="login">
        <div>
          <Brand />
          <p>{error}</p>
          <button className="btn" onClick={() => location.reload()}>
            Retry
          </button>
        </div>
      </main>
    )
  if (user === undefined) return <Loading />
  return (
    <Routes>
      <Route path="/login" element={<Account key="login" user={user} onLogin={setUser} />} />
      <Route path="/register" element={<Account key="register" user={user} register onLogin={setUser} />} />
      <Route
        path="*"
        element={
          user ? (
            <Workspace key={user.id} {...{ theme, setTheme, user, setUser }} />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />
    </Routes>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
