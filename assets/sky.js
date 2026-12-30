// ABOUTME: Where north, the pole star, Cassiopeia, and the moon are, and how the stars turn.
// ABOUTME: Pure functions shared by the renderer and the tests.
import { restingCamera, lensScale, onScreen } from './camera.js'

const RAD = Math.PI / 180
/** Bearing of north, from -z toward +x. With it the dawn sun rises almost due east. */
export const NORTH = -27.8 * RAD
/** Latitude of Niigata and Kanto, which is also the height of the pole star. */
export const LATITUDE = 37 * RAD
/** The moon stands in the northeast by east, low over the far ridge. */
export const MOON = direction(23.4 * RAD, 12 * RAD)
/** Sidereal time at the start (an evening in late August), and a turn too slow to notice. */
const SIDEREAL = 18.3 * 15 * RAD
const TURN = 0.0004

export function direction(bearing, height) {
  return [Math.sin(bearing) * Math.cos(height), Math.sin(height), -Math.cos(bearing) * Math.cos(height)]
}

/** Height of the pole star: 37 degrees, or the nearest height that the last scene can show. */
export function poleHeight(aspect, shiftY, top = 0.78) {
  const { eye, at, lens } = restingCamera(4, aspect), scale = lensScale(lens, aspect)
  for (let h = LATITUDE; h > 8 * RAD; h -= 0.1 * RAD) {
    const [, y, w] = onScreen(direction(NORTH, h), eye, at, scale, [0, shiftY])
    if (w > 0 && y <= top) return h
  }
  return 8 * RAD
}

/** Column-major matrix from world directions to the equatorial frame, whose y axis is the pole. */
export function skyMatrix(height, time) {
  const pole = direction(NORTH, height), up = direction(NORTH + Math.PI, Math.PI / 2 - height)
  const east = [Math.cos(NORTH), 0, Math.sin(NORTH)], a = SIDEREAL + time * TURN
  const x = up.map((v, i) => Math.cos(a) * v - Math.sin(a) * east[i]), z = up.map((v, i) => Math.sin(a) * v + Math.cos(a) * east[i])
  return new Float32Array([0, 1, 2].flatMap((i) => [x[i], pole[i], z[i]]))
}

/** Equatorial direction from right ascension in hours and declination in degrees. */
export const star = (ra, dec) => [Math.cos(dec * RAD) * Math.cos(ra * 15 * RAD), Math.sin(dec * RAD), Math.cos(dec * RAD) * Math.sin(ra * 15 * RAD)]
/** Cassiopeia: Caph, Schedar, Gamma, Ruchbah, Segin, with relative brightness. */
export const CASSIOPEIA = [[0.153, 59.15, 0.9], [0.675, 56.54, 0.95], [0.945, 60.72, 0.92], [1.43, 60.24, 0.72], [1.907, 63.67, 0.5]]
