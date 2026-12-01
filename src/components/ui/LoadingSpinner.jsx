export default function LoadingSpinner({ label = 'Loading…', size = 28 }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8">
      <div
        className="relative"
        style={{ width: size, height: size }}
      >
        <div
          className="absolute inset-0 rounded-full border-2 border-transparent animate-spin"
          style={{
            borderTopColor: '#8b5cf6',
            borderRightColor: '#22d3ee',
          }}
        />
        <div
          className="absolute inset-1.5 rounded-full border-2 border-transparent animate-spin"
          style={{
            borderBottomColor: '#22d3ee',
            animationDirection: 'reverse',
            animationDuration: '1.2s',
          }}
        />
      </div>
      {label && (
        <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </p>
      )}
    </div>
  )
}
