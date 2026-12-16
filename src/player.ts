import * as THREE from 'three'
import type { Collider, Pose } from './game'
import type { Input } from './input'
import { heightAt } from './world/land'

const EYE = 1.66
const WALK = 3.3
const RUN = 6.4
/** Out on open water a walk builds into a glide, this fast, so the way between things is short. */
const GLIDE = 9.5
const BODY = 0.35
const LOOK = 0.0021

/** The yaw that faces along (dx, dz). The view looks down -Z at yaw 0. */
export const yawTowards = (dx: number, dz: number) => Math.atan2(-dx, -dz)

/** The person walking around: where they stand, which way they look, and how they move. */
export class Player {
	readonly position = new THREE.Vector3()
	yaw = 0
	pitch = 0
	/** Called on each footfall. wet is true in the water. */
	onStep: (wet: boolean) => void = () => {}

	private velocity = new THREE.Vector2()
	private stride = 0
	private glide = 0
	private euler = new THREE.Euler(0, 0, 0, 'YXZ')

	place(x: number, z: number, yaw: number): void {
		this.position.set(x, 0, z)
		this.yaw = yaw
		this.pitch = 0
		this.velocity.set(0, 0)
		this.glide = 0
	}

	update(dt: number, input: Input, colliders: Collider[], pose: Pose): void {
		this.yaw -= input.lookX * LOOK
		this.pitch = THREE.MathUtils.clamp(this.pitch - input.lookY * LOOK, -1.45, 1.45)

		const { x, y } = input.axes()
		const pace0 = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') ? RUN : WALK
		// The glide comes on over a few seconds of walking ahead across water, and goes when you stop,
		// step onto sand, or come up to something.
		let room = Infinity
		for (const collider of colliders) room = Math.min(room, Math.hypot(this.position.x - collider.x, this.position.z - collider.z) - collider.r)
		const open = y > 0.5 && heightAt(this.position.x, this.position.z) <= 0.005
		this.glide = THREE.MathUtils.damp(this.glide, open ? 1 : 0, open ? 0.7 : 3, dt)
		const carried = THREE.MathUtils.smoothstep(this.glide, 0.15, 0.95)
		const speed = Math.min(THREE.MathUtils.lerp(pace0, Math.max(pace0, GLIDE), carried), pace0 + Math.max(0, room - 3) * 0.8)
		const sin = Math.sin(this.yaw)
		const cos = Math.cos(this.yaw)
		const length = Math.max(1, Math.hypot(x, y))
		const wishX = ((-sin * y + cos * x) / length) * speed
		const wishZ = ((-cos * y - sin * x) / length) * speed
		const ease = 1 - Math.exp(-dt * 9)
		this.velocity.x += (wishX - this.velocity.x) * ease
		this.velocity.y += (wishZ - this.velocity.y) * ease
		this.position.x += this.velocity.x * dt
		this.position.z += this.velocity.y * dt

		for (const collider of colliders) {
			const dx = this.position.x - collider.x
			const dz = this.position.z - collider.z
			const distance = Math.hypot(dx, dz)
			const reach = collider.r + BODY
			if (distance >= reach || distance === 0) continue
			this.position.x = collider.x + (dx / distance) * reach
			this.position.z = collider.z + (dz / distance) * reach
		}

		const ground = Math.max(0, heightAt(this.position.x, this.position.z))
		this.position.y = ground
		const pace = this.velocity.length()
		const before = Math.floor(this.stride)
		// A glide is long, slow strides, not a sprint.
		this.stride += Math.min(pace, WALK * 1.25) * dt * 0.62 * (1 - carried * 0.35)
		if (Math.floor(this.stride) !== before && pace > 0.5) this.onStep(ground <= 0.005)
		const lift = THREE.MathUtils.clamp((pace - pace0) / (GLIDE - WALK), 0, 1)
		const bob = Math.sin(this.stride * Math.PI * 2) * 0.028 * Math.min(1, pace / WALK) * (1 - lift * 0.6)

		pose.position.set(this.position.x, ground + EYE + bob, this.position.z)
		pose.quaternion.setFromEuler(this.euler.set(this.pitch, this.yaw, 0))
		pose.fov = 62 + lift * 5
	}
}
