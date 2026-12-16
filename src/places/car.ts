import * as THREE from 'three'
import type { Collider, Controller, Game, Place, Pose } from '../game'
import type { Car } from '../models/api'
import { loadModel } from '../models/load'
import { yawTowards } from '../player'
import { buildFuelCan } from './props'
import { clamp, damp } from './util'

/** Engine power over mass, in watts per kilogram: about 565 hp in 1,250 kg. */
const POWER = 336
const TRACTION = 11.5
/** Braking in m/s² at a standstill; the wing adds to it with the square of the speed, as it does to grip. */
const BRAKES = 20
const BRAKES_AERO = 0.0022
const DRAG = 0.00072
const BEST_KEY = 'nuno.spa.best'

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`

/** The GT3 R on the grid at Spa, with a can of fuel beside it. Get in and the whole circuit is there. */
export async function createCar(game: Game): Promise<Place> {
	const car = await loadModel<Car>('car', [2, 1.3, 4.6])
	const { track } = game
	const count = track.count
	const root = new THREE.Group()
	const can = buildFuelCan()
	root.add(car.group, can)

	let x = 0
	let z = 0
	let heading = 0
	let speed = 0
	let steer = 0
	let index = 0
	let door = 0
	let doorTarget = 0
	let driving = false
	const colliders: Collider[] = [
		{ x: 0, z: 0, r: 1.05 },
		{ x: 0, z: 0, r: 1.05 },
		{ x: 0, z: 0, r: 1.05 },
	]

	function settle(onTrack = true): void {
		car.group.position.set(x, onTrack ? track.y : 0, z)
		car.group.rotation.y = heading
		colliders.forEach((circle, i) => {
			circle.x = x + Math.sin(heading) * (i - 1) * 1.5
			circle.z = z + Math.cos(heading) * (i - 1) * 1.5
		})
	}

	function toGrid(): void {
		x = track.grid.x
		z = track.grid.z
		heading = track.grid.heading
		speed = steer = 0
		index = track.nearest(x, z).index
		settle()
	}
	toGrid()
	// The can stands by the driver's door.
	can.position.set(x + Math.cos(heading) * 1.7 - Math.sin(heading) * 0.9, track.y, z - Math.sin(heading) * 1.7 - Math.cos(heading) * 0.9)
	can.rotation.y = heading + 0.5

	function drive(): Controller {
		driving = true
		doorTarget = 0
		car.setLights({ head: true })
		let cockpit = false
		const dash = { speed: 0, gear: 0, revs: 0 }
		/** How far the keys and the mouse have each turned the wheel, from -1 to 1 of what the tyres can use. */
		let keyed = 0
		let mouse = 0
		/** The driver has asked to get out: the car brakes to a halt by itself, and then they do. */
		let stopping = false
		let cameraYaw = heading
		let roll = 0
		let pitch = 0
		let armed = false
		let lapStart: number | null = null
		let lastLap: number | null = null
		let shownUntil = 0
		let best = Number(localStorage.getItem(BEST_KEY)) || null
		const aim = new THREE.Vector3()
		const look = new THREE.Matrix4()
		const up = new THREE.Vector3(0, 1, 0)
		const obstacles = game.colliders().filter((circle) => !colliders.includes(circle))

		return {
			capture: true,
			update(dt: number, pose: Pose) {
				const axes = game.input.axes()
				const gas = stopping ? 0 : Math.max(axes.y, 0)
				const brake = stopping ? 1 : Math.max(-axes.y, 0)
				const before = index
				const spot = track.nearest(x, z, index)
				index = spot.index
				const here = track.points[index]
				const onTrack = spot.side < here.left + 1 && -spot.side < here.right + 1

				let accel = gas * Math.min(TRACTION, POWER / Math.max(speed, 1))
				const brakes = BRAKES + BRAKES_AERO * speed * speed
				if (stopping) accel -= Math.sign(speed) * brakes
				else accel -= brake * (speed > 0.5 ? brakes : 4)
				accel -= DRAG * speed * Math.abs(speed) + Math.sign(speed) * 0.3
				// Off the road the car is ploughing through water.
				if (!onTrack) accel -= speed * 1.4
				const faster = speed + accel * dt
				// Brakes stop a car; they do not send it the other way.
				speed = stopping && faster * speed <= 0 ? 0 : clamp(faster, -7, 92)
				if (!gas && !brake && Math.abs(speed) < 0.2) speed = 0

				// The tyres can only turn the car so hard; more grip with speed, from the wing.
				const grip = onTrack ? 19 + 0.0028 * speed * speed : 5
				const lock = Math.min(0.5, Math.atan((grip * car.wheelbase) / Math.max(speed * speed, 1)) * 1.1)
				// A key is all or nothing, so it winds the wheel on at a steady rate, slower the faster the car
				// is going: a tap is a small correction and a hold is full lock. It unwinds twice as fast.
				const wind = 1 / (0.18 + Math.abs(speed) * 0.0055)
				const rate = (axes.x === 0 || axes.x * keyed < 0 ? wind * 2.2 : wind) * dt
				keyed += clamp(axes.x - keyed, -rate, rate)
				// The mouse turns the wheel directly, and the wheel springs back to the middle.
				mouse = clamp(mouse + game.input.lookX * 0.002, -1, 1) * Math.exp(-dt * 1.2)
				steer = -clamp(keyed + mouse, -1, 1) * lock
				const limit = grip / Math.max(Math.abs(speed), 3)
				const turn = clamp((speed * Math.tan(steer)) / car.wheelbase, -limit, limit)
				heading += turn * dt
				x += Math.sin(heading) * speed * dt
				z += Math.cos(heading) * speed * dt

				for (const circle of obstacles) {
					const dx = x - circle.x
					const dz = z - circle.z
					const distance = Math.hypot(dx, dz)
					const reach = circle.r + 1.3
					if (distance >= reach || distance === 0) continue
					x = circle.x + (dx / distance) * reach
					z = circle.z + (dz / distance) * reach
					speed *= 0.5
				}

				settle(onTrack)
				car.setSteer(steer)
				car.spinWheels((speed * dt) / car.wheelRadius)
				car.setLights({ brake: brake > 0.05 })
				// The body leans out of corners, squats under power and dives under brakes.
				roll = damp(roll, clamp(turn * speed * 0.0022, -0.05, 0.05), 6, dt)
				pitch = damp(pitch, clamp(-accel * 0.0016, -0.03, 0.03), 6, dt)
				car.body.rotation.set(pitch, 0, roll)

				const pace = Math.abs(speed)
				const gear = Math.min(5, Math.floor(pace / 15))
				const revs = 0.22 + 0.78 * clamp((pace - gear * 15) / 15, 0, 1) * (gear ? 1 : 0.8)
				game.audio.engine('car', revs, gas)
				// The display shows what the engine sounds like: first gear from a standstill, reverse going backwards.
				dash.speed = pace * 3.6
				dash.gear = speed < -0.2 ? -1 : gear + 1
				dash.revs = revs
				car.setDash(dash)
				if (!onTrack && pace > 2 && Math.random() < dt * 9) game.ripple(x, z, 2.5)

				// A lap counts when the car crosses the line forwards after passing the far side of the circuit.
				if (index > count * 0.4 && index < count * 0.6) armed = true
				if (before > count - 60 && index < 60) {
					if (armed && lapStart !== null) {
						lastLap = game.time - lapStart
						shownUntil = game.time + 6
						if (best === null || lastLap < best) {
							best = lastLap
							localStorage.setItem(BEST_KEY, best.toFixed(3))
							game.audio.found()
						}
					}
					lapStart = game.time
					armed = false
				} else if (before < 60 && index > count - 60) {
					lapStart = null
					armed = false
				}
				const time = lastLap !== null && game.time < shownUntil ? clock(lastLap) : lapStart === null ? '' : clock(game.time - lapStart)
				game.hud.dash(String(Math.round(pace * 3.6)), time)

				if (cockpit) {
					car.driverEye.getWorldPosition(pose.position)
					car.driverEye.getWorldQuaternion(pose.quaternion)
					pose.fov = 72
				} else {
					cameraYaw = damp(cameraYaw, heading, 5, dt)
					pose.position.set(x - Math.sin(cameraYaw) * 6.6, 2.1, z - Math.cos(cameraYaw) * 6.6)
					aim.set(x + Math.sin(heading) * 3, 1, z + Math.cos(heading) * 3)
					pose.quaternion.setFromRotationMatrix(look.lookAt(pose.position, aim, up))
					pose.fov = 58 + pace * 0.2
				}
				if (stopping && speed === 0) game.control(null)
			},
			key(code, down) {
				if (!down) return false
				if (code === 'KeyC') cockpit = !cockpit
				else if (code === 'KeyE' || code === 'Enter') stopping = true
				else if (code === 'KeyR') {
					// Back onto the road, pointing the right way.
					const here = track.points[track.nearest(x, z).index]
					x = here.x
					z = here.z
					heading = Math.atan2(here.tx, here.tz)
					speed = 0
				} else return false
				return true
			},
			back() {
				stopping = true
			},
			leave() {
				driving = false
				game.audio.engine('car', null)
				game.hud.dash(null)
				car.setLights({ head: false, brake: false })
				car.setDash({ speed: 0, gear: 0, revs: 0 })
				car.setSteer(0)
				car.body.rotation.set(0, 0, 0)
				// Anywhere but near the grid, the dream puts the car back where it was found.
				if (Math.hypot(x - track.grid.x, z - track.grid.z) > 45) toGrid()
				speed = 0
				doorTarget = 0.8
				game.player.place(x + Math.cos(heading) * 1.9, z - Math.sin(heading) * 1.9, yawTowards(-Math.cos(heading), Math.sin(heading)))
			},
		}
	}

	// For tests in the dev server: read the car's state, and set its speed.
	if (import.meta.env.DEV) root.userData.test = { get: () => ({ x, z, heading, speed, steer }), speed: (value: number) => (speed = value) }
	const centre = new THREE.Vector3()
	return {
		root,
		centre,
		radius: 4,
		colliders,

		update(t, dt) {
			car.update(t, dt)
			centre.set(x, 0.6, z)
			if (Math.abs(door - doorTarget) > 0.001) car.setDoor((door = damp(door, doorTarget, 4, dt)))
			// Left standing open, the door swings shut again after a while.
			if (!driving && doorTarget > 0 && door > doorTarget - 0.02) doorTarget = 0
		},

		usable: (part) => !driving && (part !== 'fuel' || game.parts.fuel === 'missing'),

		use(part) {
			if (part === 'fuel') {
				game.take('fuel', can)
				return
			}
			game.audio.click(0.7)
			game.control(drive(), 1.3)
		},
	}
}
