// The fuselage: one lofted body from the nose bowl to the tail cone, with the glazing, the pilot's
// door and the top cowling cut out of it, and a liner inside the cabin and the engine bay.
import * as THREE from 'three'
import { printed, tag } from '../kit'
import { D, NOSE, materials, tint, white, wingPoint } from './frame'
import { hinge, mesh, rounded, smooth, spline, v3 } from './shape'

/** A vertex: position then normal. */
type V = number[]
type Tri = V[]

const WING_TOP = [0.02, 0.05, 0.1, 0.18, 0.3, 0.42, 0.55, 0.7, 0.85, 1].map((s) => {
	const p = wingPoint(0.5, s, true)
	return [p.z, p.y]
})
const top = spline([
	[2.42, 1.04], D(2.2, 1.515), D(2.0, 1.545), D(1.7, 1.572), D(1.4, 1.575), D(1.19, 1.565),
	D(1.1, 1.63), D(1.0, 1.71), D(0.9, 1.78), D(0.8, 1.84), D(0.7, 1.89),
	...WING_TOP,
	D(-1.5, 1.375), D(-2, 1.325), D(-3, 1.21), D(-3.9, 1.075), D(-4.47, 0.975),
])
const bottom = spline([
	[2.42, 0.78], D(2.27, 1.2), D(2.2, 1.07), D(2.1, 0.94), D(2.0, 0.84), D(1.9, 0.76), D(1.8, 0.695), D(1.7, 0.655), D(1.6, 0.63),
	D(1.45, 0.615), D(1.2, 0.585), D(1.0, 0.565), D(0.6, 0.525), D(0.2, 0.51), D(0, 0.508), D(-0.5, 0.515), D(-1, 0.53),
	D(-2, 0.572), D(-3, 0.622), D(-4, 0.672), D(-4.47, 0.695),
])
const width = spline([
	[2.4, 0.4], [2.28, 0.405], [2.1, 0.43], [1.9, 0.45], [1.6, 0.475], [1.372, 0.49], [1.1, 0.51], [0.8, 0.52], [-0.4, 0.52],
	[-0.9, 0.5], [-1.3, 0.465], [-1.9, 0.39], [-2.5, 0.315], [-3.5, 0.175], [-4.3, 0.07], [-4.38, 0.058],
])
const upper = spline([[2.4, 2.8], [2.2, 3.2], [1.4, 3.2], [1.1, 3.6], [0.83, 6], [0.6, 8], [-0.75, 8], [-1.1, 5], [-1.6, 3], [-2.2, 2.6], [-4.4, 2.4]])
const lower = spline([[2.4, 2.8], [2.0, 3], [1.3, 3.4], [-1.0, 3.4], [-2.2, 3], [-4.4, 2.4]])
const waist = spline([[2.4, 0.5], [1.4, 0.5], [0.8, 0.42], [-1.0, 0.42], [-2.0, 0.55], [-4.4, 0.55]])

/** The front of the fuselage and the back of the tail cone. */
export const FRONT = NOSE.ringZ
export const BACK = -4.38

/** How far the nose bowl has rounded over at station z, from 0 to 1. */
function bowl(z: number): number {
	const t = Math.min(Math.max((z - (FRONT - 0.09)) / 0.09, 0), 1)
	return 1 - Math.sqrt(1 - t * t)
}

/** The fuselage's shape. `inset` moves the surface inwards, for liners. */
export const body = {
	top: (z: number, inset = 0) => top(z) - 0.02 * bowl(z) - inset,
	bottom: (z: number, inset = 0) => bottom(z) + inset,
	width: (z: number, inset = 0) => width(z) - 0.075 * bowl(z) - inset,
	waist: (z: number) => bottom(z) + waist(z) * (top(z) - bottom(z)),
	/** Half-width of the body at height y. */
	side(z: number, y: number, inset = 0): number {
		const ym = body.waist(z)
		const s = y >= ym ? (y - ym) / (body.top(z, inset) - ym) : (ym - y) / (ym - body.bottom(z, inset))
		const n = y >= ym ? upper(z) : lower(z)
		return s >= 1 ? 0 : body.width(z, inset) * (1 - s ** n) ** (1 / n)
	},
	/** A point on the left side of the skin at station z and height y, `lift` metres outside it. */
	at: (z: number, y: number, lift = 0) => v3(body.side(z, y) + lift, y, z),
	/** A point of the section at station z; angle 0 is the top centre and a quarter turn the left side. */
	ring(z: number, angle: number, inset = 0): THREE.Vector3 {
		const c = Math.cos(angle)
		const s = Math.sin(angle)
		const n = c >= 0 ? upper(z) : lower(z)
		const ym = body.waist(z)
		const reach = c >= 0 ? body.top(z, inset) - ym : ym - body.bottom(z, inset)
		return v3(body.width(z, inset) * Math.sign(s) * Math.abs(s) ** (2 / n), ym + reach * Math.sign(c) * Math.abs(c) ** (2 / n), z)
	},
}


function stations(runs: number[][]): number[] {
	const out: number[] = []
	for (const [from, to, step] of runs) {
		const count = Math.round((from - to) / step)
		for (let i = 0; i < count; i++) out.push(from + ((to - from) * i) / count)
	}
	out.push(runs[runs.length - 1][1])
	return out
}

/** The body as triangles between the given stations (front to back), capped at the ends when asked. */
function shell(zs: number[], inset: number, inward: boolean, caps: boolean, AROUND = 80): Tri[] {
	const rows = zs.map((z) => Array.from({ length: AROUND }, (_, j) => body.ring(z, (j / AROUND) * Math.PI * 2, inset)))
	const sign = inward ? -1 : 1
	const verts: V[][] = rows.map((row, i) =>
		row.map((p, j) => {
			const du = rows[Math.min(i + 1, rows.length - 1)][j].clone().sub(rows[Math.max(i - 1, 0)][j])
			const dv = row[(j + 1) % AROUND].clone().sub(row[(j + AROUND - 1) % AROUND])
			const n = dv.cross(du).normalize().multiplyScalar(sign)
			return [p.x, p.y, p.z, n.x, n.y, n.z]
		}),
	)
	const tris: Tri[] = []
	const push = (a: V, b: V, c: V) => tris.push(inward ? [a, b, c] : [a, c, b])
	for (let i = 0; i < rows.length - 1; i++) {
		for (let j = 0; j < AROUND; j++) {
			const k = (j + 1) % AROUND
			push(verts[i][j], verts[i + 1][j], verts[i + 1][k])
			push(verts[i][j], verts[i + 1][k], verts[i][k])
		}
	}
	if (caps) {
		for (const [i, nz] of [[0, 1], [rows.length - 1, -1]]) {
			const z = zs[i]
			const flat = (p: THREE.Vector3): V => [p.x, p.y, p.z, 0, 0, nz * sign]
			const centre = flat(v3(0, (body.top(z, inset) + body.bottom(z, inset)) / 2, z))
			for (let j = 0; j < AROUND; j++) {
				const a = flat(rows[i][j])
				const b = flat(rows[i][(j + 1) % AROUND])
				if (nz > 0) push(centre, a, b)
				else push(centre, b, a)
			}
		}
	}
	return tris
}

const mix = (a: V, b: V, t: number): V => a.map((value, i) => value + (b[i] - value) * t)

/**
 * Cut a convex outline out of a surface. The outline is in the side view ([z, y]) or, with `front`,
 * in the front view ([x, y]). Returns the triangles inside it, the rest, and the cut edge.
 */
function carve(tris: Tri[], outline: number[][], pick: (tri: Tri) => boolean, front = false): { inside: Tri[]; outside: Tri[]; rim: V[][] } {
	let area = 0
	for (let i = 0; i < outline.length; i++) {
		const [ax, ay] = outline[i]
		const [bx, by] = outline[(i + 1) % outline.length]
		area += ax * by - bx * ay
	}
	const poly = area < 0 ? outline.slice().reverse() : outline
	const lo = [Infinity, Infinity]
	const hi = [-Infinity, -Infinity]
	for (const [a, b] of poly) {
		lo[0] = Math.min(lo[0], a)
		lo[1] = Math.min(lo[1], b)
		hi[0] = Math.max(hi[0], a)
		hi[1] = Math.max(hi[1], b)
	}
	const ua = front ? 0 : 2
	const inside: Tri[] = []
	const outside: Tri[] = []
	const rim: V[][] = []
	const fan = (into: Tri[], verts: V[]) => {
		for (let i = 1; i < verts.length - 1; i++) into.push([verts[0], verts[i], verts[i + 1]])
	}
	for (const tri of tris) {
		const a0 = Math.min(tri[0][ua], tri[1][ua], tri[2][ua])
		const a1 = Math.max(tri[0][ua], tri[1][ua], tri[2][ua])
		const b0 = Math.min(tri[0][1], tri[1][1], tri[2][1])
		const b1 = Math.max(tri[0][1], tri[1][1], tri[2][1])
		if (a1 < lo[0] || a0 > hi[0] || b1 < lo[1] || b0 > hi[1] || !pick(tri)) {
			outside.push(tri)
			continue
		}
		// A triangle wholly beyond one edge is left whole, so only triangles at the outline get cut up.
		const beyond = poly.some(([ax, ay], e) => {
			const [bx, by] = poly[(e + 1) % poly.length]
			return tri.every((v) => (bx - ax) * (v[1] - ay) - (by - ay) * (v[ua] - ax) <= 1e-9)
		})
		if (beyond) {
			outside.push(tri)
			continue
		}
		let verts: V[] = tri
		let flags: boolean[] = [false, false, false]
		for (let e = 0; e < poly.length && verts.length > 0; e++) {
			const [ax, ay] = poly[e]
			const [bx, by] = poly[(e + 1) % poly.length]
			const dist = verts.map((v) => (bx - ax) * (v[1] - ay) - (by - ay) * (v[ua] - ax))
			if (dist.every((d) => d >= -1e-9)) continue
			if (dist.every((d) => d <= 1e-9)) {
				fan(outside, verts)
				verts = []
				break
			}
			const keep: V[] = []
			const keepFlags: boolean[] = []
			const drop: V[] = []
			for (let i = 0; i < verts.length; i++) {
				const k = (i + 1) % verts.length
				const cut = () => mix(verts[i], verts[k], dist[i] / (dist[i] - dist[k]))
				if (dist[i] >= 0) {
					keep.push(verts[i])
					keepFlags.push(flags[i])
					if (dist[k] < 0) {
						const m = cut()
						keep.push(m)
						keepFlags.push(true)
						drop.push(m)
					}
				} else {
					drop.push(verts[i])
					if (dist[k] >= 0) {
						const m = cut()
						keep.push(m)
						keepFlags.push(flags[i])
						drop.push(m)
					}
				}
			}
			fan(outside, drop)
			verts = keep
			flags = keepFlags
		}
		if (verts.length > 2) {
			fan(inside, verts)
			for (let i = 0; i < verts.length; i++) if (flags[i]) rim.push([verts[i], verts[(i + 1) % verts.length]])
		}
	}
	return { inside, outside, rim }
}

// The livery texture covers this much of the side view, in the airframe frame.
const Z0 = -4.6
const Z1 = 2.6
const Y0 = 0.15
const Y1 = 1.75

function geometry(tris: Tri[], painted = false): THREE.BufferGeometry {
	const position = new Float32Array(tris.length * 9)
	const normal = new Float32Array(tris.length * 9)
	const uv = new Float32Array(tris.length * 6)
	tris.forEach((tri, t) => {
		const left = tri[0][0] + tri[1][0] + tri[2][0] >= 0
		tri.forEach((v, k) => {
			const length = Math.hypot(v[3], v[4], v[5]) || 1
			position.set([v[0], v[1], v[2]], t * 9 + k * 3)
			normal.set([v[3] / length, v[4] / length, v[5] / length], t * 9 + k * 3)
			if (painted) {
				const u = (v[2] - Z0) / (Z1 - Z0)
				const h = (v[1] - Y0) / (Y1 - Y0) / 2
				uv.set([left ? 1 - u : u, left ? 0.5 + h : h], t * 6 + k * 2)
			}
		})
	})
	const out = new THREE.BufferGeometry()
	out.setAttribute('position', new THREE.BufferAttribute(position, 3))
	out.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
	out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	return out
}

/** A band from a cut edge `depth` metres into the skin: the edge of the sheet, a window reveal or a door jamb. */
function reveal(rim: V[][], depth: number): THREE.BufferGeometry {
	const position: number[] = []
	for (const [a, b] of rim) {
		const a2 = [a[0] - a[3] * depth, a[1] - a[4] * depth, a[2] - a[5] * depth]
		const b2 = [b[0] - b[3] * depth, b[1] - b[4] * depth, b[2] - b[5] * depth]
		// Both faces, so one material serves either side.
		position.push(a[0], a[1], a[2], b[0], b[1], b[2], b2[0], b2[1], b2[2], a[0], a[1], a[2], b2[0], b2[1], b2[2], a2[0], a2[1], a2[2])
		position.push(b[0], b[1], b[2], a[0], a[1], a[2], b2[0], b2[1], b2[2], b2[0], b2[1], b2[2], a[0], a[1], a[2], a2[0], a2[1], a2[2])
	}
	const out = new THREE.BufferGeometry()
	out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	out.computeVertexNormals()
	return out
}

/** Corners read off the handbook's side view, [z, y, radius], as a rounded outline in the airframe frame. */
function outline(corners: number[][], grow = 0): number[][] {
	const cz = corners.reduce((sum, c) => sum + c[0], 0) / corners.length
	const cy = corners.reduce((sum, c) => sum + c[1], 0) / corners.length
	return rounded(
		corners.map(([z, y, r = 0]) => {
			const length = Math.hypot(z - cz, y - cy)
			const [az, ay] = D(z + ((z - cz) / length) * grow, y + ((y - cy) / length) * grow)
			return [az, ay, r + (r > 0 ? grow : 0)]
		}),
		8,
	)
}

const DOOR = [[0.555, 0.7, 0.05], [0.36, 1.775, 0.035], [-0.365, 1.675, 0.06], [-0.3, 0.665, 0.13]]
const DOOR_WINDOW = [[0.452, 1.345, 0.035], [0.386, 1.737, 0.035], [-0.327, 1.642, 0.05], [-0.287, 1.268, 0.07]]
const SIDE_WINDOW = [[-0.43, 1.605, 0.05], [-0.97, 1.512, 0.06], [-1.13, 1.235, 0.05], [-0.4, 1.265, 0.06]]
const WINDSHIELD = [[0.491, 1.385, 0.04], [0.8, 1.4, 0.12], [1.0, 1.475, 0.12], [1.21, 1.585], [1.21, 1.75], [0.8, 2.02], [0.415, 1.8, 0.04]]
const REAR_WINDOW = [[-1.285, 1.295, 0.06], [-1.52, 1.365], [-1.62, 1.62], [-0.82, 1.86], [-0.985, 1.66]]
const BAGGAGE = [[-0.93, 1.2, 0.04], [-1.37, 1.17, 0.04], [-1.33, 0.62, 0.04], [-0.9, 0.61, 0.04]]

/** Where the top cowling starts and ends, and the height it splits from the lower cowling. */
export const COWL = { back: 1.385, front: 2.22, split: 0.72 }

const STRIPE = spline([[2.3, 0.9], [1.4, 0.8], [0.5, 0.72], [-0.8, 0.7], [-2.0, 0.8], [-3.0, 0.9], [-4.4, 1.07]])

function livery(): THREE.CanvasTexture {
	const W = 4096
	const H = 1024
	const texture = printed(W, H * 2, (pen) => {
		pen.fillStyle = '#f0f0ea'
		pen.fillRect(0, 0, W, H * 2)
		for (const left of [true, false]) {
			const X = (z: number) => ((left ? Z1 - z : z - Z0) / (Z1 - Z0)) * W
			const Y = (y: number) => (left ? 0 : H) + ((Y1 - y) / (Y1 - Y0)) * H
			const band = (from: number, to: number, colour: string) => {
				pen.fillStyle = colour
				pen.beginPath()
				const zs: number[] = []
				for (let z = 2.3; z >= -4.6; z -= 0.02) zs.push(z)
				// The stripe grows out of a point behind the spinner.
				const taper = (z: number) => smooth(2.3 - z, 0, 0.7)
				zs.forEach((z, i) => pen[i ? 'lineTo' : 'moveTo'](X(z), Y(STRIPE(z) + to * taper(z))))
				zs.reverse().forEach((z) => pen.lineTo(X(z), Y(STRIPE(z) + from * taper(z))))
				pen.fill()
			}
			band(-0.025, 0.085, '#5b7080')
			band(-0.08, -0.047, '#a3b3bf')

			pen.fillStyle = '#4f6373'
			pen.font = `700 ${Math.round((0.235 / (Y1 - Y0)) * H * 1.38)}px "Helvetica Neue", Helvetica, Arial, sans-serif`
			pen.textAlign = 'center'
			pen.textBaseline = 'alphabetic'
			pen.save()
			pen.translate(X(-2.42), Y(0.99))
			pen.scale(1.06, 1)
			pen.fillText('CS-NCG', 0, 0)
			pen.restore()

			// Skin laps and rivet lines.
			pen.strokeStyle = 'rgba(70,76,82,0.4)'
			pen.lineWidth = 1.5
			pen.fillStyle = 'rgba(90,96,102,0.5)'
			for (const z of [1.1, -0.62, -1.42, -2.2, -3.0, -3.75]) {
				const from = Y(body.top(z))
				const to = Y(body.bottom(z))
				pen.beginPath()
				pen.moveTo(X(z), from)
				pen.lineTo(X(z), to)
				pen.stroke()
				for (let y = from + 6; y < to; y += 12) pen.fillRect(X(z) + (left ? -6 : 5), y, 1.6, 1.6)
			}
			for (const part of [0.3, 0.68]) {
				for (let z = -1.5; z > -4.35; z -= 0.022) {
					const y = body.bottom(z) + part * (body.top(z) - body.bottom(z))
					pen.fillRect(X(z), Y(y), 1.6, 1.6)
				}
			}
			const trace = (points: number[][]) => {
				pen.beginPath()
				points.forEach(([z, y], i) => pen[i ? 'lineTo' : 'moveTo'](X(z), Y(y)))
				pen.closePath()
				pen.strokeStyle = 'rgba(40,44,48,0.75)'
				pen.lineWidth = 2
				pen.stroke()
			}
			if (left) trace(outline(BAGGAGE))
			else trace(outline(DOOR))
		}
	})
	texture.anisotropy = 16
	return texture
}

export interface Fuselage {
	/** The pilot's door; `rotation.y` swings it. */
	door: THREE.Group
	/** A group inside the door whose axes are the airframe's, for fitting the door's trim. */
	doorFrame: THREE.Group
	/** The top cowling; `rotation.x` lifts it. */
	cowl: THREE.Group
}

export function buildFuselage(airframe: THREE.Group): Fuselage {
	const m = materials()
	m.livery.map = livery()

	const leftSide = (tri: Tri) => tri[0][0] + tri[1][0] + tri[2][0] > 0
	const rightSide = (tri: Tri) => !leftSide(tri)
	const both = () => true
	const forward = (tri: Tri) => tri[0][2] > 2.15 && tri[0][5] + tri[1][5] + tri[2][5] > 0.6

	let skin = shell(stations([[FRONT, 2.28, 0.012], [2.28, 1.4, 0.055], [1.4, 0.8, 0.04], [0.8, -0.8, 0.08], [-0.8, -1.48, 0.04], [-1.48, BACK, 0.2]]), 0, false, true)
	let bay = shell(stations([[FRONT - 0.004, 2.28, 0.02], [2.28, NOSE.firewall, 0.11]]), 0.005, true, false, 48)
	let liner = shell(stations([[NOSE.firewall, 0.8, 0.06], [0.8, -0.8, 0.16], [-0.8, -1.48, 0.085], [-1.48, -2.1, 0.2]]), 0.03, true, false, 64)
	const glass: Tri[] = []
	const rims: V[][] = []

	// The cooling inlets either side of the spinner and the induction air inlet under it.
	const circle = (x: number, y: number, r: number) => Array.from({ length: 28 }, (_, i) => [x + Math.cos((i / 28) * Math.PI * 2) * r, y + Math.sin((i / 28) * Math.PI * 2) * r])
	for (const hole of [circle(0, NOSE.axisY, 0.088), circle(INLET.x, INLET.y, INLET.r), circle(-INLET.x, INLET.y, INLET.r), rounded([[-0.055, 0.665, 0.02], [0.055, 0.665, 0.02], [0.055, 0.755, 0.02], [-0.055, 0.755, 0.02]], 5)]) {
		skin = carve(skin, hole, forward, true).outside
		bay = carve(bay, hole, (tri) => tri[0][2] > 2.15, true).outside
	}

	// The top cowling, with a gap around it.
	const box = (grow: number) => [[COWL.back - grow, COWL.split - grow], [COWL.front + grow, COWL.split - grow], [COWL.front + grow, 1.6], [COWL.back - grow, 1.6]]
	let cut = carve(skin, box(0.0015), both)
	skin = cut.outside
	const cowlSkin = carve(cut.inside, box(-0.0015), both)
	cut = carve(bay, box(0.0015), both)
	bay = cut.outside
	const cowlLining = carve(cut.inside, box(-0.0015), both).inside

	// Glazing. The windscreen and the rear window wrap over the top, so they cut both sides at once.
	const glaze = (corners: number[][], pick: (tri: Tri) => boolean) => {
		const shape = outline(corners)
		const result = carve(skin, shape, pick)
		skin = result.outside
		glass.push(...result.inside)
		rims.push(...result.rim)
		liner = carve(liner, shape, pick).outside
	}
	glaze(WINDSHIELD, both)
	glaze(REAR_WINDOW, both)
	glaze(SIDE_WINDOW, both)
	glaze(DOOR_WINDOW, rightSide)

	// The pilot's door.
	cut = carve(skin, outline(DOOR, 0.004), leftSide)
	skin = cut.outside
	const jamb = cut.rim
	const doorSkin = carve(cut.inside, outline(DOOR), leftSide)
	const doorGlass = carve(doorSkin.inside, outline(DOOR_WINDOW), leftSide)
	cut = carve(liner, outline(DOOR, 0.004), leftSide)
	liner = cut.outside
	const doorLiner = carve(carve(cut.inside, outline(DOOR, -0.006), leftSide).inside, outline(DOOR_WINDOW), leftSide).outside

	mesh(airframe, geometry(skin, true), m.livery)
	mesh(airframe, geometry(glass), m.glass)
	mesh(airframe, tint(geometry(bay), 'primer'), m.parts)
	mesh(airframe, tint(geometry(liner), 'liner'), m.parts)
	mesh(airframe, tint(reveal(rims, 0.036), 'trim'), m.parts)
	mesh(airframe, tint(reveal(jamb, 0.036), 'trim'), m.parts)

	const [hz, hy] = D(DOOR[0][0], DOOR[0][1])
	const [tz, ty] = D(DOOR[1][0], DOOR[1][1])
	const swing = hinge(airframe, body.at(hz, hy + 0.05), body.at(tz, ty - 0.03), true)
	const door = tag(swing.leaf, 'door')
	mesh(door, swing.into(geometry(doorGlass.outside, true)), m.livery)
	mesh(door, swing.into(geometry(doorGlass.inside)), m.glass)
	mesh(door, tint(swing.into(geometry(doorLiner)), 'liner'), m.parts)
	mesh(door, tint(swing.into(reveal(doorSkin.rim, 0.034)), 'trim'), m.parts)
	mesh(door, tint(swing.into(reveal(doorGlass.rim, 0.034)), 'trim'), m.parts)

	const lift = hinge(airframe, v3(-0.3, body.top(COWL.back), COWL.back), v3(0.3, body.top(COWL.back), COWL.back))
	const cowl = tag(lift.leaf, 'cowl')
	mesh(cowl, lift.into(geometry(cowlSkin.inside, true)), m.livery)
	mesh(cowl, tint(lift.into(geometry(cowlLining)), 'primer'), m.parts)
	mesh(cowl, white(lift.into(reveal(cowlSkin.rim, 0.005))), m.livery)

	const doorFrame = new THREE.Group()
	doorFrame.applyMatrix4(door.parent!.matrix.clone().invert())
	door.add(doorFrame)

	return { door, doorFrame, cowl }
}

/** The cooling inlets in the nose bowl: centre (either side) and radius. */
export const INLET = { x: 0.215, y: 0.905, r: 0.072 }
