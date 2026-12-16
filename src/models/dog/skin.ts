// Collects the dog's skin into one skinned geometry: the sculpted halves from `sculpt.ts`,
// mirrored, and the small parts that are drawn directly (ears, eyes, teeth, tongue, claws).
import * as THREE from 'three'
import { MIRROR } from './rig'
import type { Half } from './sculpt'

/** Paints one vertex: writes red, green, blue (linear), how far the hair runs downwards rather than backwards, and how furry it is. */
export type Paint = (out: Float32Array, x: number, y: number, z: number, nx: number, ny: number, nz: number, part: number) => void

export class Builder {
	count = 0
	indexCount = 0
	position: Float32Array
	normal: Float32Array
	color: Float32Array
	fur: Float32Array
	bone: Uint16Array
	weight: Float32Array
	index: Uint32Array

	constructor(vertices: number, indices: number) {
		this.position = new Float32Array(vertices * 3)
		this.normal = new Float32Array(vertices * 3)
		this.color = new Float32Array(vertices * 3)
		this.fur = new Float32Array(vertices * 2)
		this.bone = new Uint16Array(vertices * 4)
		this.weight = new Float32Array(vertices * 4)
		this.index = new Uint32Array(indices)
	}

	/** Add a vertex held by one bone, or shared between two (w is the share of the second). */
	vertex(x: number, y: number, z: number, rgb: readonly number[], bone: number, bone2 = bone, w = 0, down = 0, fur = 0): number {
		const v = this.count++
		this.position.set([x, y, z], v * 3)
		this.color.set(rgb, v * 3)
		this.fur.set([down, fur], v * 2)
		this.bone.set([bone, bone2, 0, 0], v * 4)
		this.weight.set([1 - w, w, 0, 0], v * 4)
		return v
	}

	setNormal(v: number, x: number, y: number, z: number): void {
		const l = Math.hypot(x, y, z) || 1
		this.normal.set([x / l, y / l, z / l], v * 3)
	}

	triangle(a: number, b: number, c: number): void {
		this.index.set([a, b, c], this.indexCount)
		this.indexCount += 3
	}

	quad(a: number, b: number, c: number, d: number): void {
		this.triangle(a, b, c)
		this.triangle(a, c, d)
	}

	/** A grid of rows x columns vertices starting at `first`, as quads. */
	grid(first: number, rows: number, columns: number, flip = false): void {
		for (let r = 0; r < rows - 1; r++) {
			for (let c = 0; c < columns - 1; c++) {
				const a = first + r * columns + c
				if (flip) this.quad(a, a + columns, a + columns + 1, a + 1)
				else this.quad(a, a + 1, a + columns + 1, a + columns)
			}
		}
	}

	/** Give the vertices from `first` on smooth normals from the triangles from `firstIndex` on. */
	smooth(first: number, firstIndex: number): void {
		const { position, normal, index } = this
		normal.fill(0, first * 3, this.count * 3)
		for (let i = firstIndex; i < this.indexCount; i += 3) {
			const a = index[i] * 3
			const b = index[i + 1] * 3
			const c = index[i + 2] * 3
			const ux = position[b] - position[a]
			const uy = position[b + 1] - position[a + 1]
			const uz = position[b + 2] - position[a + 2]
			const vx = position[c] - position[a]
			const vy = position[c + 1] - position[a + 1]
			const vz = position[c + 2] - position[a + 2]
			const nx = uy * vz - uz * vy
			const ny = uz * vx - ux * vz
			const nz = ux * vy - uy * vx
			for (const v of [a, b, c]) {
				normal[v] += nx
				normal[v + 1] += ny
				normal[v + 2] += nz
			}
		}
		for (let v = first; v < this.count; v++) this.setNormal(v, normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2])
	}

	/** Copy everything from vertex `first` and index `firstIndex` on to the other side of the body. */
	mirror(first: number, firstIndex: number): void {
		const shift = this.count - first
		const end = this.count
		for (let v = first; v < end; v++) {
			const o = this.count++
			for (let k = 0; k < 3; k++) {
				const sign = k === 0 ? -1 : 1
				this.position[o * 3 + k] = this.position[v * 3 + k] * sign
				this.normal[o * 3 + k] = this.normal[v * 3 + k] * sign
				this.color[o * 3 + k] = this.color[v * 3 + k]
			}
			this.fur[o * 2] = this.fur[v * 2]
			this.fur[o * 2 + 1] = this.fur[v * 2 + 1]
			for (let k = 0; k < 4; k++) {
				this.bone[o * 4 + k] = MIRROR[this.bone[v * 4 + k]]
				this.weight[o * 4 + k] = this.weight[v * 4 + k]
			}
		}
		const endIndex = this.indexCount
		for (let i = firstIndex; i < endIndex; i += 3) {
			this.triangle(this.index[i] + shift, this.index[i + 2] + shift, this.index[i + 1] + shift)
		}
	}

	/** Add a sculpted left half and its mirror image, sharing the vertices on the centre line. */
	half(half: Half, paint: Paint): void {
		const { position, normal, bone, weight, part, centre, index } = half
		const left = new Uint32Array(half.count)
		const right = new Uint32Array(half.count)
		const painted = new Float32Array(5)
		for (let v = 0; v < half.count; v++) {
			const x = position[v * 3]
			const y = position[v * 3 + 1]
			const z = position[v * 3 + 2]
			const nx = normal[v * 3]
			const ny = normal[v * 3 + 1]
			const nz = normal[v * 3 + 2]
			paint(painted, x, y, z, nx, ny, nz, part[v])
			for (let side = 0; side < 2; side++) {
				if (side === 1 && centre[v]) {
					right[v] = left[v]
					break
				}
				const o = this.count++
				const sign = side === 0 ? 1 : -1
				this.position.set([x * sign, y, z], o * 3)
				this.normal.set([nx * sign, ny, nz], o * 3)
				this.color.set([painted[0], painted[1], painted[2]], o * 3)
				this.fur.set([painted[3], painted[4]], o * 2)
				for (let k = 0; k < 4; k++) {
					const b = bone[v * 4 + k]
					this.bone[o * 4 + k] = side === 0 ? b : MIRROR[b]
					this.weight[o * 4 + k] = weight[v * 4 + k]
				}
				if (side === 0) left[v] = o
				else right[v] = o
			}
		}
		for (let i = 0; i < index.length; i += 3) {
			this.triangle(left[index[i]], left[index[i + 1]], left[index[i + 2]])
			this.triangle(right[index[i]], right[index[i + 2]], right[index[i + 1]])
		}
	}

	geometry(): THREE.BufferGeometry {
		const geometry = new THREE.BufferGeometry()
		const n = this.count
		geometry.setAttribute('position', new THREE.BufferAttribute(this.position.slice(0, n * 3), 3))
		geometry.setAttribute('normal', new THREE.BufferAttribute(this.normal.slice(0, n * 3), 3))
		geometry.setAttribute('color', new THREE.BufferAttribute(this.color.slice(0, n * 3), 3))
		geometry.setAttribute('fur', new THREE.BufferAttribute(this.fur.slice(0, n * 2), 2))
		geometry.setAttribute('skinIndex', new THREE.BufferAttribute(this.bone.slice(0, n * 4), 4))
		geometry.setAttribute('skinWeight', new THREE.BufferAttribute(this.weight.slice(0, n * 4), 4))
		geometry.setIndex(new THREE.BufferAttribute(n > 65535 ? this.index.slice(0, this.indexCount) : Uint16Array.from(this.index.subarray(0, this.indexCount)), 1))
		// The pose moves the skin well outside its rest shape; the game culls by this sphere.
		geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0.05), 1.4)
		return geometry
	}
}
