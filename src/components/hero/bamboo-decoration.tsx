'use client'

import { useEffect, useRef } from 'react'
import Image from 'next/image'

import styles from './bamboo-decoration.module.css'

// Easy-to-tune wind parameters (the leaf amplitudes are CSS pixels).
const STEM_TILT_DEGREES = 2.1
const LEAF_SWAY_PIXELS = 23
const LEAF_FLUTTER_PIXELS = 4.5
const BASE_WIND_CYCLE_SECONDS = 10
const GUST_ENVELOPE_SECONDS = 20
const LEAF_FLUTTER_CYCLE_SECONDS = 3.4
const CALM_WIND_INTENSITY = 0.16
const PLANT_REACH = 0.58
const OVERSCAN_SCALE = 0.96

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
uniform vec2 uResolution;
uniform float uTime;
uniform float uStemTilt;
uniform float uLeafSway;
uniform float uLeafFlutter;
uniform float uCalmWind;
uniform float uPlantReach;
uniform float uAnimate;
varying vec2 vUv;
void main() {
  vec2 uv = uOffset + vUv * uScale;
  float height = vUv.y;
  float reach = pow(clamp(vUv.x / uPlantReach, 0.0, 1.0), 1.15);
  float slowPhase = uTime * 6.2831853 / ${BASE_WIND_CYCLE_SECONDS}.0
    + height * 3.7 + sin(height * 10.4) * 0.32 + vUv.x * 2.1;
  float gustPhase = uTime * 6.2831853 / ${GUST_ENVELOPE_SECONDS}.0 + height * 1.35;
  float gust = uCalmWind + (1.0 - uCalmWind) * (0.5 + 0.5 * sin(gustPhase));
  float flutterPhase = uTime * 6.2831853 / ${LEAF_FLUTTER_CYCLE_SECONDS}
    + height * 10.8 + vUv.x * 13.0 + sin(vUv.x * 18.0 + height * 5.0) * 0.4;
  float stemSway = sin(slowPhase) * height * tan(uStemTilt) * uResolution.y;
  float leafSway = (sin(slowPhase) * uLeafSway
    + sin(flutterPhase) * uLeafFlutter) * reach * gust;
  float sway = (stemSway + leafSway) * uAnimate / uResolution.x;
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
      return
    }

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
    if (!vertexShader || !fragmentShader) {
      if (vertexShader) gl.deleteShader(vertexShader)
      if (fragmentShader) gl.deleteShader(fragmentShader)
      return
    }

    const program = gl.createProgram()
    if (!program) {
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      return
    }
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      return
    }

    const buffer = gl.createBuffer()
    const texture = gl.createTexture()
    if (!buffer || !texture) {
      if (buffer) gl.deleteBuffer(buffer)
      if (texture) gl.deleteTexture(texture)
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      return
    }
    host.dataset.renderer = 'webgl'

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
    const resolutionLocation = gl.getUniformLocation(program, 'uResolution')
    const timeLocation = gl.getUniformLocation(program, 'uTime')
    const stemTiltLocation = gl.getUniformLocation(program, 'uStemTilt')
    const leafSwayLocation = gl.getUniformLocation(program, 'uLeafSway')
    const leafFlutterLocation = gl.getUniformLocation(program, 'uLeafFlutter')
    const calmWindLocation = gl.getUniformLocation(program, 'uCalmWind')
    const plantReachLocation = gl.getUniformLocation(program, 'uPlantReach')
    const animateLocation = gl.getUniformLocation(program, 'uAnimate')

    const image = new window.Image()
    image.decoding = 'async'
    let ready = false
    let running = false
    let frame = 0
    let visible = false
    let active = false
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const draw = (time: number, animate: boolean) => {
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
      scaleX *= OVERSCAN_SCALE
      scaleY *= OVERSCAN_SCALE
      gl.uniform2f(scaleLocation, scaleX, scaleY)
      gl.uniform2f(offsetLocation, 0, (1 - scaleY) / 2)
      gl.uniform2f(resolutionLocation, rect.width, rect.height)
      gl.uniform1f(timeLocation, time / 1000)
      gl.uniform1f(stemTiltLocation, (STEM_TILT_DEGREES * Math.PI) / 180)
      gl.uniform1f(leafSwayLocation, LEAF_SWAY_PIXELS)
      gl.uniform1f(leafFlutterLocation, LEAF_FLUTTER_PIXELS)
      gl.uniform1f(calmWindLocation, CALM_WIND_INTENSITY)
      gl.uniform1f(plantReachLocation, PLANT_REACH)
      gl.uniform1f(animateLocation, animate ? 1 : 0)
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
      draw(time, true)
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
        draw(performance.now(), false)
      }
      if (ready) host.dataset.active = String(active)
    }

    image.onload = () => {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      ready = true
      draw(0, false)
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
    const resize = new ResizeObserver(() => draw(performance.now(), running))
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
