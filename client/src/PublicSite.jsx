import { useState, useEffect, lazy, Suspense } from 'react'
import { Link, NavLink, useLocation, Routes, Route } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Menu,
  X,
  Sun,
  Moon,
  Github,
  Terminal,
  FileCheck2,
  Layers,
  Users,
  Braces,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react'
import { Brand, Icon } from './common'
import Preview from './Preview'
const Guides = lazy(() => import('./Guides'))
const repo = 'https://github.com/rishit017/APIForge'

function TopNav({ user, theme, setTheme }) {
  const [menu, setMenu] = useState(false)
  const location = useLocation()
  useEffect(() => setMenu(false), [location.pathname])
  return (
    <header
      className="public-bar"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setMenu(false)
      }}
    >
      <div className="site-width public-inner">
        <Link to="/" aria-label="APIForge home">
          <Brand />
        </Link>
        <nav id="public-links" className={menu ? 'is-open' : ''} aria-label="Product">
          <NavLink to="/" end>
            Product
          </NavLink>
          <NavLink to="/features">Features</NavLink>
          <NavLink to="/docs">Documentation</NavLink>
          <a href={repo} target="_blank" rel="noreferrer">
            GitHub <ArrowUpRight size={13} />
          </a>
          {(!user || user.guest) && (
            <Link className="mobile-sign" to="/login">
              Sign In
            </Link>
          )}
        </nav>
        <div className="public-actions">
          <Icon
            icon={theme === 'dark' ? Sun : Moon}
            label="Toggle theme"
            size={17}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          />
          {(!user || user.guest) && (
            <Link className="public-sign" to="/login">
              Sign In
            </Link>
          )}
          <Link className="btn primary" to={user ? '/app' : '/register'}>
            {user ? 'Dashboard' : 'Launch Workspace'} <ArrowRight size={15} />
          </Link>
          <Icon
            className="mobile-toggle"
            icon={menu ? X : Menu}
            label={menu ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menu}
            aria-controls="public-links"
            onClick={() => setMenu(!menu)}
          />
        </div>
      </div>
    </header>
  )
}

function Stack() {
  return (
    <svg
      className="stack"
      viewBox="0 0 520 380"
      role="img"
      aria-label="A GET request passes through APIForge and returns 200 OK"
    >
      <defs>
        <pattern id="grid" width="64" height="36" patternUnits="userSpaceOnUse">
          <path d="M0 0L64 36M0 36L64 0" stroke="currentColor" opacity=".13" strokeWidth=".65" />
          <circle cx="32" cy="18" r="1" fill="currentColor" opacity=".25" />
        </pattern>
        <linearGradient id="plate" x2=".8" y2="1">
          <stop stopColor="#505258" />
          <stop offset=".6" stopColor="#26272b" />
          <stop offset="1" stopColor="#17181b" />
        </linearGradient>
        <linearGradient id="rim">
          <stop stopColor="#292b2f" />
          <stop offset=".49" stopColor="#111214" />
          <stop offset=".5" stopColor="#37383b" />
          <stop offset="1" stopColor="#17181b" />
        </linearGradient>
        <path
          id="tile"
          d="M-124 -6L-12 -69Q0 -76 12 -69L124 -6Q135 0 124 6L12 69Q0 76 -12 69L-124 6Q-135 0 -124 -6Z"
        />
      </defs>
      <rect width="520" height="380" fill="url(#grid)" opacity=".76" />
      <g fill="none" stroke="currentColor" opacity=".4" strokeDasharray="3 6">
        <path d="M260 10V370M132 112V244M388 112V244M0 53L520 346M0 346L520 53" />
      </g>
      <g fill="none" stroke="var(--orange)" strokeWidth="1.4">
        <path d="M48 117V153L180 227M353 175L467 239V266" />
        <circle cx="48" cy="153" r="4" fill="var(--paper)" />
        <circle cx="467" cy="239" r="4" fill="var(--paper)" />
      </g>
      {[240, 182, 124].map((y, i) => (
        <g key={y} transform={'translate(260 ' + y + ')'}>
          <path
            d="M-129 0V16Q-129 20 -122 24L-12 86Q0 93 12 86L122 24Q129 20 129 16V0"
            fill="url(#rim)"
            stroke="#626367"
          />
          <use href="#tile" fill="url(#plate)" stroke="#84868a" />
          <use
            href="#tile"
            transform="scale(.91)"
            fill="none"
            stroke={i === 1 ? '#ff8739' : '#626369'}
            strokeWidth="1"
          />
          {[24, 33, 42].map((x) => (
            <circle key={x} cx={x} cy={82 - x * 0.56} r="2.3" fill={i === 1 ? '#59d8ab' : '#ff8739'} />
          ))}
          {i !== 2 && <path d="M-128 7L-9 74Q0 79 9 74L128 7" stroke="#ff8036" strokeWidth="2" fill="none" />}
        </g>
      ))}
      <g
        transform="matrix(1 .56 -1 .56 260 122)"
        strokeWidth="7"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
        stroke="#ff853d"
      >
        <path d="M-19 -20L-39 0L-19 20M19 -20L39 0L19 20M8 -32L-8 32" />
      </g>
      {[
        [12, 84, 'GET', 'var(--orange)'],
        [420, 266, '200 OK', 'var(--green)'],
      ].map(([x, y, label, color]) => (
        <g key={label} transform={'translate(' + x + ' ' + y + ')'}>
          <rect width={x === 12 ? 72 : 94} height="34" rx="9" stroke="var(--edge)" fill="var(--panel)" />
          <circle cx="15" cy="17" r="3" fill={color} />
          <text x="26" y="22" fontFamily="JetBrains Mono Variable, monospace" fontSize="14" fill={color}>
            {label}
          </text>
        </g>
      ))}
    </svg>
  )
}
const capabilities = [
  [
    Terminal,
    'Send HTTP requests',
    'Build a request with headers, query parameters and authentication. Set timeouts, follow redirects, or cancel while it’s running.',
    'requests',
  ],
  [
    Layers,
    'Organize collections and environments',
    'Group endpoints in nested folders. Switch base URLs and secret variables without rewriting saved requests.',
    'environments',
  ],
  [
    Braces,
    'Inspect and save responses',
    'Review status, headers, size and timing. Search formatted JSON and compare saved responses side by side.',
    'responses',
  ],
  [
    FileCheck2,
    'Test your assumptions',
    'Check status codes, latency, headers, JSON fields and types. See which checks failed and why.',
    'assertions',
  ],
  [
    BookOpen,
    'Document each endpoint',
    'Edit Markdown next to your collection. With OpenAI or Gemini configured, draft docs, propose tests and explain errors for review.',
    'ai',
  ],
  [
    Users,
    'Work with a team',
    'Invite editors and viewers to a team workspace. See who’s online and catch conflicting saves before they overwrite someone’s work.',
    'teams',
  ],
]
function Capabilities() {
  return (
    <section className="capabilities site-width">
      <div className="cap-lead">
        <div className="overline">
          <span /> TOOLKIT
        </div>
        <h2>From a single call to a shared collection.</h2>
        <div className="mini-code">
          <div>
            <Terminal size={16} /> Example · development
          </div>
          <code>
            <b className="green">GET</b> {'{{base_url}}'}/projects/42
            <br />
            Accept: application/json
          </code>
          <code>
            <b className="green">✓ 200 OK</b> · 86 ms
            <br />✓ JSON property exists <b>id</b>
          </code>
        </div>
        <Link to="/docs">
          Read the guides <ArrowRight size={16} />
        </Link>
      </div>
      <div className="cap-list">
        {capabilities.map(([Glyph, name, desc, slug]) => (
          <Link key={slug} to={'/docs/' + slug}>
            <Glyph size={21} />
            <div>
              <h3>{name}</h3>
              <p>{desc}</p>
            </div>
            <ChevronRight size={17} />
          </Link>
        ))}
      </div>
    </section>
  )
}
function Home({ destination }) {
  return (
    <>
      <section className="hero site-width">
        <div className="hero-text">
          <div className="overline">
            <Terminal size={16} /> API DEVELOPMENT WORKSPACE
          </div>
          <h1>
            Build APIs.
            <br />
            Test with confidence<span>.</span>
          </h1>
          <p>
            Send HTTP requests, organize endpoints, and test responses in one workspace. Get AI assistance for
            tests and documentation.
          </p>
          <div className="hero-actions">
            <Link className="btn primary" to={destination}>
              Launch Workspace <ArrowRight size={17} />
            </Link>
            <Link className="btn" to="/docs">
              <BookOpen size={17} /> Explore Documentation
            </Link>
          </div>
        </div>
        <Stack />
      </section>
      <div className="site-width">
        <Preview destination={destination} />
      </div>
      <Capabilities />
      <section className="site-width workflow">
        <h2>From first request to shared docs</h2>
        <ol>
          {[
            'Create a request',
            'Set params & auth',
            'Send',
            'Inspect the response',
            'Run assertions',
            'Generate docs',
          ].map((v, i) => (
            <li key={i}>
              <Link to={'/docs/' + ['start', 'requests', 'requests', 'responses', 'assertions', 'ai'][i]}>
                <span>0{i + 1}</span>
                {v}
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
function Features({ destination }) {
  return (
    <>
      <section className="site-width feature-intro">
        <div className="overline">
          <span /> PRODUCT FEATURES
        </div>
        <h1>
          Follow a request from start to finish<span>.</span>
        </h1>
        <p>
          Choose a sample endpoint below, inspect its configuration, then run the checks. Every response in
          this preview is a local fixture.
        </p>
      </section>
      <div className="site-width">
        <Preview destination={destination} />
      </div>
      <Capabilities />
      <section className="site-width security-note">
        <ShieldCheck size={22} />
        <div>
          <h3>Control what you share</h3>
          <p>
            Keep credentials in encrypted variables. Execution history is private to your account. AI is
            optional and only runs when you ask it to.
          </p>
        </div>
        <Link to="/docs/security">
          Security guide <ArrowRight size={15} />
        </Link>
      </section>
    </>
  )
}
export function PublicSite(props) {
  const destination = props.user ? '/app' : '/register'
  return (
    <div className="site-scroll public-site">
      <TopNav {...props} />
      <main>
        <Routes>
          <Route path="/" element={<Home destination={destination} />} />
          <Route path="/features" element={<Features destination={destination} />} />
          <Route
            path="/docs/:slug?"
            element={
              <Suspense fallback={<p className="site-width py-12">Loading guides…</p>}>
                <Guides destination={destination} />
              </Suspense>
            }
          />
          <Route
            path="*"
            element={
              <div className="site-width feature-intro">
                <h1>Page not found</h1>
                <Link to="/">Return to APIForge</Link>
              </div>
            }
          />
        </Routes>
      </main>
      <footer className="public-footer">
        <div className="site-width">
          <Link to="/">
            <Brand />
          </Link>
          <span>
            © {new Date().getFullYear()} APIForge · Built by{' '}
            <a href="https://github.com/rishit017">rishit017</a>
          </span>
          <Link to="/features">Features</Link>
          <Link to="/docs">Documentation</Link>
          <a href={repo} target="_blank" rel="noreferrer">
            <Github size={16} /> GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}
