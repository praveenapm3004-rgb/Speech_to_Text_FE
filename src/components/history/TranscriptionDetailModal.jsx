import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { LanguageBadge } from '../ui/Badge'
import {
  downloadTranscriptFile,
  formatDateTime,
  formatDurationHuman,
  getLanguageMeta,
  getRecordTranslations,
} from '../../utils/formatters'

export default function TranscriptionDetailModal({
  record,
  saving = false,
  onClose,
  onSave,
  onDeleteRequest,
  onCopy,
}) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [translationTexts, setTranslationTexts] = useState({})
  const [activeTab, setActiveTab] = useState('original')
  const [showOriginal, setShowOriginal] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (record) {
      setTitle(record.title || 'Untitled Recording')
      setText(record.edited_text ?? record.original_text ?? '')
      setTranslationTexts(
        Object.fromEntries(
          getRecordTranslations(record).map((translation) => [
            translation.target_language,
            translation.translated_text,
          ])
        )
      )
      setActiveTab('original')
      setShowOriginal(false)
      setCopied(false)
    }
  }, [record])

  useEffect(() => {
    if (!record) return
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [record, saving, onClose])

  if (!record) return null

  const activeWordCount = text.trim() ? text.trim().split(/\s+/).length : 0
  const translations = getRecordTranslations(record).map((translation) => ({
    ...translation,
    translated_text:
      translationTexts[translation.target_language] ?? translation.translated_text,
  }))
  const activeTranslation = translations.find(
    (translation) => `translation:${translation.target_language}` === activeTab
  )
  const activeContent = activeTab === 'original'
    ? showOriginal ? record.original_text : text
    : activeTranslation?.translated_text || ''
  const activeLabel = activeTab === 'original'
    ? 'Original'
    : getLanguageMeta(activeTranslation?.target_language).label
  const activeLanguage = activeTab === 'original'
    ? record.language
    : activeTranslation?.target_language
  const originalTranslations = getRecordTranslations(record)
  const translationsChanged = translations.some((translation, index) => (
    translation.translated_text !== originalTranslations[index]?.translated_text
  ))
  const hasEdits =
    title.trim() !== (record.title || '') ||
    text !== (record.edited_text ?? record.original_text ?? '') ||
    translationsChanged

  const handleCopy = async () => {
    if (!activeContent.trim()) return
    await onCopy?.(activeContent)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleSave = () => {
    const payload = {
      title: title.trim() || 'Untitled Recording',
      target_language: record.target_language,
      translated_text:
        translations.find(
          (translation) =>
            translation.target_language === record.target_language
        )?.translated_text ?? record.translated_text ?? null,
      translations: translations.map(
        ({ target_language, translated_text }) => ({
          target_language,
          translated_text,
        })
      ),
    }
    if (text !== (record.edited_text ?? record.original_text ?? '')) {
      payload.edited_text = text
    }
    onSave?.(record.id, payload)
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-sm"
        onClick={() => !saving && onClose?.()}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="glass-card w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden border border-violet-500/30"
        >
          {/* Header */}
          <div className="px-4 sm:px-6 py-4 border-b flex items-center justify-between gap-3 sm:gap-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex-1 min-w-0">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-transparent font-display text-lg font-bold text-white outline-none focus:text-cyan-200"
                placeholder="Transcription title…"
              />
              <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                <LanguageBadge language={record.language} />
                {translations.map((translation) => (
                  <LanguageBadge
                    key={translation.target_language}
                    language={translation.target_language}
                  />
                ))}
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock size={12} className="text-cyan-400" />
                  {formatDurationHuman(record.duration_sec)}
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <FileText size={12} className="text-violet-400" />
                  {activeWordCount} words
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar size={12} />
                  {formatDateTime(record.created_at)}
                </span>
              </div>
            </div>

            <button
              onClick={onClose}
              disabled={saving}
              className="p-2 rounded-xl hover:bg-white/5 text-slate-400 hover:text-white transition-colors"
              aria-label="Close detail modal"
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div className="px-4 sm:px-6 py-5 flex-1 min-h-0 overflow-y-auto space-y-4">
            <div
              role="tablist"
              aria-label="Original transcript and translations"
              className="flex items-center gap-2 overflow-x-auto pb-2 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'original'}
                onClick={() => {
                  setActiveTab('original')
                  setShowOriginal(false)
                  setCopied(false)
                }}
                className={`shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'original'
                    ? 'bg-violet-600 text-white'
                    : 'glass-panel text-slate-300 hover:text-white'
                }`}
              >
                Original
              </button>
              {translations.map((translation) => {
                const tabId = `translation:${translation.target_language}`
                return (
                  <button
                    key={translation.target_language}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tabId}
                    title={getLanguageMeta(translation.target_language).label}
                    onClick={() => {
                      setActiveTab(tabId)
                      setShowOriginal(false)
                      setCopied(false)
                    }}
                    className={`shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                      activeTab === tabId
                        ? 'bg-cyan-600 text-white'
                        : 'glass-panel text-slate-300 hover:text-white'
                    }`}
                  >
                    {getLanguageMeta(translation.target_language).label}
                  </button>
                )
              })}
            </div>

            {activeTab === 'original' &&
              record.edited_text !== null &&
              record.edited_text !== undefined && (
              <div className="flex items-center justify-between">
                <div className="inline-flex p-1 rounded-xl glass-panel text-xs">
                  <button
                    onClick={() => setShowOriginal(false)}
                    className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                      !showOriginal ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Edited Version
                  </button>
                  <button
                    onClick={() => setShowOriginal(true)}
                    className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                      showOriginal ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Original AI Output
                  </button>
                </div>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Last updated {formatDateTime(record.updated_at)}
                </span>
              </div>
            )}

            <div
              role="tabpanel"
              aria-label={`${activeLabel} content`}
              className="min-w-0"
            >
              {activeTab === 'original' && showOriginal ? (
                <div className="w-full h-[50vh] min-h-[300px] max-h-[560px] overflow-y-auto rounded-xl p-4 bg-dark-950/70 border border-violet-500/15 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap break-words">
                  {record.original_text}
                </div>
              ) : activeTab === 'original' ? (
                <textarea
                  aria-label="Original transcript"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  className="w-full h-[50vh] min-h-[300px] max-h-[560px] rounded-xl p-4 text-sm leading-relaxed resize-y outline-none bg-dark-950/70 border border-violet-500/20 focus:border-cyan-400/50 text-slate-100"
                />
              ) : activeTranslation ? (
                <textarea
                  aria-label={`${activeLabel} translation`}
                  value={activeTranslation.translated_text}
                  onChange={(event) => setTranslationTexts((previous) => ({
                    ...previous,
                    [activeTranslation.target_language]: event.target.value,
                  }))}
                  className="w-full h-[50vh] min-h-[300px] max-h-[560px] rounded-xl p-4 text-sm leading-relaxed resize-y outline-none bg-dark-950/70 border border-cyan-500/20 focus:border-cyan-400/50 text-slate-100"
                />
              ) : null}
            </div>
          </div>

          {/* Footer Actions */}
          <div
            className="px-4 sm:px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3"
            style={{ borderColor: 'var(--border-subtle)', background: 'rgba(5,4,13,0.4)' }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleCopy}
                disabled={!activeContent.trim()}
                className="btn-ghost text-xs"
              >
                {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                {copied ? 'Copied' : `Copy ${activeLabel}`}
              </button>
              <button
                onClick={() =>
                  downloadTranscriptFile({
                    title,
                    text: activeContent,
                    language: activeLanguage,
                    durationSec: record.duration_sec,
                    createdAt: record.created_at,
                    kind: activeTab === 'original' ? 'original' : 'translation',
                  })
                }
                disabled={!activeContent.trim()}
                className="btn-ghost text-xs"
              >
                <Download size={14} />
                Download {activeLabel}
              </button>
              <button
                onClick={() => onDeleteRequest?.(record)}
                disabled={saving}
                className="btn-ghost text-xs border-rose-500/25 text-rose-300 hover:bg-rose-500/15"
              >
                <Trash2 size={14} />
                Delete
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button onClick={onClose} disabled={saving} className="btn-ghost text-xs">
                Close
              </button>
              <button
                onClick={handleSave}
                disabled={
                  saving ||
                  !hasEdits ||
                  !text.trim() ||
                  translations.some((translation) => !translation.translated_text.trim())
                }
                className="btn-primary text-xs"
              >
                <Save size={14} />
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
