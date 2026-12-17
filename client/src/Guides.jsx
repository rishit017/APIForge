import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Copy, Search } from 'lucide-react'
import { Icon } from './common'

const guides = [
  [
    'intro',
    'Introduction',
    'What is APIForge?',
    'Send HTTP requests, test responses and document endpoints in a personal or team workspace.',
    [
      [
        'Choose a workspace',
        'Register for an account or sign in. Choose a workspace in the top bar. The dashboard shows your own recent runs alongside shared collection changes.',
      ],
      [
        'Explore safely',
        'The public demo uses local fixtures. In the API client, Send executes a real request from the server. Only send requests to services you are authorized to use.',
      ],
      [
        'Customize your client',
        'Account settings control your theme, editor size, line wrapping and default workspace for this browser.',
      ],
    ],
  ],
  [
    'start',
    'Quickstart',
    'Send your first request',
    'Use the included JSONPlaceholder collection to try APIForge with a public example API.',
    [
      [
        'Open a workspace',
        'Sign in or create an account. From the dashboard choose Open API client. New accounts have a personal workspace with sample collections. You can also create an empty personal or team workspace.',
      ],
      [
        'Run the example',
        'Under Collections, open JSONPlaceholder, then Users and List users. Check the two query parameters. Click Send or press Ctrl+Enter (Cmd+Enter on Mac). The server makes a live request to the public API.',
        'GET https://jsonplaceholder.typicode.com/users?_page=1&_limit=10',
      ],
      [
        'Read the result',
        'The response shows status, duration, size, body and headers. Open Test results to inspect both sample assertions. Edit a parameter and send again to compare.',
      ],
      [
        'Save your work',
        'Press Ctrl+S or Cmd+S to save request changes. Use the bookmark button in Response to save the actual response privately. Unsaved drafts live in the current browser tab.',
      ],
    ],
  ],
  [
    'requests',
    'Requests and auth',
    'Configure an HTTP request',
    'Start from New request on the dashboard or the plus button in the API client.',
    [
      [
        'Method and URL',
        'Choose GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS. Enter an HTTP or HTTPS URL. Edit the query string directly or use Params. Uncheck a row to omit it.',
      ],
      [
        'Authorization',
        'Choose None, Bearer Token, Basic Authentication or API Key. API keys can go in a header or the query string. Reference sensitive values through an environment variable. Avoid embedding credentials in URLs or saved request fields.',
        'Authorization: Bearer {{token}}',
      ],
      [
        'Request body',
        'Body supports JSON, raw text, URL-encoded fields and multipart form data including file attachments. GET and HEAD require No body. For JSON, check that variables produce valid JSON before sending.',
        'POST {{base_url}}/projects\nContent-Type: application/json\n\n{\n  "name": "Orbit"\n}',
      ],
      [
        'Timeouts and redirects',
        'Settings controls the total timeout from 100 to 60,000 ms and whether to follow up to five redirects. Press Cancel to stop waiting. The destination may already have processed the request.',
      ],
    ],
  ],
  [
    'collections',
    'Collections and import',
    'Organize and import endpoints',
    'Collections and nested folders belong to a workspace. Owners and editors can update them.',
    [
      [
        'Organize',
        'Use New collection, then open its row menu to add a folder or a request. Drag a request to a folder or use Move to. Duplicating a collection copies its descendants. Use Ctrl+K to search across endpoints.',
      ],
      [
        'Postman v2.1',
        'Choose Import in Collections or Import collection on the dashboard. Select a compatible JSON file of at most 5 MB and 500 items. Review authentication and replace any literal credentials before sharing. Scripts and file references are skipped.',
      ],
      [
        'cURL',
        'Choose Import cURL and paste a command. The parser reads common method, header, body and form options without running shell commands. Inspect the imported draft before sending.',
        'curl -X GET https://jsonplaceholder.typicode.com/users',
      ],
      [
        'Export',
        'Use the collection menu to export JSON. Auth values, attachments, raw text bodies and recognized credential fields are excluded. Review other fields before sharing. Use the code icon near Save for Copy as cURL.',
      ],
    ],
  ],
  [
    'environments',
    'Environments',
    'Use environment variables',
    'Switch API hosts and credentials while keeping one request definition.',
    [
      [
        'Create an environment',
        'Open Environments in the left rail. Choose New environment, enter a name and add keys. Mark tokens sensitive before saving. Save & activate selects it for this workspace.',
        'base_url    https://jsonplaceholder.typicode.com\npage        1',
      ],
      [
        'Use variables',
        'Reference keys in URLs, query parameters, headers, authorization or body fields. The server resolves enabled values when you send. Missing or empty values block execution.',
        'GET {{base_url}}/users?_page={{page}}',
      ],
      [
        'Rotate a secret',
        'Stored values are masked. Enter a replacement and save to rotate one. Re-enter the secret when renaming its key. Editors can send requests containing sensitive variables. Viewers cannot use these variables.',
      ],
    ],
  ],
  [
    'assertions',
    'Assertions',
    'Test a response',
    'Use the Tests tab to create checks. Each check runs against a completed HTTP response, including a 4xx or 5xx response.',
    [
      [
        'Add a check',
        'Choose Add test. Select an operator and enter its expected value. Test status, time, text, headers, content type, or a JSON path. Save the request to retain its tests.',
      ],
      [
        'Select a JSON property',
        'Use dots for fields and zero-based indexes for arrays. Enter numbers, booleans and null as JSON literals. Use double quotes for a string that would otherwise be interpreted as a number.',
        'Status code equals     200\nResponse time below    1000 ms\nJSON property exists   [0].id\nJSON property type     [0].name  →  string',
      ],
      [
        'Read failures',
        'Send again after making changes. Open Test results below the request to see pass counts and the failing comparison. Tests are declarative. APIForge never executes imported test scripts.',
      ],
    ],
  ],
  [
    'responses',
    'Responses and history',
    'Inspect, save and compare responses',
    'History records completed executions. Saving a response is a separate, explicit action.',
    [
      [
        'Inspect',
        'Pretty formats JSON. Raw shows the body as received after HTTP decoding. Preview displays text or sanitized sandboxed HTML. The toolbar provides search, copy, download and save. Binary content is shown as base64.',
      ],
      [
        'Save and compare',
        'Choose the bookmark and provide a name. Under Saved responses, use Compare in a row menu to select another saved response and open the diff. Rename and delete are available in the same menu.',
      ],
      [
        'Reopen history',
        'Filter by method, status prefix or execution date. Select an entry to reopen its sanitized template. Re-enter omitted values, authentication and bodies. History expires after 30 days. Up to 500 matches are shown. Clear history removes all of your history in the current workspace, even with a filter applied.',
      ],
    ],
  ],
  [
    'ai',
    'AI and API docs',
    'Review AI suggestions and publish Markdown',
    'The assistant is optional. Manual tests, endpoint documentation and all other workspace tools work without an AI key.',
    [
      [
        'Enable the assistant',
        'Set OPENAI_API_KEY and optionally OPENAI_MODEL on the server. To select Gemini instead, set AI_PROVIDER=gemini, GEMINI_MODEL and GEMINI_API_KEY. Restart after changes. Keep the key out of the browser, shared workspaces and source control.',
      ],
      [
        'Review a result',
        'Send a request and open AI Assistant. Choose Explain response, Explain API errors, Suggest improvements or Generate test cases. Review and edit suggested assertions before adding them to your draft. Save the request separately.',
      ],
      [
        'Write endpoint documentation',
        'Save the request first, open Documentation and select its endpoint. Start with the manual template or choose Generate and then Generate documentation. Review the draft, edit Markdown, preview and save. Use Download to export a Markdown file.',
      ],
      [
        'Data sent',
        'Explicit actions send bounded metadata and redacted body structure. Keep credentials and personal information out of names, paths and schema keys. Treat explanations as suggestions and check them against the API contract.',
      ],
    ],
  ],
  [
    'teams',
    'Team collaboration',
    'Work with teammates',
    'Invite registered users to a team workspace by email. Access is immediate. No email message is sent.',
    [
      [
        'Manage a team',
        'Create a Team workspace from the dashboard. Under Members, the owner can assign an Editor or Viewer role, change access or remove someone. A development guest needs to register first.',
      ],
      [
        'Permissions',
        'Owners manage membership and the workspace itself. Editors manage collections, documentation and environments. Viewers can read shared work and send their own requests without sensitive environment variables. History and saved responses are per user.',
      ],
      [
        'Concurrent edits',
        'Presence and editing indicators use Socket.io. When a teammate changes a request you have edited, save your version as a copy before reloading. Workspace revisions prevent a stale write from silently overwriting a newer save.',
      ],
    ],
  ],
  [
    'security',
    'Security and limits',
    'Protect access and troubleshoot requests',
    'The Express server executes requests and authenticates access to each workspace.',
    [
      [
        'Credentials',
        'Use sensitive variables for secrets. Shared request fields and documentation can be read by workspace members. Trust editors with any secrets they can use. Review response bodies and headers before saving or downloading them.',
      ],
      [
        'Network restrictions',
        'Only HTTP and HTTPS destinations are supported. Private and reserved networks are blocked by default, including redirect targets. In development only, LOCAL_TEST_PORT can permit one 127.0.0.1 HTTP service. Production ignores this setting.',
      ],
      [
        'Limits',
        'The request body limit is 1 MiB. Responses are limited to 2 MiB. Each user can make 60 executions and 10 assistant calls per minute. Check the hostname on DNS errors and use Settings to adjust the timeout for slower services.',
      ],
      [
        'Sessions',
        'Use Account settings to change your display name, theme or password. Changing a password invalidates other sessions. Register a guest account before signing out to retain access.',
      ],
    ],
  ],
  [
    'shortcuts',
    'Keyboard shortcuts',
    'Navigate the API client',
    'Use Command instead of Ctrl on macOS.',
    [
      [
        'Find anything',
        'Press Ctrl+K in the client to search workspaces, requests, collections, environments, documentation and settings. Use arrow keys and Enter to select. Escape closes the menu.',
      ],
      ['Execute', 'Press Ctrl+Enter to send the active request. Repeat while it is running to cancel.'],
      [
        'Save',
        'Use Ctrl+S for the active request or endpoint documentation. New requests need a name and collection.',
      ],
    ],
  ],
  [
    'troubleshooting',
    'Troubleshooting',
    'Resolve common errors',
    'Check the request configuration before retrying a write.',
    [
      [
        'Missing variables',
        'Select an environment and check that each referenced key is enabled, spelled correctly and has a value. Viewers cannot use shared sensitive variables.',
      ],
      [
        'Network errors',
        'Include the URL scheme and check the hostname. The API server needs a route to the destination. A timeout does not guarantee that the remote server stopped processing a write.',
      ],
      [
        'Conflicting changes',
        'Save a copy of your edited request before loading a newer revision. If a workspace disappears, check membership with the owner.',
      ],
      [
        'Assistant unavailable',
        'Ask the server operator to check the configured model, key and quota. You can still add assertions and write endpoint documentation manually.',
      ],
    ],
  ],
]
function Snippet({ text: source }) {
  const [active, setActive] = useState('HTTP')
  const example = source.startsWith('GET https://')
  const url = source.slice(4)
  const formats = {
    HTTP: source,
    cURL: "curl '" + url + "'",
    JavaScript: "const response = await fetch('" + url + "')\nconst users = await response.json()",
  }
  const text = example ? formats[active] : source
  const [copied, setCopied] = useState(false)
  return (
    <div className="guide-code">
      <div className="snippet-head">
        {example
          ? Object.keys(formats).map((f) => (
              <button key={f} aria-pressed={active === f} onClick={() => setActive(f)}>
                {f}
              </button>
            ))
          : 'Example'}
      </div>
      <pre>
        <code>
          {text
            .split(
              /(https?:\/\/[^\s'"]+|\{\{[\w.-]+\}\}|"[^"]*"|\b(?:GET|POST|curl|const|await|fetch|Authorization|\d+)\b)/g,
            )
            .map((part, i) => (
              <span
                key={i}
                style={
                  i % 2
                    ? {
                        color:
                          part.startsWith('http') || part.startsWith('"')
                            ? 'var(--green)'
                            : part.startsWith('{')
                              ? 'var(--orange)'
                              : 'var(--blue)',
                      }
                    : undefined
                }
              >
                {part}
              </span>
            ))}
        </code>
      </pre>
      <Icon
        icon={copied ? Check : Copy}
        label={copied ? 'Copied' : 'Copy example'}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          } catch {
            setCopied(false)
          }
        }}
      />
    </div>
  )
}
export default function Guides({ destination }) {
  const { slug = 'start' } = useParams()
  const [q, setQ] = useState('')
  const index = guides.findIndex(([key]) => key === slug)
  const page = guides[index]
  const matches = guides.filter((g) => g.flat(3).join(' ').toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="guide-layout site-width">
      <aside>
        <h2>Documentation</h2>
        <label className="guide-filter">
          <Search size={15} />
          <input
            placeholder="Search guides"
            aria-label="Search guides"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <nav>
          {matches.map(([key, title]) => (
            <Link
              key={key}
              to={'/docs/' + key}
              className={slug === key ? 'selected' : ''}
              onClick={() => setQ('')}
            >
              {title}
            </Link>
          ))}
          {!matches.length && <p>No guides found.</p>}
        </nav>
      </aside>
      {page ? (
        <article key={slug}>
          <div className="overline">APIForge / {page[1]}</div>
          <h1>{page[2]}</h1>
          <p>{page[3]}</p>
          {page[4].map(([title, text, code]) => (
            <section key={title} id={title.toLowerCase().replaceAll(' ', '-')}>
              <h2>{title}</h2>
              <p>{text}</p>
              {code && <Snippet text={code} />}
            </section>
          ))}
          <Link className="btn primary" to={destination}>
            Launch Workspace <ArrowRight size={15} />
          </Link>
          <div className="guide-next">
            {index > 0 && (
              <Link to={'/docs/' + guides[index - 1][0]}>
                <ArrowLeft size={15} />
                {guides[index - 1][1]}
              </Link>
            )}
            {index < guides.length - 1 && (
              <Link className="ml-auto" to={'/docs/' + guides[index + 1][0]}>
                {guides[index + 1][1]} <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </article>
      ) : (
        <article>
          <h1>Guide not found</h1>
          <Link to="/docs">Open the quickstart</Link>
        </article>
      )}
      {page && (
        <nav className="contents" aria-label="On this page">
          <strong>On this page</strong>
          {page[4].map(([title]) => (
            <button
              key={title}
              onClick={() =>
                document.getElementById(title.toLowerCase().replaceAll(' ', '-'))?.scrollIntoView()
              }
            >
              {title}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
