// Geometry helpers for the piano: rounded slabs, swept bars, tapered posts and a batch for small repeated parts.
import * as THREE from 'three'
import { LoftGeometry } from '../kit'

export type P2 = THREE.Vector2
export const v2 = (x: number, y: number): P2 => new THREE.Vector2(x, y)
export const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z)

/** Round the corners of a polygon. `radius` is one value, or one per corner. */
export function roundCorners(points: P2[], radius: number | number[], segments = 4): P2[] {
	const out: P2[] = []
	const n = points.length
	for (let i = 0; i < n; i++) {
		const p = points[i]
		const r = Array.isArray(radius) ? radius[i] : radius
		const da = points[(i + n - 1) % n].clone().sub(p)
		const db = points[(i + 1) % n].clone().sub(p)
		const la = da.length()
		const lb = db.length()
		da.divideScalar(la)
		db.divideScalar(lb)
		const half = Math.acos(THREE.MathUtils.clamp(da.dot(db), -1, 1)) / 2
		if (r <= 0 || half > 1.5) {
			out.push(p.clone())
			continue
		}
		const t = Math.min(r / Math.tan(half), la * 0.45, lb * 0.45)
		const start = p.clone().addScaledVector(da, t)
		const end = p.clone().addScaledVector(db, t)
		for (let k = 0; k <= segments; k++) {
			const u = k / segments
			out.push(
				start
					.clone()
					.multiplyScalar((1 - u) * (1 - u))
					.addScaledVector(p, 2 * u * (1 - u))
					.addScaledVector(end, u * u),
			)
		}
	}
	return out
}

/** A smooth open curve through points, sampled evenly. */
export function spline(points: P2[], count: number, closed = false): P2[] {
	const curve = new THREE.CatmullRomCurve3(
		points.map((p) => v3(p.x, 0, p.y)),
		closed,
		'centripetal',
	)
	return curve.getSpacedPoints(count).map((p) => v2(p.x, p.z))
}

export interface SlabOptions {
	/** Radius of the rounded top edge, and of the bottom edge unless `radiusBottom` is given. */
	radius?: number
	radiusBottom?: number
	segments?: number
	holes?: P2[][]
	/** Corners sharper than this (radians) stay sharp on the side walls. */
	crease?: number
	bottom?: boolean
}

/**
 * A flat slab with rounded edges: `outline` is in the XZ plane, the slab spans y0 to y1.
 * Caps are truly flat and meet the rounded edge tangentially, so large glossy faces reflect cleanly.
 */
export function slab(outline: P2[], y0: number, y1: number, options: SlabOptions = {}): THREE.BufferGeometry {
	const { radius = 0, segments = 3, holes = [], crease = 0.6, bottom = true } = options
	const rt = Math.min(radius, (y1 - y0) / 2)
	const rb = Math.min(options.radiusBottom ?? radius, (y1 - y0) / 2)
	const positions: number[] = []
	const normals: number[] = []
	const uvs: number[] = []
	const indices: number[] = []

	// Profile rows from the bottom edge to the top edge: how far the wall is pulled in, its height and its normal.
	const rows: { inset: number; y: number; nr: number; ny: number }[] = []
	if (rb > 0) {
		for (let k = 0; k <= segments; k++) {
			const phi = (-Math.PI / 2) * (1 - k / segments)
			rows.push({ inset: rb * (1 - Math.cos(phi)), y: y0 + rb * (1 + Math.sin(phi)), nr: Math.cos(phi), ny: Math.sin(phi) })
		}
	} else rows.push({ inset: 0, y: y0, nr: 1, ny: 0 })
	if (rt > 0) {
		for (let k = 0; k <= segments; k++) {
			const phi = (Math.PI / 2) * (k / segments)
			rows.push({ inset: rt * (1 - Math.cos(phi)), y: y1 - rt * (1 - Math.sin(phi)), nr: Math.cos(phi), ny: Math.sin(phi) })
		}
	} else rows.push({ inset: 0, y: y1, nr: 1, ny: 0 })

	function wall(points: P2[], hole: boolean): { top: P2[]; bottom: P2[] } {
		let pts = points
		if (THREE.ShapeUtils.area(pts) > 0 === hole) pts = pts.slice().reverse()
		const n = pts.length
		const columns: { p: P2; normal: P2; miter: P2; vertex: number; length: number }[] = []
		const top: P2[] = []
		const base: P2[] = []
		let length = 0
		for (let i = 0; i < n; i++) {
			const p = pts[i]
			const a = pts[(i + n - 1) % n]
			const b = pts[(i + 1) % n]
			const e0 = p.clone().sub(a).normalize()
			const e1 = b.clone().sub(p).normalize()
			const n0 = v2(e0.y, -e0.x)
			const n1 = v2(e1.y, -e1.x)
			const dot = THREE.MathUtils.clamp(n0.dot(n1), -1, 1)
			const miter = n0
				.clone()
				.add(n1)
				.divideScalar(Math.max(1 + dot, 0.35))
			if (Math.acos(dot) > crease) {
				columns.push({ p, normal: n0, miter, vertex: i, length }, { p, normal: n1, miter, vertex: i, length })
			} else columns.push({ p, normal: n0.clone().add(n1).normalize(), miter, vertex: i, length })
			top.push(p.clone().addScaledVector(miter, -rt))
			base.push(p.clone().addScaledVector(miter, -rb))
			length += p.distanceTo(b)
		}
		const start = positions.length / 3
		for (const column of columns) {
			for (const row of rows) {
				const x = column.p.x - column.miter.x * row.inset
				const z = column.p.y - column.miter.y * row.inset
				positions.push(x, row.y, z)
				normals.push(column.normal.x * row.nr, row.ny, column.normal.y * row.nr)
				uvs.push(column.length, row.y)
			}
		}
		const m = rows.length
		for (let c = 0; c < columns.length; c++) {
			const d = (c + 1) % columns.length
			if (columns[c].vertex === columns[d].vertex && columns.length > 1 && c !== d && columns[c].p === columns[d].p) continue
			for (let r = 0; r < m - 1; r++) {
				const i0 = start + c * m + r
				const i1 = start + d * m + r
				indices.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1)
			}
		}
		return { top, bottom: base }
	}

	const outer = wall(outline, false)
	const inner = holes.map((hole) => wall(hole, true))
	const caps: [P2[], P2[][], number, number][] = [[outer.top, inner.map((w) => w.top), y1, 1]]
	if (bottom) caps.push([outer.bottom, inner.map((w) => w.bottom), y0, -1])
	for (const [contour, holeContours, y, ny] of caps) {
		const start = positions.length / 3
		for (const p of [contour, ...holeContours].flat()) {
			positions.push(p.x, y, p.y)
			normals.push(0, ny, 0)
			uvs.push(p.x, p.y)
		}
		for (const face of THREE.ShapeUtils.triangulateShape(contour, holeContours)) indices.push(start + face[0], start + face[1], start + face[2])
	}

	faceOutwards(positions, normals, indices)
	const geometry = new THREE.BufferGeometry()
	geometry.setIndex(indices)
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
	return geometry
}

/** Turn every triangle so that it faces the way its vertex normals point. */
function faceOutwards(positions: number[], normals: number[], indices: number[]): void {
	const a = new THREE.Vector3()
	const b = new THREE.Vector3()
	const c = new THREE.Vector3()
	const n = new THREE.Vector3()
	for (let i = 0; i < indices.length; i += 3) {
		const ia = indices[i] * 3
		const ib = indices[i + 1] * 3
		const ic = indices[i + 2] * 3
		a.fromArray(positions, ia)
		b.fromArray(positions, ib).sub(a)
		c.fromArray(positions, ic).sub(a)
		b.cross(c)
		n.set(normals[ia] + normals[ib] + normals[ic], normals[ia + 1] + normals[ib + 1] + normals[ic + 1], normals[ia + 2] + normals[ib + 2] + normals[ic + 2])
		if (b.dot(n) < 0) {
			const swap = indices[i + 1]
			indices[i + 1] = indices[i + 2]
			indices[i + 2] = swap
		}
	}
}

export type Section = [number, number][]

/** A rounded rectangle as a section: `a` runs sideways, `b` upwards. Corner radii: bottom-left, bottom-right, top-right, top-left. */
export function roundRect(a0: number, b0: number, a1: number, b1: number, radius: number | [number, number, number, number], segments = 3): Section {
	const r = Array.isArray(radius) ? radius : [radius, radius, radius, radius]
	const corners: [number, number, number, number][] = [
		[a0, b0, r[0], Math.PI],
		[a1, b0, r[1], -Math.PI / 2],
		[a1, b1, r[2], 0],
		[a0, b1, r[3], Math.PI / 2],
	]
	const out: Section = []
	for (const [a, b, radiusHere, from] of corners) {
		const rr = Math.min(radiusHere, Math.abs(a1 - a0) / 2, Math.abs(b1 - b0) / 2)
		if (rr <= 0) {
			out.push([a, b])
			continue
		}
		const ca = a + (a === a0 ? rr : -rr)
		const cb = b + (b === b0 ? rr : -rr)
		for (let k = 0; k <= segments; k++) {
			const angle = from + (k / segments) * (Math.PI / 2)
			out.push([ca + Math.cos(angle) * rr, cb + Math.sin(angle) * rr])
		}
	}
	return out
}

export interface SweepOptions {
	caps?: boolean
	closedPath?: boolean
	up?: THREE.Vector3
	/** Sideways direction of each section, when it should not follow the path. */
	side?: (index: number) => THREE.Vector3
}

/**
 * Sweep a closed section along a path. In a section, `a` runs to the path's left-hand side
 * (up × tangent) and `b` runs up. The section may change from one path point to the next.
 */
export function sweep(path: THREE.Vector3[], section: Section | ((index: number, t: number) => Section), options: SweepOptions = {}): THREE.BufferGeometry {
	const { caps = true, closedPath = false, up = v3(0, 1, 0) } = options
	const n = path.length
	const sections: THREE.Vector3[][] = []
	const tangent = new THREE.Vector3()
	for (let i = 0; i < n; i++) {
		const before = path[closedPath ? (i + n - 1) % n : Math.max(i - 1, 0)]
		const after = path[closedPath ? (i + 1) % n : Math.min(i + 1, n - 1)]
		tangent.subVectors(after, before).normalize()
		const side = options.side ? options.side(i) : new THREE.Vector3().crossVectors(up, tangent)
		if (side.lengthSq() < 1e-8) side.set(1, 0, 0)
		side.normalize()
		const rise = new THREE.Vector3().crossVectors(tangent, side).normalize()
		const shape = typeof section === 'function' ? section(i, n > 1 ? i / (n - 1) : 0) : section
		sections.push(shape.map(([a, b]) => path[i].clone().addScaledVector(side, a).addScaledVector(rise, b)))
	}
	if (closedPath) sections.push(sections[0])
	// LoftGeometry wants each section counterclockwise seen from the end of the loft.
	const first = sections[0]
	const normal = new THREE.Vector3()
	for (let i = 0; i < first.length; i++) {
		const p = first[i]
		const q = first[(i + 1) % first.length]
		normal.x += (p.y - q.y) * (p.z + q.z)
		normal.y += (p.z - q.z) * (p.x + q.x)
		normal.z += (p.x - q.x) * (p.y + q.y)
	}
	tangent.subVectors(path[1], path[0])
	if (normal.dot(tangent) < 0) for (const points of sections) points.reverse()
	return new LoftGeometry(sections, { closed: true, capStart: caps && !closedPath, capEnd: caps && !closedPath })
}

/** A post with a rounded-square section that changes with height: stations are [y, half width, half depth?]. */
export function post(stations: [number, number, number?][], radius: number, segments = 3): THREE.BufferGeometry {
	const path = stations.map(([y]) => v3(0, y, 0))
	return sweep(
		path,
		(i) => {
			const [, hx, hz = hx] = stations[i]
			return roundRect(-hx, -hz, hx, hz, Math.min(radius, hx * 0.9, hz * 0.9), segments)
		},
		{ up: v3(0, 0, 1), side: () => v3(1, 0, 0) },
	)
}

/** Collects many small parts into one geometry without making a mesh for each. */
export class Batch {
	private positions: number[] = []
	private normals: number[] = []
	private flat = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()

	/** Add a copy of `geometry`, moved by `matrix`. */
	add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
		let source = geometry
		if (geometry.index) {
			source = this.flat.get(geometry) ?? geometry.toNonIndexed()
			this.flat.set(geometry, source)
		}
		const position = source.getAttribute('position')
		const normal = source.getAttribute('normal')
		const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix)
		const v = new THREE.Vector3()
		for (let i = 0; i < position.count; i++) {
			v.fromBufferAttribute(position, i).applyMatrix4(matrix)
			this.positions.push(v.x, v.y, v.z)
			v.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize()
			this.normals.push(v.x, v.y, v.z)
		}
	}

	/** A round rod from a to b. */
	rod(a: THREE.Vector3, b: THREE.Vector3, radiusA: number, radiusB = radiusA, sides = 6, capA = false, capB = false): void {
		const axis = new THREE.Vector3().subVectors(b, a)
		const length = axis.length()
		if (length < 1e-7) return
		axis.divideScalar(length)
		const u = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
		u.cross(axis).normalize()
		const w = new THREE.Vector3().crossVectors(axis, u)
		const slope = (radiusA - radiusB) / length
		const ring: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = []
		for (let i = 0; i <= sides; i++) {
			const angle = (i / sides) * Math.PI * 2
			const dir = u
				.clone()
				.multiplyScalar(Math.cos(angle))
				.addScaledVector(w, Math.sin(angle))
			ring.push([a.clone().addScaledVector(dir, radiusA), b.clone().addScaledVector(dir, radiusB), dir.clone().addScaledVector(axis, slope).normalize()])
		}
		const push = (p: THREE.Vector3, n: THREE.Vector3) => {
			this.positions.push(p.x, p.y, p.z)
			this.normals.push(n.x, n.y, n.z)
		}
		const back = axis.clone().negate()
		for (let i = 0; i < sides; i++) {
			const [a0, b0, n0] = ring[i]
			const [a1, b1, n1] = ring[i + 1]
			push(a0, n0)
			push(a1, n1)
			push(b0, n0)
			push(a1, n1)
			push(b1, n1)
			push(b0, n0)
			if (capA) {
				push(a, back)
				push(a1, back)
				push(a0, back)
			}
			if (capB) {
				push(b, axis)
				push(b0, axis)
				push(b1, axis)
			}
		}
	}

	get triangles(): number {
		return this.positions.length / 9
	}

	build(): THREE.BufferGeometry {
		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
		geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((this.positions.length / 3) * 2), 2))
		return geometry
	}
}

/** A box matrix helper: scale a unit box to size and put its centre at a point. */
export function place(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rotation?: THREE.Euler): THREE.Matrix4 {
	const q = new THREE.Quaternion()
	if (rotation) q.setFromEuler(rotation)
	return new THREE.Matrix4().compose(v3(x, y, z), q, v3(sx, sy, sz))
}

/** Make a mesh and add it to a group. */
export function part(group: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
	const mesh = new THREE.Mesh(geometry, material)
	group.add(mesh)
	return mesh
}

/** A polygon as a sweep section. */
export const section = (points: P2[]): Section => points.map((p) => [p.x, p.y])

/** A stepped, bevelled post profile for `post`: blocks are [top, bottom, half width at top, half width at bottom]. */
export function stepped(blocks: [number, number, number, number?][], bevel = 0.002): [number, number][] {
	const out: [number, number][] = []
	for (const [top, bottom, halfTop, halfBottom = halfTop] of blocks) {
		out.push([top, halfTop - bevel], [top - bevel, halfTop], [bottom + bevel, halfBottom], [bottom, halfBottom - bevel])
	}
	return out
}
