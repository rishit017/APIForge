import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, ArrowRight, ArrowLeft, LockKeyhole, Moon, Sun, Check } from 'lucide-react'
import { api, Brand, Icon, Input, Spinner, message } from './common'

function Password({ label, name, create = false, required = true }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="password-field">
      <label htmlFor={name}>{label}</label>
      <div>
        <input
          type={shown ? 'text' : 'password'}
          id={name}
          name={name}
          required={required}
          autoComplete={create ? 'new-password' : 'current-password'}
          minLength={create ? 8 : undefined}
        />
        <Icon
          icon={shown ? EyeOff : Eye}
          label={(shown ? 'Hide ' : 'Show ') + label.toLowerCase()}
          onClick={() => setShown(!shown)}
        />
      </div>
    </div>
  )
}

function verify(values) {
  if (!values.name?.trim()) throw Error('Enter your name.')
  if (values.password !== values.confirm) throw Error('Passwords do not match.')
  if (values.password && new TextEncoder().encode(values.password).length > 72)
    throw Error('Use a password of at most 72 bytes.')
  delete values.confirm
}

export function Account({ user, setUser, theme, setTheme, register, from }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function submit(event, guest = false) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const values = guest ? {} : Object.fromEntries(new FormData(event.currentTarget))
      if (register && !guest) verify(values)
      const { data } = await api.post('/auth/' + (guest ? 'guest' : register ? 'register' : 'login'), values)
      const preferred = localStorage.getItem('default:' + data.id)
      if (preferred && preferred !== '""') localStorage.setItem('workspace:' + data.id, preferred)
      setUser(data)
      if (data.guest) navigate(from, { replace: true })
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="account-page site-scroll">
      <div className="auth-nav">
        <Link to="/">
          <Brand />
        </Link>
        <Icon
          icon={theme === 'dark' ? Sun : Moon}
          label="Toggle theme"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        />
      </div>
      <div className="auth-wrap">
        <section className="auth-intro">
          <div className="overline">
            <span /> API WORKSPACE
          </div>
          <h1>
            From request
            <br />
            to response<span>.</span>
          </h1>
          <p>Save endpoints, test expected behavior, and share the results with your team.</p>
          <div className="auth-trace">
            <div>
              <b className="GET">GET</b> /v1/projects/42
            </div>
            <div>
              <b className="green">200 OK</b> · application/json
            </div>
            <pre>{'{\n  "id": 42,\n  "name": "Orbit"\n}'}</pre>
            <div>
              <Check size={15} /> Status code equals 200
            </div>
          </div>
          <small>Example request and response</small>
        </section>
        <section className="auth-form">
          <Link to={user ? '/app' : '/'}>
            <ArrowLeft size={14} /> {user ? 'Dashboard' : 'Back to APIForge'}
          </Link>
          <h2>{register ? 'Create your account' : 'Sign in to APIForge'}</h2>
          <p>
            {user?.guest
              ? register
                ? 'Register to keep your guest workspace.'
                : 'Signing in opens your registered workspace. Register instead to keep your guest work.'
              : register
                ? 'Start with a personal workspace.'
                : 'Pick up where you left off.'}
          </p>
          <form onSubmit={submit}>
            {register && <Input label="Full name" name="name" autoComplete="name" maxLength={100} required />}
            <Input label="Email" name="email" type="email" autoComplete="email" required />
            <Password label="Password" name="password" create={register} />
            {register && (
              <>
                <small>At least 8 characters and at most 72 bytes.</small>
                <Password label="Confirm password" name="confirm" create />
              </>
            )}
            {error && (
              <p role="alert" className="red">
                {error}
              </p>
            )}
            <button disabled={busy} className="btn primary">
              {busy ? (
                <Spinner />
              ) : (
                <>
                  {register ? 'Create account' : 'Sign in'}
                  <ArrowRight size={16} />
                </>
              )}
            </button>
            {import.meta.env.DEV && !user && (
              <button type="button" className="btn" disabled={busy} onClick={(e) => submit(e, true)}>
                Continue as guest
              </button>
            )}
          </form>
          <p>
            {register ? 'Already have an account? ' : 'New to APIForge? '}
            <Link to={register ? '/login' : '/register'} state={{ from }}>
              {register ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
        </section>
      </div>
    </main>
  )
}

export function ProfileForm({ user, setUser, theme, setTheme, onSave }) {
  const [email, setEmail] = useState(user.email)
  const [password, setPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    setError('')
    setBusy(true)
    try {
      verify(values)
      const { data } = await api.patch('/auth/me', values)
      setUser(data)
      setPassword(false)
      onSave(!!values.password || user.email !== data.email)
      setEmail(data.email)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="profile-fields grid gap-4" onSubmit={save}>
      <Input
        label="Display name"
        name="name"
        defaultValue={user.name}
        autoComplete="name"
        maxLength={100}
        required
      />
      {user.guest ? (
        <p>
          Guest session · <Link to="/register">Register to keep your work</Link>
        </p>
      ) : (
        <>
          <Input
            label="Email"
            type="email"
            autoComplete="username"
            name="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {(password || email !== user.email) && <Password label="Current password" name="current" />}
          {email !== user.email && <small>Changing your email signs out your other sessions.</small>}
          <button
            className="btn justify-self-start"
            type="button"
            aria-expanded={password}
            onClick={() => {
              setError('')
              setPassword(!password)
            }}
          >
            <LockKeyhole size={14} />
            {password ? 'Cancel password change' : 'Change password'}
          </button>
          {password && (
            <>
              <Password label="New password" name="password" create />
              <small>
                8 characters minimum, 72 bytes maximum. Changing your password signs out your other sessions.
              </small>
              <Password label="Confirm new password" name="confirm" create />
            </>
          )}
        </>
      )}
      <label className="field">
        Theme
        <select value={theme} onChange={(e) => setTheme(e.target.value)}>
          <option value="dark">Dark</option>
          <option value="light">Light</option>
        </select>
      </label>
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
      <button className="btn primary justify-self-start" disabled={busy}>
        {busy ? <Spinner /> : 'Save profile'}
      </button>
    </form>
  )
}
