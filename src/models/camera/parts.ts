// Geometry helpers for the camera model. Everything here works in millimetres.
import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { LoftGeometry } from '../kit'

export type P3 = [number, number, number]
/** Where a printed legend sits in the atlas, and its printed size in millimetres. */
export interface Cell {
	u0: number
	v0: number
	u1: number
	v1: number
	w: number
	h: number
}
export type Cells = Record<string, Cell>

export const RAD = Math.PI / 180
export const UP = new THREE.Vector3(0, 1, 0)
export const FRONT = new THREE.Vector3(0, 0, 1)
export const BACK = new THREE.Vector3(0, 0, -1)
export const LEFT = new THREE.Vector3(1, 0, 0)
export const RIGHT = new THREE.Vector3(-1, 0, 0)

/** Smooth normals, except across edges sharper than `degrees`, which stay crisp. */
export function crease(geometry: THREE.BufferGeometry, degrees = 35): THREE.BufferGeometry {
	return toCreasedNormals(geometry, degrees * RAD)
}

/** A surface of revolution around +Z from [z, radius] pairs. Run the profile back to front on the outside. */
export function lathe(profile: [number, number][], segments = 64, degrees = 35): THREE.BufferGeometry {
	return crease(latheRaw(profile, segments).rotateX(Math.PI / 2), degrees)
}

/** A surface of revolution around +Y from [y, radius] pairs. Run the profile bottom to top on the outside. */
export function latheY(profile: [number, number][], segments = 48, degrees = 35): THREE.BufferGeometry {
	return crease(latheRaw(profile, segments), degrees)
}

function latheRaw(profile: [number, number][], segments: number): THREE.BufferGeometry {
	return new THREE.LatheGeometry(
		profile.map(([along, radius]) => new THREE.Vector2(Math.max(radius, 0), along)),
		segments,
	)
}

/** A convex glass surface facing +Z: `radius` wide, bulging `sag` in front of its rim at `z`. */
export function dome(z: number, radius: number, sag: number, segments = 48): THREE.BufferGeometry {
	const sphere = (radius * radius + sag * sag) / (2 * sag)
	const profile: [number, number][] = []
	for (let k = 0; k <= 8; k++) {
		const r = radius * (1 - k / 8)
		profile.push([z + Math.sqrt(sphere * sphere - r * r) - (sphere - sag), r])
	}
	return lathe(profile, segments)
}

/** Whether a loft's faces look away from its middle. */
function facesOut(geometry: THREE.BufferGeometry): boolean {
	const position = geometry.getAttribute('position')
	const index = geometry.getIndex()
	if (!index) return true
	geometry.computeBoundingBox()
	const centre = geometry.boundingBox!.getCenter(new THREE.Vector3())
	const a = new THREE.Vector3()
	const b = new THREE.Vector3()
	const c = new THREE.Vector3()
	let volume = 0
	for (let i = 0; i < index.count; i += 3) {
		a.fromBufferAttribute(position, index.getX(i)).sub(centre)
		b.fromBufferAttribute(position, index.getX(i + 1)).sub(centre)
		c.fromBufferAttribute(position, index.getX(i + 2)).sub(centre)
		volume += a.dot(b.cross(c))
	}
	return volume >= 0
}

/** Turn an open loft the right way out, whichever way its sections were wound. */
function outward(geometry: THREE.BufferGeometry): void {
	if (facesOut(geometry)) return
	const array = geometry.getIndex()!.array
	for (let i = 0; i < array.length; i += 3) {
		const swap = array[i + 1]
		array[i + 1] = array[i + 2]
		array[i + 2] = swap
	}
}

/** A skin through closed cross sections, with creased normals. */
export function loft(
	sections: THREE.Vector3[][],
	{ capStart = false, capEnd = false, degrees = 35 }: { capStart?: boolean; capEnd?: boolean; degrees?: number } = {},
): THREE.BufferGeometry {
	// The caps always face away from the walls, so wind the sections to suit instead of flipping faces.
	if (!facesOut(new LoftGeometry(sections, { closed: true }))) sections = sections.map((section) => section.toReversed())
	return crease(new LoftGeometry(sections, { closed: true, capStart, capEnd }), degrees)
}

/** An open skin through strips of points, turned to face away from its middle. */
export function shell(sections: THREE.Vector3[][], degrees = 35): THREE.BufferGeometry {
	const geometry = new LoftGeometry(sections, { closed: false })
	outward(geometry)
	return crease(geometry, degrees)
}

/** A solid cut from a flat outline drawn in (x, -z) and raised from y0 to y1, with bevelled edges. */
export function slab(shape: THREE.Shape, y0: number, y1: number, bevel = 0.6, curveSegments = 40): THREE.BufferGeometry {
	const geometry = new THREE.ExtrudeGeometry(shape, {
		depth: y1 - y0 - bevel * 2,
		bevelEnabled: true,
		bevelThickness: bevel,
		bevelSize: bevel,
		bevelOffset: -bevel,
		bevelSegments: 2,
		curveSegments,
	})
	geometry.translate(0, 0, bevel).rotateX(-Math.PI / 2).translate(0, y0, 0)
	return crease(geometry, 40)
}

/** The face of a control wheel: a ring on z = 0 facing +Z, `height` thick, with flutes running across it. */
export function fluted(inner: number, outer: number, height: number, flutes: number, depth = 0.3): THREE.BufferGeometry {
	const tooth = [
		[0, 0],
		[0.22, 1],
		[0.6, 1],
		[0.82, 0],
	]
	const ring = (radius: number, z: number, amount: number) => {
		const points: THREE.Vector3[] = []
		for (let i = 0; i < flutes; i++) {
			for (const [t, h] of tooth) {
				const angle = ((i + t) / flutes) * Math.PI * 2
				points.push(new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, z + (h - 1) * depth * amount))
			}
		}
		return points
	}
	return loft([
		ring(outer, 0, 0),
		ring(outer, height * 0.55, 1),
		ring(outer - height * 0.3, height, 1),
		ring(inner + height * 0.3, height, 1),
		ring(inner, height * 0.6, 0),
		ring(inner, 0, 0),
	])
}

/** A tube along +Y from y0 to y1, with texture coordinates that repeat every `tile` millimetres. */
export function tube(radius: number, y0: number, y1: number, tile: number, segments = 32): THREE.BufferGeometry {
	const geometry = new THREE.CylinderGeometry(radius, radius, y1 - y0, segments, 1, true).translate(0, (y0 + y1) / 2, 0)
	const uv = geometry.getAttribute('uv')
	const around = Math.round((radius * 2 * Math.PI) / tile)
	for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, (uv.getY(i) * (y1 - y0)) / tile)
	geometry.userData.keepUV = true
	return geometry
}

/**
 * The outline of a polygon with rounded corners. Each corner is [x, y, radius] and becomes an arc
 * of `steps` segments, so outlines with the same number of corners can be lofted together.
 */
export function rounded(corners: [number, number, number][], steps = 6): THREE.Vector2[] {
	const n = corners.length
	const info = corners.map(([x, y, radius], i) => {
		const before = corners[(i + n - 1) % n]
		const after = corners[(i + 1) % n]
		const p = new THREE.Vector2(x, y)
		const u = new THREE.Vector2(before[0] - x, before[1] - y)
		const v = new THREE.Vector2(after[0] - x, after[1] - y)
		const edge = v.length()
		u.normalize()
		v.normalize()
		const half = Math.acos(THREE.MathUtils.clamp(u.dot(v), -1, 1)) / 2
		return { p, u, v, edge, half, want: Math.max(radius, 0.01) / Math.tan(half) }
	})
	// Where two radii do not fit on one edge, shrink both in proportion.
	const fit = info.map((corner, i) => Math.min(1, corner.edge / (corner.want + info[(i + 1) % n].want)))
	const out: THREE.Vector2[] = []
	info.forEach(({ p, u, v, half, want }, i) => {
		const reach = want * Math.min(fit[i], fit[(i + n - 1) % n])
		const radius = reach * Math.tan(half)
		const centre = u.clone().add(v).normalize().multiplyScalar(radius / Math.sin(half)).add(p)
		const start = u.clone().multiplyScalar(reach).add(p).sub(centre)
		const end = v.clone().multiplyScalar(reach).add(p).sub(centre)
		const from = Math.atan2(start.y, start.x)
		let sweep = Math.atan2(end.y, end.x) - from
		if (sweep > Math.PI) sweep -= Math.PI * 2
		if (sweep < -Math.PI) sweep += Math.PI * 2
		for (let k = 0; k <= steps; k++) {
			const angle = from + (sweep * k) / steps
			out.push(new THREE.Vector2(centre.x + Math.cos(angle) * radius, centre.y + Math.sin(angle) * radius))
		}
	})
	return out
}

/** A rounded rectangle outline centred on (cx, cy). */
export function roundRect(w: number, h: number, r: number, cx = 0, cy = 0, steps = 6): THREE.Vector2[] {
	return rounded(
		[
			[cx + w / 2, cy - h / 2, r],
			[cx + w / 2, cy + h / 2, r],
			[cx - w / 2, cy + h / 2, r],
			[cx - w / 2, cy - h / 2, r],
		],
		steps,
	)
}

/** A flat plate with rounded corners in the XY plane, facing +Z. */
export function plate(w: number, h: number, r: number): THREE.BufferGeometry {
	return new THREE.ShapeGeometry(new THREE.Shape(roundRect(w, h, r)))
}

/** A raised pad with rounded corners and a softened top edge: base on z = 0, top at z = height. */
export function pad(w: number, h: number, r: number, height: number, bevel = 0.3): THREE.BufferGeometry {
	const at = (inset: number, z: number) => roundRect(w - inset * 2, h - inset * 2, Math.max(r - inset, 0.05)).map((p) => new THREE.Vector3(p.x, p.y, z))
	return loft([at(0, 0), at(0, height - bevel), at(bevel * 0.29, height - bevel * 0.29), at(bevel, height)], { capEnd: true, degrees: 50 })
}

/** A round push button: base on z = 0, top at z = height, with a rounded shoulder and an optional dished top. */
export function button(radius: number, height: number, fillet = 0.5, dish = 0): THREE.BufferGeometry {
	const z = height - fillet
	const r = radius - fillet
	return lathe(
		[
			[0, radius],
			[z, radius],
			[z + fillet * 0.5, r + fillet * 0.866],
			[z + fillet * 0.866, r + fillet * 0.5],
			[height, r],
			[height - dish, 0],
		],
		32,
	)
}

/**
 * A ring around +Z with ribs running along it, like the rubber grip of a lens ring or the edge of
 * a dial. `sharp` gives V-shaped knurling instead of flat-topped ribs.
 */
export function ribbed(
	z0: number,
	z1: number,
	radius: number,
	depth: number,
	ribs: number,
	{ sharp = false, chamfer = 0.5, wall = 1.5 }: { sharp?: boolean; chamfer?: number; wall?: number } = {},
): THREE.BufferGeometry {
	const tooth = sharp
		? [
				[0, 0],
				[0.5, 1],
			]
		: [
				[0, 0],
				[0.2, 1],
				[0.62, 1],
				[0.82, 0],
			]
	const ring = (z: number, height: number, drop = 0) => {
		const points: THREE.Vector3[] = []
		for (let i = 0; i < ribs; i++) {
			for (const [t, h] of tooth) {
				const angle = ((i + t) / ribs) * Math.PI * 2
				const r = radius - depth - drop + h * depth * height
				points.push(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, z))
			}
		}
		return points
	}
	const rings = [ring(z0, 0), ring(z0 + chamfer, 1), ring(z1 - chamfer, 1), ring(z1, 0)]
	// Without a wall the ends stay open, for rings whose neighbours hide them.
	return loft(wall > 0 ? [ring(z0, 0, wall), ...rings, ring(z1, 0, wall)] : rings)
}

/** Give a geometry texture coordinates in millimetres, projected along each face's main axis. */
export function boxUV(source: THREE.BufferGeometry, tile: number): THREE.BufferGeometry {
	const geometry = source.index ? source.toNonIndexed() : source
	const position = geometry.getAttribute('position')
	const uv = new Float32Array(position.count * 2)
	const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
	const n = new THREE.Vector3()
	const e = new THREE.Vector3()
	for (let i = 0; i < position.count; i += 3) {
		for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(position, i + k)
		n.subVectors(p[1], p[0]).cross(e.subVectors(p[2], p[0]))
		const x = Math.abs(n.x)
		const y = Math.abs(n.y)
		const z = Math.abs(n.z)
		for (let k = 0; k < 3; k++) {
			const q = p[k]
			uv[(i + k) * 2] = (x > y && x > z ? q.z : q.x) / tile
			uv[(i + k) * 2 + 1] = (y >= x && y > z ? q.z : q.y) / tile
		}
	}
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	geometry.userData.keepUV = true
	return geometry
}

/** Point an object's +Z along `normal` with its +Y towards `up`, at `position`. */
export function place<T extends THREE.Object3D>(object: T, position: P3, normal: THREE.Vector3 = FRONT, up: THREE.Vector3 = UP): T {
	const z = normal.clone().normalize()
	const x = new THREE.Vector3().crossVectors(up, z).normalize()
	const y = new THREE.Vector3().crossVectors(z, x)
	object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
	object.position.set(...position)
	return object
}

/**
 * Add a mesh. Texture coordinates are dropped unless a helper here set them on purpose, so the
 * grain of a shared material only shows on the parts meant to have it.
 */
export function part(
	parent: THREE.Object3D,
	geometry: THREE.BufferGeometry,
	material: THREE.Material,
	position: P3 = [0, 0, 0],
	normal?: THREE.Vector3,
	up?: THREE.Vector3,
): THREE.Mesh {
	if (!geometry.userData.keepUV) geometry.deleteAttribute('uv')
	const mesh = new THREE.Mesh(geometry, material)
	if (normal) place(mesh, position, normal, up)
	else mesh.position.set(...position)
	parent.add(mesh)
	return mesh
}

function mapTo(geometry: THREE.BufferGeometry, cell: Cell, zoom = 1): THREE.BufferGeometry {
	const uv = geometry.getAttribute('uv')
	for (let i = 0; i < uv.count; i++) {
		const u = 0.5 + (uv.getX(i) - 0.5) * zoom
		const v = 0.5 + (uv.getY(i) - 0.5) * zoom
		uv.setXY(i, cell.u0 + (cell.u1 - cell.u0) * u, cell.v0 + (cell.v1 - cell.v0) * v)
	}
	geometry.userData.keepUV = true
	return geometry
}

/** A flat legend at its printed size, facing +Z. Pass a size to stretch it, for plain bars and dots. */
export function decal(cell: Cell, w = cell.w, h = cell.h): THREE.BufferGeometry {
	return mapTo(new THREE.PlaneGeometry(w, h), cell)
}

/** A printed disc or ring facing +Z, cut from the middle of a square legend. */
export function discDecal(cell: Cell, radius: number, inner = 0): THREE.BufferGeometry {
	const geometry = inner > 0 ? new THREE.RingGeometry(inner, radius, 64) : new THREE.CircleGeometry(radius, 48)
	return mapTo(geometry, cell, (radius * 2) / cell.w)
}

function strip(position: number[], uv: number[], segments: number): THREE.BufferGeometry {
	const index: number[] = []
	for (let i = 0; i < segments; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 2, i * 2 + 3, i * 2 + 1)
	const geometry = new THREE.BufferGeometry()
	geometry.setIndex(index)
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
	geometry.computeVertexNormals()
	geometry.userData.keepUV = true
	return geometry
}

/** A legend wrapped round a cylinder about +Z, between two angles. Its top points to +Z. */
export function bandDecal(cell: Cell, radius: number, z0: number, z1: number, a0: number, a1: number, segments = 40): THREE.BufferGeometry {
	const position: number[] = []
	const uv: number[] = []
	for (let i = 0; i <= segments; i++) {
		const t = i / segments
		const angle = a0 + (a1 - a0) * t
		const u = cell.u0 + (cell.u1 - cell.u0) * t
		position.push(Math.cos(angle) * radius, Math.sin(angle) * radius, z0, Math.cos(angle) * radius, Math.sin(angle) * radius, z1)
		uv.push(u, cell.v0, u, cell.v1)
	}
	return strip(position, uv, segments)
}

/** A square legend laid on a shallow cone facing +Z, from (r0, z0) at the outside to (r1, z1) inside. */
export function coneDecal(cell: Cell, r0: number, z0: number, r1: number, z1: number, segments = 72): THREE.BufferGeometry {
	const position: number[] = []
	const uv: number[] = []
	const half = cell.w / 2
	for (let i = 0; i <= segments; i++) {
		const angle = (i / segments) * Math.PI * 2
		for (const [r, z] of [
			[r0, z0],
			[r1, z1],
		]) {
			const x = Math.cos(angle) * r
			const y = Math.sin(angle) * r
			position.push(x, y, z)
			uv.push(cell.u0 + (cell.u1 - cell.u0) * (0.5 + x / half / 2), cell.v0 + (cell.v1 - cell.v0) * (0.5 + y / half / 2))
		}
	}
	return strip(position, uv, segments)
}
