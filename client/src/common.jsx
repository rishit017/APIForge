import { useContext, useEffect, useRef, useState, createContext } from 'react'
import axios from 'axios'
import { X, Check, AlertCircle, LoaderCircle } from 'lucide-react'
export const api = axios.create({ baseURL: '/api', headers: { 'X-APIForge': '1' } })
export const Forge = createContext(null)
export const useForge = () => useContext(Forge)
export const message = (err) => err.response?.data?.error || err.message || 'Unable to complete action.'
export const initials = (name) =>
  name
    ?.trim()
    .split(/\s+/)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
export const keyHint = navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'
export function useStored(key, initial) {
  const [value, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])
  return [value, set]
}
export function download(name, body, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function Brand() {
  return (
    <span className="brand flex items-center gap-2">
      <img width="32" height="32" src="/forge.svg" alt="" />
      APIForge
    </span>
  )
}
export function Icon({ icon: Glyph, label, size = 16, className = '', ...props }) {
  return (
    <button type="button" aria-label={label} title={label} className={'icon ' + className} {...props}>
      <Glyph size={size} />
    </button>
  )
}
export const Method = ({ value }) => <span className={'method ' + value}>{value}</span>
export const Spinner = () => <LoaderCircle size={16} className="animate-spin" />
export const Input = ({ label, ...props }) => (
  <label className="field">
    {label}
    <input {...props} />
  </label>
)
export const Select = ({ label, options, ...props }) => (
  <label className="field">
    {label}
    <select {...props}>
      {options.map((o) => (
        <option key={o.id ?? o} value={o.id ?? o}>
          {o.name ?? o}
        </option>
      ))}
    </select>
  </label>
)
export function Modal({ title, close, children, wide }) {
  const ref = useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    dialog.querySelector('input:not([readonly]):not([type="hidden"]):not(:disabled), textarea:not([readonly])')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      className={wide ? 'wide' : ''}
    >
      <div className="dialog-content">
        <div className="flex items-center justify-between mb-4">
          <h2>{title}</h2>
          <Icon icon={X} label="Close dialog" onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Prompt({ spec, close }) {
  return (
    <Modal title={spec.title} close={() => close(null)}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          close(Object.fromEntries(new FormData(e.target)))
        }}
      >
        {spec.text && <p>{spec.text}</p>}
        {spec.fields?.map(({ label, options, multi, ...p }, i) =>
          options ? (
            <Select key={i} label={label} options={options} {...p} />
          ) : multi ? (
            <label className="field" key={i}>
              {label}
              <textarea required autoFocus rows="7" {...p} />
            </label>
          ) : (
            <Input key={i} label={label} autoFocus={i === 0} required maxLength={100} {...p} />
          ),
        )}
        <div className="flex gap-2 justify-end">
          <button className="btn" type="button" onClick={() => close(null)}>
            Cancel
          </button>
          <button className={'btn ' + (spec.danger ? 'danger' : 'primary')}>{spec.submit || 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}
export function Menu({ menu, close }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.style.left = Math.max(6, Math.min(menu.x, innerWidth - el.offsetWidth - 8)) + 'px'
    el.style.top = Math.max(6, Math.min(menu.y, innerHeight - el.offsetHeight - 8)) + 'px'
    el.querySelector('button')?.focus()
    const outside = (e) => {
      if (!el.contains(e.target)) close()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [menu])
  return (
    <div
      ref={ref}
      className="menu"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
        if (e.key === 'ArrowDown') document.activeElement.nextElementSibling?.focus()
        if (e.key === 'ArrowUp') document.activeElement.previousElementSibling?.focus()
      }}
    >
      {menu.items.filter(Boolean).map(([name, action, Glyph, selected], i) => (
        <button
          key={i}
          className={/^Delete|^Remove/.test(name) ? 'red' : ''}
          onClick={() => {
            close()
            action()
          }}
        >
          {Glyph && <Glyph size={15} />}
          <span className="truncate">{name}</span>
          {selected && <Check className="ml-auto" size={14} />}
        </button>
      ))}
    </div>
  )
}
export function Toast({ notice }) {
  return (
    notice && (
      <div role="status" className={'toast ' + (notice.error ? 'red' : '')}>
        {notice.error ? <AlertCircle size={16} /> : <Check size={16} />} {notice.text}
      </div>
    )
  )
}
export function Resize({ axis, onChange, label }) {
  return (
    <div
      className={'resize ' + axis}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      onKeyDown={(e) => {
        if (e.key.startsWith('Arrow')) onChange(['ArrowLeft', 'ArrowUp'].includes(e.key) ? -12 : 12)
      }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(axis === 'x' ? e.movementX : e.movementY)
      }}
    />
  )
}
export function Loading() {
  return (
    <div className="loading">
      <Brand />
      <div />
      <div />
      <div />
    </div>
  )
}
