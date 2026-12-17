import { useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { createMusicPlayer, songNames, type MusicPlayback } from './music'
import { connectYouTubeClock } from './youtubeClock'
import { show } from './show'

const [christmasAudio] = Object.values(import.meta.glob<string>(
  './assets/music/all-i-want-for-christmas-is-you.{mp3,m4a,wav,aac}',
  { eager: true, query: '?url', import: 'default' },
))

const originals = [
  {
    title: 'Christmas List',
    artist: 'Anson Seabra',
    video: '6mxfDARV9yw',
    apple: 'https://music.apple.com/us/song/1655026598',
    bpm: 0,
  },
  {
    title: 'All I Want for Christmas Is You',
    artist: 'Mariah Carey',
    audio: christmasAudio,
    video: 'yXQViqx6GMY',
    apple: 'https://music.apple.com/us/song/1777295881',
    bpm: show.bpm,
    // Leave a little air before the second vocal entrance at 00:56.700.
    startAt: show.start,
    beatStart: show.beat,
  },
]
const fileIndex = songNames.length + originals.length

type MusicControlsProps = {
  playback: MutableRefObject<(() => MusicPlayback | null) | null>
  onOriginalVisible(open: boolean): void
  onFinale(): void
}

export default function MusicControls({ playback, onOriginalVisible, onFinale }: MusicControlsProps) {
  const [song, setSong] = useState(songNames.length + 1)
  const [status, setStatus] = useState<'paused' | 'loading' | 'playing' | 'unavailable'>('paused')
  const [showOriginal, setShowOriginal] = useState(false)
  const [localSong, setLocalSong] = useState<File>()
  const fileInput = useRef<HTMLInputElement>(null)
  const player = useRef<ReturnType<typeof createMusicPlayer> | null>(null)
  const recording = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const request = useRef(0)
  const recordingTrack = originals[song - songNames.length]
  const original = recordingTrack?.audio ? undefined : recordingTrack

  useEffect(() => () => {
    request.current++
    player.current?.destroy()
    player.current = null
  }, [])

  useEffect(() => {
    onOriginalVisible(showOriginal)
  }, [onOriginalVisible, showOriginal])

  useEffect(() => {
    const container = recording.current
    if (!original) {
      playback.current = () => {
        const sample = player.current?.playback()
        if (!sample || !recordingTrack?.audio) return sample ?? null
        return { ...sample, bpm: recordingTrack.bpm, beatStart: recordingTrack.beatStart }
      }
      return () => { playback.current = null }
    }
    if (!showOriginal || !container) return

    const frame = document.createElement('iframe')
    const params = new URLSearchParams({ playsinline: '1', rel: '0', enablejsapi: '1', origin: location.origin })
    if (original.startAt) {
      params.set('start', String(Math.floor(original.startAt)))
      params.set('end', String(Math.round(show.end)))
    }
    frame.src = `https://www.youtube-nocookie.com/embed/${original.video}?${params}`
    frame.title = `${original.title} 官方视频`
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.allow = 'encrypted-media; picture-in-picture; fullscreen'
    frame.allowFullscreen = true
    container.append(frame)
    const clock = connectYouTubeClock(frame)
    playback.current = () => {
      const seconds = clock.time()
      return seconds === null ? null : { seconds, bpm: original.bpm, beatStart: original.beatStart }
    }
    return () => {
      playback.current = null
      clock.dispose()
    }
  }, [original, playback, recordingTrack, showOriginal])

  async function play(index: number, file = localSong, preview = false) {
    const ticket = ++request.current
    player.current ??= createMusicPlayer()
    setStatus('loading')
    try {
      const audio = index === fileIndex ? file : originals[index - songNames.length]?.audio
      const start = originals[index - songNames.length]?.startAt
      await player.current.play(index, audio, start ? {
        start: preview ? show.preview : start, end: show.end, restart: preview,
        finish() { if (ticket === request.current) setStatus('paused') },
      } : undefined)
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
    const track = originals[index - songNames.length]
    if (track && !track.audio) {
      pause()
      setShowOriginal(true)
    } else {
      setShowOriginal(false)
      if (status === 'playing' || status === 'loading') void play(index)
    }
  }

  function chooseFile(file?: File) {
    if (!file) return
    setLocalSong(file)
    setSong(fileIndex)
    closeOriginal()
    void play(fileIndex, file)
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
          title={recordingTrack?.title ?? songNames[song] ?? localSong?.name}
          value={song}
          onChange={(event) => changeSong(Number(event.currentTarget.value))}
        >
          <optgroup label="本地器乐">
            {songNames.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </optgroup>
          <optgroup label="原唱">
            {originals.map(({ title }, index) => <option key={title} value={songNames.length + index}>{title}</option>)}
          </optgroup>
          {localSong && <option value={fileIndex}>{localSong.name}</option>}
        </select>
        {recordingTrack?.audio && (
          <button className="finale-play" type="button" disabled={status === 'loading'}
            onClick={() => { onFinale(); void play(song, undefined, true) }}>看结尾</button>
        )}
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
          <div ref={recording} />
          <div className="recording-links">
            <a href={`https://www.youtube.com/watch?v=${original.video}`} target="_blank" rel="noreferrer">在 YouTube 打开 ↗</a>
            <a href={original.apple} target="_blank" rel="noreferrer">Apple Music ↗</a>
            <button type="button" onClick={() => fileInput.current?.click()}>选本地音频</button>
          </div>
        </section>
      )}
      <input
        ref={fileInput}
        aria-label="选择本地音乐文件"
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.wav"
        hidden
        onChange={(event) => {
          chooseFile(event.currentTarget.files?.[0])
          event.currentTarget.value = ''
        }}
      />
    </div>
  )
}
