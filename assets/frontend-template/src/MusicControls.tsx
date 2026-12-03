import { useEffect, useRef, useState } from 'react'
import { createMusicPlayer, songNames } from './music'

const originals = [
  {
    title: 'Christmas List',
    artist: 'Anson Seabra',
    video: '6mxfDARV9yw',
    apple: 'https://music.apple.com/us/song/1655026598',
  },
  {
    title: 'All I Want for Christmas Is You',
    artist: 'Mariah Carey',
    video: 'yXQViqx6GMY',
    apple: 'https://music.apple.com/us/song/1777295881',
  },
]

export default function MusicControls() {
  const [song, setSong] = useState(0)
  const [status, setStatus] = useState<'paused' | 'loading' | 'playing' | 'unavailable'>('paused')
  const [showOriginal, setShowOriginal] = useState(false)
  const player = useRef<ReturnType<typeof createMusicPlayer> | null>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const request = useRef(0)
  const original = originals[song - songNames.length]

  useEffect(() => () => {
    request.current++
    player.current?.destroy()
    player.current = null
  }, [])

  async function play(index: number) {
    const ticket = ++request.current
    player.current ??= createMusicPlayer()
    setStatus('loading')
    try {
      await player.current.play(index)
      if (ticket === request.current) setStatus('playing')
    } catch {
      if (ticket === request.current) setStatus('unavailable')
    }
  }

  function pause() {
    request.current++
    player.current?.pause()
    setStatus('paused')
  }

  function changeSong(index: number) {
    setSong(index)
    if (index >= songNames.length) {
      pause()
      setShowOriginal(true)
    } else {
      setShowOriginal(false)
      if (status === 'playing' || status === 'loading') void play(index)
    }
  }

  function closeOriginal() {
    setShowOriginal(false)
    toggle.current?.focus({ preventScroll: true })
  }

  const toggleLabel = original
    ? showOriginal ? '关闭原唱播放器' : '打开原唱播放器'
    : status === 'playing' ? '暂停圣诞音乐' : '播放圣诞音乐'

  return (
    <div className="music-stage" role="group" aria-label="圣诞音乐">
      <div className="music-controls">
        <button
          ref={toggle}
          className="music-play"
          type="button"
          disabled={!original && status === 'loading'}
          aria-label={toggleLabel}
          aria-expanded={original ? showOriginal : undefined}
          aria-controls={original && showOriginal ? 'original-music-player' : undefined}
          onClick={() => {
            if (original) {
              setShowOriginal(!showOriginal)
            } else if (status === 'playing') {
              pause()
            } else {
              void play(song)
            }
          }}
        >
          <span aria-hidden="true">{original && showOriginal ? '×' : status === 'playing' ? 'Ⅱ' : '▶'}</span>
        </button>
        <select
          aria-label="切换圣诞歌曲"
          title={original?.title ?? songNames[song]}
          value={song}
          onChange={(event) => changeSong(Number(event.currentTarget.value))}
        >
          <optgroup label="本地器乐">
            {songNames.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </optgroup>
          <optgroup label="原唱">
            {originals.map(({ title }, index) => <option key={title} value={songNames.length + index}>{title}</option>)}
          </optgroup>
        </select>
        {status === 'unavailable' && <span className="music-error" role="status">音乐暂时无法播放</span>}
      </div>
      {original && showOriginal && (
        <section
          id="original-music-player"
          className="recording-panel"
          aria-label={`${original.title} 原唱播放器`}
          onKeyDown={(event) => { if (event.key === 'Escape') closeOriginal() }}
        >
          <div className="recording-heading">
            <div>
              <strong>{original.title}</strong>
              <small>{original.artist}</small>
            </div>
            <button className="music-play" type="button" aria-label="收起原唱播放面板" onClick={closeOriginal}>×</button>
          </div>
          <iframe
            key={original.video}
            src={`https://www.youtube-nocookie.com/embed/${original.video}?playsinline=1&rel=0`}
            title={`${original.title} 官方视频`}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
          <div className="recording-links">
            <a href={`https://www.youtube.com/watch?v=${original.video}`} target="_blank" rel="noreferrer">在 YouTube 打开 ↗</a>
            <a href={original.apple} target="_blank" rel="noreferrer">Apple Music ↗</a>
          </div>
        </section>
      )}
    </div>
  )
}
