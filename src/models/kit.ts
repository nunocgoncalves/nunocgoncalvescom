import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Screen } from './api'

export { LoftGeometry } from 'three/addons/geometries/LoftGeometry.js'
export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

/** Name a part so clicks on it, or on anything inside it, report that name. */
export function tag<T extends THREE.Object3D>(object: T, part: string): T {
	object.userData.part = part
	return object
}

/**
 * An eye anchor: an empty object at `position` that looks at `target` the way a camera does
 * (down its own -Z, +Y up). Both points are in `parent`'s local space.
 */
export function anchor(parent: THREE.Object3D, position: THREE.Vector3, target: THREE.Vector3): THREE.Object3D {
	const object = new THREE.Object3D()
	object.position.copy(position)
	object.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0)))
	parent.add(object)
	return object
}

/** A canvas and the texture that shows it, for displays the game draws on while it runs. */
export function screen(width: number, height: number): Screen {
	const canvas = document.createElement('canvas')
	canvas.width = width
	canvas.height = height
	const texture = new THREE.CanvasTexture(canvas)
	texture.colorSpace = THREE.SRGBColorSpace
	texture.anisotropy = 8
	return { canvas, texture }
}

/** A texture drawn once, for printed detail: labels, dials, scales, sheet music, liveries. */
export function printed(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
	const { canvas, texture } = screen(width, height)
	draw(canvas.getContext('2d')!)
	return texture
}

/** Physically based materials. Nothing here glows; `lamp` is for real lamps, LEDs and screens only. */
export const mat = {
	/** Car paint, piano lacquer, aircraft paint: colour under a clear coat. */
	paint: (color: THREE.ColorRepresentation, { rough = 0.4, metal = 0, coat = 1 } = {}) =>
		new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.06 }),
	metal: (color: THREE.ColorRepresentation = 0xb9bcc2, rough = 0.3) =>
		new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 1 }),
	plastic: (color: THREE.ColorRepresentation = 0x161618, rough = 0.6) =>
		new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 }),
	rubber: (color: THREE.ColorRepresentation = 0x0d0d0e) =>
		new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0 }),
	glass: ({ tint = 0x1c2a30 as THREE.ColorRepresentation, opacity = 0.35, rough = 0.04 } = {}) =>
		new THREE.MeshPhysicalMaterial({ color: tint, roughness: rough, metalness: 0, transparent: true, opacity, depthWrite: false }),
	/** A lit surface. Change `emissiveIntensity` to dim or switch it; 1 is a soft indicator, not a floodlight. */
	lamp: (color: THREE.ColorRepresentation, strength = 1) =>
		new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.4, emissive: color, emissiveIntensity: strength }),
}

function fixed(mesh: THREE.Mesh, root: THREE.Object3D): boolean {
	for (let o: THREE.Object3D | null = mesh; o && o !== root; o = o.parent) {
		if (o.userData.part !== undefined || o.userData.dynamic || !o.visible) return false
	}
	return true
}

/**
 * Merge every mesh under `root` that never moves into one mesh per material, to cut draw calls.
 * Call it once, after the model is assembled. A mesh is left alone when it, or an ancestor below
 * `root`, is tagged with `tag`, is marked `userData.dynamic = true`, or is hidden; mark anything
 * a method moves, shows or hides as dynamic before calling this. Instanced meshes and meshes
 * with several materials are also left alone.
 */
export function mergeStatic(root: THREE.Object3D): void {
	root.updateMatrixWorld(true)
	const toRoot = root.matrixWorld.clone().invert()
	const batches = new Map<THREE.Material, { meshes: THREE.Mesh[]; geometries: THREE.BufferGeometry[] }>()
	const matrix = new THREE.Matrix4()

	root.traverse((object) => {
		const mesh = object as THREE.Mesh
		if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material)) return
		if (mesh.children.length > 0 || !fixed(mesh, root)) return

		let geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
		if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
		const count = geometry.getAttribute('position').count
		const flat = new THREE.BufferGeometry()
		flat.setAttribute('position', geometry.getAttribute('position'))
		flat.setAttribute('normal', geometry.getAttribute('normal'))
		flat.setAttribute('uv', geometry.getAttribute('uv') ?? new THREE.BufferAttribute(new Float32Array(count * 2), 2))
		geometry = flat
		matrix.multiplyMatrices(toRoot, mesh.matrixWorld)
		geometry.applyMatrix4(matrix)
		// A mirrored part (negative scale) has its triangles wound backwards; turn them round again.
		if (matrix.determinant() < 0) {
			for (const name of ['position', 'normal', 'uv']) {
				const attribute = geometry.getAttribute(name)
				const size = attribute.itemSize
				const array = attribute.array
				for (let i = 0; i < count; i += 3) {
					for (let k = 0; k < size; k++) {
						const a = (i + 1) * size + k
						const b = (i + 2) * size + k
						const swap = array[a]
						array[a] = array[b]
						array[b] = swap
					}
				}
			}
		}

		const batch = batches.get(mesh.material) ?? { meshes: [], geometries: [] }
		batch.meshes.push(mesh)
		batch.geometries.push(geometry)
		batches.set(mesh.material, batch)
	})

	for (const [material, { meshes, geometries }] of batches) {
		if (meshes.length < 2) continue
		for (const mesh of meshes) mesh.removeFromParent()
		root.add(new THREE.Mesh(mergeGeometries(geometries), material))
	}
}
