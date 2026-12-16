import * as THREE from 'three'
import type { Collider, Controller, Game, Pose } from '../game'

/** The name of the nearest tagged ancestor, or '' when there is none. */
export function partOf(object: THREE.Object3D | null): string {
	for (let o = object; o; o = o.parent) if (typeof o.userData.part === 'string') return o.userData.part
	return ''
}

/** The rotation about Y that turns an object's +Z from one point towards another. */
export const facing = (fromX: number, fromZ: number, toX: number, toZ: number) => Math.atan2(toX - fromX, toZ - fromZ)

/** Circles on the ground that cover an object's footprint, so the player walks round it. */
export function footprint(object: THREE.Object3D, pad = 0): Collider[] {
	// Measure the box in the object's own frame, then carry the circles into the world.
	const { position, quaternion } = object
	const savedPosition = position.clone()
	const savedQuaternion = quaternion.clone()
	position.set(0, 0, 0)
	quaternion.identity()
	object.updateMatrixWorld(true)
	const box = new THREE.Box3().setFromObject(object)
	position.copy(savedPosition)
	quaternion.copy(savedQuaternion)
	object.updateMatrixWorld(true)

	const size = box.getSize(new THREE.Vector3())
	const centre = box.getCenter(new THREE.Vector3())
	const alongX = size.x > size.z
	const r = Math.min(size.x, size.z) / 2 + pad
	const span = Math.max(size.x, size.z) / 2 - Math.min(size.x, size.z) / 2
	const count = Math.max(1, Math.ceil((span * 2) / r) + 1)
	const point = new THREE.Vector3()
	return Array.from({ length: count }, (_, i) => {
		const offset = count === 1 ? 0 : -span + (i / (count - 1)) * span * 2
		point.set(centre.x + (alongX ? offset : 0), 0, centre.z + (alongX ? 0 : offset))
		object.localToWorld(point)
		return { x: point.x, z: point.z, r }
	})
}

/**
 * Make a small or spindly thing easy to click: an unseen box around it that takes the click on
 * its behalf. It belongs to the object, so it carries the object's tag and hides with it.
 */
export function grip(object: THREE.Object3D, pad = 0.03): void {
	object.updateWorldMatrix(true, true)
	const inverse = object.matrixWorld.clone().invert()
	const relative = new THREE.Matrix4()
	const box = new THREE.Box3()
	const part = new THREE.Box3()
	object.traverse((child) => {
		const mesh = child as THREE.Mesh
		if (!mesh.isMesh) return
		mesh.geometry.computeBoundingBox()
		box.union(part.copy(mesh.geometry.boundingBox!).applyMatrix4(relative.multiplyMatrices(inverse, mesh.matrixWorld)))
	})
	const size = box.getSize(new THREE.Vector3()).addScalar(pad * 2)
	const handle = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial({ visible: false }))
	box.getCenter(handle.position)
	object.add(handle)
}

/** Centre and radius of a sphere around an object, in the world. */
export function bounds(object: THREE.Object3D): { centre: THREE.Vector3; radius: number } {
	object.updateMatrixWorld(true)
	const sphere = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere())
	return { centre: sphere.center, radius: sphere.radius }
}

/**
 * A controller for sitting or standing at something: the view rests at an eye anchor and leans
 * a little with the cursor, and the mouse clicks on the thing in front of you.
 */
export function seated(game: Game, eye: THREE.Object3D, handlers: Partial<Controller>, lean = 0.2): Controller {
	const base = new THREE.Quaternion()
	const offset = new THREE.Quaternion()
	const euler = new THREE.Euler(0, 0, 0, 'YXZ')
	return {
		capture: false,
		...handlers,
		update(dt: number, pose: Pose) {
			eye.getWorldPosition(pose.position)
			eye.getWorldQuaternion(base)
			offset.setFromEuler(euler.set(-game.input.cursorY * lean * 0.6, -game.input.cursorX * lean, 0))
			pose.quaternion.copy(base).multiply(offset)
			pose.fov = 58
			handlers.update?.(dt, pose)
		},
	}
}

/** Frame-rate independent approach of `current` towards `target`. */
export const damp = THREE.MathUtils.damp
export const clamp = THREE.MathUtils.clamp
