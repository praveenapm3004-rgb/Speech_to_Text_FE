/**
 * axios.js — Configured Axios instance for all API calls.
 * Base URL auto-resolves: in dev the Vite proxy forwards /api → localhost:8000.
 */
import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30_000,
})

// ── Request interceptor ───────────────────────────────────────────────────────
api.interceptors.request.use(
  (config) => config,
  (error) => Promise.reject(error)
)

// ── Response interceptor ──────────────────────────────────────────────────────
// Converts any failure into a single, user-friendly `friendlyMessage`.
// Technical details (stack traces, raw error objects) are never surfaced to the UI.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Let cancellations (e.g. aborted translation requests) pass through untouched.
    if (error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError') {
      return Promise.reject(error)
    }

    const response = error.response
    const detail = response?.data?.detail
    let message

    if (Array.isArray(detail)) {
      message = detail.map((item) => item.msg || JSON.stringify(item)).join('; ')
    } else if (typeof detail === 'string') {
      message = detail
    } else if (typeof response?.data?.message === 'string') {
      message = response.data.message
    } else if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      message = 'The request timed out. This can happen while a model loads for the first time — please try again.'
    } else if (!response) {
      message = 'Could not reach the transcription service. Check your internet connection and try again.'
    } else if (response.status >= 500) {
      message = 'The transcription service is temporarily unavailable. Please try again in a moment.'
    } else if (response.status === 404) {
      message = 'The requested resource could not be found.'
    } else {
      message = 'The request could not be completed. Please try again.'
    }

    return Promise.reject({ ...error, friendlyMessage: message })
  }
)

export default api
