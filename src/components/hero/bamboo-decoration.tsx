'use client'

import { useEffect, useRef } from 'react'
import Image from 'next/image'

import styles from './bamboo-decoration.module.css'

const VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`

const FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uTexture;
uniform vec2 uScale;
uniform vec2 uOffset;
uniform float uTime;
uniform float uAnimate;
varying vec2 vUv;
void main() {
  vec2 uv = uOffset + vUv * uScale;
  float reach = pow(vUv.x, 1.65);
  float phase = uTime * 0.56 + vUv.y * 4.4 + sin(vUv.y * 8.2) * 0.34;
  float sway = sin(phase) * 0.0065 * reach * uAnimate;
  vec4 color = texture2D(uTexture, vec2(uv.x - sway, uv.y));
  gl_FragColor = vec4(color.rgb * color.a, color.a);
}`

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function BambooCanvas({ src, dark }: { src: string; dark: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) return

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    })
    if (!gl) {
      host.dataset.fallback = 'true'
      return
    }

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
    if (!vertexShader || !fragmentShader) {
      host.dataset.fallback = 'true'
      return
    }

    const program = gl.createProgram()
    if (!program) {
      host.dataset.fallback = 'true'
      return
    }
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      host.dataset.fallback = 'true'
      return
    }

    const buffer = gl.createBuffer()
    const texture = gl.createTexture()
    if (!buffer || !texture) {
      host.dataset.fallback = 'true'
      return
    }

    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'aPosition')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(gl.getUniformLocation(program, 'uTexture'), 0)
    const scaleLocation = gl.getUniformLocation(program, 'uScale')
    const offsetLocation = gl.getUniformLocation(program, 'uOffset')
    const timeLocation = gl.getUniformLocation(program, 'uTime')
    const animateLocation = gl.getUniformLocation(program, 'uAnimate')

    const image = new window.Image()
    image.decoding = 'async'
    let ready = false
    let running = false
    let frame = 0
    let visible = false
    let active = false
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const draw = (time: number) => {
      if (!ready) return
      const rect = host.getBoundingClientRect()
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
      const width = Math.max(1, Math.round(rect.width * ratio))
      const height = Math.max(1, Math.round(rect.height * ratio))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        gl.viewport(0, 0, width, height)
      }

      const imageRatio = image.naturalWidth / image.naturalHeight
      const viewRatio = rect.width / rect.height
      let scaleX = 1
      let scaleY = 1
      if (viewRatio > imageRatio) scaleY = imageRatio / viewRatio
      else scaleX = viewRatio / imageRatio
      // A little crop at the far edge is overscan for the moving mesh.
      scaleX *= 0.99
      scaleY *= 0.99
      gl.uniform2f(scaleLocation, scaleX, scaleY)
      gl.uniform2f(offsetLocation, 0, 0)
      gl.uniform1f(timeLocation, time / 1000)
      gl.uniform1f(animateLocation, motion.matches ? 0 : 1)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      host.dataset.ready = 'true'
    }

    const stop = () => {
      running = false
      cancelAnimationFrame(frame)
    }
    const tick = (time: number) => {
      if (!running) return
      draw(time)
      frame = requestAnimationFrame(tick)
    }
    const sync = () => {
      const themeIsActive = dark
        ? document.documentElement.dataset.theme !== 'light'
        : document.documentElement.dataset.theme === 'light'
      const shouldRun = ready && visible && themeIsActive && !document.hidden && !motion.matches
      active = themeIsActive
      if (shouldRun && !running) {
        running = true
        frame = requestAnimationFrame(tick)
      } else if (!shouldRun && running) {
        stop()
        draw(0)
      }
      if (ready) host.dataset.active = String(active)
    }

    image.onload = () => {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      ready = true
      draw(0)
      sync()
    }
    image.src = src

    const intersection = new IntersectionObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      visible = entry.isIntersecting
      sync()
    })
    intersection.observe(host)
    const resize = new ResizeObserver(() => draw(performance.now()))
    resize.observe(host)
    const themeObserver = new MutationObserver(sync)
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
    const onVisibility = () => sync()
    const onMotion = () => sync()
    document.addEventListener('visibilitychange', onVisibility)
    motion.addEventListener('change', onMotion)
    sync()

    return () => {
      stop()
      intersection.disconnect()
      resize.disconnect()
      themeObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      motion.removeEventListener('change', onMotion)
      image.onload = null
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
    }
  }, [dark, src])

  return (
    <div ref={hostRef} className={dark ? styles.darkLayer : styles.lightLayer} aria-hidden="true">
      <Image
        className={styles.fallback}
        src={src}
        alt=""
        fill
        unoptimized
        sizes="(min-width: 1280px) 46rem, 56vw"
      />
      <canvas ref={canvasRef} className={styles.canvas} width={1199} height={1312} />
    </div>
  )
}

export function BambooDecoration() {
  return (
    <>
      <link rel="preload" as="image" href="/images/bamboo-dark.webp" />
      <link rel="preload" as="image" href="/images/bamboo-light.webp" />
      <div className={styles.frame} aria-hidden="true">
        <BambooCanvas src="/images/bamboo-dark.webp" dark />
        <BambooCanvas src="/images/bamboo-light.webp" dark={false} />
      </div>
    </>
  )
}

