import { useState, useRef, useEffect } from 'react'
import { api, message, Prompt, Menu, Toast } from './common'

export function useFeedback() {
  const [notice, setNotice] = useState()
  const [prompt, setPrompt] = useState()
  const [menu, setMenu] = useState()
  const toastTimer = useRef()
  const notify = (text, error = false) => {
    setNotice({ text, error })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setNotice(null), 3400)
  }
  const fail = (err) => notify(message(err), true)
  const ask = (spec) => new Promise((resolve) => setPrompt({ ...spec, resolve }))
  const popup = (e, items) => {
    e.preventDefault()
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    setMenu({
      x: e.type === 'contextmenu' ? e.clientX : rect.left,
      y: e.type === 'contextmenu' ? e.clientY : rect.bottom + 5,
      items,
    })
  }

  useEffect(() => () => clearTimeout(toastTimer.current), [])
  const overlays = (
    <>
      {menu && <Menu menu={menu} close={() => setMenu(null)} />}
      {prompt && (
        <Prompt
          spec={prompt}
          close={(answer) => {
            prompt.resolve(answer)
            setPrompt(null)
          }}
        />
      )}
      <Toast notice={notice} />
    </>
  )
  return { ask, popup, fail, notify, overlays }
}

export async function newWorkspace(ask) {
  const data = await ask({
    title: 'New workspace',
    fields: [
      { label: 'Workspace name', name: 'name' },
      { label: 'Type', name: 'type', options: ['Personal', 'Team'] },
    ],
    submit: 'Create',
  })
  if (data) return (await api.post('/workspaces', { name: data.name, team: data.type === 'Team' })).data
}
