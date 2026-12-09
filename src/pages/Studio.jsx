import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileAudio,
  FileText,
  Languages,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react'
import api from '../api/axios'
import { useRecording } from '../hooks/useRecording'
import AudioWaveform from '../components/studio/AudioWaveform'
import { LanguageBadge } from '../components/ui/Badge'
import SearchableLanguageSelect from '../components/ui/SearchableLanguageSelect'
import { useToast } from '../components/ui/ToastProvider'
import { downloadTranscriptFile, formatTimer } from '../utils/formatters'

export default function Studio() {
  const {
    micStatus,
    recordingState,
    wsStatus,
    languageMode,
    detectedLanguage,
    detectedLanguages,
    transcriptText,
    transcriptionFinalized,
    durationSec,
    error,
    devices,
    selectedDeviceId,
    analyserNode,
    recordedBlob,
    setTranscriptText,
    setSelectedDeviceId,
    updateLanguageMode,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetTranscript,
    uploadAudioFile,
    clearError,
  } = useRecording()

  const { toast } = useToast()
  const fileInputRef = useRef(null)
  const uploadingRef = useRef(false)
  const retryFileRef = useRef(null)

  const [title, setTitle] = useState('Untitled Recording')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [validationError, setValidationError] = useState('')
  const [savedRecord, setSavedRecord] = useState(null)
  const [copied, setCopied] = useState(false)
  const [copiedTranslation, setCopiedTranslation] = useState(false)
  const [translatedText, setTranslatedText] = useState('')
  const [translations, setTranslations] = useState([])
  const [targetLanguage, setTargetLanguage] = useState('')
  const [sourceLanguages, setSourceLanguages] = useState([{ code: 'auto', name: 'Auto Detect' }])
  const [targetLanguages, setTargetLanguages] = useState([])
  const [audioPersistenceEnabled, setAudioPersistenceEnabled] = useState(false)
  const [catalogError, setCatalogError] = useState('')
  const [translationError, setTranslationError] = useState('')
  const [translating, setTranslating] = useState(false)
  const translationRequestRef = useRef(0)
  const translationAbortRef = useRef(null)
  const lastTranslationKeyRef = useRef('')
  const translationCacheRef = useRef(new Map())
  const savingRef = useRef(false)

  const isActive = recordingState === 'recording' || recordingState === 'paused' || recordingState === 'connecting' || recordingState === 'finalizing'
  const wordCount = transcriptText.trim() ? transcriptText.trim().split(/\s+/).length : 0
  const targetLanguageName = targetLanguages.find((language) => language.code === targetLanguage)?.name

  // Loading & error state for transcription (live recording or file upload)
  const isTranscribing = uploading || recordingState === 'finalizing' || recordingState === 'connecting'
  const transcribingLabel = uploading || recordingState === 'finalizing'
    ? 'Transcribing audio…'
    : 'Preparing microphone and connection…'
  const activeError = validationError || uploadError || error
  const errorTitle = validationError
    ? 'Audio input required'
    : uploadError
      ? 'Transcription failed'
      : 'Recording error'
  const canRetry =
    !validationError &&
    (Boolean(uploadError && retryFileRef.current) ||
      Boolean(error && micStatus !== 'denied' && micStatus !== 'unsupported'))

  const handleTranscriptChange = (value) => {
    translationCacheRef.current.clear()
    setTranslations([])
    setTranslatedText('')
    setTranslationError('')
    setTranscriptText(value)
  }

  useEffect(() => {
    let active = true
    api.get('/languages', { timeout: 180_000 })
      .then(({ data }) => {
        if (!active) return
        setSourceLanguages([
          { code: 'auto', name: 'Auto Detect' },
          ...(data.source_languages || []),
        ])
        const targets = data.target_languages || []
        setTargetLanguages(targets)
        setAudioPersistenceEnabled(Boolean(data.audio_persistence_enabled))
        setCatalogError(data.translation_error || '')
        if (!targetLanguage && targets.length) {
          setTargetLanguage(targets.find((language) => language.code === 'eng_Latn')?.code || targets[0].code)
        }
      })
      .catch((err) => {
        if (active) setCatalogError(err.friendlyMessage || 'Could not load language options.')
      })
    return () => {
      active = false
    }
  }, [])

  const handleTranslate = useCallback(async (text = transcriptText, target = targetLanguage) => {
    const cleanedText = text.trim()
    if (!cleanedText || !target) return
    translationAbortRef.current?.abort()
    const controller = new AbortController()
    translationAbortRef.current = controller
    const requestId = ++translationRequestRef.current
    setTranslating(true)
    setTranslationError('')
    setTranslatedText('')
    try {
      const { data } = await api.post('/translate', {
        text: cleanedText,
        source_language: languageMode,
        detected_language: languageMode === 'auto' ? detectedLanguage || 'auto' : 'auto',
        target_language: target,
      }, {
        timeout: 900_000,
        signal: controller.signal,
      })
      if (requestId !== translationRequestRef.current) return
      const translated = data.translated_text?.trim()
      if (!translated) throw new Error('NLLB-200 returned an empty translation.')
      const key = JSON.stringify([
        cleanedText,
        target,
        languageMode,
        detectedLanguage,
      ])
      translationCacheRef.current.set(key, translated)
      setTranslations((previous) => [
        ...previous.filter((item) => item.target_language !== target),
        {
          target_language: target,
          translated_text: translated,
          source_text: cleanedText,
        },
      ])
      setTranslatedText(translated)
    } catch (err) {
      if (requestId !== translationRequestRef.current || controller.signal.aborted) return
      setTranslationError(err.friendlyMessage || err.message || 'Local NLLB-200 translation failed.')
      setTranslatedText('')
    } finally {
      if (requestId === translationRequestRef.current) {
        setTranslating(false)
        translationAbortRef.current = null
      }
    }
  }, [detectedLanguage, languageMode, targetLanguage, transcriptText])

  useEffect(() => {
    const cleanedText = transcriptText.trim()
    if (!transcriptionFinalized || !cleanedText || !targetLanguage) {
      lastTranslationKeyRef.current = ''
      translationRequestRef.current += 1
      translationAbortRef.current?.abort()
      translationAbortRef.current = null
      setTranslatedText('')
      setTranslating(false)
      return
    }

    const key = JSON.stringify([
      cleanedText,
      targetLanguage,
      languageMode,
      detectedLanguage,
    ])
    if (lastTranslationKeyRef.current === key) return
    lastTranslationKeyRef.current = key
    const cachedTranslation = translationCacheRef.current.get(key)
    if (cachedTranslation) {
      setTranslatedText(cachedTranslation)
      setTranslationError('')
      setTranslating(false)
      return
    }
    void handleTranslate(cleanedText, targetLanguage)
  }, [
    detectedLanguage,
    handleTranslate,
    languageMode,
    targetLanguage,
    transcriptText,
    transcriptionFinalized,
  ])

  useEffect(() => () => {
    translationRequestRef.current += 1
    translationAbortRef.current?.abort()
  }, [])

  const handleCopy = async () => {
    if (!transcriptText.trim()) return
    try {
      await navigator.clipboard.writeText(transcriptText)
      setCopied(true)
      toast({ title: 'Copied to clipboard', type: 'success' })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast({ title: 'Copy failed', message: 'Clipboard permission denied.', type: 'error' })
    }
  }

  const handleDownload = () => {
    if (!transcriptText.trim()) return
    downloadTranscriptFile({
      title,
      text: transcriptText,
      language: detectedLanguage || languageMode,
      durationSec,
      createdAt: savedRecord?.created_at || new Date().toISOString(),
    })
    toast({ title: 'Transcript downloaded', type: 'success' })
  }

  const handleCopyTranslation = async () => {
    if (!translatedText.trim()) return
    try {
      await navigator.clipboard.writeText(translatedText)
      setCopiedTranslation(true)
      toast({ title: 'Translation copied', type: 'success' })
      setTimeout(() => setCopiedTranslation(false), 2000)
    } catch {
      toast({ title: 'Copy failed', message: 'Clipboard permission denied.', type: 'error' })
    }
  }

  const handleDownloadTranslation = () => {
    if (!translatedText.trim()) return
    downloadTranscriptFile({
      title,
      text: translatedText,
      language: targetLanguage,
      durationSec,
      createdAt: savedRecord?.created_at || new Date().toISOString(),
      kind: 'translation',
    })
  }

  const handleSave = async () => {
    if (savingRef.current) return
    if (!transcriptText.trim()) {
      toast({ title: 'Nothing to save', message: 'Record or enter some transcript text first.', type: 'error' })
      return
    }
    if (audioPersistenceEnabled && durationSec > 0 && (!recordedBlob || recordedBlob.size === 0)) {
      setValidationError('This recording captured no audio data, so it cannot be saved. Please record again.')
      return
    }
    setValidationError('')
    savingRef.current = true
    setSaving(true)
    try {
      const savedTranslations = translations
        .filter((item) => item.source_text === transcriptText.trim())
        .map(({ target_language, translated_text }) => ({
          target_language,
          translated_text,
        }))
      const payload = {
        title: title.trim() || 'Untitled Recording',
        original_text: transcriptText.trim(),
        language: detectedLanguage || (languageMode === 'auto' ? null : languageMode),
        target_language: targetLanguage || null,
        translated_text: translatedText.trim() || null,
        translations: savedTranslations,
        duration_sec: durationSec,
        word_count: wordCount,
      }
      let data
      if (savedRecord) {
        const update = {
          title: payload.title,
          target_language: payload.target_language,
          translated_text: payload.translated_text,
          translations: savedTranslations,
        }
        if (transcriptText.trim() !== savedRecord.original_text) {
          update.edited_text = transcriptText.trim()
        }
        ;({ data } = await api.patch(`/transcriptions/${savedRecord.id}`, update))
      } else if (audioPersistenceEnabled && recordedBlob) {
        const formData = new FormData()
        formData.append('file', recordedBlob, `recording.${recordedBlob.type.includes('ogg') ? 'ogg' : recordedBlob.type.includes('mp4') ? 'mp4' : 'webm'}`)
        Object.entries(payload).forEach(([key, value]) => {
          if (key === 'translations') {
            formData.append('translations_json', JSON.stringify(value))
          } else if (value !== null && value !== undefined) {
            formData.append(key, String(value))
          }
        })
        ;({ data } = await api.post('/audio/save', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 120_000,
        }))
      } else {
        if (audioPersistenceEnabled && durationSec > 0) {
          throw new Error(
            'The recording audio is not available to save. Keep this page open until finalization finishes, then retry.'
          )
        }
        ;({ data } = await api.post('/transcriptions', payload))
      }
      setSavedRecord(data)
      setTranslations(
        (data.translations || savedTranslations).map((item) => ({
          ...item,
          source_text: payload.original_text,
        }))
      )
      toast({
        title: 'Recording saved successfully to MySQL.',
        message: data.audio_path
          ? `"${data.title}" and its audio file were saved.`
          : `"${data.title}" was saved.`,
        type: 'success',
      })
    } catch (err) {
      toast({
        title: 'Save failed',
        message: err.friendlyMessage || err.message || 'Could not reach backend or MySQL database.',
        type: 'error',
      })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const performUpload = useCallback(async (file) => {
    if (!file || uploadingRef.current) return
    if (file.size === 0) {
      setValidationError('The selected audio file is empty. Choose a file that contains audio data.')
      return
    }
    uploadingRef.current = true
    setUploading(true)
    setValidationError('')
    setUploadError('')
    setTranslatedText('')
    setTranslations([])
    translationCacheRef.current.clear()
    setTranslationError('')
    try {
      const data = await uploadAudioFile(file, title === 'Untitled Recording' ? '' : title)
      setTitle(data.title)
      setTranscriptText(data.original_text)
      setSavedRecord(data)
      setTranslations((data.translations || []).map((item) => ({
        ...item,
        source_text: data.original_text,
      })))
      retryFileRef.current = null
      toast({
        title: data.audio_path ? 'Audio transcribed & saved' : 'Transcript saved without audio',
        message: `Detected ${data.language || 'auto'} · ${data.word_count || 0} words.${
          data.audio_path ? '' : ' Audio-file storage is disabled.'
        }`,
        type: data.audio_path ? 'success' : 'error',
      })
    } catch (err) {
      const message = err.friendlyMessage || 'Could not process the audio file. Please try again.'
      setUploadError(message)
      retryFileRef.current = file
      toast({ title: 'Transcription failed', message, type: 'error' })
    } finally {
      uploadingRef.current = false
      setUploading(false)
    }
  }, [title, toast, uploadAudioFile, setTranscriptText])

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    void performUpload(file)
  }

  const dismissError = () => {
    setValidationError('')
    setUploadError('')
    retryFileRef.current = null
    clearError()
  }

  const handleRetry = () => {
    if (uploadError && retryFileRef.current) {
      const file = retryFileRef.current
      retryFileRef.current = null
      setUploadError('')
      void performUpload(file)
      return
    }
    if (error) {
      clearError()
      startRecording()
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-violet-500/15 border border-violet-500/30 text-violet-300 mb-2.5">
            <Sparkles size={13} className="text-cyan-400" />
            Real-Time WebSocket · Faster-Whisper Multilingual
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Live Transcription <span className="gradient-text">Studio</span>
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Speak in any Faster-Whisper language; translate locally with NLLB-200.
          </p>
        </div>

        {/* Searchable source language */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3 w-full lg:w-auto">
          <SearchableLanguageSelect
            label="Source language"
            value={languageMode}
            options={sourceLanguages}
            onChange={updateLanguageMode}
            disabled={isActive}
          />

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.webm,.wav,.mp3,.ogg,.m4a,.flac"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isActive || uploading}
            className="btn-ghost text-xs w-full sm:w-auto justify-center"
            title="Upload an audio file to transcribe"
          >
            {uploading ? <FileAudio size={15} className="animate-pulse text-cyan-400" /> : <Upload size={15} />}
            {uploading ? 'Transcribing File…' : 'Upload Audio'}
          </button>
        </div>
      </motion.div>

      {/* Centerpiece Recorder & Waveform Card */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="glass-card p-5 sm:p-7 space-y-6 relative overflow-hidden"
      >
        {/* Top Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                recordingState === 'recording'
                  ? 'bg-rose-500 animate-ping'
                  : recordingState === 'paused'
                  ? 'bg-amber-400'
                  : recordingState === 'connecting' || recordingState === 'finalizing'
                  ? 'bg-cyan-400 animate-pulse'
                  : 'bg-emerald-400'
              }`}
            />
            <span className="text-xs sm:text-sm font-medium text-slate-200">{wsStatus}</span>
            {detectedLanguages.length > 1 ? (
              detectedLanguages.map((language) => (
                <LanguageBadge key={language} language={language} compact />
              ))
            ) : detectedLanguage ? (
              <LanguageBadge language={detectedLanguage} />
            ) : null}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              disabled={isActive || devices.length === 0}
              className="text-xs rounded-lg px-2.5 py-1.5 bg-dark-950/80 border border-violet-500/25 text-slate-200 outline-none flex-1 min-w-0 sm:flex-none sm:max-w-[220px]"
              aria-label="Select microphone"
            >
              {devices.length === 0 && <option value="">No microphone detected</option>}
              {devices.map((device, index) => (
                <option key={device.deviceId || index} value={device.deviceId}>
                  {device.label || `Microphone ${index + 1}`}
                </option>
              ))}
            </select>

            <div className="px-3.5 py-1.5 rounded-xl bg-dark-950/80 border border-violet-500/25 font-mono text-sm font-semibold text-cyan-300 flex-shrink-0">
              {formatTimer(durationSec)}
            </div>
          </div>
        </div>

        {/* Live Audio Waveform */}
        <AudioWaveform analyserNode={analyserNode} state={recordingState} />

        {/* Transcription loading indicator */}
        {isTranscribing && (
          <div
            className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-400/25 flex items-center gap-3 text-xs sm:text-sm text-cyan-200"
            role="status"
            aria-live="polite"
            aria-busy="true"
          >
            <Loader2 size={18} className="flex-shrink-0 animate-spin text-cyan-300" />
            <span>{transcribingLabel}</span>
          </div>
        )}

        {/* Error banner with optional retry */}
        {activeError && (
          <div
            className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3 text-xs sm:text-sm text-rose-300"
            role="alert"
          >
            <AlertTriangle size={18} className="flex-shrink-0 mt-0.5 text-rose-400" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-rose-200">{errorTitle}</p>
              <p className="mt-0.5 leading-relaxed text-rose-300/90">{activeError}</p>
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {canRetry && (
                <button
                  onClick={handleRetry}
                  className="btn-ghost text-xs py-1.5 px-3 border-rose-400/30 text-rose-200 hover:bg-rose-500/15"
                >
                  <RotateCcw size={14} />
                  Retry
                </button>
              )}
              <button
                onClick={dismissError}
                className="p-1.5 rounded-lg hover:bg-white/5 transition-colors text-rose-300/80"
                aria-label="Dismiss error"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Primary Recording Controls */}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
          {recordingState === 'idle' ? (
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                if (devices.length === 0) {
                  setValidationError(
                    'No microphone was detected. Connect a microphone or allow browser access, then try again.'
                  )
                  return
                }
                setValidationError('')
                setSavedRecord(null)
                setTranslatedText('')
                setTranslations([])
                setUploadError('')
                retryFileRef.current = null
                translationCacheRef.current.clear()
                lastTranslationKeyRef.current = ''
                setTranslationError('')
                startRecording()
              }}
              disabled={uploading}
              className="relative group flex items-center gap-3 px-7 py-3.5 rounded-2xl font-semibold text-white cursor-pointer border border-white/15 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                background: 'linear-gradient(135deg, #7c3aed 0%, #0891b2 100%)',
                boxShadow: '0 8px 30px rgba(124, 58, 237, 0.42), 0 0 24px rgba(6, 182, 212, 0.25)',
              }}
            >
              <Mic size={20} />
              <span>Start Recording</span>
            </motion.button>
          ) : (
            <>
              {recordingState === 'recording' ? (
                <button
                  onClick={pauseRecording}
                  className="btn-ghost px-5 py-3 border-amber-500/35 text-amber-300 hover:bg-amber-500/10"
                >
                  <Pause size={18} />
                  Pause
                </button>
              ) : recordingState === 'paused' ? (
                <button
                  onClick={resumeRecording}
                  className="btn-primary px-5 py-3"
                >
                  <Play size={18} />
                  Resume
                </button>
              ) : null}

              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={stopRecording}
                disabled={recordingState === 'connecting' || recordingState === 'finalizing'}
                className="flex items-center gap-2.5 px-6 py-3 rounded-2xl font-semibold text-white bg-rose-600 hover:bg-rose-500 transition-all shadow-lg shadow-rose-600/30 disabled:opacity-50 cursor-pointer"
              >
                <Square size={16} fill="currentColor" />
                {recordingState === 'finalizing' ? 'Finalizing…' : 'Stop Recording'}
              </motion.button>
            </>
          )}

          {recordingState === 'idle' && transcriptText && (
            <button
              onClick={() => {
                resetTranscript()
                setValidationError('')
                setSavedRecord(null)
                setTranslatedText('')
                setTranslations([])
                translationCacheRef.current.clear()
                lastTranslationKeyRef.current = ''
                setTranslationError('')
              }}
              className="btn-ghost py-3"
            >
              <RotateCcw size={16} />
              Clear
            </button>
          )}
        </div>

        {micStatus === 'denied' && (
          <p className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Tip: Click the camera/microphone icon in your browser address bar to re-enable mic access.
          </p>
        )}
      </motion.div>

      {/* Recording title */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="glass-card p-5 sm:p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex-1">
            <label htmlFor="transcript-title" className="sr-only">
              Recording Title
            </label>
            <input
              id="transcript-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Recording title…"
              className="w-full bg-transparent text-base sm:text-lg font-display font-bold text-white outline-none placeholder:text-slate-500 focus:text-cyan-200 transition-colors"
            />
          </div>

          <div className="flex items-center gap-3 text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
            <span>{wordCount} words</span>
            <span>·</span>
            <span>{transcriptText.length} chars</span>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-stretch">
        {/* ── Original Transcription panel ─────────────────────────── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card relative min-w-0 min-h-0 lg:min-h-[470px] p-5 sm:p-6 flex flex-col gap-4 transition-all duration-300"
        >
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(34,211,238,0.45), transparent)' }}
          />

          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex-shrink-0">
                <div
                  className="absolute inset-0 rounded-xl blur-md opacity-50"
                  style={{ background: 'linear-gradient(135deg, #7c3aed, #06b6d4)' }}
                />
                <div
                  className="relative w-9 h-9 rounded-xl flex items-center justify-center border border-white/15"
                  style={{ background: 'linear-gradient(135deg, rgba(124,58,237,0.30), rgba(6,182,212,0.20))' }}
                >
                  <FileText size={17} className="text-cyan-300" />
                </div>
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold text-white leading-tight truncate">
                  Original Transcription
                </h2>
                <div className="mt-1.5">
                  <LanguageBadge language={detectedLanguage || languageMode} compact />
                </div>
              </div>
            </div>

            <button
              onClick={handleCopy}
              disabled={!transcriptText.trim()}
              title={copied ? 'Copied to clipboard' : 'Copy transcription'}
              aria-label="Copy transcription"
              className="btn-ghost h-9 w-9 p-0 flex-shrink-0 justify-center"
            >
              {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
            </button>
          </div>

          <div className="relative flex-1 min-h-0 group">
            <textarea
              value={transcriptText}
              onChange={(e) => handleTranscriptChange(e.target.value)}
              aria-label="Original transcription"
              className="w-full h-full min-h-[200px] sm:min-h-[260px] rounded-xl p-4 text-sm sm:text-base leading-relaxed resize-none overflow-y-auto outline-none transition-all bg-dark-950/60 border border-violet-500/15 focus:border-cyan-400/45 focus:bg-dark-950/80 text-slate-100 break-words"
            />
            {!transcriptText.trim() && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6 transition-opacity duration-300 group-focus-within:opacity-0">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center border border-white/10 mb-3"
                  style={{ background: 'linear-gradient(135deg, rgba(124,58,237,0.18), rgba(6,182,212,0.14))' }}
                >
                  <FileText size={22} className="text-violet-300/80" />
                </div>
                <p className="text-sm font-semibold text-slate-200">No transcription yet</p>
                <p className="mt-1 text-xs leading-relaxed max-w-[18rem]" style={{ color: 'var(--text-muted)' }}>
                  Start recording or upload an audio file — your words will appear here in real time, and you can edit them anytime.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-auto">
            <button
              onClick={handleDownload}
              disabled={!transcriptText.trim()}
              className="btn-ghost text-xs"
            >
              <Download size={15} />
              Download Original
            </button>
            <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
              {wordCount} {wordCount === 1 ? 'word' : 'words'}
            </span>
          </div>
        </motion.section>

        {/* ── Translated Text panel ─────────────────────────────────── */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.14 }}
          className="glass-card relative min-w-0 min-h-0 lg:min-h-[470px] p-5 sm:p-6 flex flex-col gap-4 transition-all duration-300"
        >
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(167,139,250,0.45), transparent)' }}
          />

          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex-shrink-0">
                <div
                  className="absolute inset-0 rounded-xl blur-md opacity-50"
                  style={{ background: 'linear-gradient(135deg, #8b5cf6, #0891b2)' }}
                />
                <div
                  className="relative w-9 h-9 rounded-xl flex items-center justify-center border border-white/15"
                  style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.34), rgba(8,145,178,0.18))' }}
                >
                  <Languages size={17} className="text-violet-300" />
                </div>
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold text-white leading-tight truncate">
                  Translated Text
                </h2>
                <div className="mt-1.5">
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap"
                    style={{
                      background: 'rgba(139,92,246,0.16)',
                      border: '1px solid rgba(139,92,246,0.38)',
                      color: '#c4b5fd',
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#c4b5fd' }} />
                    {targetLanguageName || 'No target selected'}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={handleCopyTranslation}
              disabled={!translatedText.trim()}
              title={copiedTranslation ? 'Copied to clipboard' : 'Copy translation'}
              aria-label="Copy translation"
              className="btn-ghost h-9 w-9 p-0 flex-shrink-0 justify-center"
            >
              {copiedTranslation ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
            </button>
          </div>

          <SearchableLanguageSelect
            label="Translate To"
            value={targetLanguage}
            options={targetLanguages}
            onChange={(code) => {
              translationAbortRef.current?.abort()
              translationRequestRef.current += 1
              translationAbortRef.current = null
              lastTranslationKeyRef.current = ''
              setTranslating(false)
              setTargetLanguage(code)
              setTranslatedText('')
              setTranslationError('')
            }}
            disabled={targetLanguages.length === 0}
            placeholder={catalogError ? 'Language list unavailable' : 'Choose a target language'}
            emptyMessage="No languages were loaded from the NLLB tokenizer."
          />

          {catalogError && (
            <p className="text-xs text-amber-300">
              NLLB language catalog unavailable: {catalogError}
            </p>
          )}
          {translating && (
            <p className="inline-flex items-center gap-2 text-xs text-cyan-300" role="status">
              <Languages size={14} className="animate-pulse" />
              Translating locally with NLLB-200…
            </p>
          )}
          {translationError && (
            <p className="text-xs text-rose-300" role="alert">{translationError}</p>
          )}

          <div className="relative flex-1 min-h-0">
            <textarea
              value={translatedText}
              readOnly
              aria-label="Translated text"
              className="w-full h-full min-h-[200px] sm:min-h-[260px] rounded-xl p-4 text-sm sm:text-base leading-relaxed resize-none overflow-y-auto outline-none transition-all bg-dark-950/60 border border-violet-500/15 text-slate-100 break-words"
            />
            {!translatedText.trim() && !translating && !translationError && !catalogError && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center border border-white/10 mb-3"
                  style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.20), rgba(8,145,178,0.12))' }}
                >
                  <Languages size={22} className="text-violet-300/80" />
                </div>
                <p className="text-sm font-semibold text-slate-200">No translation yet</p>
                <p className="mt-1 text-xs leading-relaxed max-w-[18rem]" style={{ color: 'var(--text-muted)' }}>
                  The translated text will appear here automatically once a transcript is ready.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mt-auto">
            <button
              onClick={handleDownloadTranslation}
              disabled={!translatedText.trim()}
              className="btn-ghost text-xs"
            >
              <Download size={15} />
              Download Translation
            </button>
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              {savedRecord && (
                <Link
                  to="/history"
                  className="text-xs font-medium text-cyan-300 hover:text-cyan-200 underline underline-offset-4"
                >
                  View in History →
                </Link>
              )}
              <button
                onClick={handleSave}
                disabled={saving || translating || isActive || !transcriptText.trim()}
                className="btn-primary w-full sm:w-auto"
              >
                <Save size={16} />
                {saving ? 'Saving…' : 'Save Recording & Translations'}
              </button>
            </div>
          </div>
        </motion.section>
      </div>
    </div>
  )
}
