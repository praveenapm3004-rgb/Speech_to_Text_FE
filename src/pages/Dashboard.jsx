import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Activity,
  AlertCircle,
  FileText,
  Globe2,
  Mic2,
  RefreshCw,
  Timer,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api from '../api/axios'
import StatCard from '../components/dashboard/StatCard'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import {
  formatDurationHuman,
  formatShortDay,
  getLanguageMeta,
} from '../utils/formatters'

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="glass-panel rounded-xl px-3.5 py-2.5 text-xs shadow-xl border border-violet-500/30">
      <p className="font-semibold text-white">{label}</p>
      <p className="text-cyan-300 mt-1">
        {payload[0].value} {payload[0].value === 1 ? 'recording' : 'recordings'}
      </p>
    </div>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data } = await api.get('/stats')
      setStats(data)
    } catch (err) {
      setError(
        err.friendlyMessage ||
          'Unable to load database statistics. Verify FastAPI and MySQL are running.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDashboard()
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') fetchDashboard()
    }
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [fetchDashboard])

  const activityData = (stats?.recent_activity || []).map((item) => ({
    ...item,
    label: formatShortDay(item.day),
  }))

  const languageEntries = Object.entries(stats?.language_breakdown || {}).map(([lang, count]) => {
    const meta = getLanguageMeta(lang)
    return {
      code: lang,
      name: meta.label,
      value: count,
      color: meta.chartColor,
    }
  })

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Analytics <span className="gradient-text">Dashboard</span>
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Recording and transcription statistics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button onClick={fetchDashboard} disabled={loading} className="btn-ghost text-xs">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button onClick={() => navigate('/studio')} className="btn-primary">
            <Mic2 size={16} />
            Open Live Studio
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading real-time database metrics…" />
      ) : error ? (
        <div className="glass-card p-6 border-rose-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle size={20} className="text-rose-400 mt-0.5 flex-shrink-0" />
            <div>
              <h3 className="font-display font-bold text-white text-sm">
                Database Connection Unavailable
              </h3>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {error}
              </p>
            </div>
          </div>
          <button onClick={fetchDashboard} className="btn-ghost text-xs flex-shrink-0">
            Retry Connection
          </button>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard
              title="Total Recordings"
              value={stats?.total_recordings ?? 0}
              subtitle="Completed recordings"
              icon={FileText}
              accent="violet"
              delay={0}
            />
            <StatCard
              title="Total Transcriptions"
              value={stats?.total_transcriptions ?? 0}
              subtitle="Generated transcripts"
              icon={FileText}
              accent="cyan"
              delay={0.025}
            />
            <StatCard
              title="Total Duration"
              value={formatDurationHuman(stats?.total_duration_sec)}
              subtitle={`Avg ${formatDurationHuman(stats?.avg_duration_sec)} / recording`}
              icon={Timer}
              accent="cyan"
              delay={0.05}
            />
            <StatCard
              title="Words Transcribed"
              value={(stats?.total_words ?? 0).toLocaleString()}
              subtitle="Multilingual tokens"
              icon={Activity}
              accent="pink"
              delay={0.1}
            />
            <StatCard
              title="Languages Detected"
              value={languageEntries.length}
              subtitle={
                languageEntries.length > 0
                  ? languageEntries.map((l) => l.name).join(', ')
                  : 'No recordings yet'
              }
              icon={Globe2}
              accent="cyan"
              delay={0.15}
            />
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* 7-Day Activity Area Chart */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 }}
              className="glass-card p-5 sm:p-6 lg:col-span-2"
            >
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    7-Day Transcription Activity
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Daily recording volume over the past week
                  </p>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activityData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="activityGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.55} />
                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(139,92,246,0.12)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#9b97c4', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#9b97c4', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="count"
                      stroke="#22d3ee"
                      strokeWidth={2.5}
                      fill="url(#activityGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </motion.div>

            {/* Language Breakdown Donut */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18 }}
              className="glass-card p-5 sm:p-6 flex flex-col"
            >
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Language Distribution
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Detected speech languages
                </p>
              </div>

              {languageEntries.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                  <Globe2 size={28} className="text-slate-500 mb-2" />
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Language stats appear after your first saved recording.
                  </p>
                </div>
              ) : (
                <>
                  <div className="h-48 w-full mt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={languageEntries}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={74}
                          paddingAngle={4}
                        >
                          {languageEntries.map((entry) => (
                            <Cell key={entry.code} fill={entry.color} stroke="none" />
                          ))}
                        </Pie>
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null
                            const item = payload[0].payload
                            return (
                              <div className="glass-panel rounded-lg px-3 py-2 text-xs border border-violet-500/30">
                                <span className="font-semibold text-white">{item.name}: </span>
                                <span className="text-cyan-300">{item.value}</span>
                              </div>
                            )
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2 mt-2">
                    {languageEntries.map((entry) => {
                      const pct =
                        stats.total_transcriptions > 0
                          ? Math.round((entry.value / stats.total_transcriptions) * 100)
                          : 0
                      return (
                        <div key={entry.code} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ background: entry.color }}
                            />
                            <span className="text-slate-200">{entry.name}</span>
                          </div>
                          <span className="font-mono text-slate-400">
                            {entry.value} ({pct}%)
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </motion.div>
          </div>

        </>
      )}
    </div>
  )
}
