type Song = {
  name: string
  tempo: number
  bars: [chord: string, melody: string][]
}

const songs: Song[] = [
  {
    name: '铃儿响叮当',
    tempo: 124,
    bars: [
      ['C3 E4 G4', 'E5 E5 E5:2'],
      ['C3 E4 G4', 'E5 E5 E5:2'],
      ['C3 E4 G4', 'E5 G5 C5 D5'],
      ['C3 E4 G4', 'E5:3 -'],
      ['F3 A3 C4', 'F5 F5 F5 F5'],
      ['C3 E4 G4', 'F5 E5 E5 E5:0.5 E5:0.5'],
      ['G3 B3 D4', 'E5 D5 D5 E5'],
      ['G3 B3 D4', 'D5:2 G5:2'],
      ['C3 E4 G4', 'E5 E5 E5:2'],
      ['C3 E4 G4', 'E5 E5 E5:2'],
      ['C3 E4 G4', 'E5 G5 C5 D5'],
      ['C3 E4 G4', 'E5:3 -'],
      ['F3 A3 C4', 'F5 F5 F5 F5'],
      ['C3 E4 G4', 'F5 E5 E5 E5:0.5 E5:0.5'],
      ['G3 B3 D4', 'G5 G5 F5 D5'],
      ['C3 E4 G4', 'C5:3 -'],
    ],
  },
  {
    name: '平安夜',
    tempo: 89,
    bars: [
      ['C3 G3 E4', 'G4:1.5 A4:0.5 G4'],
      ['C3 G3 E4', 'E4:3'],
      ['C3 G3 E4', 'G4:1.5 A4:0.5 G4'],
      ['C3 G3 E4', 'E4:3'],
      ['G3 B3 D4', 'D5:2 D5'],
      ['G3 B3 D4', 'B4:3'],
      ['C3 G3 E4', 'C5:2 C5'],
      ['C3 G3 E4', 'G4:3'],
      ['F3 A3 C4', 'A4:2 A4'],
      ['F3 A3 C4', 'C5:1.5 B4:0.5 A4'],
      ['C3 G3 E4', 'G4:1.5 A4:0.5 G4'],
      ['C3 G3 E4', 'E4:3'],
      ['F3 A3 C4', 'A4:2 A4'],
      ['F3 A3 C4', 'C5:1.5 B4:0.5 A4'],
      ['C3 G3 E4', 'G4:1.5 A4:0.5 G4'],
      ['C3 G3 E4', 'E4:3'],
      ['G3 B3 D4', 'D5:2 D5'],
      ['G3 B3 D4', 'F5:1.5 D5:0.5 B4'],
      ['C3 G3 E4', 'C5:3'],
      ['C3 G3 E4', 'E5:3'],
      ['C3 G3 E4', 'C5 G4 E4'],
      ['G3 B3 D4', 'G4:1.5 F4:0.5 D4'],
      ['C3 G3 E4', 'C4:3 -:0.4'],
    ],
  },
  {
    name: '祝你圣诞快乐',
    tempo: 126,
    bars: [
      ['', 'G4'],
      ['C3 E4 G4', 'C5 C5:0.5 D5:0.5 C5:0.5 B4:0.5'],
      ['F3 A3 C4', 'A4 A4 A4'],
      ['D3 F4 A4', 'D5 D5:0.5 E5:0.5 D5:0.5 C5:0.5'],
      ['G3 B3 D4', 'B4 G4 G4'],
      ['E3 G3 B3', 'E5 E5:0.5 F5:0.5 E5:0.5 D5:0.5'],
      ['A3 C4 E4', 'C5 A4 G4:0.5 G4:0.5'],
      ['G3 B3 D4', 'A4 D5 B4'],
      ['C3 E4 G4', 'C5:2 G4'],
      ['C3 E4 G4', 'C5 C5 C5'],
      ['G3 B3 D4', 'B4:2 B4'],
      ['F3 A3 C4', 'C5 B4 A4'],
      ['G3 B3 D4', 'G4:2 D5'],
      ['C3 E4 G4', 'E5 D5 C5'],
      ['G3 B3 D4', 'G5 G4 G4:0.5 G4:0.5'],
      ['G3 B3 D4', 'A4 D5 B4'],
      ['C3 E4 G4', 'C5:2.5 -:0.5'],
    ],
  },
]

export const songNames = songs.map((song) => song.name)

export type MusicPlayback = {
  seconds: number
  bpm: number
  beatStart?: number
  bass?: number
  melody?: number
}

const pitch = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

function frequency(note: string) {
  const midi = (Number(note[1]) + 1) * 12 + pitch[note[0] as keyof typeof pitch]
  return 440 * 2 ** ((midi - 69) / 12)
}

function arrange(context: AudioContext, song: Song) {
  const beat = 60 / song.tempo
  const sampleRate = 22050
  const bars = song.bars.map(([chord, melody]) => ({
    chord: chord ? chord.split(' ') : [],
    notes: melody.split(' ').map((token) => {
      const [note, length = '1'] = token.split(':')
      return { note, duration: Number(length) * beat }
    }),
  }))
  const length = bars.reduce((total, bar) => total + bar.notes.reduce((time, note) => time + note.duration, 0), 0)
  const buffer = context.createBuffer(1, Math.ceil(length * sampleRate), sampleRate)
  const samples = buffer.getChannelData(0)

  function strike(note: string, start: number, duration: number, volume: number, bell: boolean) {
    const first = Math.floor(start * sampleRate)
    const count = Math.min(samples.length - first, Math.ceil((duration + (bell ? 0.30 : 0.48)) * sampleRate))
    const step = frequency(note) * 2 * Math.PI / sampleRate

    for (let index = 0; index < count; index++) {
      const time = index / sampleRate
      const envelope = Math.min(1, time / (bell ? 0.008 : 0.032))
        * Math.exp(-time * (bell ? 3.3 : 1.5))
        * Math.min(1, (count - index) / (sampleRate * 0.12))
      const phase = step * index
      let wave = Math.sin(phase) + 0.14 * Math.sin(phase * 2)
      if (bell) wave += 0.22 * Math.sin(phase * 2.996) * Math.exp(-time * 7)
      samples[first + index] += wave * envelope * volume
    }
  }

  let start = 0
  for (const bar of bars) {
    const duration = bar.notes.reduce((total, note) => total + note.duration, 0)
    bar.chord.forEach((note, index) => {
      strike(note, start + index * beat * 0.20, duration * 0.72, index === 0 ? 0.105 : 0.063, false)
      if (index > 0 && duration >= beat * 3) strike(note, start + duration * 0.53 + index * 0.04, beat * 0.7, 0.045, true)
    })
    for (const { note, duration: noteLength } of bar.notes) {
      if (note !== '-') strike(note, start, noteLength * 0.82, 0.34, true)
      start += noteLength
    }
  }

  return buffer
}

type Excerpt = { start: number; end: number; restart: boolean; finish(): void }

export function createMusicPlayer() {
  let context: AudioContext | null = null
  let bus: GainNode | null = null
  let source: AudioBufferSourceNode | null = null
  let fileAudio: HTMLAudioElement | null = null
  let fileSource: MediaElementAudioSourceNode | null = null
  let fileGain: GainNode | null = null
  let cutoff: number | undefined
  let finalFrame: MusicPlayback | null = null
  let selectedFile: File | string | null = null
  let analyser: AnalyserNode | null = null
  const spectrum = new Uint8Array(512)
  let current = -1
  let position = 0
  let started = 0
  let generation = 0
  const buffers = new Map<number, AudioBuffer>()

  function stop() {
    window.clearInterval(cutoff)
    if (fileAudio) fileAudio.onended = fileAudio.ontimeupdate = fileAudio.onloadedmetadata = null
    fileAudio?.pause()
    source?.stop()
    source?.disconnect()
    source = null
  }

  function releaseFile() {
    if (!fileAudio) return
    fileAudio.pause()
    fileSource?.disconnect()
    fileGain?.disconnect()
    fileGain = null
    if (selectedFile instanceof File) URL.revokeObjectURL(fileAudio.src)
    fileAudio.removeAttribute('src')
    fileAudio.load()
    fileAudio = null
    fileSource = null
    selectedFile = null
  }

  function bandLevel(low: number, high: number, frequencyPerBin: number) {
    const first = Math.max(1, Math.floor(low / frequencyPerBin))
    const last = Math.min(spectrum.length, Math.ceil(high / frequencyPerBin))
    let sum = 0
    for (let bin = first; bin < last; bin++) sum += spectrum[bin] ** 2
    return Math.sqrt(sum / (last - first)) / 255
  }

  return {
    async play(index: number, file?: File | string, clip?: Excerpt) {
      const ticket = ++generation
      finalFrame = null
      if (!context) {
        context = new AudioContext()
        bus = context.createGain()
        bus.gain.value = 0.32
        analyser = context.createAnalyser()
        analyser.fftSize = spectrum.length * 2
        analyser.smoothingTimeConstant = .65
        bus.connect(analyser)
        analyser.connect(context.destination)
      }
      const resumed = context.resume()
      if (file && analyser) {
        stop()
        const switching = current !== index
        if (file !== selectedFile || !fileAudio) {
          releaseFile()
          selectedFile = file
          fileAudio = new Audio(typeof file === 'string' ? file : URL.createObjectURL(file))
          fileSource = context.createMediaElementSource(fileAudio)
          fileGain = context.createGain()
          fileSource.connect(fileGain).connect(analyser)
        }
        const audio = fileAudio
        audio.loop = !clip
        if (clip && fileGain) {
          const gain = fileGain.gain
          const ctx = context
          gain.cancelScheduledValues(ctx.currentTime)
          gain.setValueAtTime(1, ctx.currentTime)
          const cue = () => { audio.currentTime = audio.duration <= clip.start ? 0 : clip.start }
          if (clip.restart || switching || audio.ended || audio.currentTime >= clip.end) {
            cue()
            if (!audio.readyState) audio.onloadedmetadata = cue
          }
          const check = () => {
            if (ticket !== generation || audio !== fileAudio) return
            const left = clip.end - audio.currentTime
            if (left < 1.2) gain.setTargetAtTime(Math.max(0, left / 1.2) ** 2, ctx.currentTime, .025)
            if (left > 0 && !audio.ended) return
            stop()
            current = -1
            // The renderer may have been throttled or hidden on the last beat.
            finalFrame = { seconds: clip.end, bpm: 0, bass: 0, melody: 0 }
            clip.finish()
          }
          audio.onended = audio.ontimeupdate = check
          cutoff = window.setInterval(check, 50)
          check()
        }
        current = index
        try {
          await Promise.all([resumed, fileAudio.play()])
        } catch (error) {
          if (generation === ticket) stop()
          throw error
        }
        return
      }
      await resumed
      if (generation !== ticket || !context || !bus) return

      stop()
      if (current !== index) position = 0
      current = index
      let buffer = buffers.get(index)
      if (!buffer) {
        buffer = arrange(context, songs[index])
        buffers.set(index, buffer)
      }
      source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.connect(bus)
      started = context.currentTime
      source.start(0, position)
    },

    pause() {
      generation++
      if (context && source?.buffer) position = (position + context.currentTime - started) % source.buffer.duration
      stop()
    },

    playback(): MusicPlayback | null {
      if (finalFrame) {
        const sample = finalFrame
        finalFrame = null
        return sample
      }
      if (context?.state !== 'running' || !analyser) return null
      const filePlaying = fileAudio && !fileAudio.paused && fileAudio.readyState >= 2
      if (!source?.buffer && !filePlaying) return null
      analyser.getByteFrequencyData(spectrum)
      const frequencyPerBin = context.sampleRate / analyser.fftSize
      return {
        seconds: source?.buffer ? (position + context.currentTime - started) % source.buffer.duration : fileAudio!.currentTime,
        bpm: songs[current]?.tempo ?? 0,
        bass: bandLevel(45, 180, frequencyPerBin),
        melody: bandLevel(260, 1900, frequencyPerBin),
      }
    },

    destroy() {
      generation++
      stop()
      releaseFile()
      analyser?.disconnect()
      analyser = null
      void context?.close().catch(() => undefined)
      context = null
      bus = null
    },
  }
}
