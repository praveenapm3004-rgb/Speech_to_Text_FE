import { createContext, useCallback, useContext, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

let nextId = 1

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    ({ title, message, type = 'info', duration = 3500 }) => {
      const id = nextId++
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }])
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration)
      }
      return id
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div className="fixed top-4 left-4 right-4 sm:left-auto z-50 flex flex-col gap-2.5 sm:w-full sm:max-w-sm pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => {
            const palette =
              t.type === 'success'
                ? {
                    icon: CheckCircle2,
                    accent: '#22d3ee',
                    border: 'rgba(34, 211, 238, 0.35)',
                  }
                : t.type === 'error'
                ? {
                    icon: AlertCircle,
                    accent: '#fb7185',
                    border: 'rgba(251, 113, 133, 0.4)',
                  }
                : {
                    icon: Info,
                    accent: '#a78bfa',
                    border: 'rgba(167, 139, 250, 0.35)',
                  }
            const Icon = palette.icon

            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.96 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto glass-card p-3.5 flex items-start gap-3"
                style={{ borderColor: palette.border }}
              >
                <Icon size={18} style={{ color: palette.accent }} className="mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  {t.title && (
                    <p className="text-sm font-semibold text-white leading-snug">{t.title}</p>
                  )}
                  {t.message && (
                    <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {t.message}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => dismiss(t.id)}
                  className="p-1 rounded-lg hover:bg-white/5 transition-colors"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Close notification"
                >
                  <X size={14} />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
