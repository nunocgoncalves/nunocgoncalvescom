import * as THREE from 'three'
import { PARTS, type Controller, type Game, type Place, type Pose } from '../game'
import type { Plane } from '../models/api'
import { loadModel } from '../models/load'
import { yawTowards } from '../player'
import { bounds, clamp, damp } from './util'

const G = 9.81
/** Speeds in metres per second: when the nose can come up, and when the wings stop flying. */
const ROTATE = 27
const STALL = 23
const CRUISE = 60

/** The Cessna: down in the shallows with parts missing, until the player brings them back and flies it out. */
export async function createPlane(game: Game) {
	const plane = await loadModel<Plane>('plane', [11, 2.7, 8.3])
	const root = plane.group
	plane.propeller.visible = false
	plane.setCowl(1)
	plane.setDoor(0.75)

	let cowl = 1
	let door = 0.75
	let doorTarget = 0.75
	let fitClock = 0
	let flying = false
	/** Shows the propeller although it is missing: what the camera sees. */
	let ghost = false

	const ready = () => PARTS.every((part) => game.parts[part] === 'fitted')
	/** Where it stands at the start, and where it is again whenever the dream brings the player back. */
	const home = { position: root.position.clone(), quaternion: root.quaternion.clone() }

	function fly(): Controller {
		flying = true
		doorTarget = 0
		game.signal('takeoff')
		plane.setLights({ nav: true, beacon: true, strobe: true, landing: true })
		game.hud.hideParts()
		let phase: 'start' | 'roll' | 'air' = 'start'
		let clock = 0
		let airtime = 0
		let throttle = 0
		let speed = 0
		let revs = 0
		let yaw = root.rotation.y
		let pitch = 0
		let roll = 0
		let stickX = 0
		let stickY = 0
		let cameraYaw = yaw
		let cockpit = false
		let ended = false
		let returning = false
		/** Back to the lake, as from a dream: the picture whitens, and the plane is where it was. */
		const wake = () => {
			if (returning) return
			returning = true
			void game.veil(1, 1.6).then(() => {
				root.position.copy(home.position)
				root.quaternion.copy(home.quaternion)
				plane.spinPropeller(0, 0)
				plane.setControls({ aileron: 0, elevator: 0, rudder: 0, flaps: 0 })
				game.control(null, 0)
				void game.veil(0, 3)
			})
		}
		const forward = new THREE.Vector3()
		const aim = new THREE.Vector3()
		const look = new THREE.Matrix4()
		const up = new THREE.Vector3(0, 1, 0)

		return {
			capture: true,
			update(dt: number, pose: Pose) {
				clock += dt
				const axes = game.input.axes()
				// The mouse is a yoke that springs back to the middle.
				stickX = clamp(stickX + game.input.lookX * 0.0025, -1, 1) * Math.exp(-dt * 1.6)
				stickY = clamp(stickY + game.input.lookY * 0.0025, -1, 1) * Math.exp(-dt * 1.6)
				const bank = clamp(axes.x + stickX, -1, 1)
				// Back on the stick (S, or the mouse towards you) brings the nose up.
				const pull = clamp(-axes.y + stickY, -1, 1)

				if (phase === 'start') {
					revs = damp(revs, 0.3, 1.2, dt)
					if (clock > 3.2) phase = 'roll'
				} else {
					throttle = damp(throttle, 1, 0.8, dt)
					revs = 0.3 + throttle * 0.7
				}

				const thrust = 4.6 * throttle * (1 - speed / (CRUISE + 6))
				if (phase === 'roll') {
					speed = Math.max(0, speed + (thrust - 0.015 * speed) * dt)
					yaw -= axes.x * 0.5 * dt * Math.min(1, speed / 8)
					roll = damp(roll, 0, 4, dt)
					// Anyone who never touches the stick still gets to leave.
					const lifting = speed > ROTATE && (pull > 0.15 || speed > ROTATE + 4)
					pitch = damp(pitch, lifting ? 0.16 : 0, 1.5, dt)
					if (lifting && pitch > 0.08) phase = 'air'
				} else if (phase === 'air') {
					airtime += dt
					const authority = clamp(speed / 45, 0.3, 1.2)
					pitch = clamp(pitch + pull * 0.65 * authority * dt, -1, 1)
					roll = clamp(roll + bank * 1.5 * authority * dt, -1.25, 1.25)
					if (Math.abs(bank) < 0.1) roll = damp(roll, 0, 0.7, dt)
					if (speed < STALL) pitch -= (STALL - speed) * 0.08 * dt
					yaw -= ((G * Math.tan(roll)) / Math.max(speed, 20)) * dt
					speed = Math.max(12, speed + (thrust - G * Math.sin(pitch) * 0.85 - 0.006 * speed) * dt)
				}

				forward.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
				root.position.addScaledVector(forward, speed * dt)
				if (root.position.y <= 0) {
					root.position.y = 0
					if (phase === 'air' && airtime > 1) {
						// A touchdown, however clumsy, is only a splash.
						phase = 'roll'
						pitch = Math.max(pitch, 0)
						game.ripple(root.position.x, root.position.z, 3)
					}
				}
				root.rotation.set(-pitch, yaw, roll, 'YXZ')
				if (phase === 'roll' && speed > 4 && Math.random() < dt * 6) game.ripple(root.position.x, root.position.z, 1.5)

				plane.setControls({ aileron: bank, elevator: pull, rudder: -bank * 0.4, flaps: phase === 'air' ? 0 : 0.33 })
				plane.spinPropeller(revs * 40 * Math.PI * 2 * dt, clamp(revs * 3, 0, 1))
				game.audio.engine('plane', revs, throttle)
				game.hud.dash(`${Math.round(speed * 1.944)} kt`, `${Math.round((root.position.y * 3.281) / 10) * 10} ft`)

				if (!ended && (airtime > 32 || root.position.y > 95)) {
					ended = true
					game.hud.credits()
					game.hud.back(true)
				}

				if (cockpit) {
					plane.pilotEye.getWorldPosition(pose.position)
					plane.pilotEye.getWorldQuaternion(pose.quaternion)
					pose.fov = 70
				} else {
					cameraYaw = damp(cameraYaw, yaw, 2.5, dt)
					const back = phase === 'start' ? 9 : 13
					pose.position.set(
						root.position.x - Math.sin(cameraYaw) * back,
						root.position.y + 3.6 - Math.sin(pitch) * 4,
						root.position.z - Math.cos(cameraYaw) * back,
					)
					pose.position.y = Math.max(pose.position.y, 0.6)
					aim.copy(root.position).addScaledVector(forward, 5)
					aim.y += 1.4
					pose.quaternion.setFromRotationMatrix(look.lookAt(pose.position, aim, up))
					pose.fov = 60 + speed * 0.12
				}
			},
			key(code, down) {
				if (!down) return false
				if (code === 'KeyC') cockpit = !cockpit
				else if (code === 'KeyE' && phase === 'roll' && speed < 3 && clock > 5) game.control(null)
				// Once the flight has ended, E or Enter goes back to the lake. (Escape only frees the mouse, for the links.)
				else if ((code === 'KeyE' || code === 'Enter') && ended) wake()
				else return false
				return true
			},
			back: wake,
			leave() {
				flying = false
				doorTarget = 0.75
				game.hud.credits(false)
				game.signal('landed')
				game.audio.engine('plane', null)
				game.hud.dash(null)
				plane.setLights({ nav: false, beacon: false, strobe: false, landing: false })
				// Step out by the pilot's door, on the left.
				const yaw = root.rotation.y
				game.player.place(root.position.x + Math.cos(yaw) * 2.2, root.position.z - Math.sin(yaw) * 2.2, yawTowards(-Math.cos(yaw), Math.sin(yaw)))
			},
		}
	}

	const { centre, radius } = bounds(root)
	const place: Place = {
		root,
		centre,
		radius,
		// The fuselage and the wheels; the high wing is walked under.
		colliders: [
			{ x: 0, z: 1.3, r: 0.75 },
			{ x: 0, z: 0.1, r: 0.7 },
			{ x: 0, z: -1.2, r: 0.6 },
			{ x: 0, z: -2.6, r: 0.4 },
			{ x: 0, z: -4, r: 0.3 },
		],

		update(t, dt, distance) {
			plane.update(t, dt)
			centre.copy(root.position)
			if (Math.abs(door - doorTarget) > 0.001) plane.setDoor((door = damp(door, doorTarget, 3, dt)))
			if (flying) return

			// Parts in the player's hands go on, one at a time, as soon as they are close enough.
			fitClock -= dt
			const held = PARTS.find((part) => game.parts[part] === 'held')
			if (held && distance < 7 && fitClock <= 0) {
				fitClock = 0.9
				game.fit(held)
				game.audio.click(0.8 + Math.random() * 0.4)
				const object = game.carried[held]
				const spot = { battery: plane.batterySpot, key: plane.keySpot, headset: plane.headsetSpot }[held as string]
				if (object && spot) {
					spot.add(object)
					object.position.set(0, 0, 0)
					object.rotation.set(0, 0, 0)
					object.visible = true
				}
			}

			plane.propeller.visible = ghost || game.parts.propeller === 'fitted'
			const cowlTarget = game.parts.battery === 'fitted' ? 0 : 1
			if (Math.abs(cowl - cowlTarget) > 0.001) plane.setCowl((cowl = damp(cowl, cowlTarget, 2.5, dt)))
		},

		usable: () => !flying,

		use() {
			if (ready()) {
				game.control(fly(), 2.2)
			} else {
				// Not yet. Show what is still missing.
				game.audio.click(0.6)
				game.hud.parts(game.parts)
			}
		},
	}

	return {
		...place,
		model: plane,
		/** Let the propeller be seen although it is still missing. */
		reveal(on: boolean): void {
			ghost = on
			plane.propeller.visible = on || game.parts.propeller === 'fitted'
		},
		/** World position of the nose, where the propeller belongs. */
		nose(out: THREE.Vector3): THREE.Vector3 {
			return plane.propeller.getWorldPosition(out)
		},
	}
}

export type PlanePlace = Awaited<ReturnType<typeof createPlane>>
