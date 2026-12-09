import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  FileText,
  Mic2,
  Search,
  Trash2,
} from 'lucide-react'
import api from '../api/axios'
import TranscriptionDetailModal from '../components/history/TranscriptionDetailModal'
import { LanguageBadge } from '../components/ui/Badge'
import ConfirmModal from '../components/ui/ConfirmModal'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import SearchableLanguageSelect from '../components/ui/SearchableLanguageSelect'
import { useToast } from '../components/ui/ToastProvider'
import {
  downloadTranscriptFile,
  formatDateTime,
  formatDurationHuman,
  getRecordTranslations,
} from '../utils/formatters'

const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest First' },
  { id: 'oldest', label: 'Oldest First' },
  { id: 'longest', label: 'Longest Duration' },
  { id: 'title', label: 'Title (A–Z)' },
]

export default function History() {
  const navigate = useNavigate()
  const { toast } = useToast()

  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [language, setLanguage] = useState('')
  const [languageOptions, setLanguageOptions] = useState([
    { code: 'all', name: 'All Languages' },
  ])
  const [languageCatalogError, setLanguageCatalogError] = useState('')
  const [sort, setSort] = useState('newest')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [activeRecord, setActiveRecord] = useState(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    api.get('/languages')
      .then(({ data }) => {
        setLanguageOptions([
          { code: 'all', name: 'All Languages' },
          { code: 'mixed', name: 'Multiple languages' },
          ...(data.source_languages || []),
        ])
      })
      .catch((err) => {
        setLanguageCatalogError(err.friendlyMessage || 'Language filter options could not be loaded.')
      })
  }, [])

  // Debounce search query
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const fetchTranscriptions = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data } = await api.get('/transcriptions', {
        params: {
          page,
          page_size: 10,
          search: debouncedSearch || undefined,
          language: language || undefined,
          sort,
        },
      })
      setItems(data.items || [])
      setTotal(data.total || 0)
      setTotalPages(data.total_pages || 0)
    } catch (err) {
      setError(
        err.friendlyMessage ||
          'Unable to load transcription history. Verify FastAPI and MySQL are running.'
      )
    } finally {
      setLoading(false)
    }
  }, [page, debouncedSearch, language, sort])

  useEffect(() => {
    fetchTranscriptions()
  }, [fetchTranscriptions])

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text || '')
      toast({ title: 'Copied to clipboard', type: 'success' })
    } catch {
      toast({ title: 'Copy failed', message: 'Clipboard permission denied.', type: 'error' })
    }
  }

  const handleSaveEdit = async (id, payload) => {
    setSavingEdit(true)
    try {
      const { data } = await api.patch(`/transcriptions/${id}`, payload)
      setItems((prev) => prev.map((item) => (item.id === id ? data : item)))
      setActiveRecord(data)
      toast({ title: 'Transcription updated', type: 'success' })
    } catch (err) {
      toast({
        title: 'Update failed',
        message: err.friendlyMessage || 'Could not save changes.',
        type: 'error',
      })
    } finally {
      setSavingEdit(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/transcriptions/${deleteTarget.id}`)
      toast({ title: 'Transcription deleted', message: `"${deleteTarget.title}" removed.`, type: 'success' })
      if (activeRecord?.id === deleteTarget.id) {
        setActiveRecord(null)
      }
      setDeleteTarget(null)
      fetchTranscriptions()
    } catch (err) {
      toast({
        title: 'Delete failed',
        message: err.friendlyMessage || 'Could not delete transcription.',
        type: 'error',
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Transcription <span className="gradient-text">History</span>
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            {total} {total === 1 ? 'recording' : 'recordings'} stored in MySQL
          </p>
        </div>

        <button onClick={() => navigate('/studio')} className="btn-primary">
          <Mic2 size={16} />
          New Recording
        </button>
      </div>

      {/* Search, Language Filter & Sort Controls */}
      <div className="glass-card p-4 space-y-3">
        {languageCatalogError && (
          <p className="text-xs text-amber-300">{languageCatalogError}</p>
        )}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by title or transcript text…"
              className="input-field pl-10"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value)
              setPage(1)
            }}
            className="input-field md:w-48 cursor-pointer"
            aria-label="Sort transcriptions"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-dark-900">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SearchableLanguageSelect
            label="Filter by source language"
            value={language || 'all'}
            options={languageOptions}
            onChange={(code) => {
              setLanguage(code === 'all' ? '' : code)
              setPage(1)
            }}
          />
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <LoadingSpinner label="Fetching saved transcriptions…" />
      ) : error ? (
        <div className="glass-card p-6 border-rose-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle size={20} className="text-rose-400 mt-0.5 flex-shrink-0" />
            <div>
              <h3 className="font-display font-bold text-white text-sm">
                Could Not Load History
              </h3>
              <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                {error}
              </p>
            </div>
          </div>
          <button onClick={fetchTranscriptions} className="btn-ghost text-xs">
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="glass-card p-8 sm:p-10 flex flex-col items-center justify-center text-center">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center border border-white/10 mb-4"
            style={{ background: 'linear-gradient(135deg, rgba(124,58,237,0.18), rgba(6,182,212,0.14))' }}
          >
            <FileText size={22} className="text-cyan-300" />
          </div>
          <h3 className="font-display text-base font-bold text-white">
            {debouncedSearch || language ? 'No matching transcriptions' : 'No saved transcriptions'}
          </h3>
          <p className="text-sm mt-1.5 max-w-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {debouncedSearch || language
              ? 'Try clearing your search query or language filter.'
              : 'Record speech in the Live Studio and save it to build your searchable transcript library.'}
          </p>
          <button
            onClick={() => {
              if (debouncedSearch || language) {
                setSearchInput('')
                setDebouncedSearch('')
                setLanguage('')
                setPage(1)
              } else {
                navigate('/studio')
              }
            }}
            className="btn-primary mt-5"
          >
            {debouncedSearch || language ? 'Clear Filters' : 'Open Live Studio'}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => {
            const activeText = item.edited_text ?? item.original_text
            const isEdited = item.edited_text !== null && item.edited_text !== undefined
            const translations = getRecordTranslations(item)

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03 }}
                className="glass-card group/item relative overflow-hidden p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-[3px] opacity-0 group-hover/item:opacity-100 transition-opacity duration-300"
                  style={{ background: 'linear-gradient(180deg, #7c3aed, #06b6d4)' }}
                />
                <div
                  onClick={() => setActiveRecord(item)}
                  className="flex-1 min-w-0 cursor-pointer group"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="font-display font-bold text-base text-white group-hover:text-cyan-300 transition-colors truncate">
                      {item.title}
                    </h3>
                    <LanguageBadge language={item.language} />
                    {translations.map((translation) => (
                      <LanguageBadge
                        key={translation.target_language}
                        language={translation.target_language}
                      />
                    ))}
                    {isEdited && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30">
                        Edited
                      </span>
                    )}
                  </div>

                  <p className="text-sm mt-2 line-clamp-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {activeText}
                  </p>
                  {translations.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {translations.map((translation) => (
                        <div
                          key={translation.target_language}
                          className="rounded-xl border border-cyan-500/15 bg-cyan-500/[0.04] p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-cyan-300">
                              Translation · {translation.target_language}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={(event) => {
                                  event.stopPropagation()
                                  handleCopy(translation.translated_text)
                                }}
                                className="btn-ghost text-[11px] px-2 py-1"
                                title={`Copy ${translation.target_language} translation`}
                                aria-label={`Copy ${translation.target_language} translation`}
                              >
                                <Copy size={12} />
                                Copy
                              </button>
                              <button
                                onClick={(event) => {
                                  event.stopPropagation()
                                  downloadTranscriptFile({
                                    title: item.title,
                                    text: translation.translated_text,
                                    language: translation.target_language,
                                    durationSec: item.duration_sec,
                                    createdAt: item.created_at,
                                    kind: 'translation',
                                  })
                                }}
                                className="btn-ghost text-[11px] px-2 py-1"
                                title={`Download ${translation.target_language} translation`}
                                aria-label={`Download ${translation.target_language} translation`}
                              >
                                <Download size={12} />
                                Download
                              </button>
                            </div>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
                            {translation.translated_text}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      <Clock size={12} className="text-cyan-400" />
                      {formatDurationHuman(item.duration_sec)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      <FileText size={12} className="text-violet-400" />
                      {item.word_count ?? 0} words
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar size={12} className="text-slate-400" />
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => setActiveRecord(item)}
                    className="btn-ghost text-xs px-3 py-2"
                    title="View & Edit"
                  >
                    <Edit3 size={14} />
                    View / Edit
                  </button>

                  <div className="flex items-center gap-0.5 p-1 rounded-xl border border-violet-500/15 bg-dark-950/40">
                    <button
                      onClick={() => handleCopy(activeText)}
                      className="p-2 rounded-lg text-slate-300 hover:text-cyan-300 hover:bg-white/5 transition-colors"
                      title="Copy transcript"
                      aria-label="Copy transcript"
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      onClick={() =>
                        downloadTranscriptFile({
                          title: item.title,
                          text: activeText,
                          language: item.language,
                          durationSec: item.duration_sec,
                          createdAt: item.created_at,
                        })
                      }
                      className="p-2 rounded-lg text-slate-300 hover:text-cyan-300 hover:bg-white/5 transition-colors"
                      title="Download .txt"
                      aria-label="Download transcript"
                    >
                      <Download size={14} />
                    </button>
                    <span aria-hidden="true" className="w-px h-4 bg-white/10 mx-0.5" />
                    <button
                      onClick={() => setDeleteTarget(item)}
                      className="p-2 rounded-lg text-rose-300/90 hover:text-rose-200 hover:bg-rose-500/15 transition-colors"
                      title="Delete"
                      aria-label="Delete transcription"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </motion.div>
            )
          })}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-3">
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Page {page} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="btn-ghost text-xs px-3 py-1.5"
                >
                  <ChevronLeft size={15} />
                  Prev
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="btn-ghost text-xs px-3 py-1.5"
                >
                  Next
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Detail / Edit Modal */}
      <TranscriptionDetailModal
        record={activeRecord}
        saving={savingEdit}
        onClose={() => setActiveRecord(null)}
        onSave={handleSaveEdit}
        onDeleteRequest={(rec) => setDeleteTarget(rec)}
        onCopy={handleCopy}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Transcription?"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.title}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Permanently"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
