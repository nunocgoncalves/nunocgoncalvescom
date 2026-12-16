// The body surface of the 911 GT3 R (992), measured from Porsche's press photographs and a 992
// plan drawing. It is built as a network of patches between feature lines that run the length of
// the car, so that every character line of the real body is an edge of the mesh:
//
//   L0 centre line   bonnet, windscreen, roof, rear window, engine lid, ducktail
//   LA glass edge    side edge of the windscreen, roof panel and rear window
//   L1 gutter        bonnet shut line, then the A-pillar, roof rail and the arc over the side glass
//   L2 beltline      inner slope of the front wing, bottom of the side glass, valley beside the lid
//   L3 crown         top of the front wing, door shoulder, rear haunch
//   W  waist         where the "top" ends; a belt of side panels ("skirt") hangs from it all round
//
// Coordinates are metres: x to the left, y up, z forwards, origin on the ground between the axles.
import * as THREE from 'three'
import { DepthMap, Grid, Soup, hermite, lerp, rad, smooth, spline, subdivide, type Fn } from './surf'

export const AXLE = 1.2535
export const FRONT_WHEEL = { z: AXLE, y: 0.34, radius: 0.34, width: 0.3, x: 0.862, arch: 0.385 }
export const REAR_WHEEL = { z: -AXLE, y: 0.355, radius: 0.355, width: 0.31, x: 0.862, arch: 0.39 }

// Stations along the car that are edges of something.
const S_FRONT = 1.93
const S_COWL = 0.7 // base of the windscreen, and the front edge of the door
const S_HEADER = 0.12
const S_DOOR_REAR = -0.55
const S_BACKLIGHT = -0.9
const S_TIP = -1.13 // rear point of the side glass
const S_LID = -1.58 // bottom of the rear window
const S_REAR = -1.93

// Feature lines as [z, x, y] keys; a fourth element of 1 marks a corner in the line.
const L0 = [
	[2.19, 0, 0.44],
	[2.12, 0, 0.474],
	[2.0, 0, 0.516],
	[1.85, 0, 0.558],
	[1.7, 0, 0.594],
	[1.5, 0, 0.642],
	[1.3, 0, 0.7],
	[1.1, 0, 0.768],
	[0.97, 0, 0.82, 1],
	[0.6, 0, 0.997],
	[0.23, 0, 1.148],
	[0.0, 0, 1.193],
	[-0.2, 0, 1.215],
	[-0.41, 0, 1.222],
	[-0.62, 0, 1.205],
	[-0.83, 0, 1.163],
	[-1.04, 0, 1.101],
	[-1.24, 0, 1.039],
	[-1.45, 0, 0.976],
	[-1.66, 0, 0.914],
	[-1.8, 0, 0.866],
	[-1.92, 0, 0.826],
	[-2.03, 0, 0.82],
	[-2.14, 0, 0.858],
]
const LA = [
	[2.18, 0.28, 0.44],
	[2.0, 0.31, 0.512],
	[1.7, 0.35, 0.588],
	[1.4, 0.41, 0.665],
	[1.1, 0.5, 0.752],
	[0.85, 0.6, 0.798],
	[0.645, 0.665, 0.818, 1],
	[0.5, 0.628, 0.912],
	[0.35, 0.585, 1.005],
	[0.17, 0.525, 1.11],
	[0.0, 0.505, 1.158],
	[-0.2, 0.5, 1.182],
	[-0.44, 0.498, 1.19],
	[-0.66, 0.495, 1.175],
	[-0.88, 0.49, 1.132],
	[-1.1, 0.492, 1.062],
	[-1.35, 0.497, 0.982],
	[-1.58, 0.5, 0.905],
	[-1.78, 0.49, 0.85],
	[-1.92, 0.47, 0.814],
	[-2.03, 0.44, 0.814],
	[-2.132, 0.4, 0.852],
]
const L1 = [
	[2.16, 0.44, 0.444],
	[2.0, 0.47, 0.508],
	[1.7, 0.5, 0.586],
	[1.4, 0.545, 0.665],
	[1.1, 0.605, 0.748],
	[0.85, 0.665, 0.79],
	[0.585, 0.718, 0.8, 1],
	[0.4, 0.69, 0.885],
	[0.3, 0.672, 0.95],
	[0.2, 0.652, 1.012],
	[0.1, 0.632, 1.068],
	[0.0, 0.615, 1.113],
	[-0.1, 0.603, 1.14],
	[-0.2, 0.596, 1.155],
	[-0.3, 0.592, 1.158],
	[-0.5, 0.588, 1.14],
	[-0.7, 0.592, 1.1],
	[-0.9, 0.603, 1.04],
	[-1.0, 0.612, 1.0],
	[-1.1, 0.622, 0.95],
	[-1.13, 0.627, 0.93, 1],
	[-1.3, 0.615, 0.905],
	[-1.58, 0.585, 0.878],
	[-1.78, 0.575, 0.84],
	[-1.92, 0.565, 0.808],
	[-2.03, 0.545, 0.808],
	[-2.12, 0.52, 0.845],
]
const L2 = [
	[2.13, 0.56, 0.455],
	[2.0, 0.575, 0.515],
	[1.7, 0.595, 0.63],
	[1.4, 0.625, 0.715],
	[1.1, 0.67, 0.775],
	[0.85, 0.71, 0.8],
	[0.575, 0.742, 0.803, 1],
	[0.45, 0.745, 0.832],
	[0.3, 0.745, 0.845],
	[0.0, 0.745, 0.846],
	[-0.5, 0.742, 0.846],
	[-0.7, 0.73, 0.853],
	[-0.9, 0.7, 0.872],
	[-1.05, 0.665, 0.9],
	[-1.13, 0.645, 0.922, 1],
	[-1.3, 0.64, 0.898],
	[-1.58, 0.62, 0.868],
	[-1.78, 0.615, 0.83],
	[-1.92, 0.61, 0.8],
	[-2.03, 0.62, 0.8],
	[-2.11, 0.62, 0.832],
]
const L3 = [
	[2.07, 0.72, 0.478],
	[2.0, 0.715, 0.525],
	[1.85, 0.71, 0.612],
	[1.7, 0.715, 0.688],
	[1.55, 0.73, 0.742],
	[1.4, 0.745, 0.775],
	[1.25, 0.76, 0.792],
	[1.1, 0.77, 0.803],
	[0.9, 0.775, 0.806],
	[0.75, 0.778, 0.81],
	[0.6, 0.78, 0.815],
	[0.3, 0.782, 0.835],
	[0.0, 0.782, 0.836],
	[-0.5, 0.782, 0.836],
	[-0.7, 0.795, 0.836],
	[-0.9, 0.82, 0.836],
	[-1.1, 0.848, 0.832],
	[-1.25, 0.86, 0.826],
	[-1.5, 0.866, 0.81],
	[-1.72, 0.855, 0.792],
	[-1.9, 0.835, 0.772],
	[-2.03, 0.795, 0.762],
]
const LW = [
	[1.93, 0.95, 0.5],
	[1.8, 0.975, 0.535],
	[1.65, 0.995, 0.605],
	[1.5, 1.003, 0.675],
	[1.35, 1.005, 0.725],
	[1.25, 1.005, 0.738],
	[1.1, 1.0, 0.74],
	[0.95, 0.985, 0.737],
	[0.8, 0.955, 0.73],
	[0.7, 0.925, 0.725],
	[0.55, 0.908, 0.72],
	[0.3, 0.905, 0.72],
	[-0.3, 0.905, 0.72],
	[-0.55, 0.92, 0.725],
	[-0.75, 0.955, 0.735],
	[-0.95, 0.99, 0.75],
	[-1.1, 1.006, 0.76],
	[-1.25, 1.012, 0.765],
	[-1.45, 1.012, 0.765],
	[-1.65, 1.0, 0.76],
	[-1.8, 0.972, 0.748],
	[-1.93, 0.925, 0.732],
]
const LINES = [L0, LA, L1, L2, L3, LW]

// Where each line is met by the station through the waist at z = s. Stations are bowed in plan:
// the nose, the base of the windscreen and the tail all curve, and the mesh rows follow them.
// [s, z of L0, LA, L1, L2, L3]
const TIES = [
	[S_FRONT, 2.19, 2.18, 2.16, 2.13, 2.07],
	[1.6, 1.92, 1.88, 1.83, 1.79, 1.72],
	[1.25, 1.6, 1.5, 1.42, 1.37, 1.31],
	[S_COWL, 0.97, 0.645, 0.585, 0.575, 0.6],
	[S_HEADER, 0.23, 0.17, 0.125, 0.12, 0.12],
	[-0.3, -0.28, -0.295, -0.3, -0.3, -0.3],
	[S_DOOR_REAR, -0.535, -0.55, -0.565, -0.505, -0.51],
	[S_BACKLIGHT, -0.88, -0.9, -0.9, -0.9, -0.9],
	[S_LID, -1.6, -1.58, -1.58, -1.58, -1.58],
	[S_REAR, -2.14, -2.132, -2.12, -2.11, -2.03],
]

// How steeply the top surface arrives at the waist, in degrees below horizontal.
const WAIST_ANGLE = [
	[S_FRONT, -48],
	[1.6, -58],
	[1.25, -66],
	[S_COWL, -72],
	[-0.5, -72],
	[-0.9, -66],
	[-1.25, -62],
	[S_REAR, -52],
]

/** Things sunk into the body surface. Plan coordinates are z then x. */
export const HEADLIGHT = { z: 1.78, x: 0.735, a: 0.19, b: 0.125, depth: 0.055, normal: [0.16, 0.83, 0.53] }
export const LOUVRE = { z0: 1.08, z1: 1.44, x0: 0.715, x1: 0.905, depth: 0.03 }
const LIP_Z = 1.5 // front edge of the radiator outlet in the bonnet, on the centre line
const TUB_DEPTH = 0.085
/** The intake ahead of the rear wheel: its front and rear edges as z at a height y. */
const INTAKE = {
	front: spline(
		[
			[0.375, -0.495],
			[0.48, -0.56],
			[0.6, -0.575],
			[0.715, -0.575],
		],
		true,
	),
	rear: spline(
		[
			[0.375, -0.5],
			[0.49, -0.72],
			[0.62, -0.815],
			[0.715, -0.8],
		],
		true,
	),
	top: 0.715,
	bottom: 0.375,
	depth: 0.055,
}
const VENT_REAR = 0.735 // rear edge of the cut-out behind the front wheel
const PITCH = 0.014 // of the wire mesh in the intakes

// Columns of the top grid: how many quads span each strip between two feature lines.
const STRIPS = [18, 6, 8, 8, 14]
const COL: number[] = [0]
for (const n of STRIPS) COL.push(COL[COL.length - 1] + n)
const [, C_A, C_1, C_2, , C_W] = COL

// The skirt hangs from the waist. Its section runs W → R → M → K → B: R is the tail-light
// recess (elsewhere just a point on the way), M the widest point, K a knee (bottom of the door,
// top lip of the nose intake, bottom of the rear bumper) and B the bottom edge.
// Around the car the section is keyed by q: 0 nose centre, 1 front corner, 2 rear corner, 3 tail centre.
const X_FRONT = 0.95
const X_REAR = 0.925
const qFront = (x: number) => x / X_FRONT
const qSide = (z: number) => 1 + (S_FRONT - z) / (S_FRONT - S_REAR)
const qRear = (x: number) => 3 - x / X_REAR
// [q, dM, yM, dK, yK, dB, yB, start angle, recess]; d is metres out from the waist line.
const SKIRT = [
	[qFront(0), 0.035, 0.385, 0.02, 0.3, 0.0, 0.1, -32, 0],
	[qFront(0.44), 0.035, 0.385, 0.02, 0.3, 0.0, 0.1, -32, 0],
	[qFront(0.72), 0.045, 0.4, 0.03, 0.3, 0.02, 0.1, -36, 0],
	[qFront(0.95), 0.07, 0.44, 0.06, 0.3, 0.05, 0.1, -48, 0],
	[qSide(1.7), 0.025, 0.46, 0.025, 0.28, 0.02, 0.1, -56, 0],
	[qSide(1.5545), 0.016, 0.66, 0.014, 0.4, 0.01, 0.1, -60, 0],
	[qSide(1.2535), 0.0145, 0.7, 0.012, 0.4, 0.005, 0.1, -66, 0],
	[qSide(0.9525), 0.016, 0.68, 0.012, 0.4, 0.01, 0.1, -69, 0],
	[qSide(0.86), 0.02, 0.62, 0.0, 0.2, 0.03, 0.1, -70, 0],
	[qSide(0.7), 0.012, 0.6, -0.01, 0.2, 0.045, 0.1, -72, 0],
	[qSide(0.3), 0.02, 0.58, -0.005, 0.2, 0.06, 0.1, -72, 0],
	[qSide(-0.3), 0.02, 0.58, -0.005, 0.2, 0.06, 0.1, -72, 0],
	[qSide(-0.55), 0.02, 0.58, 0.0, 0.2, 0.06, 0.1, -72, 0],
	[qSide(-0.8685), 0.03, 0.6, 0.02, 0.2, 0.04, 0.1, -67, 0],
	[qSide(-1.2535), 0.015, 0.72, 0.012, 0.42, 0.0, 0.12, -62, 0],
	[qSide(-1.6385), 0.02, 0.62, 0.015, 0.44, -0.01, 0.24, -57, 0],
	[qSide(-1.93), 0.04, 0.6, 0.035, 0.5, 0.0, 0.26, -52, 0],
	[qRear(0.8), 0.07, 0.6, 0.065, 0.5, 0.03, 0.26, -45, 0],
	[qRear(0.62), 0.085, 0.6, 0.08, 0.5, 0.035, 0.26, -75, 0.06],
	[qRear(0.4), 0.092, 0.6, 0.085, 0.5, 0.03, 0.26, -100, 0.11],
	[qRear(0), 0.09, 0.6, 0.083, 0.5, 0.03, 0.26, -100, 0.115],
]
const SKIRT_SEGMENTS = [5, 5, 14, 5]
const S_COL: number[] = [0]
for (const n of SKIRT_SEGMENTS) S_COL.push(S_COL[S_COL.length - 1] + n)
const [, , , SC_K, SC_B] = S_COL
const ARCH_SPLIT = 14 // skirt columns above a wheel arch; the rest go below the wheel's centre

/** Material numbers of grid cells. */
export const M = { paint: 1, glass: 2, black: 3, mesh: 4, lamp: 5 }

export interface Shell {
	/** Triangles by material name; names ending in `:door` belong to the driver's door. */
	parts: Map<string, THREE.BufferGeometry>
	/** The body seen from above (picture axes z, x), from the left (y, z), the front and the rear (x, y). */
	top: DepthMap
	side: DepthMap
	front: DepthMap
	rear: DepthMap
	/** The body seen from above before the headlight bowls and louvre trays were sunk into it. */
	skin: DepthMap
	/** z of the front lip of the radiator outlet in the bonnet. */
	lip: number
	intake: { front: Fn; rear: Fn; top: number; bottom: number }
	/** Waist line: x and y at a given z along the side of the car. */
	waist: (z: number) => [number, number]
	/** Centre line height of the body at z. */
	centre: Fn
	door: { front: number; rear: number; hinge: THREE.Vector3 }
	stations: { cowl: number; header: number; backlight: number; lid: number }
}

/** Two triangles for a-b-c-d, facing the side the given direction points to, on both sides of the car. */
function quad(soup: Soup, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, px: number, py: number, pz: number, lift = 0, uv?: number[]): void {
	const n = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, b))
	if (n.lengthSq() < 1e-16) return
	n.normalize()
	const points = [a, b, c, d]
	let order = [0, 1, 2, 0, 2, 3]
	if (n.x * px + n.y * py + n.z * pz < 0) {
		n.negate()
		order = [0, 2, 1, 0, 3, 2]
	}
	for (const side of [1, -1]) {
		const o = side === 1 ? order : [order[0], order[2], order[1], order[3], order[5], order[4]]
		for (const k of o) {
			const p = points[k]
			soup.push(side * (p.x + n.x * lift), p.y + n.y * lift, p.z + n.z * lift, side * n.x, n.y, n.z, uv ? uv[k * 2] : 0, uv ? uv[k * 2 + 1] : 0)
		}
	}
}

export function buildShell(): Shell {
	const fx = LINES.map((line) => spline(line.map((k) => [k[0], k[1], k[3] ?? 0])))
	const fy = LINES.map((line) => spline(line.map((k) => [k[0], k[2], k[3] ?? 0])))
	const fz = [1, 2, 3, 4, 5].map((n) =>
		spline(
			TIES.map((t) => [t[0], t[n]]),
			true,
		),
	)
	const waistAngle = spline(WAIST_ANGLE, true)
	const cabin = (s: number) => smooth(0.78, 0.66, s) * (1 - smooth(S_TIP, S_TIP - 0.2, s))

	// ---- Stations ----
	const fine = [FRONT_WHEEL, REAR_WHEEL].flatMap((w) => {
		const low = Math.sqrt(w.arch ** 2 - (0.1 - w.y) ** 2)
		return [w.z + w.arch, w.z + low, w.z, w.z - low, w.z - w.arch]
	})
	const extra = [FRONT_WHEEL, REAR_WHEEL].flatMap((w) => [0.006, 0.018, 0.04, 0.07].flatMap((d) => [w.z + w.arch - d, w.z - w.arch + d]))
	const breaks = [...new Set([S_FRONT, S_COWL, S_HEADER, S_DOOR_REAR, S_BACKLIGHT, S_TIP, S_LID, S_REAR, 1.9, 1.6, 1.42, VENT_REAR, 0.4, -0.3, -0.5, ...fine, ...extra])].sort((a, b) => b - a)
	const inArch = (z: number) => Math.abs(z - FRONT_WHEEL.z) < FRONT_WHEEL.arch || Math.abs(z - REAR_WHEEL.z) < REAR_WHEEL.arch
	// Finer rows where something is sunk into the surface: the headlights and the side intakes.
	const stations = subdivide(breaks, (a, b) => {
		const mid = (a + b) / 2
		if (mid > 1.42 && mid < 1.9) return 0.016
		if (mid < -0.5 && mid > -0.87) return 0.02
		return inArch(mid) ? 0.024 : b < S_LID ? 0.024 : a > 1.6 ? 0.028 : 0.04
	})
	const NI = stations.length
	const row = (s: number) => {
		let best = 0
		for (let i = 1; i < NI; i++) if (Math.abs(stations[i] - s) < Math.abs(stations[best] - s)) best = i
		return best
	}

	// ---- Top ----
	const top = new Grid(NI, C_W + 1)
	const P: number[][] = [0, 1, 2, 3, 4, 5].map(() => [0, 0, 0])
	const T: number[][] = [0, 1, 2, 3, 4, 5].map(() => [0, 0, 0])
	const T2in = [0, 0, 0]
	const point = [0, 0, 0]
	const m0 = [0, 0, 0]
	const m1 = [0, 0, 0]
	const unit = (out: number[], x: number, y: number, z: number) => {
		const l = Math.hypot(x, y, z) || 1
		out[0] = x / l
		out[1] = y / l
		out[2] = z / l
	}
	for (let i = 0; i < NI; i++) {
		const s = stations[i]
		for (let k = 0; k < 6; k++) {
			const z = k === 5 ? s : fz[k](s)
			P[k][0] = k === 0 ? 0 : fx[k](z)
			P[k][1] = fy[k](z)
			P[k][2] = z
		}
		const c = cabin(s)
		// Tangents across the car at each line. By default each line is passed smoothly (the
		// direction from the line before to the line after). In the cabin the side glass is flat,
		// so the roof rail arrives in the plane of the glass and the beltline is a crease.
		unit(T[0], 1, 0, 0)
		for (let k = 1; k < 5; k++) unit(T[k], P[k + 1][0] - P[k - 1][0], P[k + 1][1] - P[k - 1][1], P[k + 1][2] - P[k - 1][2])
		const glass = [0, 0, 0]
		unit(glass, P[3][0] - P[2][0], P[3][1] - P[2][1], P[3][2] - P[2][2])
		const shelf = [0, 0, 0]
		unit(shelf, P[4][0] - P[3][0], P[4][1] - P[3][1], P[4][2] - P[3][2])
		unit(T[2], lerp(T[2][0], glass[0], c), lerp(T[2][1], glass[1], c), lerp(T[2][2], glass[2], c))
		unit(T2in, lerp(T[3][0], glass[0], c), lerp(T[3][1], glass[1], c), lerp(T[3][2], glass[2], c))
		unit(T[3], lerp(T[3][0], shelf[0], c), lerp(T[3][1], shelf[1], c), lerp(T[3][2], shelf[2], c))
		const a = rad(waistAngle(s))
		unit(T[5], Math.cos(a), Math.sin(a), 0)

		for (let k = 0; k < 5; k++) {
			const n = STRIPS[k]
			const chord = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1], P[k + 1][2] - P[k][2])
			const tin = k + 1 === 3 ? T2in : T[k + 1]
			// A short handle at the waist keeps the wing's crown from ballooning.
			const out = k === 4 ? 0.9 : 1
			const into = k === 4 ? 0.75 : 1
			for (let d = 0; d < 3; d++) {
				m0[d] = T[k][d] * chord * out
				m1[d] = tin[d] * chord * into
			}
			for (let j = k === 0 ? 0 : 1; j <= n; j++) {
				hermite(P[k], m0, P[k + 1], m1, j / n, point)
				top.set(i, COL[k] + j, k === 0 && j === 0 ? 0 : point[0], point[1], point[2])
			}
		}
	}

	// ---- Headlight bowls and louvre trays, sunk into the front wings ----
	const skin = new DepthMap(1, 1, 0.9, 2.25, 0.45, 1.05)
	skin.add(top)
	const H = HEADLIGHT
	const V = LOUVRE
	const spot = new THREE.Vector3()
	const sunkAt = new Uint8Array(NI * (C_W + 1))
	for (let i = 0; i < NI && stations[i] > 0.8; i++) {
		for (let j = C_1; j < C_W; j++) {
			top.get(i, j, spot)
			const rho = Math.hypot((spot.z - H.z) / H.a, (spot.x - H.x) / H.b)
			if (rho < 1) {
				if (rho < 0.9) sunkAt[i * (C_W + 1) + j] = 1
				const d = H.depth * (1 - smooth(0.66, 0.92, rho))
				top.set(i, j, spot.x - H.normal[0] * d, spot.y - H.normal[1] * d, spot.z - H.normal[2] * d)
				continue
			}
			// Distance inside a rectangle with rounded corners.
			const radius = 0.04
			const qz = Math.abs(spot.z - (V.z0 + V.z1) / 2) - ((V.z1 - V.z0) / 2 - radius)
			const qx = Math.abs(spot.x - (V.x0 + V.x1) / 2) - ((V.x1 - V.x0) / 2 - radius)
			const inside = radius - Math.hypot(Math.max(qz, 0), Math.max(qx, 0)) - Math.min(Math.max(qz, qx), 0)
			if (inside > 0.01) top.set(i, j, spot.x, spot.y - V.depth * smooth(0.01, 0.03, inside), spot.z)
			if (inside > 0.008) sunkAt[i * (C_W + 1) + j] = 1
		}
	}
	// The inside of both is dark: every cell that touches a sunk point. That leaves a ragged dark
	// edge on the flat rim around each, which parts.ts covers with a bezel and a painted frame.
	top.each(0, NI - 1, C_1 - 1, C_W, (c, i, j) => {
		const o = i * (C_W + 1) + j
		if (sunkAt[o] || sunkAt[o + 1] || sunkAt[o + C_W + 1] || sunkAt[o + C_W + 2]) top.mat[c] = M.black
	})

	// ---- Skirt ----
	const skirtFn = [1, 2, 3, 4, 5, 6, 7, 8].map((n) =>
		spline(
			SKIRT.map((k) => [k[0], k[n]]),
			true,
		),
	)
	// The rows of the skirt follow the edge of the top: across the nose, back along the side, across the tail.
	const edge: number[][] = []
	for (let j = 0; j <= C_W; j++) edge.push([0, j])
	for (let i = 1; i < NI - 1; i++) edge.push([i, C_W])
	for (let j = C_W; j >= 0; j--) edge.push([NI - 1, j])
	const NR = edge.length
	const NC = SC_B
	const skirt = new Grid(NR, NC + 1)
	const loop = edge.map(([i, j]) => top.get(i, j))
	const sideRow = (r: number) => r > C_W && r < NR - C_W - 1
	// Outward direction of each row in plan.
	const out2: [number, number][] = loop.map((p, r) => {
		const a = loop[Math.max(0, r - 2)]
		const b = loop[Math.min(NR - 1, r + 2)]
		let tx = b.x - a.x
		let tz = b.z - a.z
		if (r < 2) [tx, tz] = [1, 0]
		if (r > NR - 3) [tx, tz] = [-1, 0]
		let nx = -tz
		let nz = tx
		// Along the flanks the rows are kept square to the car so wheel arches and door edges come out true.
		const flank = sideRow(r) ? smooth(S_FRONT, 1.72, p.z) * smooth(S_REAR, -1.72, p.z) : 0
		nx = lerp(nx, Math.hypot(nx, nz), flank)
		nz = lerp(nz, 0, flank)
		const l = Math.hypot(nx, nz) || 1
		return [nx / l, nz / l]
	})
	const archOf = (z: number) => (Math.abs(z - FRONT_WHEEL.z) <= FRONT_WHEEL.arch + 1e-6 ? FRONT_WHEEL : Math.abs(z - REAR_WHEEL.z) <= REAR_WHEEL.arch + 1e-6 ? REAR_WHEEL : null)
	const archRow: (typeof FRONT_WHEEL | null)[] = []
	// The door's rear edge sweeps forwards towards the sill.
	const sweep = (z: number) => 0.4 * (z > S_DOOR_REAR ? 1 - smooth(S_DOOR_REAR, S_DOOR_REAR + 0.8, z) : 1 - smooth(S_DOOR_REAR, S_DOOR_REAR - 0.28, z))

	const ctrl: number[][] = [0, 1, 2, 3, 4].map(() => [0, 0])
	const tan: number[][] = [0, 1, 2, 3, 4, 5].map(() => [0, 0]) // leaving W, at R, at M, into K, out of K, into B
	const p2 = [0, 0]
	const a2 = [0, 0]
	const b2 = [0, 0]
	const profile = (t: number): number[] => {
		const k = Math.min(3, Math.floor(t))
		const chord = Math.hypot(ctrl[k + 1][0] - ctrl[k][0], ctrl[k + 1][1] - ctrl[k][1])
		const t0 = k === 3 ? tan[4] : tan[k]
		const t1 = k === 2 ? tan[3] : k === 3 ? tan[5] : tan[k + 1]
		a2[0] = t0[0] * chord
		a2[1] = t0[1] * chord
		b2[0] = t1[0] * chord
		b2[1] = t1[1] * chord
		return hermite(ctrl[k], a2, ctrl[k + 1], b2, t - k, p2)
	}
	const solve = (from: number, y: number): number => {
		let t = from
		while (t < 4 && profile(t)[1] > y) t += 0.02
		if (t >= 4) return 4
		let lo = Math.max(from, t - 0.02)
		let hi = t
		for (let n = 0; n < 24; n++) {
			const mid = (lo + hi) / 2
			if (profile(mid)[1] > y) lo = mid
			else hi = mid
		}
		return (lo + hi) / 2
	}
	const u2 = (out: number[], x: number, y: number) => {
		const l = Math.hypot(x, y) || 1
		out[0] = x / l
		out[1] = y / l
	}
	const ts = new Array<number>(NC + 1)
	for (let r = 0; r < NR; r++) {
		const w = loop[r]
		const q = r <= C_W ? qFront(w.x) : r >= NR - C_W - 1 ? qRear(w.x) : qSide(w.z)
		const [dM, yM, dK, yK, dB, yB, angle, recess] = skirtFn.map((f) => f(q))
		ctrl[0][0] = 0
		ctrl[0][1] = w.y
		ctrl[2][0] = dM
		ctrl[2][1] = Math.min(yM, w.y - 0.02)
		ctrl[1][0] = dM * 0.55 - recess
		ctrl[1][1] = lerp(w.y, ctrl[2][1], 0.5)
		// Across the tail the recess holds the light bar, which runs nearly level.
		if (r >= NR - C_W - 1) ctrl[1][1] = lerp(ctrl[1][1], 0.716 - 0.02 * (w.x / 0.8) ** 2, smooth(0.9, 0.75, w.x))
		ctrl[3][0] = dK
		ctrl[3][1] = yK
		ctrl[4][0] = dB
		ctrl[4][1] = yB
		u2(tan[0], Math.cos(rad(angle)), Math.sin(rad(angle)))
		const flat = Math.min(1, recess / 0.03)
		u2(tan[1], lerp(ctrl[2][0] - ctrl[0][0], 0, flat), lerp(ctrl[2][1] - ctrl[0][1], -1, flat))
		u2(tan[2], 0, -1)
		u2(tan[3], ctrl[3][0] - ctrl[2][0], ctrl[3][1] - ctrl[2][1])
		u2(tan[4], ctrl[4][0] - ctrl[3][0], ctrl[4][1] - ctrl[3][1])
		u2(tan[5], tan[4][0], tan[4][1])

		for (let k = 0; k < 4; k++) for (let j = 0; j <= SKIRT_SEGMENTS[k]; j++) ts[S_COL[k] + j] = k + j / SKIRT_SEGMENTS[k]
		const arch = sideRow(r) ? archOf(w.z) : null
		archRow[r] = arch
		if (arch) {
			// Above the wheel the section stops at the arch; in front of and behind the wheel it
			// carries on below the opening, so the arch is a true circle.
			const half = Math.sqrt(Math.max(0, arch.arch ** 2 - (w.z - arch.z) ** 2))
			const tTop = solve(0, arch.y + half)
			// Below the wheel's centre the opening has straight sides down to the floor.
			const tBot = 4
			for (let j = 0; j <= ARCH_SPLIT; j++) ts[j] = (tTop * j) / ARCH_SPLIT
			for (let j = ARCH_SPLIT + 1; j <= NC; j++) ts[j] = lerp(tBot, 4, (j - ARCH_SPLIT - 1) / (NC - ARCH_SPLIT - 1))
		}
		const lean = sideRow(r) ? sweep(w.z) : 0
		for (let j = 0; j <= NC; j++) {
			const [d, y] = profile(ts[j])
			const low = lean > 0 ? Math.min(1, Math.max(0, (ctrl[2][1] - y) / (ctrl[2][1] - ctrl[3][1]))) ** 2.5 : 0
			skirt.set(r, j, j === 0 ? w.x : w.x + out2[r][0] * d, j === 0 ? w.y : y, w.z + out2[r][1] * d + lean * low)
		}
	}
	for (let r = 0; r < NR - 1; r++) {
		if (archRow[r] && archRow[r] === archRow[r + 1]) skirt.mat[skirt.cell(r, ARCH_SPLIT)] = 0
	}

	// ---- The intake ahead of the rear wheel: a scoop that deepens towards its rear edge ----
	for (let r = C_W + 1; r < NR - C_W - 1; r++) {
		if (loop[r].z > -0.4 || loop[r].z < -0.9) continue
		for (let j = 1; j <= NC; j++) {
			skirt.get(r, j, spot)
			if (spot.y >= INTAKE.top || spot.y <= INTAKE.bottom) continue
			const ahead = INTAKE.front(spot.y) - spot.z
			const behind = spot.z - INTAKE.rear(spot.y)
			if (ahead <= 0 || behind <= 0) continue
			const d = INTAKE.depth * smooth(0, 0.13, ahead) * smooth(0, 0.03, behind) * smooth(INTAKE.top, INTAKE.top - 0.03, spot.y) * smooth(INTAKE.bottom, INTAKE.bottom + 0.04, spot.y)
			skirt.set(r, j, spot.x - d, spot.y, spot.z)
		}
	}

	// ---- What each cell is ----
	const iCowl = row(S_COWL)
	const iHeader = row(S_HEADER)
	const iDoorRear = row(S_DOOR_REAR)
	const iBacklight = row(S_BACKLIGHT)
	const iTip = row(S_TIP)
	const iLid = row(S_LID)
	const GLASS_SCREEN = 2
	const GLASS_SIDE = 4
	const GLASS_REAR = 8
	const set = (grid: Grid, cell: number, mat: number, bits: number) => {
		grid.mat[cell] = mat
		grid.bits[cell] = bits
	}
	top.each(iCowl, iHeader, 0, C_A, (c, i, j) => set(top, c, i === iCowl || i === iHeader - 1 || j >= C_A - 1 ? M.black : M.glass, GLASS_SCREEN))
	top.each(iCowl + 3, iTip - 2, C_1, C_2, (c, i, j) => {
		const pillar = i >= iDoorRear - 1 && i <= iDoorRear
		set(top, c, pillar || j === C_1 ? M.black : M.glass, pillar || j === C_1 ? 1 : GLASS_SIDE)
	})
	top.each(iBacklight, iLid, 0, C_A, (c, i, j) => set(top, c, i === iBacklight || i === iLid - 1 || j >= C_A - 1 ? M.black : M.glass, GLASS_REAR))
	// Engine lid grille.
	const z0 = (i: number) => top.get(i, 0).z
	for (let i = iLid; i < NI - 1; i++) {
		if (z0(i) < -1.63 && z0(i + 1) > -1.86) top.each(i, i + 1, 0, 12, (c) => set(top, c, M.mesh, 1))
	}

	// The driver's door: side glass and its frame, the shoulder, and the flank down to the sill.
	top.each(iCowl, iDoorRear, C_1, C_W, (c) => (top.part[c] = 1))
	const rCowl = C_W + iCowl
	const rDoorRear = C_W + iDoorRear
	skirt.each(rCowl, rDoorRear, 0, SC_K, (c) => (skirt.part[c] = 1))

	// ---- Radiator outlet in the bonnet: a dark slot under a lip, then a floor that rises to the windscreen ----
	let iLip = 0
	while (top.get(iLip, 0).z > LIP_Z) iLip++
	const J_TUB = C_A + 4
	for (let i = iLip + 1; i < iCowl; i++) {
		const t = (i - iLip - 1) / (iCowl - iLip - 1)
		for (let j = 0; j <= J_TUB; j++) {
			const weight = 1 - smooth(J_TUB - 7, J_TUB, j)
			top.get(i, j, spot)
			if (i === iLip + 1) {
				// The first row of the floor goes straight under the lip, to make the slot.
				const lip = top.get(iLip, j)
				spot.lerp(lip.setZ(lip.z - 0.004), Math.min(1, weight * 4))
			}
			top.set(i, j, spot.x, spot.y - TUB_DEPTH * (1 - t) * weight, spot.z)
		}
	}
	top.each(iLip, iLip + 1, 0, J_TUB - 1, (c) => set(top, c, M.mesh, 128))

	// Skirt materials.
	const tail = NR - C_W - 1
	const midX = (r: number) => (loop[r].x + loop[r + 1].x) / 2
	for (let r = 0; r < NR - 1; r++) {
		const w = loop[r]
		if (r >= tail) {
			// The dark band under the ducktail that holds the light bar.
			if (midX(r) < 0.79) for (let j = 3; j < 7; j++) set(skirt, skirt.cell(r, j), M.black, 16)
		} else if (sideRow(r) && w.z < 0.87 && w.z > -0.87) {
			// Side skirt between the wheels.
			for (let j = SC_K; j < SC_B; j++) set(skirt, skirt.cell(r, j), M.black, 32)
		}
	}

	// ---- Openings: cells cut out of the skirt, with a floor set back behind them and walls around ----
	const more = { line: new Soup(), floor: new Soup(), wall: new Soup(), bar: new Soup() }
	const arc = [0]
	for (let r = 1; r < NR; r++) arc.push(arc[r - 1] + loop[r].distanceTo(loop[r - 1]))
	const sink = (r: number, j: number, depth: number) => {
		const p = skirt.get(r, j)
		p.x -= out2[r][0] * depth
		p.z -= out2[r][1] * depth
		return p
	}
	/** `ends`: 1 closes the opening with a wall at row r0, 2 at row r1. */
	const recess = (r0: number, r1: number, j0: number, j1: number, depth: number, floor: Soup, ends: number) => {
		for (let r = r0; r < r1; r++) {
			for (let j = j0; j < j1; j++) {
				skirt.mat[skirt.cell(r, j)] = 0
				const a = sink(r, j, depth)
				const b = sink(r, j + 1, depth)
				const c = sink(r + 1, j + 1, depth)
				const d = sink(r + 1, j, depth)
				quad(floor, a, b, c, d, out2[r][0], 0, out2[r][1], 0, [arc[r] / PITCH, a.y / PITCH, arc[r] / PITCH, b.y / PITCH, arc[r + 1] / PITCH, c.y / PITCH, arc[r + 1] / PITCH, d.y / PITCH])
			}
			quad(more.wall, skirt.get(r, j0), skirt.get(r + 1, j0), sink(r + 1, j0, depth), sink(r, j0, depth), 0, -1, 0)
			quad(more.wall, skirt.get(r, j1), skirt.get(r + 1, j1), sink(r + 1, j1, depth), sink(r, j1, depth), 0, 1, 0)
		}
		const along = loop[r1].clone().sub(loop[r0])
		for (let j = j0; j < j1; j++) {
			if (ends & 1) quad(more.wall, skirt.get(r0, j), skirt.get(r0, j + 1), sink(r0, j + 1, depth), sink(r0, j, depth), along.x, 0, along.z)
			if (ends & 2) quad(more.wall, skirt.get(r1, j), skirt.get(r1, j + 1), sink(r1, j + 1, depth), sink(r1, j, depth), -along.x, 0, -along.z)
		}
	}
	const first = (from: number, to: number, test: (r: number) => boolean) => {
		let r = from
		while (r < to && !test(r)) r++
		return r
	}
	// The nose: one wide intake over the splitter.
	recess(0, first(0, C_W, (r) => midX(r) >= 0.72), SC_K, SC_B, 0.15, more.floor, 2)
	// The tail: the exhaust panel in the middle, an outlet behind each rear wheel.
	const rOutlet = first(tail, NR - 1, (r) => midX(r) < 0.9)
	const rPanel = first(tail, NR - 1, (r) => midX(r) < 0.58)
	recess(rPanel, NR - 1, SC_K, SC_B, 0.045, more.wall, 1)
	recess(rOutlet, rPanel - 1, SC_K, SC_B, 0.1, more.floor, 3)
	const level = (r: number, y: number, depth: number) => {
		for (let j = SC_K; j < SC_B; j++) {
			const a = skirt.get(r, j)
			const b = skirt.get(r, j + 1)
			if (b.y <= y) {
				a.lerp(b, (a.y - y) / (a.y - b.y || 1))
				a.x -= out2[r][0] * depth
				a.z -= out2[r][1] * depth
				return a
			}
		}
		return sink(r, SC_B, depth)
	}
	for (const y of [0.345, 0.425]) {
		for (let r = rOutlet; r < rPanel - 1; r++) quad(more.wall, level(r, y, -0.006), level(r + 1, y, -0.006), level(r + 1, y, 0.1), level(r, y, 0.1), 0, 1, 0)
	}
	// The cut-out behind each front wheel.
	recess(C_W + row(FRONT_WHEEL.z - FRONT_WHEEL.arch), C_W + row(VENT_REAR), S_COL[1], SC_B, 0.11, more.wall, 2)
	// The light bar, standing a little proud of the back of its recess.
	for (let r = first(tail, NR - 1, (r) => midX(r) < 0.76); r < NR - 1; r++) {
		const a = skirt.get(r, S_COL[1])
		const b = skirt.get(r + 1, S_COL[1])
		const up = new THREE.Vector3(0, 0.008, 0)
		quad(more.bar, a.clone().add(up), b.clone().add(up), b.clone().sub(up), a.clone().sub(up), 0, 0, -1, 0.005)
	}

	// ---- Shut lines: thin dark strips lying on the surface beside a row or column of points ----
	const strip = (grid: Grid, pts: number[][], di: number, dj: number, width = 0.007) => {
		let pa: THREE.Vector3 | null = null
		let pb: THREE.Vector3 | null = null
		for (const [i, j] of pts) {
			const a = grid.get(i, j)
			const d = grid.get(i + di, j + dj).sub(a)
			const b = a.clone().addScaledVector(d, Math.min(1, width / (d.length() || 1)))
			if (pa && pb) quad(more.line, pa, a, b, pb, 0.8, 0.6, 0, 0.0012)
			pa = a
			pb = b
		}
	}
	const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, n) => a + n)
	strip(skirt, range(0, SC_K).map((j) => [rCowl, j]), -1, 0)
	strip(skirt, range(0, SC_K).map((j) => [rDoorRear, j]), 1, 0)
	strip(top, range(C_2, C_W).map((j) => [iCowl, j]), -1, 0)
	strip(top, range(C_2, C_W).map((j) => [iDoorRear, j]), 1, 0)
	strip(top, range(0, iCowl).map((i) => [i, C_1]), 0, 1, 0.006)

	// ---- Normals across the seams ----
	skirt.stitch(
		edge.map((_, r) => [r, 0]),
		top,
		edge,
	)
	const centreTop: number[][] = []
	for (let i = 0; i < NI; i++) centreTop.push([i, 0])
	top.mirrorSeam(centreTop)
	const centreSkirt: number[][] = []
	for (let j = 0; j <= NC; j++) centreSkirt.push([0, j], [NR - 1, j])
	skirt.mirrorSeam(centreSkirt)

	// ---- Triangles ----
	const names = ['', 'paint', 'glass', 'black', 'grille', 'lamp']
	const soups = new Map<string, Soup>()
	for (const grid of [top, skirt]) {
		grid.emit((c) => names[grid.mat[c]] + (grid.part[c] ? ':door' : ''), false, soups, 'grille', PITCH)
		grid.emit((c) => names[grid.mat[c]], true, soups, 'grille', PITCH)
	}
	const parts = new Map<string, THREE.BufferGeometry>()
	for (const [name, soup] of soups) parts.set(name, soup.geometry())
	parts.set('black:line', more.line.geometry())
	parts.set('grille:floor', more.floor.geometry())
	parts.set('liner:wall', more.wall.geometry())
	parts.set('brake:bar', more.bar.geometry())

	// ---- Depth pictures ----
	const topMap = new DepthMap(1, 1, -2.4, 2.4, 0, 1.06)
	topMap.add(top)
	const sideMap = new DepthMap(0, 1, 0, 1.3, -2.4, 2.4)
	sideMap.add(top, (c) => c % C_W >= C_1)
	sideMap.add(skirt)
	const frontMap = new DepthMap(2, 1, 0, 1.06, 0, 1.3)
	frontMap.add(skirt)
	frontMap.add(top)
	const rearMap = new DepthMap(2, -1, 0, 1.06, 0, 1.3)
	rearMap.add(skirt)
	rearMap.add(top)

	const hingeRow = top.get(iCowl, C_W)
	return {
		parts,
		top: topMap,
		side: sideMap,
		front: frontMap,
		rear: rearMap,
		skin,
		lip: top.get(iLip, 0).z,
		intake: INTAKE,
		waist: (z) => [fx[5](z), fy[5](z)],
		centre: fy[0],
		door: { front: S_COWL, rear: S_DOOR_REAR, hinge: new THREE.Vector3(hingeRow.x - 0.05, 0, S_COWL - 0.01) },
		stations: { cowl: S_COWL, header: S_HEADER, backlight: S_BACKLIGHT, lid: S_LID },
	}
}
