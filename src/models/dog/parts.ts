// The parts of the dog that are drawn directly rather than sculpted: ears, eyes and eyelids,
// teeth, tongue and claws. All are for the left side and mirrored, except the tongue.
import { INK } from './coat'
import { B, J, REST, headShift } from './rig'
import { type Prim, fieldAt } from './sculpt'
import { PAW_SIZE, TOES } from './shape'
import type { Builder } from './skin'

type V3 = readonly number[]

const smooth = (a: number, b: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
	return t * t * (3 - 2 * t)
}
const blend = (a: V3, b: V3, t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const normalize = (v: number[]) => {
	const l = Math.hypot(v[0], v[1], v[2])
	return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: V3, b: V3) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** The left eye looks forwards and a little outwards. */
const GAZE = normalize([0.3, 0.03, 0.95])
const EYE_RADIUS = 0.0105

/**
 * Put the left eye just under the sculpted surface of the face, on the line of sight through
 * where `J.eye` roughly is. Moves `J.eye` and the eyelids' bone there, and returns it.
 */
export function placeEye(prims: Prim[]): number[] {
	const at = (t: number) => [J.eye[0] + GAZE[0] * t, J.eye[1] + GAZE[1] * t, J.eye[2] + GAZE[2] * t]
	let outside = 0.08
	while (outside > -0.05 && fieldAt(prims, ...(at(outside - 0.003) as [number, number, number])) > 0) outside -= 0.003
	let inside = outside - 0.003
	for (let i = 0; i < 6; i++) {
		const middle = (inside + outside) / 2
		if (fieldAt(prims, ...(at(middle) as [number, number, number])) > 0) outside = middle
		else inside = middle
	}
	const eye = at(inside - 0.0088)
	J.eye = eye
	REST[B.lids] = [0, eye[1], eye[2]]
	return eye
}

/** Large, pricked, pointed and open to the front. */
export function ears(b: Builder): void {
	const first = b.count
	const firstIndex = b.indexCount
	const across = 9
	const up = 12
	const base = [J.ear[0], J.ear[1] - 0.012, J.ear[2] - 0.004]
	const right = [0.906, 0, -0.423]
	const front = [0.423, 0, 0.906]
	for (const back of [false, true]) {
		const start = b.count
		for (let j = 0; j < up; j++) {
			// From a little inside the skull to the tip.
			const v = -0.2 + (1.2 * j) / (up - 1)
			const w = Math.max(0, v)
			const half = 0.034 * Math.pow(1 - Math.pow(Math.min(w, 0.99), 2.1), 0.75)
			const cup = 0.95 - 0.7 * w
			for (let i = 0; i < across; i++) {
				const u = (2 * i) / (across - 1) - 1
				const forwards = cup * half * (u * u - 0.4) - (back ? 0.0055 * (1 - 0.6 * w) * Math.sqrt(1 - u * u) : 0)
				const x = base[0] + 0.012 * v + right[0] * u * half + front[0] * forwards
				// The outer edge joins the head lower down than the inner one.
				const y = base[1] + 0.122 * v - 0.01 * u * (1 - w)
				const z = base[2] + 0.008 * v + right[2] * u * half + front[2] * forwards
				// Black on the back, tan at its base; pale skin inside with a dark hairy edge.
				const rim = smooth(0.45, 1, Math.abs(u)) * 0.8 + smooth(0.6, 1, w) * 0.6
				const ink = back ? blend(INK.tan, INK.black, smooth(0.05, 0.5, w)) : blend(blend(INK.black, INK.earSkin, 0.25 + 0.75 * smooth(0, 0.5, w)), INK.black, Math.min(1, rim))
				b.vertex(x, y, z, ink, B.head, B.earL, smooth(-0.05, 0.3, v), 1, back ? 0.7 : 0.25)
			}
		}
		b.grid(start, up, across, back)
	}
	b.smooth(first, firstIndex)
	b.mirror(first, firstIndex)
}

/** The upper eyelids: shells that lie hidden under the brow and turn down over the eyes to blink. */
export function lids(b: Builder): void {
	const first = b.count
	const firstIndex = b.indexCount
	const rows = 6
	const columns = 7
	const radius = EYE_RADIUS + 0.001
	for (let j = 0; j < rows; j++) {
		const a = 0.62 + (1.6 * j) / (rows - 1)
		for (let i = 0; i < columns; i++) {
			const c = -1 + (2.15 * i) / (columns - 1)
			const n = [Math.sin(c), Math.cos(c) * Math.sin(a), Math.cos(c) * Math.cos(a)]
			const made = b.vertex(J.eye[0] + n[0] * radius, J.eye[1] + n[1] * radius, J.eye[2] + n[2] * radius, INK.lip, B.lids)
			b.setNormal(made, n[0], n[1], n[2])
		}
	}
	b.grid(first, rows, columns)
	b.mirror(first, firstIndex)
}

/** A cone from a ring round `base` to `tip`. */
function cone(b: Builder, base: V3, tip: V3, radius: number, bone: number, ink: V3, segments = 6): void {
	const axis = normalize([tip[0] - base[0], tip[1] - base[1], tip[2] - base[2]])
	const e1 = normalize(cross(Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], axis))
	const e2 = cross(axis, e1)
	const first = b.count
	for (let i = 0; i < segments; i++) {
		const a = (i / segments) * Math.PI * 2
		const n = [e1[0] * Math.cos(a) + e2[0] * Math.sin(a), e1[1] * Math.cos(a) + e2[1] * Math.sin(a), e1[2] * Math.cos(a) + e2[2] * Math.sin(a)]
		const made = b.vertex(base[0] + n[0] * radius, base[1] + n[1] * radius, base[2] + n[2] * radius, ink, bone)
		b.setNormal(made, n[0], n[1], n[2])
	}
	const point = b.vertex(tip[0], tip[1], tip[2], ink, bone)
	b.setNormal(point, axis[0], axis[1], axis[2])
	for (let i = 0; i < segments; i++) b.triangle(first + i, first + ((i + 1) % segments), point)
}

/** Eyeballs, teeth, claws and the tongue: everything smooth and wet. */
export function wetParts(b: Builder): void {
	// Eyes: dark brown, with a small highlight.
	const side = normalize(cross([0, 1, 0], GAZE))
	const above = cross(GAZE, side)
	const rings = [0, 0.17, 0.31, 0.5, 0.74, 0.93, 1.15, 1.5]
	const inks = [INK.pupil, INK.pupil, INK.pupil, INK.irisLight, INK.iris, INK.pupil, INK.white, INK.white]
	const around = 12
	const towards = (polar: number, turn: number) => {
		const s = Math.sin(polar)
		const c = Math.cos(polar)
		return [0, 1, 2].map((k) => GAZE[k] * c + (side[k] * Math.cos(turn) + above[k] * Math.sin(turn)) * s)
	}
	const eyeStart = b.count
	for (let r = 0; r < rings.length; r++) {
		for (let i = 0; i < around; i++) {
			const n = towards(rings[r], (i / around) * Math.PI * 2)
			const made = b.vertex(J.eye[0] + n[0] * EYE_RADIUS, J.eye[1] + n[1] * EYE_RADIUS, J.eye[2] + n[2] * EYE_RADIUS, inks[r], B.head)
			b.setNormal(made, n[0], n[1], n[2])
		}
	}
	for (let r = 0; r < rings.length - 1; r++) {
		for (let i = 0; i < around; i++) {
			const a = eyeStart + r * around + i
			const next = eyeStart + r * around + ((i + 1) % around)
			if (r > 0) b.triangle(a, next, next + around)
			b.triangle(a, next + around, a + around)
		}
	}
	const glint = towards(0.42, 1.25)
	const glintStart = b.count
	const middle = b.vertex(J.eye[0] + glint[0] * (EYE_RADIUS + 0.0004), J.eye[1] + glint[1] * (EYE_RADIUS + 0.0004), J.eye[2] + glint[2] * (EYE_RADIUS + 0.0004), INK.glint, B.head)
	b.setNormal(middle, glint[0], glint[1], glint[2])
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2
		const p = [0, 1, 2].map((k) => J.eye[k] + glint[k] * (EYE_RADIUS + 0.0003) + (side[k] * Math.cos(a) + above[k] * Math.sin(a)) * 0.0016)
		b.setNormal(b.vertex(p[0], p[1], p[2], INK.glint, B.head), glint[0], glint[1], glint[2])
	}
	for (let i = 0; i < 6; i++) b.triangle(middle, glintStart + 1 + i, glintStart + 1 + ((i + 1) % 6))

	// Teeth. Upper ones belong to the skull, lower ones to the jaw.
	const tooth = (base: number[], tip: number[], radius: number, bone: number) => cone(b, headShift(base), headShift(tip), radius, bone, INK.tooth, 5)
	tooth([0.0165, 0.75, 0.64], [0.0172, 0.732, 0.643], 0.0044, B.head)
	tooth([0.011, 0.741, 0.63], [0.012, 0.76, 0.633], 0.0038, B.jaw)
	for (let i = 0; i < 3; i++) {
		const x = 0.0026 + i * 0.0049
		tooth([x, 0.749, 0.658 - i * i * 0.0016], [x, 0.741, 0.659 - i * i * 0.0016], 0.0027, B.head)
		tooth([x * 0.8, 0.744, 0.649 - i * i * 0.0015], [x * 0.8, 0.752, 0.65 - i * i * 0.0015], 0.0023, B.jaw)
	}
	// The cheek teeth, largest at the carnassials.
	const heights = [0.005, 0.006, 0.007, 0.011, 0.008, 0.006, 0.004]
	for (let i = 0; i < heights.length; i++) {
		const t = i / (heights.length - 1)
		const z = 0.624 - t * 0.085
		tooth([0.02 + t * 0.008, 0.749, z], [0.0205 + t * 0.008, 0.748 - heights[i], z], 0.0048, B.head)
		tooth([0.013 + t * 0.008, 0.74, z - 0.006], [0.0135 + t * 0.008, 0.741 + heights[i], z - 0.006], 0.0042, B.jaw)
	}

	// Claws.
	for (const [joint, bone, size] of [
		[J.frontPaw, B.pawL, PAW_SIZE[0]],
		[J.hindPaw, B.footL, PAW_SIZE[1]],
	] as const) {
		for (const [dx, back, length] of TOES) {
			const x = joint[0] + dx * size * 1.06
			const z = joint[2] + (0.028 - back + length) * size
			cone(b, [x, 0.0165, z + 0.007], [x, 0.005, z + 0.019], 0.0036, bone, INK.claw, 5)
		}
	}
	b.mirror(0, 0)

	// The tongue lies in the lower jaw; its front half follows its own bone.
	const along = 10
	const wide = 7
	for (const under of [false, true]) {
		const start = b.count
		for (let j = 0; j < along; j++) {
			const t = j / (along - 1)
			const z = 0.512 + 0.124 * t
			const half = 0.0125 * (t < 0.75 ? 1 : Math.sqrt(1 - Math.pow((t - 0.75) / 0.26, 2)))
			for (let i = 0; i < wide; i++) {
				const u = (2 * i) / (wide - 1) - 1
				const y = 0.7495 + 0.0025 * (1 - u * u) - 0.0018 * Math.exp(-u * u * 14) - (under ? 0.005 * Math.sqrt(1 - u * u) + 0.0004 : 0)
				const p = headShift([u * half, y, z])
				b.vertex(p[0], p[1], p[2], under ? INK.mouth : INK.tongue, B.jaw, B.tongue, smooth(0.25, 0.7, t))
			}
		}
		b.grid(start, along, wide, !under)
	}
	b.smooth(b.count - 2 * along * wide, b.indexCount - (along - 1) * (wide - 1) * 12)
}
