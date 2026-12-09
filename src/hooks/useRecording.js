import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/axios'

const MAX_RECONNECT_ATTEMPTS = 5
const FINALIZATION_TIMEOUT_MS = 60_000

export function useRecording() {
  const [micStatus, setMicStatus] = useState('idle')
  const [recordingState, setRecordingState] = useState('idle')
  const [wsStatus, setWsStatus] = useState('Ready to record')
  const [languageMode, setLanguageMode] = useState('auto')
  const [detectedLanguage, setDetectedLanguage] = useState(null)
  const [detectedLanguages, setDetectedLanguages] = useState([])
  const [transcriptText, setTranscriptText] = useState('')
  const [transcriptionFinalized, setTranscriptionFinalized] = useState(false)
  const [durationSec, setDurationSec] = useState(0)
  const [error, setError] = useState(null)
  const [devices, setDevices] = useState([])
  const [selectedDeviceId, setSelectedDeviceId] = useState('')
  const [analyserNode, setAnalyserNode] = useState(null)
  const [recordedBlob, setRecordedBlob] = useState(null)

  const wsRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const audioCtxRef = useRef(null)
  const timerRef = useRef(null)
  const stopTimeoutRef = useRef(null)
  const reconnectTimeoutRef = useRef(null)
  const connectionTimeoutRef = useRef(null)
  const reconnectAttemptsRef = useRef(0)
  const shouldReconnectRef = useRef(false)
  const isPausedRef = useRef(false)
  const stopRequestedRef = useRef(false)
  const recordingStateRef = useRef('idle')
  const languageModeRef = useRef(languageMode)
  const mimeTypeRef = useRef('audio/webm')
  const recordedChunksRef = useRef([])

  const transitionState = useCallback((nextState) => {
    recordingStateRef.current = nextState
    setRecordingState(nextState)
  }, [])

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    try {
      const list = await navigator.mediaDevices.enumerateDevices()
      const microphones = list.filter((device) => device.kind === 'audioinput')
      setDevices(microphones)
      setSelectedDeviceId((current) => current || microphones[0]?.deviceId || '')
    } catch (enumerationError) {
      console.warn('Could not enumerate media devices.', enumerationError)
      setError('Could not access your microphone devices. Check your browser permissions and try again.')
    }
  }, [])

  useEffect(() => {
    refreshDevices()
  }, [refreshDevices])

  const cleanupMedia = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch (stopError) {
        console.warn('Could not stop the microphone recorder cleanly.', stopError)
      }
    }
    mediaRecorderRef.current = null
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch((closeError) => {
        console.warn('Could not close the audio context cleanly.', closeError)
      })
      audioCtxRef.current = null
    }
    setAnalyserNode(null)
  }, [])

  const cleanupAll = useCallback(() => {
    shouldReconnectRef.current = false
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current)
      stopTimeoutRef.current = null
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
      reconnectTimeoutRef.current = null
    }
    if (connectionTimeoutRef.current) {
      clearTimeout(connectionTimeoutRef.current)
      connectionTimeoutRef.current = null
    }
    const socket = wsRef.current
    wsRef.current = null
    if (socket) {
      try {
        socket.close()
      } catch (closeError) {
        console.warn('Could not close the transcription socket cleanly.', closeError)
      }
    }
    cleanupMedia()
  }, [cleanupMedia])

  useEffect(() => () => cleanupAll(), [cleanupAll])

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      if (!isPausedRef.current) setDurationSec((previous) => previous + 1)
    }, 1000)
  }, [])

  const startRecording = useCallback(async () => {
    if (recordingStateRef.current !== 'idle') return
    setError(null)
    setRecordedBlob(null)
    setTranscriptText('')
    setTranscriptionFinalized(false)
    setDurationSec(0)
    setDetectedLanguage(null)
    setDetectedLanguages([])
    recordedChunksRef.current = []
    reconnectAttemptsRef.current = 0
    stopRequestedRef.current = false
    isPausedRef.current = false

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicStatus('unsupported')
      setError('Your browser does not support audio recording. Try Chrome, Edge, or Firefox.')
      return
    }

    setMicStatus('requesting')
    transitionState('connecting')
    setWsStatus('Requesting microphone…')

    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              echoCancellation: true,
              noiseSuppression: true,
            }
          : { echoCancellation: true, noiseSuppression: true },
      })
      streamRef.current = stream
      setMicStatus('granted')
      refreshDevices()
    } catch (permissionError) {
      console.warn('Microphone access failed.', permissionError)
      setMicStatus(permissionError.name === 'NotAllowedError' ? 'denied' : 'idle')
      transitionState('idle')
      setWsStatus('Microphone unavailable')
      setError(
        permissionError.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access in your browser settings, then try again.'
          : 'Could not access your microphone. Close other apps that may be using it and try again.'
      )
      return
    }

    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (AudioContextClass) {
        const audioContext = new AudioContextClass()
        audioCtxRef.current = audioContext
        await audioContext.resume()
        const source = audioContext.createMediaStreamSource(stream)
        const analyser = audioContext.createAnalyser()
        analyser.fftSize = 128
        analyser.smoothingTimeConstant = 0.82
        source.connect(analyser)
        setAnalyserNode(analyser)
      }
    } catch (audioError) {
      console.warn('Audio visualization setup failed.', audioError)
      setError('The audio waveform preview is unavailable, but recording will continue.')
    }

    const socketProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socketUrl = `${socketProtocol}//${window.location.host}/ws/transcribe`
    shouldReconnectRef.current = true

    const startMediaRecorder = () => {
      if (mediaRecorderRef.current) return
      try {
        const mimeCandidates = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/ogg;codecs=opus',
          'audio/mp4',
        ]
        const mimeType = mimeCandidates.find((type) => MediaRecorder.isTypeSupported(type)) || ''
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream)
        mediaRecorderRef.current = recorder
        mimeTypeRef.current = recorder.mimeType || mimeType || 'audio/webm'

        recorder.ondataavailable = (event) => {
          if (!event.data || event.data.size === 0) return
          recordedChunksRef.current.push(event.data)
          const activeSocket = wsRef.current
          if (activeSocket?.readyState === WebSocket.OPEN) {
            try {
              activeSocket.send(event.data)
            } catch (sendError) {
              console.warn('Failed to send an audio chunk.', sendError)
              setError('The connection was interrupted while sending audio. Reconnecting…')
              activeSocket.close()
            }
          }
        }

        recorder.onstop = () => {
          if (recordedChunksRef.current.length) {
            setRecordedBlob(
              new Blob(recordedChunksRef.current, {
                type: mimeTypeRef.current,
              })
            )
          }
          if (stopRequestedRef.current) {
            const activeSocket = wsRef.current
            if (activeSocket?.readyState === WebSocket.OPEN) {
              activeSocket.send(JSON.stringify({ type: 'stop' }))
            }
          }
          if (mediaRecorderRef.current === recorder) mediaRecorderRef.current = null
        }

        recorder.onerror = (event) => {
          console.warn('MediaRecorder error.', event.error)
          setError('Recording stopped unexpectedly. Please try again.')
        }
        recorder.start(1000)
        transitionState('recording')
        setWsStatus('Listening…')
        startTimer()
      } catch (recorderError) {
        console.warn('Could not start the media recorder.', recorderError)
        setError('Could not start recording. Close other apps that may be using the microphone and try again.')
        transitionState('idle')
        cleanupAll()
      }
    }

    const connectSocket = (replayAudio = false) => {
      let socket
      try {
        socket = new WebSocket(socketUrl)
      } catch (connectionError) {
        console.warn('Could not open the transcription socket.', connectionError)
        setError('Could not connect to the transcription service. Check your connection and try again.')
        transitionState('idle')
        cleanupAll()
        return
      }
      wsRef.current = socket
      connectionTimeoutRef.current = setTimeout(() => {
        if (socket.readyState === WebSocket.CONNECTING) {
          setError('WebSocket connection timed out. Attempting to reconnect…')
          socket.close()
        }
      }, 15_000)

      socket.onopen = () => {
        if (connectionTimeoutRef.current) {
          clearTimeout(connectionTimeoutRef.current)
          connectionTimeoutRef.current = null
        }
        if (wsRef.current !== socket || !shouldReconnectRef.current) {
          socket.close()
          return
        }

        socket.send(JSON.stringify({ type: 'config', language: languageModeRef.current }))
        if (replayAudio) {
          try {
            for (const chunk of recordedChunksRef.current) socket.send(chunk)
            if (isPausedRef.current) socket.send(JSON.stringify({ type: 'pause' }))
            if (stopRequestedRef.current) socket.send(JSON.stringify({ type: 'stop' }))
            setWsStatus(stopRequestedRef.current ? 'Finalizing recovered recording…' : 'Connection recovered')
            if (!stopRequestedRef.current) startMediaRecorder()
          } catch (sendError) {
            console.warn('Could not replay buffered audio after reconnecting.', sendError)
            setError('The connection was restored, but the buffered audio could not be resent. Please record again.')
            socket.close()
          }
          return
        }
        startMediaRecorder()
      }

      socket.onmessage = (event) => {
        let message
        try {
          message = JSON.parse(event.data)
        } catch (parseError) {
          console.warn('Received an unparsable message from the transcription service.', parseError)
          setError('Received an unexpected response from the transcription service. Please try again.')
          return
        }

        if (message.type === 'status') {
          setWsStatus(message.text || 'Connected')
          return
        }
        if (message.type === 'segment') {
          if (message.full_text !== undefined) {
            setTranscriptText(message.full_text)
          } else if (message.text) {
            setTranscriptText((previous) =>
              previous ? `${previous.trim()} ${message.text.trim()}` : message.text.trim()
            )
          }
          if (message.language) {
            setDetectedLanguage(message.language)
            setDetectedLanguages((previous) =>
              previous.includes(message.language) ? previous : [...previous, message.language]
            )
          }
          setWsStatus('Transcribing live…')
          return
        }
        if (message.type === 'final') {
          shouldReconnectRef.current = false
          if (message.full_text !== undefined) setTranscriptText(message.full_text)
          else if (message.text) {
            setTranscriptText((previous) =>
              previous ? `${previous.trim()} ${message.text.trim()}` : message.text.trim()
            )
          }
          if (message.language) setDetectedLanguage(message.language)
          if (Array.isArray(message.detected_languages)) {
            setDetectedLanguages(message.detected_languages)
          } else if (message.language && message.language !== 'mixed') {
            setDetectedLanguages((previous) =>
              previous.includes(message.language) ? previous : [...previous, message.language]
            )
          }
          if (typeof message.duration_sec === 'number' && message.duration_sec > 0) {
            setDurationSec(Math.max(0, Math.round(message.duration_sec)))
          }
          setTranscriptionFinalized(true)
          setWsStatus('Transcription complete')
          transitionState('idle')
          cleanupAll()
          return
        }
        if (message.type === 'error') {
          setError(message.text || 'Transcription failed.')
          setWsStatus('Transcription error')
          if (message.is_final !== false) {
            setTranscriptionFinalized(true)
            shouldReconnectRef.current = false
            transitionState('idle')
            cleanupAll()
          }
        }
      }

      socket.onerror = () => {
        setError('WebSocket connection interrupted. Attempting to recover audio and transcription…')
        try {
          socket.close()
        } catch {
          // onclose starts the bounded reconnect sequence.
        }
      }

      socket.onclose = () => {
        if (wsRef.current !== socket) return
        if (connectionTimeoutRef.current) {
          clearTimeout(connectionTimeoutRef.current)
          connectionTimeoutRef.current = null
        }
        wsRef.current = null
        if (!shouldReconnectRef.current || recordingStateRef.current === 'idle') {
          if (!stopRequestedRef.current) cleanupMedia()
          return
        }
        if (reconnectAttemptsRef.current >= MAX_RECONNECT_ATTEMPTS) {
          setError('WebSocket could not recover after 5 attempts. The last partial transcript is retained.')
          setWsStatus('Connection lost')
          setTranscriptionFinalized(true)
          shouldReconnectRef.current = false
          transitionState('idle')
          cleanupMedia()
          return
        }
        const attempt = ++reconnectAttemptsRef.current
        const delay = Math.min(500 * (2 ** (attempt - 1)), 8000)
        setWsStatus(`Reconnecting (${attempt}/${MAX_RECONNECT_ATTEMPTS})…`)
        reconnectTimeoutRef.current = setTimeout(() => connectSocket(true), delay)
      }
    }

    connectSocket(false)
  }, [cleanupAll, cleanupMedia, refreshDevices, selectedDeviceId, startTimer, transitionState])

  const pauseRecording = useCallback(() => {
    if (recordingStateRef.current !== 'recording') return
    isPausedRef.current = true
    if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.pause()
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'pause' }))
    }
    transitionState('paused')
    setWsStatus('Paused')
  }, [transitionState])

  const resumeRecording = useCallback(() => {
    if (recordingStateRef.current !== 'paused') return
    isPausedRef.current = false
    if (mediaRecorderRef.current?.state === 'paused') mediaRecorderRef.current.resume()
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'resume' }))
    }
    transitionState('recording')
    setWsStatus('Listening…')
  }, [transitionState])

  const stopRecording = useCallback(() => {
    if (!['recording', 'paused'].includes(recordingStateRef.current)) return
    transitionState('finalizing')
    setWsStatus('Finalizing transcript…')
    isPausedRef.current = false
    stopRequestedRef.current = true
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }

    if (stopTimeoutRef.current) clearTimeout(stopTimeoutRef.current)
    stopTimeoutRef.current = setTimeout(() => {
      if (recordingStateRef.current !== 'finalizing') return
      setError(
        'Final transcription did not return within 60 seconds. The partial transcript is retained and will be translated; save the recording before clearing or reloading.'
      )
      setWsStatus('Finalization timed out')
      setTranscriptionFinalized(true)
      shouldReconnectRef.current = false
      transitionState('idle')
      cleanupAll()
    }, FINALIZATION_TIMEOUT_MS)

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    } else if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'stop' }))
    }
  }, [cleanupAll, transitionState])

  const resetTranscript = useCallback(() => {
    if (recordingStateRef.current !== 'idle') return
    setTranscriptText('')
    setTranscriptionFinalized(false)
    setDurationSec(0)
    setDetectedLanguage(null)
    setDetectedLanguages([])
    setRecordedBlob(null)
    recordedChunksRef.current = []
    setError(null)
    setWsStatus('Ready to record')
  }, [])

  const updateLanguageMode = useCallback((mode) => {
    languageModeRef.current = mode
    setLanguageMode(mode)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'config', language: mode }))
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  const uploadAudioFile = useCallback(async (file, title) => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('title', title || file.name.replace(/\.[^/.]+$/, '') || 'Uploaded Audio')
    formData.append('language', languageMode)

    const { data } = await api.post('/audio/transcribe', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120_000,
    })
    setTranscriptText(data.original_text || '')
    setTranscriptionFinalized(true)
    setDetectedLanguage(data.language || null)
    setDetectedLanguages(data.language ? [data.language] : [])
    setDurationSec(Math.round(data.duration_sec || 0))
    return data
  }, [languageMode])

  return {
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
  }
}
