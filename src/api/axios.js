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
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const detail = error.response?.data?.detail
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg || JSON.stringify(item)).join('; ')
      : typeof detail === 'string'
        ? detail
        : error.response?.data?.message || error.message || 'An unexpected error occurred'
    return Promise.reject({ ...error, friendlyMessage: message })
  }
)

export default api
