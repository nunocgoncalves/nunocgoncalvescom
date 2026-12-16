// Undercarriage: sprung tubular main legs, the nose oleo, wheels in their fairings, and the entry steps.
import * as THREE from 'three'
import { AXLE, D, PITCH, painted, part } from './frame'
import { body } from './fuselage'
import { loft, rod, spline, tube, v3 } from './shape'

/** Half the track, and the nose wheel: its radius and how far ahead of the main axle it stands. */
const TRACK = 1.27
const NOSE_WHEEL = { radius: 0.18, ahead: 1.651 }

/** A wheel standing at the origin with its axle along X: tyre, rim and hub. */
function wheel(parent: THREE.Object3D, radius: number, width: number, rim: number): void {
	const profile: THREE.Vector2[] = []
	const wall = radius - rim
	for (let i = 0; i <= 14; i++) {
		const a = (i / 14) * Math.PI
		// A rounded, slightly square-shouldered tyre section from one bead round to the other.
		const across = -Math.cos(a)
		const out = Math.sin(a) ** 0.55
		profile.push(new THREE.Vector2(rim + wall * out, (across * width) / 2))
	}
	const tyre = new THREE.LatheGeometry(profile, 36)
	tyre.rotateZ(Math.PI / 2)
	part(parent, tyre, 'rubber')
	const hub = new THREE.LatheGeometry([[0.001, 0.36], [rim * 0.3, 0.36], [rim * 0.45, 0.24], [rim * 0.9, 0.2], [rim * 1.02, 0.44], [rim * 1.04, 0.44]].map(([r, y]) => new THREE.Vector2(r, y * width)), 24)
	for (const sign of [1, -1]) {
		const half = hub.clone()
		half.rotateZ((-sign * Math.PI) / 2)
		part(parent, half, 'white')
	}
}

/** A wheel fairing: `shape` gives [z, bottom, top, half-width] stations from nose to tail, relative to the wheel's centre. */
function fairing(parent: THREE.Object3D, shape: number[][]): void {
	// Smooth curves through the stations, sampled more finely towards the ends.
	const curves = [1, 2, 3].map((k) => spline(shape.map((station) => [station[0], station[k]])))
	const front = shape[0][0]
	const back = shape[shape.length - 1][0]
	const fine = Array.from({ length: 27 }, (_, i) => {
		const z = (front + back) / 2 + ((front - back) / 2) * Math.cos((Math.PI * i) / 26)
		return [z, curves[0](z), curves[1](z), curves[2](z)]
	})
	const sections = fine.map(([z, low, high, half]) => {
		const ring: THREE.Vector3[] = []
		for (let j = 0; j < 28; j++) {
			const a = (j / 28) * Math.PI * 2
			const c = Math.cos(a)
			const s = Math.sin(a)
			ring.push(v3(half * Math.sign(s) * Math.abs(s) ** 0.75, (low + high) / 2 + ((high - low) / 2) * Math.sign(c) * Math.abs(c) ** 0.75, z))
		}
		return ring
	})
	painted(parent, loft(sections, { capStart: true, capEnd: true }))
}

export function buildGear(airframe: THREE.Group): void {
	// Things that sit level on the ground are built in a frame that undoes the airframe's pitch.
	const level = (parent: THREE.Object3D, at: THREE.Vector3) => {
		const group = new THREE.Group()
		group.position.copy(at)
		group.rotation.x = PITCH
		parent.add(group)
		return group
	}

	for (const sign of [1, -1]) {
		const side = new THREE.Group()
		side.scale.x = sign
		airframe.add(side)

		// The leg: a tapered spring-steel tube from under the cabin to the axle, with the brake line clipped to it.
		const top = v3(0.3, body.bottom(-0.08) + 0.06, -0.08)
		const path = [top, v3(0.5, 0.262, -0.065), v3(0.72, 0.19, -0.045), v3(0.95, 0.09, -0.02), v3(1.15, 0.004, 0)]
		painted(side, tube(path, (t) => 0.03 - 0.009 * t, 16, 20))
		part(side, tube(path.slice(1).map((p) => p.clone().add(v3(0, 0.004, -0.031))), 0.004, 6, 12), 'steel')
		// Where it leaves the belly, a fairing.
		const boot = new THREE.SphereGeometry(1, 20, 12)
		boot.scale(0.1, 0.045, 0.1)
		painted(side, boot, v3(0.47, 0.272, -0.07))

		// Entry step, bolted to the leg.
		const step = level(side, v3(0.74, 0.185, -0.04))
		part(step, new THREE.BoxGeometry(0.12, 0.012, 0.1), 'alu', v3(0, 0.03, 0.085))
		part(step, new THREE.BoxGeometry(0.11, 0.003, 0.09), 'matte', v3(0, 0.0375, 0.085))
		part(step, rod(v3(0, 0, 0), v3(0, 0.026, 0.05), 0.011, 10), 'steel')

		// Axle, brake, wheel and fairing.
		const hub = level(side, v3(TRACK, 0, 0))
		wheel(hub, AXLE, 0.155, 0.078)
		part(hub, rod(v3(-0.14, 0, 0), v3(0.04, 0, 0), 0.016, 12), 'steel')
		part(hub, rod(v3(-0.088, 0, 0), v3(-0.082, 0, 0), 0.085, 28), 'steel')
		part(hub, new THREE.BoxGeometry(0.035, 0.07, 0.05), 'darkMetal', v3(-0.088, 0.02, -0.075))
		fairing(hub, [
			[0.375, 0.085, 0.095, 0.004], [0.36, 0.05, 0.125, 0.03], [0.31, -0.005, 0.17, 0.062], [0.22, -0.045, 0.215, 0.09], [0.1, -0.062, 0.243, 0.103],
			[0, -0.066, 0.25, 0.106], [-0.12, -0.062, 0.245, 0.102], [-0.26, -0.045, 0.228, 0.088], [-0.4, -0.01, 0.2, 0.064], [-0.5, 0.035, 0.165, 0.036], [-0.555, 0.085, 0.13, 0.008],
		])
	}

	// Nose gear: the oleo's housing under the firewall, its chromed piston, the torque links, the fork and the wheel.
	const [wz, wy] = D(NOSE_WHEEL.ahead, NOSE_WHEEL.radius)
	const hub = level(airframe, v3(0, wy, wz))
	wheel(hub, NOSE_WHEEL.radius, 0.125, 0.07)
	fairing(hub, [
		[0.31, 0.075, 0.085, 0.004], [0.295, 0.04, 0.115, 0.026], [0.25, -0.01, 0.16, 0.054], [0.17, -0.045, 0.2, 0.076], [0.06, -0.058, 0.222, 0.086],
		[-0.05, -0.058, 0.222, 0.086], [-0.18, -0.045, 0.205, 0.076], [-0.32, -0.015, 0.175, 0.056], [-0.43, 0.03, 0.14, 0.032], [-0.49, 0.075, 0.105, 0.008],
	])
	// In the level frame of the wheel: the strut rakes forward from the firewall down to the fork.
	const head = v3(0, 0.44, -0.187)
	const knee = v3(0, 0.3, -0.125)
	const foot = v3(0, 0.2, -0.08)
	painted(hub, rod(head, knee, 0.03, 20))
	part(hub, rod(knee, knee.clone().lerp(head, 0.06), 0.034, 20), 'steel')
	part(hub, rod(foot, knee, 0.02, 20), 'chrome')
	part(hub, rod(foot.clone().add(v3(0, -0.03, 0.012)), foot.clone().add(v3(0, 0.012, -0.004)), 0.033, 16), 'steel')
	// Torque links behind the strut, and the shimmy damper across its top.
	const elbow = v3(0, 0.265, -0.2)
	for (const x of [-0.016, 0.016]) {
		part(hub, rod(knee.clone().add(v3(x, 0.03, -0.03)), elbow.clone().setX(x), 0.008, 8), 'steel')
		part(hub, rod(foot.clone().add(v3(x, 0, -0.03)), elbow.clone().setX(x), 0.008, 8), 'steel')
	}
	part(hub, rod(elbow.clone().setX(-0.026), elbow.clone().setX(0.026), 0.006, 8), 'steel')
	part(hub, rod(v3(0.035, 0.4, -0.15), v3(0.035, 0.4, -0.3), 0.011, 10), 'steel')
	// Steering rods either side, running back into the cowling.
	for (const x of [-0.045, 0.045]) part(hub, rod(v3(x, 0.33, -0.14), v3(x * 2.4, 0.46, -0.36), 0.006, 8), 'steel')
}
