// The skeleton of the dog: the joints, where they are when it stands, and which joint hangs from which.
// Every bone is axis-aligned at rest, so a bone's rest matrix is only a translation.
// Model space: x to the dog's left, y up, z towards the nose, metres.

export const B = {
	hips: 0,
	spine1: 1,
	spine2: 2,
	chest: 3,
	neck1: 4,
	neck2: 5,
	head: 6,
	jaw: 7,
	earL: 8,
	earR: 9,
	tail1: 10,
	tail2: 11,
	tail3: 12,
	tail4: 13,
	tail5: 14,
	scapulaL: 15,
	armL: 16,
	forearmL: 17,
	pasternL: 18,
	pawL: 19,
	scapulaR: 20,
	armR: 21,
	forearmR: 22,
	pasternR: 23,
	pawR: 24,
	thighL: 25,
	shinL: 26,
	hockL: 27,
	footL: 28,
	thighR: 29,
	shinR: 30,
	hockR: 31,
	footR: 32,
	lids: 33,
	tongue: 34,
	/** The ribcage, which swells with each breath. */
	ribs: 35,
} as const

export const BONES = 36

/** Tail segments hang at these angles from straight down, towards the back, in radians. */
export const TAIL_REST = [0.72, 0.4, 0.34, 0.45, 0.72]
export const TAIL_SEGMENT = 0.084
const TAIL_ROOT = [0, 0.515, -0.395]

function tailJoint(i: number): number[] {
	const p = [...TAIL_ROOT]
	for (let k = 0; k < i; k++) {
		p[1] -= Math.cos(TAIL_REST[k]) * TAIL_SEGMENT
		p[2] -= Math.sin(TAIL_REST[k]) * TAIL_SEGMENT
	}
	return p
}
/** The end of the last tail bone. */
export const TAIL_TIP = tailJoint(5)

/** The head and jaw are sculpted this far above and ahead of where they are carried. */
const HEAD = [0, -0.055, -0.03]
export const headShift = (p: readonly number[]) => [p[0], p[1] + HEAD[1], p[2] + HEAD[2]]

/** Joints of the left legs and the head. The right ones are mirrored. */
export const J = {
	scapula: [0.048, 0.612, 0.17],
	shoulder: [0.086, 0.455, 0.282],
	elbow: [0.096, 0.332, 0.168],
	carpus: [0.094, 0.104, 0.2],
	frontPaw: [0.094, 0.033, 0.228],
	hip: [0.08, 0.505, -0.3],
	stifle: [0.098, 0.325, -0.192],
	hock: [0.092, 0.15, -0.352],
	hindPaw: [0.092, 0.035, -0.345],
	jaw: headShift([0, 0.766, 0.458]),
	ear: headShift([0.05, 0.832, 0.452]),
	/** The centre of the eyeball. `buildDog` moves it to lie just under the sculpted surface. */
	eye: headShift([0.03, 0.796, 0.55]),
}

const flip = (p: number[]) => [-p[0], p[1], p[2]]

/** Rest position of every joint, and its parent (-1 for the root). */
export const REST: number[][] = [
	[0, 0.525, -0.27],
	[0, 0.53, -0.21],
	[0, 0.535, -0.11],
	[0, 0.54, -0.01],
	[0, 0.56, 0.25],
	[0, 0.6475, 0.33],
	headShift([0, 0.79, 0.44]),
	J.jaw,
	J.ear,
	flip(J.ear),
	tailJoint(0),
	tailJoint(1),
	tailJoint(2),
	tailJoint(3),
	tailJoint(4),
	J.scapula,
	J.shoulder,
	J.elbow,
	J.carpus,
	J.frontPaw,
	flip(J.scapula),
	flip(J.shoulder),
	flip(J.elbow),
	flip(J.carpus),
	flip(J.frontPaw),
	J.hip,
	J.stifle,
	J.hock,
	J.hindPaw,
	flip(J.hip),
	flip(J.stifle),
	flip(J.hock),
	flip(J.hindPaw),
	[0, J.eye[1], J.eye[2]],
	headShift([0, 0.742, 0.57]),
	[0, 0.5, 0.05],
]

export const PARENT = [
	-1, 0, 1, 2, 3, 4, 5, 6, 6, 6, 0, 10, 11, 12, 13, 3, 15, 16, 17, 18, 3, 20, 21, 22, 23, 0, 25, 26, 27, 0, 29, 30, 31, 6, 7, 3,
]

/** The bone on the other side of the body. */
export const MIRROR = [
	0, 1, 2, 3, 4, 5, 6, 7, 9, 8, 10, 11, 12, 13, 14, 20, 21, 22, 23, 24, 15, 16, 17, 18, 19, 29, 30, 31, 32, 25, 26, 27, 28, 33, 34, 35,
]
