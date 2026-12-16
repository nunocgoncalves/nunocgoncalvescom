// Dimensions of the Steinway Model D (274 cm long, 157 cm wide) and the plan of its case.
// The rim outline and everything inside the case were measured off a straight-down studio
// photograph of a Model D (918 x 1600 px); `px` turns a point of that photograph into metres.
import * as THREE from 'three'
import { spline, v2, type P2 } from './shape'

/** Heights above the floor. */
export const RIM_TOP = 0.985
export const RIM_BOTTOM = 0.655
export const KEYBED_BOTTOM = 0.63
export const KEYBED_TOP = 0.672
export const KEY_TOP = 0.73
/** Half the width of the case. */
export const HALF = 0.785
/** Front end of the arms, and the front edge of the key bed: 2.74 m from the tail. */
export const ARM_FRONT = 0.03
export const FRONT = 0.027
/** The fallboard's face where the keys disappear under it. */
export const FALLBOARD = -0.15
/** Front edge of the cast plate and of the open case. */
export const PLATE_FRONT = -0.222
/** Inside the case. */
export const PLATE_TOP = 0.873
export const STRINGS = 0.885
export const BASS_STRINGS = 0.898
export const SOUNDBOARD_TOP = 0.85
/** The lid: where the front flap folds, how thick it is, how far it is open on the long stick. */
export const LID_FOLD = -0.615
export const LID_FRONT = -0.15
export const LID_THICK = 0.022
export const LID_ANGLE = THREE.MathUtils.degToRad(33)

const SCALE = 0.0018536

/** A point of the reference photograph, as [x, z] in metres. The photograph is turned 0.64° and this undoes it. */
export function px(x: number, y: number): P2 {
	const straight = x + Math.max(0, 1400 - y) * 0.0112
	return v2((straight - 38) * SCALE - HALF, -(1505 - y) * SCALE)
}
export const pxs = (points: [number, number][]): P2[] => points.map(([x, y]) => px(x, y))

/** Thickness of the case wall seen from above: the arms and the front of the case are thicker than the bent rim. */
export function rimThickness(z: number): number {
	return 0.045 + 0.022 * THREE.MathUtils.smoothstep(z, -0.74, -0.68)
}

/**
 * The outside of the case seen from above, from the front of the treble arm (+X), back along
 * the bentside, round the tail and forward along the straight spine to the front of the bass arm.
 */
export const outline: P2[] = (() => {
	const bent: [number, number][] = [
		[0.785, -0.56],
		[0.785, -0.7],
		[0.781, -0.79],
		[0.742, -0.88],
		[0.622, -0.973],
		[0.5, -1.066],
		[0.416, -1.158],
		[0.357, -1.251],
		[0.318, -1.344],
		[0.286, -1.483],
		[0.264, -1.668],
		[0.242, -1.854],
		[0.22, -2.039],
		[0.199, -2.224],
		[0.175, -2.41],
		[0.148, -2.51],
		[0.094, -2.595],
		[0.025, -2.648],
		[-0.086, -2.687],
		[-0.197, -2.702],
		[-0.365, -2.706],
		[-0.531, -2.699],
		[-0.642, -2.68],
		[-0.717, -2.641],
		[-0.76, -2.59],
		[-0.779, -2.54],
		[-0.785, -2.47],
		[-0.785, -2.36],
	]
	const curve = spline(
		bent.map(([x, z]) => v2(x, z)),
		170,
	)
	const out: P2[] = []
	// The treble arm, with stations where its top sweeps down to the cheek.
	for (const z of armStations()) out.push(v2(HALF, z))
	for (let z = -0.26; z > -0.555; z -= 0.06) out.push(v2(HALF, z))
	for (const p of curve) out.push(p.x > HALF ? v2(HALF, p.y) : p.x < -HALF ? v2(-HALF, p.y) : p)
	for (let z = -2.3; z < -0.25; z += 0.07) out.push(v2(-HALF, z))
	for (const z of armStations().reverse()) out.push(v2(-HALF, z))
	return out
})()

/** Stations along an arm from its front end back to where the case is at full height. */
function armStations(): number[] {
	const out = [ARM_FRONT, 0.0284, 0.024, 0.018, 0, -0.03]
	for (let k = 0; k <= 14; k++) out.push(-0.035 - 0.115 * Math.sin((k / 14) * (Math.PI / 2)))
	out.push(-0.1515, -0.16, -0.2)
	return out
}

/** Height of the top of the case wall: full height along the body, sweeping down in a hollow curve to the cheeks beside the keys. */
export function rimTop(z: number): number {
	if (z <= -0.15) return RIM_TOP
	if (z >= -0.035) return CHEEK_TOP
	const u = (z + 0.035) / -0.115
	return RIM_TOP - (RIM_TOP - CHEEK_TOP) * Math.sqrt(Math.max(0, 1 - u * u))
}
export const CHEEK_TOP = 0.798

/** Underside of the case wall: level with the key bed at the front, a little higher round the body. */
export function rimBottom(z: number): number {
	return RIM_BOTTOM - (RIM_BOTTOM - KEYBED_BOTTOM) * THREE.MathUtils.smoothstep(z, -0.42, -0.32)
}

/** How far the rounded front end of an arm is pulled in at z. */
export function noseInset(z: number): number {
	const r = 0.012
	const d = z - (ARM_FRONT - r)
	return d <= 0 ? 0 : r - Math.sqrt(Math.max(0, r * r - d * d))
}

/** The outline moved inwards by `distance(z)`. */
export function inset(distance: number | ((z: number) => number), points: P2[] = outline): P2[] {
	const n = points.length
	return points.map((p, i) => {
		const before = points[Math.max(i - 1, 0)]
		const after = points[Math.min(i + 1, n - 1)]
		const t = after.clone().sub(before).normalize()
		const d = typeof distance === 'number' ? distance : distance(p.y)
		return v2(p.x + t.y * d, p.y - t.x * d)
	})
}

/** The outline, or an inset of it, cut off at `front` so it is a closed plan of the case behind that line. */
export function plan(front: number, distance: number | ((z: number) => number), start = front): P2[] {
	const points = inset(distance)
	const out: P2[] = []
	for (let i = 0; i < points.length; i++) {
		const p = points[i]
		const limit = p.x > 0 ? front : start
		const q = points[i + 1]
		if (p.y <= limit) out.push(p)
		if (q && p.y > limit !== q.y > limit) {
			const u = (limit - p.y) / (q.y - p.y)
			out.push(v2(p.x + (q.x - p.x) * u, limit))
		}
	}
	return out
}

/** Sizes of the keyboard. 52 white keys span 1.225 m. */
export const WHITE = 1.2251 / 52
export const KEYS_LEFT = -26 * WHITE
export const isBlack = (midi: number): boolean => [1, 3, 6, 8, 10].includes(midi % 12)
