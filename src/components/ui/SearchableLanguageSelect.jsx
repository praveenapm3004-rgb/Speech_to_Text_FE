import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'

function languageName(code) {
  if (code === 'auto') return 'Auto Detect'
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code
  } catch {
    return code
  }
}

export default function SearchableLanguageSelect({
  label,
  value,
  options = [],
  onChange,
  disabled = false,
  placeholder = 'Choose a language',
  emptyMessage = 'No languages available',
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef(null)
  const inputRef = useRef(null)

  const normalizedOptions = useMemo(
    () =>
      options.map((option) => ({
        ...option,
        label: option.name && option.name !== option.code ? option.name : languageName(option.code),
      })),
    [options]
  )
  const selected = normalizedOptions.find((option) => option.code === value)
  const filtered = normalizedOptions.filter((option) =>
    `${option.label} ${option.code}`.toLowerCase().includes(query.trim().toLowerCase())
  )

  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    inputRef.current?.focus()
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  const selectOption = (code) => {
    onChange(code)
    setOpen(false)
    setQuery('')
  }

  return (
    <div className="relative w-full sm:w-auto sm:min-w-[190px]" ref={rootRef}>
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
        {label}
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="input-field w-full flex items-center justify-between gap-2 text-left disabled:opacity-50"
      >
        <span className="truncate">{selected?.label || placeholder}</span>
        <ChevronDown size={15} className="flex-shrink-0 text-slate-400" />
      </button>

      {open && (
        <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-violet-500/30 bg-dark-900 shadow-2xl p-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search languages…"
              className="input-field w-full pl-8 py-2 text-xs"
              aria-label={`Search ${label.toLowerCase()}`}
            />
          </div>
          <div className="max-h-56 overflow-y-auto mt-1" role="listbox" aria-label={label}>
            {filtered.length ? (
              filtered.map((option) => (
                <button
                  type="button"
                  key={option.code}
                  role="option"
                  aria-selected={value === option.code}
                  onClick={() => selectOption(option.code)}
                  className={`w-full px-3 py-2 rounded-lg text-left text-xs transition-colors ${
                    value === option.code
                      ? 'bg-violet-600/30 text-cyan-200'
                      : 'text-slate-200 hover:bg-white/5'
                  }`}
                >
                  {option.label}
                  <span className="ml-2 text-slate-500">{option.code}</span>
                </button>
              ))
            ) : (
              <p className="px-3 py-3 text-xs text-slate-400">{emptyMessage}</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
