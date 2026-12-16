import * as THREE from 'three'
import type { Controller, Game, Place, Pose } from '../game'
import type { Camera } from '../models/api'
import { loadModel } from '../models/load'
import { heightAt } from '../world/land'
import type { PlanePlace } from './plane'
import { bounds, clamp, facing, footprint } from './util'

const AT = { x: 25, z: -45 }
const LOOK = 0.0011
/** Vertical field of view at the wide and long ends of the zoom, in degrees. */
const WIDE = 50
const LONG = 15

/**
 * The A6700 on its tripod, pointed at the plane. Its screen shows the plane whole: through the
 * lens the missing propeller is there, and a photograph makes it so.
 */
export async function createCamera(game: Game, plane: PlanePlace): Promise<Place> {
	const model = await loadModel<Camera>('camera', [0.5, 1.6, 0.5])
	const root = model.group
	root.position.set(AT.x, Math.max(0, heightAt(AT.x, AT.z)), AT.z)
	root.rotation.y = facing(AT.x, AT.z, 0, 1.5)
	root.updateMatrixWorld(true)

	let yaw = 0
	let pitch = 0
	let zoom = 0.45
	let shutter = 0
	let frame = 0
	let near = false
	let looking = false
	model.setZoom(zoom)

	// What the lens sees, for the screen on the back.
	const eye = new THREE.PerspectiveCamera(WIDE, 3 / 2, 0.15, 6000)
	const picture = new THREE.WebGLRenderTarget(480, 320)
	const forward = new THREE.Vector3()
	const nose = new THREE.Vector3()
	const fov = () => THREE.MathUtils.lerp(WIDE, LONG, zoom)

	function sight(position: THREE.Vector3, quaternion: THREE.Quaternion): void {
		model.lens.getWorldPosition(position)
		model.lens.getWorldQuaternion(quaternion)
		// Step out past the hood so it does not frame the picture.
		position.addScaledVector(forward.set(0, 0, -1).applyQuaternion(quaternion), 0.1)
	}

	function shoot(): void {
		shutter = 1
		game.audio.shutter()
		game.hud.flash()
		void game.snapshot().then((url) => game.hud.print(url))
		if (game.parts.propeller !== 'missing') return
		// If the nose of the plane is in the frame, what the lens saw becomes true.
		plane.nose(nose).project(game.camera)
		if (Math.abs(nose.x) < 0.85 && Math.abs(nose.y) < 0.85 && nose.z < 1) {
			game.fit('propeller')
			game.audio.found()
		}
	}

	const viewfinder: Controller = {
		capture: true,
		update(_dt: number, pose: Pose) {
			const scale = fov() / WIDE
			yaw = clamp(yaw - game.input.lookX * LOOK * scale, -1.3, 1.3)
			pitch = clamp(pitch - game.input.lookY * LOOK * scale, -0.4, 0.6)
			model.setAim(yaw, pitch)
			sight(pose.position, pose.quaternion)
			pose.fov = fov()
		},
		wheel(delta) {
			zoom = clamp(zoom - delta * 0.0012, 0, 1)
			model.setZoom(zoom)
		},
		click: shoot,
		key(code, down) {
			if (!down) return false
			if (code === 'Space') shoot()
			else if (code === 'KeyE' || code === 'Escape') game.control(null)
			else return false
			return true
		},
		leave() {
			looking = false
			plane.reveal(false)
			game.hud.frame(false)
		},
	}

	return {
		root,
		...bounds(root),
		colliders: footprint(root).map((circle) => ({ ...circle, r: Math.min(circle.r, 0.45) })),

		update(t, dt, distance) {
			model.update(t, dt)
			near = distance < 7
			if (shutter > 0) model.setShutter((shutter = Math.max(0, shutter - dt * 5)))
			if (!near && !looking) model.setLiveView(null)
		},

		/** Draw the live picture for the rear screen, a few times a second, while someone is near enough to see it. */
		before() {
			if (!near || looking || frame++ % 3) return
			sight(eye.position, eye.quaternion)
			eye.fov = fov()
			eye.updateProjectionMatrix()
			plane.reveal(true)
			// The shadows drawn for the last frame will do; there is no need to draw them again for this small picture.
			game.renderer.shadowMap.autoUpdate = false
			game.renderer.setRenderTarget(picture)
			game.renderer.render(game.scene, eye)
			game.renderer.setRenderTarget(null)
			game.renderer.shadowMap.autoUpdate = true
			plane.reveal(false)
			model.setLiveView(picture.texture)
		},

		usable: () => true,

		use() {
			looking = true
			plane.reveal(true)
			game.hud.frame(true)
			game.control(viewfinder, 0.9)
		},
	}
}
