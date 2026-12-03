export type Point = { x: number; y: number }

export const starAnchors = [
  [0, -1.04], [-0.15, -0.67], [0.16, -0.65],
  [-0.27, -0.40], [0.01, -0.44], [0.27, -0.39],
  [-0.38, -0.13], [-0.125, -0.17], [0.125, -0.11], [0.38, -0.16],
  [-0.53, 0.11], [-0.27, 0.13], [0, 0.10], [0.27, 0.07], [0.53, 0.10],
  [-0.63, 0.34], [-0.41, 0.37], [-0.205, 0.34], [0, 0.37], [0.205, 0.32], [0.41, 0.35], [0.63, 0.32],
  [-0.80, 0.60], [-0.60, 0.62], [-0.40, 0.59], [-0.20, 0.63], [0, 0.60], [0.20, 0.63], [0.40, 0.59], [0.60, 0.61], [0.80, 0.58],
  [0, 0.86],
].map(([x, y]) => ({ x, y }))

export const brightStars = new Set([0, 2, 3, 5, 7, 9, 10, 12, 14, 16, 19, 21, 22, 25, 27, 30])

export function randomGenerator(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const boughs = [
  { top: -0.98, bottom: -0.52, width: 0.25, count: 83 },
  { top: -0.71, bottom: -0.28, width: 0.40, count: 112 },
  { top: -0.48, bottom: -0.02, width: 0.53, count: 130 },
  { top: -0.24, bottom: 0.22, width: 0.66, count: 151 },
  { top: -0.02, bottom: 0.46, width: 0.80, count: 170 },
  { top: 0.21, bottom: 0.70, width: 0.96, count: 200 },
]

export const garlands = boughs.map(({ bottom, width }, index) => ({
  center: bottom - 0.09,
  width: width * 0.94,
  tilt: index % 2 === 0 ? 0.039 : -0.039,
}))

export function garlandPoint(garland: (typeof garlands)[number], along: number) {
  return {
    x: along * garland.width,
    y: garland.center + (1 - along ** 2) * 0.071 + along * garland.tilt,
  }
}

const random = randomGenerator(261225)
const palette = ['#9cc6d3', '#a5d5cf', '#84b5bd', '#d9e8d6', '#f9dda5', '#e6bfc2']
const garlandColor = ['#ffe0a4', '#f0b883', '#fff0c6']

function starlight(x: number, y: number, color: string, opacity: number, size: number) {
  return { x, y, color, opacity, size, phase: random() * 2 * Math.PI }
}

export const treeDust = [
  ...boughs.flatMap(({ top, bottom, width, count }) =>
    Array.from({ length: count }, () => {
      const depth = random() ** 0.7
      const along = random() * 2 - 1
      const x = along * width * depth ** 0.92
      const y = top + (bottom - top) * depth - Math.abs(along) ** 1.4 * 0.075 * depth
      const paletteIndex = Math.floor(random() * palette.length)
      return starlight(x, y, palette[paletteIndex], 0.19 + random() ** 1.2 * 0.65, 0.34 + random() ** 2.4 * 1.22)
    }),
  ),
  ...garlands.flatMap((garland, tier) => {
    const points = 19 + tier * 4
    return Array.from({ length: points }, (_, index) => {
      const { x, y } = garlandPoint(garland, index * 2 / (points - 1) - 1)
      return starlight(x + (random() - 0.5) * 0.035, y + (random() - 0.5) * 0.035, garlandColor[index % 3], 0.35 + random() * 0.55, 0.55 + random() ** 2 * 1.1)
    })
  }),
  ...Array.from({ length: 66 }, () => starlight(
    (random() - 0.5) * 0.16,
    0.72 + random() * 0.19,
    garlandColor[Math.floor(random() * garlandColor.length)],
    0.21 + random() * 0.45,
    0.38 + random() * 0.7,
  )),
]
