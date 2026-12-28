/** How long each spoken sentence takes, in seconds. Written by video/voice.py. Empty means no voice. */
export const VOICE: Record<string, number[]> = {
  intro: [1.72, 3.29],
  scattered: [1.74, 1.28, 1.11, 3.75, 1.52],
  real: [1.46, 2.31, 3.92, 1.19],
  explore: [0.82, 1.91, 1.59, 2.08, 2.87],
  land: [1.19, 3.22, 2.2],
  parts: [2.75, 1.39, 2.3, 2.24, 1.76, 2.07, 2.54, 2.24, 2.09, 1.97, 1.78, 1.5, 1.86, 2.23],
  check: [2.35, 3.52, 1.83],
  grow: [1.57, 2.5, 3.08, 5.09],
  end: [1.9, 1.57],
}
