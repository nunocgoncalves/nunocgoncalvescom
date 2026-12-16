// Inside the open case: soundboard, bridges, the cast plate with its struts and holes, strings,
// tuning pins and dampers. Every position is a point of the reference photograph (see layout.ts).
import * as THREE from 'three'
import * as L from './layout'
import type { Materials } from './materials'
import { Batch, part, place, roundRect, slab, spline, sweep, v2, v3, type P2 } from './shape'

/** Underside and top of the plate's struts where they bridge over the strings and dampers. */
const STRUT_BOTTOM = 0.938
const STRUT_TOP = 0.968
/** How far a damper lifts off its strings. */
export const DAMPER_LIFT = 0.007
export const DAMPERS = 70

export interface Interior {
	/** Lift one damper (0 is the lowest note) by `height` metres. */
	liftDamper(index: number, height: number): void
}

function resample(points: P2[], step: number): P2[] {
	const out = [points[0].clone()]
	let next = step
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1]
		const b = points[i]
		const length = a.distanceTo(b)
		while (next < length) {
			out.push(a.clone().lerp(b, next / length))
			next += step
		}
		next -= length
	}
	const last = points[points.length - 1]
	if (out[out.length - 1].distanceTo(last) > step * 0.35) out.push(last.clone())
	else out[out.length - 1].copy(last)
	return out
}

function inside(p: P2, polygon: P2[]): boolean {
	let hit = false
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const a = polygon[i]
		const b = polygon[j]
		if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
	}
	return hit
}

/** Where a ray from `origin` first meets a polyline, as a distance along the ray. */
function cast(origin: P2, direction: P2, line: P2[]): number | undefined {
	let best: number | undefined
	for (let i = 1; i < line.length; i++) {
		const a = line[i - 1]
		const ex = line[i].x - a.x
		const ey = line[i].y - a.y
		const cross = direction.x * ey - direction.y * ex
		if (Math.abs(cross) < 1e-9) continue
		const t = ((a.x - origin.x) * ey - (a.y - origin.y) * ex) / cross
		const u = ((a.x - origin.x) * direction.y - (a.y - origin.y) * direction.x) / cross
		if (t > 0 && u >= 0 && u <= 1 && (best === undefined || t < best)) best = t
	}
	return best
}

function along(line: P2[], fraction: number): P2 {
	let total = 0
	for (let i = 1; i < line.length; i++) total += line[i].distanceTo(line[i - 1])
	let left = total * fraction
	for (let i = 1; i < line.length; i++) {
		const length = line[i].distanceTo(line[i - 1])
		if (left <= length) return line[i - 1].clone().lerp(line[i], left / length)
		left -= length
	}
	return line[line.length - 1].clone()
}

function circle(centre: P2, rx: number, rz = rx, count = 28, power = 2): P2[] {
	const out: P2[] = []
	for (let i = 0; i < count; i++) {
		const angle = (i / count) * Math.PI * 2
		const c = Math.cos(angle)
		const s = Math.sin(angle)
		out.push(v2(centre.x + Math.sign(c) * Math.abs(c) ** (2 / power) * rx, centre.y + Math.sign(s) * Math.abs(s) ** (2 / power) * rz))
	}
	return out
}

function table(points: [number, number][], x: number): number {
	if (x <= points[0][0]) return points[0][1]
	for (let i = 1; i < points.length; i++) {
		if (x <= points[i][0]) return THREE.MathUtils.mapLinear(x, points[i - 1][0], points[i][0], points[i - 1][1], points[i][1])
	}
	return points[points.length - 1][1]
}

/** The five string sections between the struts: note numbers (1 to 88) and their span at the agraffes, in photograph pixels. */
const SECTIONS = [
	{ first: 1, last: 20, x0: 97, x1: 251 },
	{ first: 21, last: 34, x0: 304, x1: 396 },
	{ first: 35, last: 52, x0: 410, x1: 540 },
	{ first: 53, last: 70, x0: 556, x1: 686 },
	{ first: 71, last: 88, x0: 700, x1: 836 },
]
/** The line the speaking lengths start on: agraffes up to note 52, then the capo bar. */
const FRONT_LINE: [number, number][][] = [
	[
		[90, 1318],
		[170, 1310],
		[251, 1298],
	],
	[
		[300, 1318],
		[350, 1290],
		[405, 1257],
		[470, 1250],
		[540, 1246],
	],
]
const CAPO = 1238

export function buildInterior(group: THREE.Group, m: Materials): Interior {
	const box = new THREE.BoxGeometry(1, 1, 1)

	// --- Soundboard, with the dark action cavity in front of it ---
	const wall = (z: number) => L.rimThickness(z) - 0.002
	part(group, slab(L.plan(-0.535, wall), L.SOUNDBOARD_TOP - 0.012, L.SOUNDBOARD_TOP, { bottom: false }), m.soundboard)
	const cavity = new Batch()
	cavity.add(box, place(0, 0.79, -0.38, 1.44, 0.02, 0.36))
	cavity.add(box, place(0, 0.815, -0.556, 1.44, 0.05, 0.04))
	part(group, cavity.build(), m.dark)

	// --- Bridges ---
	const longBridge = spline(
		L.pxs([
			[170, 290],
			[183, 320],
			[198, 362],
			[214, 405],
			[240, 465],
			[267, 531],
			[300, 605],
			[335, 685],
			[370, 760],
			[405, 822],
			[444, 875],
			[500, 964],
			[533, 1020],
			[555, 1057],
			[610, 1098],
			[667, 1134],
			[745, 1170],
			[822, 1201],
			[850, 1211],
		]),
		90,
	)
	const bassBridge = spline(
		L.pxs([
			[238, 228],
			[250, 230],
			[280, 240],
			[311, 261],
			[335, 300],
			[355, 355],
			[383, 444],
			[400, 533],
			[403, 552],
		]),
		30,
	)
	const bridge = (line: P2[], top: number, from: number, to: number) => {
		const path = resample(line.slice(from, to), 0.035).map((p) => v3(p.x, 0, p.y))
		part(group, sweep(path, roundRect(-0.017, L.SOUNDBOARD_TOP - 0.002, 0.017, top - 0.0035, 0.003, 2)), m.maple)
		part(group, sweep(path, roundRect(-0.0165, top - 0.0045, 0.0165, top - 0.0012, 0.001, 1)), m.graphite)
	}
	bridge(longBridge, L.STRINGS, 3, longBridge.length - 2)
	bridge(bassBridge, L.BASS_STRINGS, 1, bassBridge.length - 1)

	// --- The plate ---
	const perimeter = L.plan(L.px(0, 1240).y, (z) => L.rimThickness(z) + 0.012, L.px(0, 168).y)
	const bassEdge = spline(
		L.pxs([
			[68, 174],
			[88, 195],
			[97, 220],
			[111, 278],
			[127, 345],
			[144, 417],
			[165, 490],
			[185, 555],
		]),
		24,
	)
	const bridgeEdge = spline(
		L.pxs([
			[185, 555],
			[193, 500],
			[180, 440],
			[169, 370],
			[170, 318],
			[184, 304],
			[200, 312],
			[222, 350],
			[240, 400],
			[262, 455],
			[290, 525],
			[322, 600],
			[357, 680],
			[392, 755],
			[430, 815],
			[470, 865],
			[525, 950],
			[560, 1005],
			[585, 1040],
			[640, 1080],
			[700, 1115],
			[775, 1150],
			[836, 1182],
		]),
		110,
	)
	const web = [...perimeter, ...bassEdge, ...bridgeEdge.slice(1)]
	const eye = spline(
		L.pxs([
			[262, 160],
			[325, 222],
			[357, 315],
			[390, 425],
			[408, 495],
			[412, 560],
			[395, 590],
			[372, 520],
			[350, 440],
			[325, 360],
			[300, 290],
			[262, 235],
			[253, 190],
		]),
		56,
		true,
	).slice(1)
	const windowHole = circle(L.px(180, 192), 0.05, 0.078, 36, 3)
	const holeCentres = L.pxs([
		[407, 213],
		[444, 312],
		[457, 412],
		[477, 567],
		[493, 685],
		[518, 797],
		[595, 945],
		[657, 1008],
	])
	const holes = [eye, windowHole, ...holeCentres.map((c) => circle(c, 0.031))]
	part(group, slab(web, L.PLATE_TOP - 0.02, L.PLATE_TOP, { radius: 0.004, radiusBottom: 0, segments: 2, holes, bottom: false, crease: 0.9 }), m.plate)

	// The pin block area, from the front of the case back to the agraffes.
	const edge = 0.714
	const pinArea: P2[] = [v2(-edge, L.PLATE_FRONT), v2(edge, L.PLATE_FRONT), v2(edge, L.px(0, 1226).y)]
	for (const [x, y] of [
		[550, 1226],
		[540, 1238],
		[470, 1242],
		[405, 1249],
		[350, 1282],
		[302, 1308],
		[296, 1262],
		[290, 1240],
		[268, 1240],
		[260, 1262],
		[251, 1290],
		[170, 1302],
		[102, 1310],
		[98, 1262],
	]) {
		pinArea.push(L.px(x, y))
	}
	pinArea.push(v2(-edge, L.px(0, 1262).y))
	part(group, slab(pinArea, L.PLATE_TOP - 0.03, L.PLATE_TOP, { radius: 0.004, radiusBottom: 0, segments: 2, bottom: false }), m.plate)

	const onPlate = (p: P2) => inside(p, pinArea) || (inside(p, web) && !inside(p, eye) && !inside(p, windowHole))

	// Raised rib round the edge of the plate, and a boss round each of the round holes.
	const flange = L.inset((z) => L.rimThickness(z) + 0.024).filter((p, i) => (p.x > 0 ? p.y < L.px(0, 1215).y : p.y < L.px(0, 190).y) && i % 2 === 0)
	part(group, sweep(flange.map((p) => v3(p.x, 0, p.y)), roundRect(-0.008, L.PLATE_TOP - 0.003, 0.008, L.PLATE_TOP + 0.011, 0.005, 2)), m.plate)
	const cast3 = new Batch()
	const boss = new THREE.LatheGeometry([v2(0.0312, -0.019), v2(0.0312, 0.006), v2(0.034, 0.0095), v2(0.039, 0.0105), v2(0.046, 0.0085), v2(0.058, 0.0003)], 30)
	for (const c of holeCentres) cast3.add(boss, place(c.x, L.PLATE_TOP, c.y))

	// Struts. Over the plate they stand on it as ribs; between, they arch over the strings and dampers.
	const strut = (points: [number, number][], half: number, curved = true, capo = false) => {
		const line = L.pxs(points)
		const path = resample(curved ? spline(line, points.length * 8) : line, 0.045)
		const floor = (p: P2) => (onPlate(p) || (capo && p.x > L.px(548, 1220).x) ? L.PLATE_TOP - 0.003 : STRUT_BOTTOM)
		cast3.add(
			sweep(path.map((p) => v3(p.x, 0, p.y)), (i) => roundRect(-half, floor(path[i]), half, STRUT_TOP, [0.002, 0.002, 0.006, 0.006], 2)),
			new THREE.Matrix4(),
		)
	}
	// The two long bass struts that cross, the tenor strut, the two treble struts, the diagonal brace and the front bar.
	strut(
		[
			[88, 1268],
			[185, 555],
			[258, 139],
			[264, 100],
		],
		0.01,
		false,
	)
	strut(
		[
			[272, 1246],
			[185, 555],
			[165, 490],
			[144, 417],
			[127, 345],
			[111, 278],
			[97, 220],
			[84, 185],
		],
		0.01,
	)
	strut(
		[
			[284, 1246],
			[340, 940],
			[395, 640],
			[410, 560],
			[440, 500],
			[480, 462],
			[528, 440],
		],
		0.01,
	)
	strut(
		[
			[547, 1222],
			[547, 1090],
			[547, 960],
			[553, 880],
			[575, 800],
		],
		0.0095,
	)
	strut(
		[
			[692, 1222],
			[692, 1100],
			[694, 1030],
			[704, 988],
		],
		0.0095,
	)
	strut(
		[
			[286, 1246],
			[542, 962],
		],
		0.008,
		false,
	)
	strut(
		[
			[403, 1232],
			[403, 1284],
		],
		0.008,
		false,
	)
	strut(
		[
			[62, 1268],
			[85, 1268],
			[270, 1246],
			[400, 1232],
			[545, 1222],
			[690, 1223],
			[852, 1223],
		],
		0.012,
		true,
		true,
	)
	part(group, cast3.build(), m.plate)

	// --- Strings ---
	const steel = new Batch()
	const copper = new Batch()
	const nickel = new Batch()
	const brass = new Batch()
	const red = new Batch()
	const lean = v2(-0.117, -1).normalize()
	const feltLines: P2[][] = [[], [], [], [], []]
	const damperSeats: { p: P2; y: number; angle: number; length: number }[] = []
	const hitchFelt: P2[][] = [[], []]

	for (const [sectionIndex, sec] of SECTIONS.entries()) {
		const count = sec.last - sec.first + 1
		for (let note = sec.first; note <= sec.last; note++) {
			const xPx = sec.x0 + ((note - sec.first + 0.5) / count) * (sec.x1 - sec.x0)
			const start = L.px(xPx, sectionIndex < 3 ? table(FRONT_LINE[Math.min(sectionIndex, 1)], xPx) : CAPO)
			const bass = note <= 20
			const height = bass ? L.BASS_STRINGS : L.STRINGS
			let direction: P2
			let end: P2
			if (bass) {
				end = along(bassBridge, 0.06 + (0.88 * (note - 1)) / 19)
				direction = end.clone().sub(start).normalize()
			} else {
				direction = lean
				end = start.clone().addScaledVector(lean, cast(start, lean, longBridge) ?? 0.1)
			}
			// Past the bridge the string runs on to a hitch pin in the plate.
			let beyond = 0.03
			while (beyond < 0.3 && !onPlate(end.clone().addScaledVector(direction, beyond))) beyond += 0.005
			beyond += bass ? 0.045 : 0.035
			const hitch = end.clone().addScaledVector(direction, beyond)
			hitchFelt[bass ? 0 : 1].push(end.clone().addScaledVector(direction, beyond - 0.022))
			feltLines[sectionIndex].push(start.clone().addScaledVector(direction, -0.024))

			const strings = bass ? (note <= 8 ? 1 : 2) : 3
			const spacing = bass ? 0.0048 : 0.0036
			const across = v2(-direction.y, direction.x)
			for (let k = 0; k < strings; k++) {
				const offset = (k - (strings - 1) / 2) * spacing
				const a = start.clone().addScaledVector(across, offset)
				const b = end.clone().addScaledVector(across, offset)
				const h = hitch.clone().addScaledVector(across, offset * 1.6)
				// Tuning pins stand in staggered rows in front of the agraffes.
				const row = bass ? (strings === 1 ? note % 2 : (note % 2) * 2 + k) : (note % 2) * 3 + k
				const pin = a.clone().addScaledVector(direction, -(bass ? 0.05 + row * 0.02 : 0.046 + row * 0.0165))
				pin.x += offset * 0.5
				const wrap = L.PLATE_TOP + 0.014
				const radius = bass ? 0.0007 : THREE.MathUtils.mapLinear(note, 21, 88, 0.00085, 0.00065)
				const A = v3(a.x, height, a.y)
				const B = v3(b.x, height, b.y)
				steel.rod(v3(pin.x, wrap, pin.y), A, radius, radius, 3)
				steel.rod(A, B, radius, radius, 3)
				steel.rod(B, v3(h.x, L.PLATE_TOP + 0.004, h.y), radius, radius, 3)
				if (bass) {
					const thick = THREE.MathUtils.mapLinear(note, 1, 20, 0.0028, 0.0013)
					copper.rod(A.clone().lerp(B, 0.022), A.clone().lerp(B, 0.985), thick, thick, thick > 0.002 ? 7 : 5, true, true)
				}
				nickel.rod(v3(pin.x, L.PLATE_TOP - 0.001, pin.y), v3(pin.x, wrap + 0.011, pin.y), 0.0034, 0.0031, 9, false, true)
				steel.rod(v3(pin.x, wrap - 0.004, pin.y), v3(pin.x, wrap + 0.003, pin.y), 0.0044, 0.0044, 8)
				nickel.rod(v3(h.x, L.PLATE_TOP - 0.001, h.y), v3(h.x, L.PLATE_TOP + 0.007, h.y), 0.0024, 0.0022, 4, false, true)
				// Two bridge pins hold each string in its zigzag across the bridge.
				for (const [d, s] of [
					[-0.009, 0.0011],
					[0.009, -0.0011],
				]) {
					const q = b.clone().addScaledVector(direction, d).addScaledVector(across, s)
					nickel.rod(v3(q.x, height - 0.002, q.y), v3(q.x, height + 0.0022, q.y), 0.0011, 0.0011, 3, false, true)
				}
			}
			if (sectionIndex < 3) brass.rod(v3(start.x, L.PLATE_TOP - 0.001, start.y), v3(start.x, height + 0.0035, start.y), 0.0048, 0.004, 6, false, true)
			if (note <= DAMPERS) {
				const length = THREE.MathUtils.mapLinear(note, 1, DAMPERS, 0.112, 0.06)
				const z = L.px(0, 1215).y - length / 2
				const p = start.clone().addScaledVector(direction, (z - start.y) / direction.y)
				damperSeats.push({ p, y: height, angle: Math.atan2(direction.x, direction.y), length })
			}
		}
	}

	// Red felt: under the strings between the pins and the agraffes, and in front of the hitch pins.
	const feltStrip = (line: P2[], width: number) => {
		if (line.length < 2) return
		const first = line[0].clone().addScaledVector(line[0].clone().sub(line[1]).normalize(), 0.006)
		const last = line[line.length - 1].clone().addScaledVector(line[line.length - 1].clone().sub(line[line.length - 2]).normalize(), 0.006)
		const path = [first, ...line.filter((_, i) => i % 3 === 1), last].map((p) => v3(p.x, 0, p.y))
		red.add(sweep(path, roundRect(-width / 2, L.PLATE_TOP - 0.001, width / 2, L.PLATE_TOP + 0.0035, 0.001, 1)), new THREE.Matrix4())
	}
	for (const line of feltLines) feltStrip(line, 0.024)
	for (const line of hitchFelt) feltStrip(line, 0.014)

	// Screws that hold the plate down round its edge, and the nose bolts where struts meet.
	const screws = L.inset((z) => L.rimThickness(z) + 0.024)
	let travelled = 0.12
	for (let i = 1; i < screws.length; i++) {
		travelled += screws[i].distanceTo(screws[i - 1])
		const p = screws[i]
		if (travelled < 0.21 || (p.x > 0 ? p.y > L.px(0, 1200).y : p.y > L.px(0, 200).y)) continue
		travelled = 0
		nickel.rod(v3(p.x, L.PLATE_TOP + 0.01, p.y), v3(p.x, L.PLATE_TOP + 0.0145, p.y), 0.0075, 0.006, 12, false, true)
	}
	for (const [x, y] of [
		[185, 555],
		[529, 938],
		[410, 668],
		[403, 1284],
		[278, 1246],
	]) {
		const p = L.px(x, y)
		nickel.rod(v3(p.x, STRUT_TOP - 0.002, p.y), v3(p.x, STRUT_TOP + 0.005, p.y), 0.0105, 0.0105, 6, false, true)
		nickel.rod(v3(p.x, STRUT_TOP + 0.005, p.y), v3(p.x, STRUT_TOP + 0.0095, p.y), 0.0085, 0.004, 10, false, true)
	}
	for (let i = 0; i < 9; i++) {
		const x = -0.64 + i * 0.16
		nickel.rod(v3(x, L.PLATE_TOP - 0.001, L.PLATE_FRONT - 0.03), v3(x, L.PLATE_TOP + 0.003, L.PLATE_FRONT - 0.03), 0.007, 0.006, 12, false, true)
	}

	part(group, steel.build(), m.steel)
	part(group, copper.build(), m.copper)
	part(group, nickel.build(), m.nickel)
	part(group, brass.build(), m.brass)
	part(group, red.build(), m.redFelt)

	// --- Dampers: a lacquered head on two felts, one per note, each able to lift ---
	const head = sweep([v3(0, 0, -0.5), v3(0, 0, 0.5)], roundRect(-0.0048, 0.0105, 0.0048, 0.027, [0.0008, 0.0008, 0.0042, 0.0042], 2))
	const feltParts = new Batch()
	feltParts.add(box, place(0, 0.0052, -0.25, 0.0086, 0.0104, 0.42))
	feltParts.add(box, place(0, 0.0052, 0.25, 0.0086, 0.0104, 0.42))
	const heads = new THREE.InstancedMesh(head, m.ebony, damperSeats.length)
	const felts = new THREE.InstancedMesh(feltParts.build(), m.whiteFelt, damperSeats.length)
	const seats = damperSeats.map((seat, i) => {
		const matrix = new THREE.Matrix4().compose(v3(seat.p.x, seat.y + 0.0006, seat.p.y), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), seat.angle), v3(1, 1, seat.length))
		heads.setMatrixAt(i, matrix)
		felts.setMatrixAt(i, matrix)
		return matrix
	})
	group.add(heads, felts)

	const scratch = new THREE.Matrix4()
	return {
		liftDamper(index, height) {
			const seat = seats[index]
			if (!seat) return
			scratch.copy(seat)
			scratch.elements[13] += height
			heads.setMatrixAt(index, scratch)
			felts.setMatrixAt(index, scratch)
			heads.instanceMatrix.needsUpdate = true
			felts.instanceMatrix.needsUpdate = true
		},
	}
}
