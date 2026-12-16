// The tail: fin with its dorsal fillet, rudder, tailplane, elevator with its trim tab, and the lights and aerials on them.
import * as THREE from 'three'
import { D, materials, painted, part, scaleUV, tint } from './frame'
import { bead, cove, fixedRing, leafRing, plain, type Surf } from './aero'
import { BACK, body } from './fuselage'
import { hinge, lerp, loft, mesh, naca, rod, spline, v3 } from './shape'

// Tailplane, in the airframe frame. It sits 3 degrees leading edge down, as on the real aircraft.
const STAB = { tip: 1.65, cap: 0.077, hinge: -4.26, horn: 1.5, hornZ: -4.14 }
const stabY = (z: number) => 1.07 + (-3.63 - z) * 0.05
/** How far the rounded tip has closed at station x, from 1 (full section) to 0. */
const stabRound = (x: number) => (Math.abs(x) <= STAB.tip ? 1 : Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - STAB.tip) / STAB.cap) ** 2)))
const stabLead = (x: number) => lerp(-3.68, -3.91, Math.abs(x) / STAB.tip) - 0.12 * (1 - stabRound(x))
const stabTrail = (x: number) => lerp(-4.78, -4.61, Math.abs(x) / STAB.tip) + 0.03 * (1 - stabRound(x))
const stab: Surf = (x, s, upper, lift = 0) => {
	const chord = stabLead(x) - stabTrail(x)
	const z = stabLead(x) - s * chord
	const up = naca(s, true, 0.09, 0) * chord * (0.25 + 0.75 * stabRound(x)) + lift
	return v3(x, stabY(z) + (upper ? up : -up), z)
}
const stabS = (x: number, z: number) => (stabLead(x) - z) / (stabLead(x) - stabTrail(x))

// Fin and rudder. Stations run up the fin; "upper" is the left skin.
const FIN = { foot: 1.24, top: 2.53, cap: 0.095, hornZ: -4.81, low: 0.96 }
const finRound = (y: number) => (y <= FIN.top ? 1 : Math.sqrt(Math.max(0, 1 - ((y - FIN.top) / FIN.cap) ** 2)))
const finLead = (y: number) => -3.891 - (y - 1.721) * 0.871 - 0.1 * (1 - finRound(y))
const finHinge = (y: number) => -4.396 - (y - 1.221) * 0.511
const finTrail = (y: number) => (y > 1.3 ? -4.961 - (y - 1.3) * 0.3185 : -4.961 - (1.3 - y) * 0.105) + 0.04 * (1 - finRound(y))
const fin: Surf = (y, s, upper, lift = 0) => {
	const chord = finLead(y) - finTrail(y)
	const out = naca(s, true, 0.075, 0) * chord * (0.25 + 0.75 * finRound(y)) + lift
	return v3(upper ? out : -out, y, finLead(y) - s * chord)
}
const finS = (y: number, z: number) => (finLead(y) - z) / (finLead(y) - finTrail(y))

export interface Tail {
	/** `rotation.x` deflects it; positive is trailing edge up. */
	elevator: THREE.Group
	/** `rotation.y` deflects it; positive swings the trailing edge to the left. */
	rudder: THREE.Group
}

export function buildTail(airframe: THREE.Group): Tail {
	const m = materials()
	const skin = (sections: THREE.Vector3[][], span: number) => mesh(airframe, scaleUV(loft(sections, { capStart: true, capEnd: true }), span, 1), m.skin)
	const spread = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count))
	const tipXs = [STAB.tip, STAB.tip + 0.03, STAB.tip + 0.055, STAB.tip + 0.07, STAB.tip + 0.0765]

	// Tailplane: one panel through the fuselage, then each tip ahead of the elevator's horn.
	skin([-STAB.horn, 0, STAB.horn].map((x) => fixedRing(stab, x, cove(stab, x, stabS(x, STAB.hinge)))), 3)
	for (const sign of [1, -1]) {
		const xs = [STAB.horn, ...tipXs].map((x) => x * sign)
		painted(airframe, loft(xs.map((x) => fixedRing(stab, x, cove(stab, x, stabS(x, STAB.hornZ)))), { capStart: true, capEnd: true }))
	}

	// Elevator: both halves on one torque tube, a horn at each tip, and the trim tab in the right half.
	const yh = stabY(STAB.hinge)
	const pitch = hinge(airframe, v3(-1, yh, STAB.hinge), v3(1, yh, STAB.hinge))
	const elevator = pitch.leaf
	const leaf = (xs: number[], end = 1, s0 = (x: number) => stabS(x, STAB.hinge)) =>
		mesh(elevator, pitch.into(bead(loft(xs.map((x) => leafRing(stab, x, s0(x), 0, end)), { capStart: true, capEnd: true }), Math.abs(xs[xs.length - 1] - xs[0]))), m.beaded)
	const TAB = { from: -0.16, to: -0.92, s: 0.845 }
	leaf(spread(0.13, STAB.horn - 0.004, 3))
	leaf([-0.13, TAB.from + 0.003])
	leaf(spread(TAB.from, TAB.to, 2), TAB.s)
	leaf(spread(TAB.to - 0.003, -(STAB.horn - 0.004), 2))
	for (const sign of [1, -1]) leaf([STAB.horn + 0.004, ...tipXs.slice(0, 4)].map((x) => x * sign), 1, (x) => stabS(x, STAB.hornZ - 0.03))
	// The tab, set a few degrees down, and its pushrod underneath.
	const tabRing = (x: number) => {
		const droop = (s: number) => -(s - TAB.s) * 0.1
		return [stab(x, TAB.s + 0.006, false), stab(x, TAB.s + 0.006, true), stab(x, 0.92, true, droop(0.92)), stab(x, 1, true, droop(1)), stab(x, 0.92, false, -droop(0.92))]
	}
	mesh(elevator, pitch.into(bead(loft([TAB.from - 0.004, TAB.to + 0.004].map(tabRing), { capStart: true, capEnd: true }), 0.75)), m.beaded)
	mesh(elevator, pitch.into(plain(rod(stab(-0.5, 0.72, false, 0.004), stab(-0.5, 0.9, false, 0.012), 0.004, 8), 'steel')), m.beaded)
	for (const x of [0.75, 1.35, -1.2]) {
		const from = stab(x, 0.99, true, 0.001)
		mesh(elevator, pitch.into(plain(rod(from, from.clone().add(v3(0, -0.006, -0.11)), 0.0022, 6), 'black')), m.beaded)
	}

	// Fin, and its cap ahead of the rudder's horn.
	skin(spread(FIN.foot, FIN.top, 3).map((y) => fixedRing(fin, y, cove(fin, y, finS(y, finHinge(y))))), FIN.top - FIN.foot)
	const capYs = [FIN.top, FIN.top + 0.04, FIN.top + 0.07, FIN.top + 0.088, FIN.top + 0.0945]
	painted(airframe, loft(capYs.map((y) => fixedRing(fin, y, cove(fin, y, finS(y, FIN.hornZ)))), { capStart: true, capEnd: true }))

	// Dorsal fillet: a low ridge that grows out of the top of the fuselage into the fin's leading edge.
	const ridge = spline([[-1.72, body.top(-1.72) - 0.012], D(-2.6, 1.352), D(-3.6, 1.4), D(-3.9, 1.46), [-3.891, 1.721], [-4.02, 1.87]])
	const fillet: THREE.Vector3[][] = []
	for (let i = 0; i <= 24; i++) {
		const z = lerp(-1.72, -4.02, (i / 24) ** 0.8)
		const foot = body.top(z) - 0.03
		const crest = Math.max(ridge(z), foot + 0.002)
		const half = lerp(0.03, 0.04, i / 24)
		const ring: THREE.Vector3[] = []
		for (const [across, up] of [[1, 0], [0.82, 0.3], [0.5, 0.68], [0.22, 0.93], [0, 1]]) ring.push(v3(half * across, lerp(foot, crest, up), z))
		for (const [across, up] of [[0.22, 0.93], [0.5, 0.68], [0.82, 0.3], [1, 0]]) ring.push(v3(-half * across, lerp(foot, crest, up), z))
		fillet.push(ring)
	}
	painted(airframe, loft(fillet, { capStart: true, capEnd: true }))

	// Rudder, with its horn over the top of the fin.
	const yaw = hinge(airframe, v3(0, FIN.low, finHinge(FIN.low)), v3(0, FIN.top, finHinge(FIN.top)), true)
	const rudder = yaw.leaf
	const blade = (ys: number[], s0: (y: number) => number) => mesh(rudder, yaw.into(bead(loft(ys.map((y) => leafRing(fin, y, s0(y))), { capStart: true, capEnd: true }), ys[ys.length - 1] - ys[0])), m.beaded)
	blade(spread(FIN.low, FIN.top - 0.004, 4), (y) => finS(y, finHinge(y)))
	blade([FIN.top + 0.004, ...capYs.slice(1, 4)], (y) => finS(y, FIN.hornZ - 0.03))
	const wick = fin(2.1, 0.995, true)
	mesh(rudder, yaw.into(plain(rod(v3(0, wick.y, wick.z), v3(0, wick.y - 0.01, wick.z - 0.11), 0.0022, 6), 'black')), m.beaded)

	// Tail cone fairing under the rudder, carrying the white navigation light.
	const stinger: THREE.Vector3[][] = []
	for (let i = 0; i <= 5; i++) {
		const t = i / 5
		const z = BACK - 0.11 * t
		const shrink = Math.sqrt(1 - t * t * 0.96)
		stinger.push(Array.from({ length: 14 }, (_, j) => v3(Math.sin((j / 14) * Math.PI * 2) * 0.05 * shrink, 1.0 + Math.cos((j / 14) * Math.PI * 2) * 0.055 * shrink - 0.03 * t, z)))
	}
	painted(airframe, loft(stinger, { capStart: true, capEnd: true }))
	const lens = new THREE.SphereGeometry(0.016, 14, 10)
	lens.scale(1, 1, 1.4)
	mesh(airframe, tint(lens, 'navWhite'), m.nav, v3(0, 0.972, BACK - 0.112))

	// Beacon on the fin cap, and the navigation aerial's two whiskers.
	const top = fin(FIN.top + 0.088, 0.1, true)
	part(airframe, new THREE.CylinderGeometry(0.02, 0.024, 0.014, 20), 'alu', v3(0, top.y + 0.008, top.z - 0.03))
	mesh(airframe, new THREE.CapsuleGeometry(0.017, 0.028, 8, 20), m.beacon, v3(0, top.y + 0.038, top.z - 0.03))
	const mast = fin(FIN.top + 0.03, 0.2, true)
	for (const sign of [1, -1]) {
		part(airframe, rod(v3(sign * 0.012, mast.y, mast.z), v3(sign * 0.3, mast.y + 0.02, mast.z - 0.33), 0.004, 8, 0.0025), 'stainless')
	}
	part(airframe, new THREE.BoxGeometry(0.05, 0.03, 0.09), 'white', v3(0, mast.y, mast.z - 0.01))

	// Tie-down ring under the tail.
	const ring = new THREE.TorusGeometry(0.016, 0.0035, 8, 20)
	ring.rotateY(Math.PI / 2)
	part(airframe, ring, 'steel', v3(0, body.bottom(-4.25) - 0.014, -4.25))

	return { elevator, rudder }
}
