/**
 * formatters.js — Display & export helpers for Speech to Text.
 */

export function formatTimer(totalSeconds = 0) {
  const sec = Math.max(0, Math.floor(totalSeconds))
  const hrs = Math.floor(sec / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  const rem = sec % 60
  const pad = (n) => String(n).padStart(2, '0')
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(rem)}`
  return `${pad(mins)}:${pad(rem)}`
}

export function formatDurationHuman(totalSeconds = 0) {
  const sec = Math.max(0, Math.round(totalSeconds || 0))
  if (sec === 0) return '0s'
  const hrs = Math.floor(sec / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  const rem = sec % 60
  if (hrs > 0) return `${hrs}h ${mins}m`
  if (mins > 0) return `${mins}m ${rem}s`
  return `${rem}s`
}

export function formatDateTime(isoString) {
  if (!isoString) return '—'
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatShortDay(dateStr) {
  if (!dateStr) return ''
  const parts = String(dateStr).split('-')
  if (parts.length !== 3) return dateStr
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export function getLanguageMeta(code) {
  const normalized = (code || 'unknown').toLowerCase()
  switch (normalized) {
    case 'en':
      return {
        label: 'English',
        short: 'EN',
        bg: 'rgba(6, 182, 212, 0.14)',
        border: 'rgba(6, 182, 212, 0.35)',
        text: '#22d3ee',
        chartColor: '#22d3ee',
      }
    case 'hi':
      return {
        label: 'Hindi',
        short: 'HI',
        bg: 'rgba(139, 92, 246, 0.16)',
        border: 'rgba(139, 92, 246, 0.38)',
        text: '#c4b5fd',
        chartColor: '#8b5cf6',
      }
    case 'mixed':
      return {
        label: 'Multiple languages',
        short: 'MIXED',
        bg: 'rgba(236, 72, 153, 0.15)',
        border: 'rgba(236, 72, 153, 0.35)',
        text: '#f472b6',
        chartColor: '#ec4899',
      }
    case 'auto':
      return {
        label: 'Auto Detect',
        short: 'AUTO',
        bg: 'rgba(16, 185, 129, 0.14)',
        border: 'rgba(16, 185, 129, 0.35)',
        text: '#34d399',
        chartColor: '#10b981',
      }
    default:
      let label = normalized.toUpperCase()
      try {
        label = new Intl.DisplayNames(['en'], { type: 'language' }).of(
          normalized.replace('_', '-')
        ) || label
      } catch {
        // Keep the language code readable in older browsers.
      }
      const shortCode = normalized.includes('_') ? normalized.split('_')[0] : normalized
      return {
        label,
        short: shortCode.toUpperCase().slice(0, 5),
        bg: 'rgba(148, 163, 184, 0.14)',
        border: 'rgba(148, 163, 184, 0.3)',
        text: '#cbd5e1',
        chartColor: '#94a3b8',
      }
  }
}

export function getRecordTranslations(record) {
  const translations = Array.isArray(record?.translations)
    ? [...record.translations]
    : []
  const targetLanguage = record?.target_language
  const translatedText = record?.translated_text?.trim()
  if (
    targetLanguage &&
    translatedText &&
    !translations.some((item) => item.target_language === targetLanguage)
  ) {
    translations.push({
      id: `legacy-${targetLanguage}`,
      target_language: targetLanguage,
      translated_text: translatedText,
    })
  }
  return translations
}

export function downloadTranscriptFile({
  title,
  text,
  language,
  durationSec,
  createdAt,
  kind = 'original',
}) {
  const date = createdAt ? new Date(createdAt) : new Date()
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date
  const dateLabel = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(validDate)
  const fileDate = [
    validDate.getFullYear(),
    String(validDate.getMonth() + 1).padStart(2, '0'),
    String(validDate.getDate()).padStart(2, '0'),
  ].join('-')
  const languageLabel = getLanguageMeta(language).label
  const safeName = (title || 'Speech to Text Recording')
    .replace(/[<>:"\\|?*\u0000-\u001f]/g, '')
    .replace(/\//g, '')
    .trim()
    .replace(/\s+/g, '_')
    .toLowerCase() || 'transcription'
  const section = kind === 'translation'
    ? `TRANSLATION – ${languageLabel.toUpperCase()}`
    : 'ORIGINAL TRANSCRIPT'
  const content = [
    `Title: ${title || 'Speech to Text Recording'}`,
    `Date: ${dateLabel}`,
    `Duration: ${formatTimer(durationSec)}`,
    `Language: ${languageLabel}`,
    '',
    '---',
    '',
    section,
    '',
    (text || '').trim(),
    '',
  ].join('\n')

  const blob = new Blob(['\uFEFF', content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const kindLabel = kind === 'translation' ? 'translation' : 'original'
  a.download = `${safeName}_${fileDate}_${kindLabel}.txt`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
