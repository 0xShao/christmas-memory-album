import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { mountStarfield } from './starfield'
import type { AlbumScene } from './scene3d/renderer'
import { brightStars, starAnchors } from './tree'
import type { Point } from './tree'
import { albumPhotos, usePhotoLibrary } from './photoStorage'
import MusicControls from './MusicControls'
import type { MusicPlayback } from './music'
import PhotoEditor from './PhotoEditor'
import CameraGestures from './CameraGestures'
import './App.css'

const formatNumber = (value: number) => String(value).padStart(2, '0')
const photoSparks = Array.from({ length: 24 }, (_, index) => {
  const angle = index * 2.39996
  const radius = 44 + index % 7 * 16
  return {
    '--spark-x': `${Math.cos(angle) * radius}px`,
    '--spark-y': `${Math.sin(angle) * radius}px`,
    '--spark-color': ['#ffe2a2', '#fffded', '#f0aac4', '#c1d7ff'][index % 4],
    '--spark-delay': `${index % 5 * 9}ms`,
  } as CSSProperties
})

export default function App() {
  const scene = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const canvas3d = useRef<HTMLCanvasElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const starfield = useRef<AlbumScene | null>(null)
  const playback = useRef<(() => MusicPlayback | null) | null>(null)
  const sceneState = useRef({ scattered: false, interacted: false, playerOpen: false })
  const openingTimer = useRef<number | null>(null)
  const advanceTicket = useRef({ id: 0 })
  const opener = useRef<HTMLElement | null>(null)
  const [opened, setOpened] = useState<Set<number>>(() => new Set())
  const [gift, setGift] = useState<Point | null>(null)
  const [photo, setPhoto] = useState<number | null>(null)
  const [advancing, setAdvancing] = useState(false)
  const [photoFailed, setPhotoFailed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [lastPhoto, setLastPhoto] = useState(0)
  const [scattered, setScattered] = useState(false)
  const { photos, replacePhoto } = usePhotoLibrary()
  const photoSources = useMemo(() => albumPhotos.map((url, index) => photos.get(index)?.url ?? url), [photos])
  const sourcesRef = useRef(photoSources)
  const photoAt = (index: number) => photoSources[index]

  useEffect(() => {
    const host = scene.current
    const surface = canvas.current
    const webgl = canvas3d.current
    if (!host || !surface || !webgl) return

    const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('.photo-star'))
    let active = true
    let field: AlbumScene | null = mountStarfield(host, surface, buttons)
    starfield.current = field
    const advance = advanceTicket.current
    const state = sceneState.current

    function restoreFallback() {
      if (!active || !host || !surface) return
      field?.destroy()
      field = mountStarfield(host, surface, buttons)
      starfield.current = field
      field?.finishIntro()
      field?.spreadPhotos(state.scattered)
    }

    if (typeof WebGL2RenderingContext !== 'undefined') {
      void import('./scene3d/renderer').then(({ mountThreeAlbum }) => {
        if (!active) return
        field?.destroy()
        field = null
        try {
          field = mountThreeAlbum(host, webgl, buttons, sourcesRef.current, () => playback.current?.() ?? null, restoreFallback)
          starfield.current = field
          field.setPlayerOpen?.(state.playerOpen)
          if (state.interacted) field.finishIntro()
          if (state.scattered) field.spreadPhotos(true)
        } catch {
          restoreFallback()
        }
      }).catch(() => undefined)
    }
    return () => {
      active = false
      advance.id++
      field?.destroy()
      starfield.current = null
      if (openingTimer.current !== null) {
        window.clearTimeout(openingTimer.current)
        openingTimer.current = null
      }
    }
  }, [])

  useEffect(() => {
    sourcesRef.current = photoSources
    starfield.current?.setPhotoSources?.(photoSources)
  }, [photoSources])

  useLayoutEffect(() => {
    starfield.current?.spreadPhotos(scattered)
  }, [scattered])

  const layoutForPlayer = useCallback((open: boolean) => {
    sceneState.current.playerOpen = open
    starfield.current?.setPlayerOpen?.(open)
  }, [])

  useEffect(() => {
    if (photo !== null && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [photo])

  function revealPhoto(index: number) {
    setPhotoFailed(false)
    setOpened((previous) => previous.has(index) ? previous : new Set(previous).add(index))
    setLastPhoto(index)
    setPhoto(index)
  }

  function openStar(index: number, trigger: HTMLElement) {
    if (openingTimer.current !== null || photo !== null) return

    sceneState.current.interacted = true
    opener.current = trigger
    const field = starfield.current
    field?.finishIntro()
    const button = scene.current?.querySelectorAll('.photo-star')[index]
    const starBounds = button?.getBoundingClientRect()
    const sceneBounds = scene.current?.getBoundingClientRect()
    const origin = field?.position(index) ?? (
      starBounds && sceneBounds
        ? { x: starBounds.left + starBounds.width / 2 - sceneBounds.left, y: starBounds.top + starBounds.height / 2 - sceneBounds.top }
        : null
    )

    const reveal = () => {
      openingTimer.current = null
      setGift(null)
      revealPhoto(index)
    }

    if (origin && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const image = new Image()
      image.src = photoAt(index)
      field?.burst(origin)
      setGift(origin)
      openingTimer.current = window.setTimeout(reveal, 640)
    } else {
      reveal()
    }
  }

  async function advancePhoto() {
    if (photo === null || advancing) return

    const next = (photo + 1) % albumPhotos.length
    const ticket = ++advanceTicket.current.id
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setAdvancing(true)

    if (!reduced) {
      const field = starfield.current
      const origin = field?.position(next)
      if (origin) field?.burst(origin)
    }

    const image = new Image()
    image.src = photoAt(next)
    await Promise.all([
      image.decode().catch(() => undefined),
      reduced ? undefined : new Promise<void>((resolve) => window.setTimeout(resolve, 365)),
    ])

    if (ticket !== advanceTicket.current.id) return
    revealPhoto(next)
    setAdvancing(false)
  }

  function closePhoto() {
    advanceTicket.current.id++
    setAdvancing(false)
    setPhoto(null)
    dialog.current?.close()
    opener.current?.focus({ preventScroll: true })
  }

  const nextStar = albumPhotos.findIndex((_, index) => !opened.has(index))

  function switchScene(open: boolean) {
    if (!open) starfield.current?.holdTree?.()
    sceneState.current.scattered = open
    sceneState.current.interacted = true
    setScattered(open)
  }

  function replayScene() {
    sceneState.current.scattered = false
    sceneState.current.interacted = false
    setScattered(false)
    starfield.current?.replay()
  }

  return (
    <main className="night" ref={scene} data-scene={scattered ? 'galaxy' : 'tree'}>
      <canvas className="sky" ref={canvas} aria-hidden="true" />
      <canvas className="sky3d" ref={canvas3d} aria-hidden="true" />

      <header className="frame-header">
        <div className="wordmark"><span className="brand-star" aria-hidden="true">✦</span> 星夜手记</div>
        <div className="header-tools">
          <button className="replay-button" type="button" onClick={replayScene}>重播开场</button>
          <div className="progress" aria-live="polite" aria-atomic="true">
            <span>已点亮 <strong>{formatNumber(opened.size)}</strong> / {albumPhotos.length}</span>
            <span className="progress-track" aria-hidden="true">
              <span style={{ width: `${100 * opened.size / albumPhotos.length}%` }} />
            </span>
          </div>
        </div>
      </header>

      <section className="intro" aria-labelledby="page-title">
        <div className="intro-flourish" aria-hidden="true"><span />✦</div>
        <h1 id="page-title">把回忆<br /><em>藏进星光</em></h1>
        <p>每一颗发光的星，都藏着一份照片礼物。</p>
        <div className="intro-actions">
          <button className="light-button" type="button" onClick={(event) => openStar(Math.max(nextStar, 0), event.currentTarget)}>
            <span aria-hidden="true">✦</span>
            {nextStar === -1 ? '重温星光' : '点亮一颗星'}
            <span className="button-arrow" aria-hidden="true">↗</span>
          </button>
          <button className="scene-button" type="button" aria-pressed={scattered} onClick={() => switchScene(!scattered)}>
            {scattered ? '聚成圣诞树' : '展开星空'}
          </button>
          <CameraGestures onGesture={(gesture) => switchScene(gesture === 'open')} />
        </div>
      </section>

      <div className="stars">
        {starAnchors.map((anchor, index) => (
          <button
            aria-label={`点亮第 ${index + 1} 颗星`}
            className={`photo-star${index === 0 ? ' photo-star--hero' : ''}${brightStars.has(index) ? ' photo-star--bright' : ''}`}
            data-visited={opened.has(index) || undefined}
            key={index}
            onClick={(event) => openStar(index, event.currentTarget)}
            style={{
              '--star-x': anchor.x,
              '--star-y': anchor.y,
              '--card-tilt': `${(index % 2 === 0 ? -1 : 1) * (4 + index % 6)}deg`,
              '--card-scale': index === 0 ? 1.18 : .74 + (index * 7 % 5) * .072,
            } as CSSProperties}
            type="button"
          >
            <span className="orbit-photo" aria-hidden="true">
              <img src={photoAt(index)} alt="" decoding="async" loading="lazy" draggable={false} />
            </span>
          </button>
        ))}
      </div>

      <footer className="frame-footer">
        <div className="guide-list">
          <div className="guide guide--mouse"><span className="pointer-icon" aria-hidden="true" />
            <span className="guide-2d">移动鼠标，聚拢星光</span>
            <span className="guide-3d">拖动旋转圣诞树</span>
          </div>
          <div className="guide"><span className="gift-icon" aria-hidden="true" /> <span className="guide-click">点击</span><span className="guide-tap">轻点</span>亮星，拆开礼物</div>
        </div>
        <MusicControls playback={playback} onOriginalVisible={layoutForPlayer} onFinale={() => {
          starfield.current?.finishIntro()
          if (scattered) switchScene(false)
        }} />
        <button className="replace-button" type="button" onClick={() => setEditing(true)}>替换照片</button>
      </footer>

      {gift && (
        <div className="opening-gift" aria-hidden="true" style={{ left: gift.x, top: gift.y }}>
          <span className="opening-gift__box" />
          <span className="opening-gift__lid" />
        </div>
      )}

      <dialog
        aria-labelledby="photo-title"
        className="photo-dialog"
        ref={dialog}
        onCancel={(event) => {
          event.preventDefault()
          closePhoto()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closePhoto()
        }}
      >
        {photo !== null && (
          <article className="photo-card">
            <div className="photo-card__heading">
              <div>
                <p className="photo-number" aria-live="polite">第 {formatNumber(photo + 1)} 颗星</p>
                <h2 id="photo-title">星光礼物</h2>
              </div>
              <button className="close-button" type="button" aria-label="关闭照片" onClick={closePhoto}>×</button>
            </div>
            <div className={`photo-frame${advancing ? ' photo-frame--advancing' : ''}`}>
              {photoFailed
                ? <p role="status">这份照片暂时无法加载。</p>
                : <img key={photo} src={photoAt(photo)} alt={`第 ${photo + 1} 颗星的照片`} onError={() => setPhotoFailed(true)} />}
              {advancing && (
                <div className="photo-sparks" aria-hidden="true">
                  {photoSparks.map((style, index) => <span key={index} style={style} />)}
                </div>
              )}
            </div>
            <div className="photo-card__actions">
              <button className="return-button" type="button" onClick={closePhoto}>
                返回星空
              </button>
              <button className="return-button next-photo-button" type="button" aria-disabled={advancing} onClick={() => void advancePhoto()}>
                点亮下一颗 <span aria-hidden="true">✦</span>
              </button>
            </div>
          </article>
        )}
      </dialog>
      {editing && (
        <PhotoEditor
          initialIndex={lastPhoto}
          photoAt={photoAt}
          photoName={(index) => photos.get(index)?.name}
          onReplace={replacePhoto}
          onClose={() => setEditing(false)}
        />
      )}
    </main>
  )
}
