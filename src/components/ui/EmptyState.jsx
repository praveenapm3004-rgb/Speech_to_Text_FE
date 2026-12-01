import { motion } from 'framer-motion'

export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="glass-card p-10 flex flex-col items-center justify-center text-center max-w-md mx-auto my-8"
    >
      <div className="relative mb-5">
        <div
          className="absolute inset-0 rounded-2xl blur-xl opacity-45"
          style={{ background: 'linear-gradient(135deg, #7c3aed, #06b6d4)' }}
        />
        <div
          className="relative w-16 h-16 rounded-2xl flex items-center justify-center border border-white/15"
          style={{ background: 'linear-gradient(135deg, rgba(124,58,237,0.28), rgba(6,182,212,0.22))' }}
        >
          {Icon && <Icon size={28} className="text-cyan-300" />}
        </div>
      </div>

      <h3 className="font-display text-lg font-bold text-white">{title}</h3>
      <p className="text-sm mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {description}
      </p>

      {actionLabel && onAction && (
        <button onClick={onAction} className="btn-primary mt-6">
          {actionLabel}
        </button>
      )}
    </motion.div>
  )
}
