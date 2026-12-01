import { motion } from 'framer-motion'

export default function StatCard({ title, value, subtitle, icon: Icon, accent = 'violet', delay = 0 }) {
  const palette =
    accent === 'cyan'
      ? {
          iconBg: 'rgba(6, 182, 212, 0.16)',
          iconBorder: 'rgba(34, 211, 238, 0.35)',
          iconColor: '#22d3ee',
        }
      : accent === 'pink'
      ? {
          iconBg: 'rgba(236, 72, 153, 0.16)',
          iconBorder: 'rgba(244, 114, 182, 0.35)',
          iconColor: '#f472b6',
        }
      : {
          iconBg: 'rgba(124, 58, 237, 0.18)',
          iconBorder: 'rgba(167, 139, 250, 0.35)',
          iconColor: '#a78bfa',
        }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      className="glass-card p-5 flex items-start justify-between gap-4"
    >
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {title}
        </p>
        <p className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-2 tracking-tight">
          {value}
        </p>
        {subtitle && (
          <p className="text-xs mt-1.5 truncate" style={{ color: 'var(--text-secondary)' }}>
            {subtitle}
          </p>
        )}
      </div>

      {Icon && (
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 border"
          style={{
            background: palette.iconBg,
            borderColor: palette.iconBorder,
            color: palette.iconColor,
          }}
        >
          <Icon size={20} />
        </div>
      )}
    </motion.div>
  )
}
