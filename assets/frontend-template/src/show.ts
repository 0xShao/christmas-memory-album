// Absolute seconds in the album recording. Keep the original audio file intact.
export const show = {
  start: 56.62, beat: 56.75, bpm: 150,
  preview: 136.2, gather: 142.35, launch: 145.5, landing: 148.55, end: 149.25,
} as const

export const gatherBeat = (show.gather - show.beat) * show.bpm / 60
