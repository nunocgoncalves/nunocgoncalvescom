// The dog's shape, as the soft primitives `sculpt.ts` melts together. Positions are the left half
// of a standing dog in metres (x left, y up, z towards the nose); the right half is mirrored.
import { B, J, MIRROR, REST, TAIL_REST, TAIL_TIP, headShift } from './rig'
import { type Prim, mirrored, prim } from './sculpt'

/** What a piece of skin belongs to. The coat is painted by part, and parts decide which bones may pull on them. */
export const P = {
	torso: 0,
	neck: 1,
	head: 2,
	muzzle: 3,
	nose: 4,
	jaw: 5,
	shoulder: 6,
	foreleg: 7,
	frontPaw: 8,
	thigh: 9,
	hindleg: 10,
	hindPaw: 11,
	tail: 12,
	ear: 13,
	lid: 14,
} as const

const bits = (...parts: number[]) => parts.reduce((mask, part) => mask | (1 << part), 0)

/** For each part, the parts whose primitives may pull on its skin. */
export const ALLOW: number[] = [
	bits(P.torso, P.neck, P.shoulder, P.thigh, P.tail),
	bits(P.torso, P.neck, P.head, P.shoulder),
	bits(P.neck, P.head, P.muzzle, P.nose),
	bits(P.head, P.muzzle, P.nose),
	bits(P.muzzle, P.nose),
	bits(P.jaw),
	bits(P.torso, P.neck, P.shoulder, P.foreleg),
	bits(P.shoulder, P.foreleg, P.frontPaw),
	bits(P.foreleg, P.frontPaw),
	bits(P.torso, P.thigh, P.hindleg),
	bits(P.thigh, P.hindleg, P.hindPaw),
	bits(P.hindleg, P.hindPaw),
	bits(P.torso, P.tail),
]

interface Options {
	/** Squash along x, y and z. */
	s?: number[]
	/** How far it melts into its neighbours. */
	k?: number
	/** How far from its surface it still pulls on skin. */
	reach?: number
	sub?: boolean
}

type V3 = readonly number[]

function collector() {
	const prims: Prim[] = []
	/** A tapered capsule from a (radius ra, bone b0) to b (radius rb, bone b1). */
	function cap(part: number, bones: number | number[], a: V3, b: V3, ra: number, rb: number, options: Options = {}): void {
		const { s = [1, 1, 1], k = 0.03, reach = 0.04, sub = false } = options
		const [b0, b1] = typeof bones === 'number' ? [bones, bones] : bones
		const made = prim(a, b, ra, rb, s[0], s[1], s[2], k, sub, b0, b1, reach, part)
		prims.push(made)
		if (a[0] !== 0 || b[0] !== 0) prims.push(mirrored(made, MIRROR))
	}
	const ball = (part: number, bone: number, at: V3, r: number, options: Options = {}) => cap(part, bone, at, at, r, r, options)
	return { prims, cap, ball }
}

const mix = (a: V3, b: V3, t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** How large the front and the hind paws are drawn. */
export const PAW_SIZE = [1.1, 1.03]

/** The four toes of a left paw: sideways from its middle, how far back the toe starts, and its length. */
export const TOES = [
	[-0.0235, 0.011, 0.021],
	[-0.008, 0, 0.025],
	[0.008, 0, 0.025],
	[0.0235, 0.011, 0.021],
]

/** Carve the eye sockets, once the eyes have been placed on the finished face. */
export function eyeSockets(prims: Prim[], eye: V3): void {
	const socket = prim([eye[0] + 0.0015, eye[1], eye[2] + 0.006], [eye[0] + 0.0015, eye[1], eye[2] + 0.006], 0.0088, 0.0088, 1.35, 0.72, 1, 0.004, true, B.head, B.head, 0.01, P.head)
	prims.push(socket, mirrored(socket, MIRROR))
}

/** Everything but the lower jaw and the eye sockets. */
export function bodyPrims(): Prim[] {
	const { prims, cap, ball } = collector()

	// Trunk: a deep, moderately broad ribcage, a short loin with a slight tuck-up, a long sloping croup.
	const wide = { k: 0.05, reach: 0.07 }
	cap(P.torso, [B.chest, B.ribs], [0, 0.492, 0.19], [0, 0.49, 0.04], 0.146, 0.14, { s: [0.84, 1, 1], ...wide })
	cap(P.torso, [B.ribs, B.spine2], [0, 0.49, 0.04], [0, 0.499, -0.06], 0.14, 0.121, { s: [0.84, 1, 1], ...wide })
	cap(P.torso, [B.spine2, B.spine1], [0, 0.499, -0.06], [0, 0.512, -0.16], 0.121, 0.099, { s: [0.84, 1, 1], ...wide })
	cap(P.torso, [B.spine1, B.hips], [0, 0.512, -0.16], [0, 0.514, -0.24], 0.099, 0.084, { s: [0.93, 1, 1], ...wide })
	cap(P.torso, B.hips, [0, 0.514, -0.24], [0, 0.503, -0.32], 0.084, 0.066, { s: [1.02, 1, 1], ...wide })
	cap(P.torso, B.hips, [0, 0.5, -0.32], [0, 0.5, -0.375], 0.062, 0.045, wide)
	// Withers, forechest and the keel of the brisket.
	cap(P.torso, B.chest, [0, 0.598, 0.2], [0, 0.592, 0.08], 0.042, 0.036, wide)
	ball(P.torso, B.chest, [0, 0.455, 0.262], 0.08, { s: [1.2, 1, 1], ...wide })
	cap(P.torso, B.chest, [0, 0.39, 0.25], [0, 0.385, 0.1], 0.05, 0.05, { s: [0.95, 1, 1], ...wide })

	// Neck: thick with coat, set on at about 45 degrees.
	const n0 = [0, 0.52, 0.2]
	const n1 = [0, 0.592, 0.277]
	const n2 = [0, 0.682, 0.368]
	const n3 = headShift([0, 0.787, 0.447])
	cap(P.neck, [B.chest, B.neck1], n0, n1, 0.118, 0.094, { s: [0.92, 1, 1], k: 0.05, reach: 0.07 })
	cap(P.neck, [B.neck1, B.neck2], n1, n2, 0.094, 0.079, { s: [0.9, 1, 1], k: 0.04, reach: 0.07 })
	cap(P.neck, [B.neck2, B.head], n2, n3, 0.076, 0.06, { s: [0.92, 1, 1], k: 0.03, reach: 0.06 })
	// The ruff under the throat and in front of the chest.
	cap(P.neck, [B.chest, B.neck1], [0, 0.5, 0.27], [0, 0.6, 0.33], 0.062, 0.045, { s: [1.15, 1, 1], k: 0.05, reach: 0.05 })

	// Head. Skull and muzzle are each half its length; the forehead is only slightly arched.
	const head = { k: 0.018, reach: 0.03 }
	const hcap = (part: number, a: V3, b: V3, ra: number, rb: number, options: Options) => cap(part, B.head, headShift(a), headShift(b), ra, rb, options)
	hcap(P.head, [0, 0.79, 0.46], [0, 0.787, 0.52], 0.056, 0.05, { s: [1.12, 0.92, 1], k: 0.03, reach: 0.05 })
	hcap(P.head, [0, 0.785, 0.52], [0, 0.778, 0.556], 0.048, 0.036, { s: [1.05, 0.95, 1], ...head })
	// Cheeks and cheekbones, which make the wedge, and the brows.
	hcap(P.head, [0.038, 0.762, 0.488], [0.038, 0.762, 0.488], 0.027, 0.027, head)
	hcap(P.head, [0.05, 0.776, 0.485], [0.035, 0.772, 0.548], 0.015, 0.011, head)
	hcap(P.head, [0.016, 0.812, 0.54], [0.04, 0.805, 0.522], 0.012, 0.011, { k: 0.012, reach: 0.02 })
	// The muzzle, its top line parallel to the forehead, and the lips that hang over the lower jaw.
	hcap(P.muzzle, [0, 0.772, 0.548], [0, 0.766, 0.652], 0.036, 0.027, { s: [0.95, 0.85, 1], k: 0.022, reach: 0.03 })
	hcap(P.muzzle, [0.022, 0.75, 0.555], [0.017, 0.749, 0.645], 0.017, 0.0135, { k: 0.012, reach: 0.02 })
	hcap(P.muzzle, [0, 0.752, 0.656], [0, 0.752, 0.656], 0.0135, 0.0135, { s: [1.4, 1, 1], k: 0.01, reach: 0.02 })
	hcap(P.nose, [0, 0.768, 0.666], [0, 0.768, 0.666], 0.0185, 0.0185, { s: [1.15, 0.92, 1], k: 0.008, reach: 0.01 })
	hcap(P.nose, [0.0085, 0.766, 0.6835], [0.0085, 0.766, 0.6835], 0.0052, 0.0052, { k: 0.003, sub: true })

	// Foreleg: a long, well laid-back shoulder blade and an upper arm of the same length, straight forearm, sloping pastern.
	cap(P.shoulder, B.scapulaL, [0.048, 0.598, 0.165], [0.084, 0.47, 0.268], 0.056, 0.054, { s: [0.6, 1, 1], k: 0.05, reach: 0.06 })
	cap(P.shoulder, B.armL, [0.088, 0.455, 0.272], [0.096, 0.347, 0.177], 0.05, 0.042, { s: [0.76, 1, 1], k: 0.04, reach: 0.05 })
	cap(P.shoulder, B.armL, [0.088, 0.47, 0.192], [0.096, 0.362, 0.158], 0.05, 0.034, { s: [0.66, 1, 1], k: 0.04, reach: 0.05 })
	cap(P.foreleg, B.forearmL, J.elbow, [0.094, 0.11, 0.198], 0.038, 0.0275, { s: [0.92, 1, 1], k: 0.025, reach: 0.04 })
	cap(P.foreleg, B.pasternL, J.carpus, [0.094, 0.046, 0.223], 0.0275, 0.026, { k: 0.015, reach: 0.03 })
	paw(P.frontPaw, B.pawL, J.frontPaw, PAW_SIZE[0])

	// Hind leg: broad thigh, a long second thigh to a low, well-defined hock, the pastern upright below it.
	cap(P.thigh, B.thighL, [0.074, 0.482, -0.29], [0.096, 0.34, -0.2], 0.08, 0.05, { s: [0.6, 1, 1], k: 0.045, reach: 0.06 })
	cap(P.thigh, B.thighL, [0.072, 0.468, -0.342], [0.092, 0.3, -0.278], 0.056, 0.034, { s: [0.68, 1, 1], k: 0.04, reach: 0.05 })
	ball(P.thigh, B.thighL, [0.098, 0.33, -0.19], 0.04, { s: [0.7, 1, 1], k: 0.03, reach: 0.04 })
	cap(P.hindleg, B.shinL, [0.098, 0.322, -0.197], [0.092, 0.16, -0.345], 0.045, 0.027, { s: [0.74, 1, 1], k: 0.03, reach: 0.04 })
	cap(P.hindleg, B.shinL, [0.093, 0.285, -0.285], [0.092, 0.168, -0.363], 0.02, 0.015, { k: 0.02, reach: 0.02 })
	ball(P.hindleg, B.hockL, [0.092, 0.156, -0.365], 0.0215, { k: 0.015, reach: 0.03 })
	cap(P.hindleg, B.hockL, J.hock, [0.092, 0.047, -0.345], 0.0265, 0.024, { k: 0.015, reach: 0.03 })
	paw(P.hindPaw, B.footL, J.hindPaw, PAW_SIZE[1])

	function paw(part: number, bone: number, at: V3, size: number): void {
		const [x, , z] = at
		cap(part, bone, [x, 0.032, z - 0.004], [x, 0.03, z + 0.024 * size], 0.027 * size, 0.025 * size, { s: [1.1, 0.9, 1], k: 0.012, reach: 0.03 })
		for (const [dx, back, length] of TOES) {
			const z0 = z + (0.028 - back) * size
			cap(part, bone, [x + dx * size, 0.035, z0], [x + dx * size * 1.06, 0.0155, z0 + length * size], 0.0135 * size, 0.0115 * size, { k: 0.006, reach: 0.02 })
		}
	}

	// Tail: bushy, hanging in a gentle curve to the hock.
	const joint = (i: number) => (i < 5 ? REST[B.tail1 + i] : TAIL_TIP)
	const radius = [0.04, 0.047, 0.05, 0.048, 0.04, 0.026]
	const tail = { s: [0.86, 1, 1], k: 0.014, reach: 0.02 }
	let from: V3 = [0, 0.512, -0.372]
	for (let i = 0; i < 5; i++) {
		const to = mix(joint(i), joint(i + 1), 0.5)
		cap(P.tail, [i === 0 ? B.hips : B.tail1 + i - 1, B.tail1 + i], from, to, i === 0 ? 0.04 : radius[i - 1] * 0.5 + radius[i] * 0.5, radius[i], tail)
		from = to
	}
	const end = [TAIL_TIP[0], TAIL_TIP[1] - Math.cos(TAIL_REST[4]) * 0.02, TAIL_TIP[2] - Math.sin(TAIL_REST[4]) * 0.02]
	cap(P.tail, B.tail5, from, end, radius[4], radius[5] * 0.6, tail)

	return prims
}

/** The lower jaw, meshed on its own so that the mouth opens cleanly. */
export function jawPrims(): Prim[] {
	const { prims, cap, ball } = collector()
	const jaw = { k: 0.012, reach: 0.03 }
	cap(P.jaw, B.jaw, headShift([0, 0.731, 0.52]), headShift([0, 0.737, 0.64]), 0.024, 0.015, { s: [0.95, 0.7, 1], ...jaw })
	cap(P.jaw, B.jaw, headShift([0.022, 0.733, 0.535]), headShift([0.038, 0.757, 0.476]), 0.019, 0.017, jaw)
	ball(P.jaw, B.jaw, headShift([0, 0.727, 0.5]), 0.03, { s: [1.15, 0.6, 1], ...jaw })
	return prims
}

/** The plane through the top of the neck that separates the finely meshed head from the body: positive on the head's side. */
export const headSide = (y: number, z: number) => (y - 0.695) * 0.72 + (z - 0.378) * 0.69
/** Below this height a leg is meshed finely, as a paw. */
export const PAW_TOP = 0.06
