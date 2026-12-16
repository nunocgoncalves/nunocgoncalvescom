// Sections for flying surfaces: the fixed part ahead of a hinge line, and the control surface behind it.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tint, type Swatch } from './frame'

/** A point on a flying surface: station x, chord fraction s, upper or lower skin, `lift` metres off the skin. */
export type Surf = (x: number, s: number, upper: boolean, lift?: number) => THREE.Vector3

export const chordOf = (pt: Surf, x: number): number => pt(x, 0, true).distanceTo(pt(x, 1, true))

/** The centre of a control surface's round nose, which is its hinge. */
export function noseCentre(pt: Surf, x: number, s0: number, drop = 0): THREE.Vector3 {
	return pt(x, s0, true, -drop).add(pt(x, s0, false)).multiplyScalar(0.5)
}

/** How far ahead of a control surface's hinge the fixed structure has to stop. */
export function cove(pt: Surf, x: number, s0: number, gap = 0.004): number {
	return s0 - (pt(x, s0, true).distanceTo(pt(x, s0, false)) / 2 + gap) / chordOf(pt, x)
}

/** The section from the leading edge back to a cut. With `lip`, the upper skin runs on to `cutUpper` over a pocket. */
export function fixedRing(pt: Surf, x: number, cutLower: number, cutUpper = cutLower, lip = 0, count = 14): THREE.Vector3[] {
	const ring: THREE.Vector3[] = []
	for (let k = count; k >= 1; k--) ring.push(pt(x, cutLower * (k / count) ** 1.8, false))
	for (let k = 0; k <= count; k++) ring.push(pt(x, cutUpper * (k / count) ** 1.8, true))
	if (lip > 0) ring.push(pt(x, cutUpper, true, -lip), pt(x, cutLower + 0.003, true, -lip))
	return ring
}

/** The section of a control surface: a round nose centred on the hinge at s0, back to `end`. */
export function leafRing(pt: Surf, x: number, s0: number, drop = 0, end = 1, count = 7): THREE.Vector3[] {
	const tuck = (s: number) => -drop * (1 - THREE.MathUtils.smoothstep(s, s0 + 0.07, s0 + 0.11))
	const top = pt(x, s0, true, tuck(s0))
	const centre = top.clone().add(pt(x, s0, false)).multiplyScalar(0.5)
	const up = top.clone().sub(centre)
	const aft = pt(x, s0 + 0.1, true).add(pt(x, s0 + 0.1, false)).multiplyScalar(0.5).sub(centre)
	const ahead = aft.addScaledVector(up, -aft.dot(up) / up.lengthSq()).normalize().multiplyScalar(-up.length())
	const ring: THREE.Vector3[] = []
	for (let i = 0; i <= 6; i++) {
		const a = -Math.PI / 2 + (Math.PI * i) / 6
		ring.push(centre.clone().addScaledVector(ahead, Math.cos(a)).addScaledVector(up, Math.sin(a)))
	}
	for (let k = 1; k <= count; k++) {
		const s = s0 + ((end - s0) * k) / count
		ring.push(pt(x, s, true, tuck(s)))
	}
	for (let k = end < 1 ? count : count - 1; k >= 1; k--) ring.push(pt(x, s0 + ((end - s0) * k) / count, false))
	return ring
}

/** Colour a lofted control-surface skin white and give it beads running along the chord. `span` is its length in metres. */
export function bead<T extends THREE.BufferGeometry>(geometry: T, span: number): T {
	const uv = geometry.getAttribute('uv')
	const beads = new Float32Array(uv.count * 2)
	for (let i = 0; i < uv.count; i++) beads.set([uv.getX(i) * span, uv.getY(i)], i * 2)
	tint(geometry, 'white')
	geometry.setAttribute('uv1', new THREE.BufferAttribute(beads, 2))
	return geometry
}

/** Colour a part of a control surface that has no beads. */
export function plain<T extends THREE.BufferGeometry>(geometry: T, swatch: Swatch): T {
	tint(geometry, swatch)
	geometry.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2))
	return geometry
}

/** Turn every triangle of a non-indexed geometry round, after mirroring it. */
function flip(geometry: THREE.BufferGeometry): void {
	for (const name of Object.keys(geometry.attributes)) {
		const attribute = geometry.getAttribute(name)
		const size = attribute.itemSize
		for (let i = 0; i < attribute.count; i += 3) {
			for (let k = 0; k < size; k++) {
				const swap = attribute.array[(i + 1) * size + k]
				attribute.array[(i + 1) * size + k] = attribute.array[(i + 2) * size + k]
				attribute.array[(i + 2) * size + k] = swap
			}
		}
	}
}

/**
 * Merge the meshes under `root` into one mesh per material, in `target`'s frame. Unlike `mergeStatic`
 * it keeps every attribute, and it can move the result to another parent, which is how the fixed
 * airframe ends up in ground axes with a tight bounding box. Moving parts (marked dynamic or tagged)
 * below `root` are left alone.
 */
export function fuse(root: THREE.Object3D, target: THREE.Object3D = root): void {
	root.updateWorldMatrix(true, true)
	target.updateWorldMatrix(true, false)
	const inverse = target.matrixWorld.clone().invert()
	const batches = new Map<THREE.Material, { meshes: THREE.Mesh[]; geometries: THREE.BufferGeometry[] }>()
	const visit = (object: THREE.Object3D) => {
		for (const child of object.children) {
			if (child.userData.dynamic || child.userData.part !== undefined || !child.visible) continue
			const mesh = child as THREE.Mesh
			if (mesh.isMesh && !Array.isArray(mesh.material)) {
				const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
				const matrix = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)
				geometry.applyMatrix4(matrix)
				if (matrix.determinant() < 0) flip(geometry)
				const batch = batches.get(mesh.material) ?? { meshes: [], geometries: [] }
				batch.meshes.push(mesh)
				batch.geometries.push(geometry)
				batches.set(mesh.material, batch)
			}
			visit(child)
		}
	}
	visit(root)
	for (const [material, { meshes, geometries }] of batches) {
		const names = new Set(geometries.flatMap((geometry) => Object.keys(geometry.attributes)))
		for (const geometry of geometries) {
			for (const name of names) {
				if (!geometry.getAttribute(name)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2))
			}
		}
		for (const mesh of meshes) mesh.removeFromParent()
		target.add(new THREE.Mesh(mergeGeometries(geometries), material))
	}
}

/** A hinged part after `rehome`: it turns about `axis` through `origin`, both in its new parent's frame. */
export class Pivot {
	constructor(
		readonly leaf: THREE.Object3D,
		readonly origin: THREE.Vector3,
		readonly axis: THREE.Vector3,
		private readonly frame: THREE.Matrix4,
	) {}
	turn(angle: number): void {
		this.leaf.quaternion.setFromAxisAngle(this.axis, angle)
	}
	/** A direction given in the hinge's own frame (X along the hinge, Z forwards), in the new parent's frame. */
	direction(x: number, y: number, z: number): THREE.Vector3 {
		return new THREE.Vector3(x, y, z).applyMatrix4(this.frame)
	}
}

/**
 * Merge a hinged leaf made by `hinge` and move it under `to`, keeping it where it is but with its
 * geometry in `to`'s axes. A mirrored leaf keeps the sense of its rotation: the same angle moves
 * both wings' surfaces the same way.
 */
export function rehome(leaf: THREE.Object3D, to: THREE.Object3D): Pivot {
	fuse(leaf)
	leaf.updateWorldMatrix(true, true)
	to.updateWorldMatrix(true, false)
	const frame = new THREE.Matrix4().multiplyMatrices(to.matrixWorld.clone().invert(), leaf.matrixWorld)
	const origin = new THREE.Vector3().setFromMatrixPosition(frame)
	frame.setPosition(0, 0, 0)
	const mirrored = frame.determinant() < 0
	for (const child of leaf.children) {
		const mesh = child as THREE.Mesh
		if (!mesh.isMesh) continue
		mesh.geometry.applyMatrix4(frame)
		if (mirrored) flip(mesh.geometry)
	}
	const axis = (leaf.userData.axis === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).applyMatrix4(frame).normalize()
	if (mirrored) axis.negate()
	to.add(leaf)
	leaf.position.copy(origin)
	leaf.quaternion.identity()
	leaf.scale.set(1, 1, 1)
	return new Pivot(leaf, origin, axis, frame)
}
