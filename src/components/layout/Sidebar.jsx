import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AudioLines, History, LayoutDashboard, Menu, Mic2, X } from 'lucide-react'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Analytics & metrics' },
  { to: '/studio', label: 'Live Studio', icon: Mic2, description: 'Real-time speech AI' },
  { to: '/history', label: 'History', icon: History, description: 'Saved recordings' },
]

export default function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const NavContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="px-5 py-6 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center gap-3">
          <div className="relative">
            <div
              className="absolute inset-0 rounded-xl blur-md opacity-60"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #06b6d4)' }}
            />
            <div
              className="relative w-10 h-10 rounded-xl flex items-center justify-center border border-white/15"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
            >
              <AudioLines size={20} className="text-white" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-display font-extrabold text-base tracking-tight text-white">
                Speech to Text
              </h1>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-violet-500/20 text-violet-300 border border-violet-500/30">
                AI
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Multilingual Speech Studio
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-5 space-y-1.5">
        <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          Workspace
        </p>
        {NAV_ITEMS.map(({ to, label, icon: Icon, description }) => (
          <NavLink
            key={to}
            to={to}
            className="relative flex items-center gap-3 px-3.5 py-3 rounded-xl transition-colors duration-200 group"
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.div
                    layoutId="activeNavIndicator"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-xl border"
                    style={{
                      background: 'linear-gradient(135deg, rgba(124,58,237,0.2), rgba(6,182,212,0.1))',
                      borderColor: 'rgba(139, 92, 246, 0.42)',
                      boxShadow: '0 4px 20px rgba(124, 58, 237, 0.15)',
                    }}
                  />
                )}
                <div
                  className="relative z-10 w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
                  style={{
                    background: isActive ? 'rgba(124, 58, 237, 0.25)' : 'rgba(255,255,255,0.03)',
                  }}
                >
                  <Icon
                    size={17}
                    style={{ color: isActive ? '#22d3ee' : 'var(--text-muted)' }}
                    className="group-hover:text-violet-300 transition-colors"
                  />
                </div>
                <div className="relative z-10 min-w-0">
                  <p
                    className="text-sm font-semibold leading-tight"
                    style={{ color: isActive ? '#ffffff' : 'var(--text-secondary)' }}
                  >
                    {label}
                  </p>
                  <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                    {description}
                  </p>
                </div>
              </>
            )}
          </NavLink>
        ))}
      </nav>

    </div>
  )

  return (
    <>
      {/* Mobile Top Bar */}
      <div
        className="md:hidden flex flex-shrink-0 items-center justify-between px-4 py-3 border-b glass-panel z-30"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
          >
            <AudioLines size={16} className="text-white" />
          </div>
          <span className="font-display font-bold text-sm text-white">Speech to Text</span>
        </div>
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="p-2 rounded-lg border border-white/10 text-slate-200 hover:bg-white/5"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 md:hidden bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-64 h-full glass-panel border-r"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <NavContent />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop Sidebar */}
      <aside
        className="hidden md:flex w-64 flex-shrink-0 flex-col h-full glass-panel border-r"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <NavContent />
      </aside>
    </>
  )
}
