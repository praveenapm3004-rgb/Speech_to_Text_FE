import { getLanguageMeta } from '../../utils/formatters'

export function LanguageBadge({ language, compact = false }) {
  const meta = getLanguageMeta(language)
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap"
      style={{
        background: meta.bg,
        border: `1px solid ${meta.border}`,
        color: meta.text,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ background: meta.text }}
      />
      {compact ? meta.short : meta.label}
    </span>
  )
}
