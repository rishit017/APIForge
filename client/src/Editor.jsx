import { useRef, useEffect } from 'react'
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js'
import 'monaco-editor/esm/vs/editor/contrib/find/browser/findController.js'
import 'monaco-editor/esm/vs/basic-languages/html/html.contribution.js'
import 'monaco-editor/esm/vs/basic-languages/xml/xml.contribution.js'
import 'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import { useForge } from './common'
self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
monaco.languages.register({ id: 'json' })
monaco.languages.setMonarchTokensProvider('json', {
  tokenizer: {
    root: [
      [/"(?:[^"\\]|\\.)*"(?=\s*:)/, 'key'],
      [/"(?:[^"\\]|\\.)*"/, 'string'],
      [/true|false|null/, 'keyword'],
      [/-?\d+(\.\d+)?([Ee][+-]?\d+)?/, 'number'],
    ],
  },
})
for (const dark of [true, false]) {
  monaco.editor.defineTheme(dark ? 'forge-dark' : 'forge-light', {
    base: dark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      { token: 'key', foreground: dark ? '8dcaff' : '15579e' },
      { token: 'string', foreground: dark ? 'b8d99c' : '367134' },
      { token: 'number', foreground: dark ? 'ffb274' : 'ab5510' },
    ],
    colors: {
      'editor.background': dark ? '#191a1e' : '#ffffff',
      'editorLineNumber.foreground': dark ? '#676971' : '#92959e',
    },
  })
}
export default function Editor({
  value,
  language = 'json',
  onChange,
  search = 0,
  compare,
  automaticHeight = false,
}) {
  const host = useRef(),
    instance = useRef(),
    handler = useRef()
  const { theme, user } = useForge()
  handler.current = onChange
  useEffect(() => {
    const options = {
      automaticLayout: true,
      readOnly: !handler.current,
      domReadOnly: !handler.current,
      minimap: { enabled: false },
      lineNumbersMinChars: 3,
      scrollBeyondLastLine: false,
      wordWrap: localStorage.getItem('wrap:' + user.id) === 'false' ? 'off' : 'on',
      fontFamily: 'JetBrains Mono Variable,monospace',
      fontSize: Number(localStorage.getItem('font:' + user.id)) || 12,
      lineHeight: 21,
      padding: { top: 10 },
      renderLineHighlight: 'none',
      tabSize: 2,
      contextmenu: false,
      ariaLabel: handler.current ? 'Edit code' : 'Response body',
      folding: false,
      overviewRulerLanes: 0,
      scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
    }
    let view,
      models = []
    if (compare !== undefined) {
      view = monaco.editor.createDiffEditor(host.current, { ...options, renderSideBySide: true })
      models = [monaco.editor.createModel(value, language), monaco.editor.createModel(compare, language)]
      view.setModel({ original: models[0], modified: models[1] })
      instance.current = view.getOriginalEditor()
    } else {
      view = monaco.editor.create(host.current, { ...options, value, language })
      instance.current = view
      view.onDidChangeModelContent(() => handler.current?.(view.getValue()))
    }
    return () => {
      view.dispose()
      models.forEach((m) => m.dispose())
    }
  }, [compare])
  useEffect(() => {
    const editor = instance.current
    if (value !== editor.getValue()) editor.setValue(value)
    monaco.editor.setModelLanguage(editor.getModel(), language)
  }, [language, value])
  useEffect(() => {
    monaco.editor.setTheme('forge-' + theme)
  }, [theme])
  useEffect(() => {
    if (search) instance.current.getAction('actions.find')?.run()
  }, [search])
  return (
    <div
      className="editor"
      ref={host}
      style={automaticHeight ? { height: Math.min(360, 40 + value.split('\n').length * 21) } : undefined}
    />
  )
}
