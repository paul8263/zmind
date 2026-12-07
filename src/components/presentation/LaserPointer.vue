<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

interface LaserPoint {
  x: number
  y: number
  t: number
}

const TRAIL_MS = 650
const IDLE_MS = 1200

const canvasRef = ref<HTMLCanvasElement | null>(null)
const points: LaserPoint[] = []
let frame: number | null = null

function resize() {
  const canvas = canvasRef.value
  if (!canvas) return

  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.max(1, Math.round(window.innerWidth * ratio))
  canvas.height = Math.max(1, Math.round(window.innerHeight * ratio))
}

function onPointerMove(event: PointerEvent) {
  points.push({ x: event.clientX, y: event.clientY, t: performance.now() })
  if (points.length > 160) points.splice(0, points.length - 160)
}

function draw(now: number) {
  const canvas = canvasRef.value
  if (!canvas) return

  const context = canvas.getContext('2d')
  if (!context) return

  const ratio = window.devicePixelRatio || 1
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, window.innerWidth, window.innerHeight)

  while (points.length > 0 && now - points[0].t > IDLE_MS) points.shift()

  const trail = points.filter((point) => now - point.t <= TRAIL_MS)
  for (const point of trail) {
    const alpha = 1 - (now - point.t) / TRAIL_MS
    context.beginPath()
    context.arc(point.x, point.y, 1.5 + 5 * alpha, 0, Math.PI * 2)
    context.fillStyle = `rgba(239, 68, 68, ${alpha * 0.55})`
    context.fill()
  }

  const last = points[points.length - 1]
  if (last) {
    const idle = now - last.t
    const alpha = idle > IDLE_MS ? 0 : 1 - idle / IDLE_MS
    if (alpha > 0) {
      context.save()
      context.shadowColor = 'rgba(239, 68, 68, 0.95)'
      context.shadowBlur = 18
      context.fillStyle = `rgba(239, 68, 68, ${alpha})`
      context.beginPath()
      context.arc(last.x, last.y, 7, 0, Math.PI * 2)
      context.fill()
      context.restore()

      context.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.75})`
      context.lineWidth = 2
      context.beginPath()
      context.arc(last.x, last.y, 3, 0, Math.PI * 2)
      context.stroke()
    }
  }
}

function tick(now: number) {
  draw(now)
  frame = requestAnimationFrame(tick)
}

onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', onPointerMove)
  frame = requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', onPointerMove)
  if (frame !== null) cancelAnimationFrame(frame)
  frame = null
})
</script>

<template>
  <canvas
    ref="canvasRef"
    class="pointer-events-none fixed inset-0 z-30"
    data-laser-pointer
    aria-hidden="true"
  ></canvas>
</template>
