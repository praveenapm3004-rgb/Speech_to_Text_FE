import { useEffect, useRef } from 'react'

/**
 * AudioWaveform.jsx — High-FPS HTML5 Canvas audio waveform visualizer.
 *
 * - Active recording: real-time frequency bars from Web Audio AnalyserNode
 * - Paused: calm low-amplitude violet/cyan static wave
 * - Idle: subtle ambient breathing sine wave
 */
export default function AudioWaveform({ analyserNode, state = 'idle' }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let rafId
    let phase = 0

    const dataArray = analyserNode
      ? new Uint8Array(analyserNode.frequencyBinCount)
      : null

    const render = () => {
      const dpr = window.devicePixelRatio || 1
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr
        canvas.height = height * dpr
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, width, height)

      const barCount = Math.min(56, Math.max(28, Math.floor(width / 12)))
      const gap = 5
      const barWidth = Math.max(3, (width - gap * (barCount - 1)) / barCount)
      const centerY = height / 2

      // Electric violet -> cyan gradient
      const gradient = ctx.createLinearGradient(0, 0, width, 0)
      gradient.addColorStop(0, '#7c3aed')
      gradient.addColorStop(0.5, '#a78bfa')
      gradient.addColorStop(1, '#22d3ee')

      if (state === 'recording' && analyserNode && dataArray) {
        analyserNode.getByteFrequencyData(dataArray)
      }

      phase += state === 'recording' ? 0.08 : state === 'paused' ? 0.015 : 0.03

      for (let i = 0; i < barCount; i++) {
        let normalized = 0.08

        if (state === 'recording' && dataArray) {
          // Mirror center-outwards for a symmetrical studio waveform
          const distFromCenter = Math.abs(i - barCount / 2) / (barCount / 2)
          const binIndex = Math.min(
            dataArray.length - 1,
            Math.floor(distFromCenter * (dataArray.length * 0.65))
          )
          const raw = dataArray[binIndex] / 255
          const fallbackWave = 0.08 + 0.06 * Math.sin(phase + i * 0.35)
          normalized = Math.max(fallbackWave, raw * 0.92)
        } else if (state === 'paused') {
          normalized = 0.1 + 0.04 * Math.sin(i * 0.4)
        } else {
          // Gentle ambient breathing wave
          const envelope = 1 - Math.pow((i - barCount / 2) / (barCount / 2), 2)
          normalized = (0.08 + 0.14 * Math.sin(phase + i * 0.28) ** 2) * (0.4 + 0.6 * envelope)
        }

        const barHeight = Math.max(4, normalized * (height * 0.84))
        const x = i * (barWidth + gap)
        const y = centerY - barHeight / 2

        ctx.fillStyle = gradient
        ctx.globalAlpha = state === 'recording' ? 0.92 : state === 'paused' ? 0.45 : 0.35
        ctx.beginPath()
        ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2)
        ctx.fill()
      }

      ctx.restore()
      rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)
    return () => cancelAnimationFrame(rafId)
  }, [analyserNode, state])

  return (
    <div className="relative w-full h-24 sm:h-28 rounded-2xl overflow-hidden border border-violet-500/20 bg-dark-950/60 px-4 py-2">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  )
}
