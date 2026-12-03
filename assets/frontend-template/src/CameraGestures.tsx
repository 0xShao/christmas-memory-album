import { useEffect, useRef, useState } from 'react'
import type { GestureRecognizer } from '@mediapipe/tasks-vision'

export type HandGesture = 'open' | 'fist'

type CameraSession = {
  element: HTMLVideoElement
  stream: MediaStream | null
  model: GestureRecognizer | null
  frame: number
}

function dispose(session: CameraSession) {
  cancelAnimationFrame(session.frame)
  session.stream?.getTracks().forEach((track) => track.stop())
  session.element.srcObject = null
  session.model?.close()
}

function cameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return '摄像头未授权，仍可用按钮切换。'
    if (error.name === 'NotFoundError' || error.name === 'NotReadableError') return '摄像头不可用，仍可用按钮切换。'
  }
  return '手势识别启动失败，仍可用按钮切换。'
}

export default function CameraGestures({ onGesture }: { onGesture: (gesture: HandGesture) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const running = useRef<CameraSession | null>(null)
  const callback = useRef(onGesture)
  const [status, setStatus] = useState<'off' | 'starting' | 'active'>('off')
  const [message, setMessage] = useState('')

  useEffect(() => { callback.current = onGesture }, [onGesture])

  useEffect(() => {
    function releaseOnLeave() {
      if (!running.current) return
      dispose(running.current)
      running.current = null
      setStatus('off')
      setMessage('')
    }

    window.addEventListener('pagehide', releaseOnLeave)
    return () => {
      window.removeEventListener('pagehide', releaseOnLeave)
      if (running.current) dispose(running.current)
      running.current = null
    }
  }, [])

  function stop(notice = '') {
    if (running.current) dispose(running.current)
    running.current = null
    setStatus('off')
    setMessage(notice)
  }

  async function enable() {
    if (running.current || !video.current) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage('摄像头不可用，请在 HTTPS 或本地页面试用。')
      return
    }

    const session: CameraSession = { element: video.current, stream: null, model: null, frame: 0 }
    running.current = session
    setStatus('starting')
    setMessage('正在开启摄像头…')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      })
      if (running.current !== session) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      session.stream = stream
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (running.current === session) stop('摄像头已停止，仍可用按钮切换。')
        }, { once: true })
      }
      session.element.srcObject = stream
      await session.element.play()
      if (running.current !== session) return
      setMessage('正在加载手势模型…')
      const { loadGestureModel } = await import('./gestureModel')
      if (running.current !== session) return
      const model = await loadGestureModel()
      if (running.current !== session) {
        model.close()
        return
      }
      session.model = model
      setStatus('active')
      setMessage('张手散开，握拳聚拢')

      let lastFrame = -1
      let lastScan = -100
      let candidate: HandGesture | null = null
      let confirmed: HandGesture | null = null
      let heldFrames = 0

      function scan(time: number) {
        if (running.current !== session) return
        const element = session.element
        if (time - lastScan >= 85 && element.readyState >= 2 && element.currentTime !== lastFrame) {
          lastScan = time
          lastFrame = element.currentTime
          try {
            const category = model.recognizeForVideo(element, time).gestures[0]?.[0]
            // The open-palm model can score clean, steady hands lower than the fist model.
            const gesture = category?.categoryName === 'Open_Palm' && category.score >= .56 ? 'open'
              : category?.categoryName === 'Closed_Fist' && category.score >= .68 ? 'fist'
                : null
            if (gesture !== candidate) {
              candidate = gesture
              heldFrames = 0
            }
            heldFrames++
            if (!gesture && heldFrames >= 6) confirmed = null
            if (gesture && heldFrames >= 3 && gesture !== confirmed) {
              confirmed = gesture
              callback.current(gesture)
              setMessage(gesture === 'open' ? '张手已识别 · 照片散开' : '握拳已识别 · 照片聚拢')
            }
          } catch {
            stop('手势识别已停止，仍可用按钮切换。')
            return
          }
        }
        session.frame = requestAnimationFrame(scan)
      }

      session.frame = requestAnimationFrame(scan)
    } catch (error) {
      if (running.current === session) stop(cameraError(error))
    }
  }

  return (
    <>
      <button
        className="scene-button camera-button"
        type="button"
        aria-pressed={status !== 'off'}
        onClick={() => { if (running.current) stop(); else void enable() }}
      >
        <span className="camera-dot" aria-hidden="true" />
        {status === 'off' ? '开启手势' : status === 'starting' ? '取消开启' : '关闭手势'}
      </button>
      <video ref={video} className="gesture-video" muted playsInline aria-hidden="true" />
      {message && <span className="gesture-status" role="status">{message}</span>}
    </>
  )
}
