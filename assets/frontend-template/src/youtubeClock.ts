type Player = {
  getCurrentTime(): number
  getPlaybackRate(): number
  getPlayerState(): number
  pauseVideo(): void
  destroy(): void
}

type YouTube = {
  Player: new (frame: HTMLIFrameElement, config: {
    events: {
      onReady(event: { target: Player }): void
      onStateChange(event: { target: Player }): void
      onError(): void
    }
  }) => Player
}

const provider = window as Window & { YT?: YouTube; onYouTubeIframeAPIReady?: () => void }
let pending: Promise<YouTube> | undefined

function loadYouTube() {
  if (provider.YT?.Player) return Promise.resolve(provider.YT)
  pending ??= new Promise<YouTube>((resolve, reject) => {
    const previous = provider.onYouTubeIframeAPIReady
    provider.onYouTubeIframeAPIReady = () => {
      provider.onYouTubeIframeAPIReady = previous
      if (provider.YT?.Player) resolve(provider.YT)
      else reject(new Error('YouTube Player API unavailable'))
      previous?.()
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      provider.onYouTubeIframeAPIReady = previous
      script.remove()
      reject(new Error('YouTube Player API unavailable'))
    }
    document.head.append(script)
  }).catch((error: unknown) => {
    pending = undefined
    throw error
  })
  return pending
}

export function connectYouTubeClock(frame: HTMLIFrameElement) {
  let disposed = false
  let player: Player | undefined
  let poll: number | undefined
  let sample: { seconds: number; rate: number; measuredAt: number } | null = null

  function measure(target: Player) {
    if (disposed) return
    const seconds = target.getCurrentTime()
    sample = target.getPlayerState() === 1 && Number.isFinite(seconds)
      ? { seconds, rate: target.getPlaybackRate() || 1, measuredAt: performance.now() }
      : null
  }

  function visibility() {
    if (document.hidden) {
      sample = null
      player?.pauseVideo()
    }
  }

  void loadYouTube().then((api) => {
    if (disposed) return
    player = new api.Player(frame, {
      events: {
        onReady({ target }) {
          if (disposed) return
          measure(target)
          poll = window.setInterval(() => measure(target), 120)
        },
        onStateChange({ target }) { measure(target) },
        onError() { sample = null },
      },
    })
    document.addEventListener('visibilitychange', visibility)
  }).catch(() => undefined)

  return {
    time() {
      return sample && !document.hidden
        ? sample.seconds + Math.min(.24, (performance.now() - sample.measuredAt) / 1000) * sample.rate
        : null
    },
    dispose() {
      disposed = true
      document.removeEventListener('visibilitychange', visibility)
      window.clearInterval(poll)
      player?.destroy()
      frame.remove()
    },
  }
}
