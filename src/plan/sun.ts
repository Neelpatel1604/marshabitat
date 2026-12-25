/**
 * Sunlight on Mars for any latitude, season and dustiness.
 * Method and light table from Appelbaum and Flood, "Solar Radiation on Mars", NASA TM 102299 (1989).
 */
const RAD = Math.PI / 180
/** Hours in a Mars day. */
export const SOL = 24.65

const ANGLES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 85]
/** Share of light that gets down to the ground, by dustiness (first number) and the sun's angle from overhead. */
const LIGHT: [number, number[]][] = [
  [0.1, [0.885, 0.883, 0.882, 0.880, 0.876, 0.870, 0.857, 0.830, 0.755, 0.635]],
  [0.5, [0.810, 0.810, 0.802, 0.796, 0.778, 0.752, 0.708, 0.628, 0.452, 0.342]],
  [1, [0.732, 0.725, 0.717, 0.700, 0.670, 0.628, 0.560, 0.455, 0.317, 0.252]],
  [1.5, [0.651, 0.646, 0.633, 0.612, 0.580, 0.530, 0.460, 0.362, 0.251, 0.202]],
  [2, [0.582, 0.573, 0.558, 0.537, 0.500, 0.448, 0.378, 0.293, 0.208, 0.170]],
  [3, [0.460, 0.450, 0.434, 0.414, 0.376, 0.330, 0.273, 0.206, 0.150, 0.128]],
  [3.5, [0.411, 0.400, 0.387, 0.367, 0.333, 0.290, 0.240, 0.180, 0.132, 0.110]],
  [5, [0.294, 0.286, 0.275, 0.258, 0.230, 0.203, 0.166, 0.130, 0.094, 0.080]],
  [6, [0.228, 0.223, 0.215, 0.200, 0.178, 0.153, 0.130, 0.103, 0.080, 0.068]],
]
const between = (list: number[], v: number) => {
  let i = 0
  while (i < list.length - 2 && list[i + 1] < v) i++
  return [i, Math.min(1, Math.max(0, (v - list[i]) / (list[i + 1] - list[i])))] as const
}
function share(dust: number, angle: number) {
  const [i, a] = between(LIGHT.map((r) => r[0]), dust), [j, b] = between(ANGLES, angle)
  const row = (k: number) => LIGHT[k][1][j] * (1 - b) + LIGHT[k][1][j + 1] * b
  return row(i) * (1 - a) + row(i + 1) * a
}

export interface Day {
  /** Energy on level ground, and on a surface tilted towards the equator, in kWh per m² per Mars day. */
  flat: number
  tilted: number
  /** Hours from sunset to sunrise. */
  dark: number
}

/** season is in degrees round the orbit: 90 is midsummer in the north, 270 midwinter. */
export function day(lat: number, season: number, dust: number, tilt = 0): Day {
  const down = Math.asin(Math.sin(24.936 * RAD) * Math.sin(season * RAD)), la = lat * RAD
  const e = 0.093377, beam = 590 * ((1 + e * Math.cos((season - 248) * RAD)) / (1 - e * e)) ** 2
  const set = Math.acos(Math.min(1, Math.max(-1, -Math.tan(la) * Math.tan(down))))
  const to = la - Math.sign(lat || 1) * tilt * RAD, steps = 96
  let flat = 0, tilted = 0
  for (let k = 0; k < steps; k++) {
    const h = -set + (2 * set * (k + 0.5)) / steps
    const cos = Math.sin(la) * Math.sin(down) + Math.cos(la) * Math.cos(down) * Math.cos(h)
    if (cos <= 0) continue
    const all = (beam * cos * share(dust, Math.acos(cos) / RAD)) / 0.9
    const direct = Math.min(all, beam * cos * Math.exp(-dust / cos))
    const onto = Math.max(0, Math.sin(to) * Math.sin(down) + Math.cos(to) * Math.cos(down) * Math.cos(h))
    flat += all
    tilted += (direct * onto) / cos + ((all - direct) * (1 + Math.cos(tilt * RAD))) / 2
  }
  const hours = (set / Math.PI) * SOL, k = hours / steps / 1000
  return { flat: flat * k, tilted: tilted * k, dark: SOL - hours }
}

/** Seasons spread evenly in time. Mars moves slower when it is far from the sun, so they are not even in angle. */
export const YEAR = Array.from({ length: 24 }, (_, i) => {
  const e = 0.093377, m = ((i + 0.5) / 24) * 2 * Math.PI
  let x = m
  for (let k = 0; k < 6; k++) x = m + e * Math.sin(x)
  return (248 + (2 * Math.atan(Math.sqrt((1 + e) / (1 - e)) * Math.tan(x / 2))) / RAD + 360) % 360
})
