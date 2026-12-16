import * as THREE from 'three'
import type { Game, Place } from '../game'
import type { Dog } from '../models/api'
import { loadModel } from '../models/load'
import { heightAt } from '../world/land'
import type { PlanePlace } from './plane'
import { BALL_RADIUS, buildBall } from './props'
import { clamp, damp } from './util'

const G = 9.81
/** Speeds in metres per second. */
const WALK = 1.4
const GALLOP = 10.5
/** Further than this from a player on foot, he is simply there again, a little way behind. */
const LOST = 140
/** Where he waits while the player wakes: between them and the plane, in view when they sit up. */
const START = { x: 2.5, z: -2.9 }

/**
 * The German shepherd. He keeps close to the player with a tennis ball in his mouth, sits down in
 * front of them when they stand still, and when they take the ball it is thrown and he brings it back.
 */
export async function createDog(game: Game, plane: PlanePlace): Promise<Place> {
	const dog = await loadModel<Dog>('dog', [0.3, 0.66, 1.1])
	const body = dog.group
	// Clicks land on a plain box round him, not on fur that moves.
	body.traverse((object) => (object.raycast = () => {}))
	const handle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 1.35), new THREE.MeshBasicMaterial({ visible: false }))
	handle.position.y = 0.48
	handle.userData.part = 'dog'
	body.add(handle)

	const ball = buildBall()
	dog.mouth.add(ball)
	const root = new THREE.Group()
	root.add(body)

	let x = START.x
	let z = START.z
	let heading = Math.atan2(5.5 - x, -5 - z)
	let speed = 0
	let sit = 1
	let still = 9
	let lookYaw = 0
	let lookPitch = 0.4
	let tailLift = 0.3
	let wagging = 0
	let aboard = false
	/** The ball is in his mouth, in the air or rolling, or lying still. */
	let carried = true
	let chasing = 0
	const velocity = new THREE.Vector3()
	const spin = new THREE.Vector3()
	const viewer = new THREE.Vector3()
	const before = new THREE.Vector3()
	const facing = new THREE.Vector3()
	const seat = new THREE.Vector3()
	let stopped = 0
	/** The way the player is walking, and the spot he has picked to sit at now they have stopped. */
	let wayX = 0
	let wayZ = -1
	let posted = false
	const post = { x: 0, z: 0 }
	/** Which way round he is going past whatever is in his way (1 or -1), and for how long he has got nowhere. */
	let side = 0
	let open = 0
	let stuck = 0
	const goal = { x: 0, z: 0 }
	const here = { x: 0, z: 0 }

	/** The height of what is underfoot at a point: sand, the surface of the water, or the road. */
	function ground(px: number, pz: number): { y: number; wet: boolean } {
		const spot = game.track.nearest(px, pz)
		const point = game.track.points[spot.index]
		if (spot.distance < 12 && spot.side < point.left && spot.side > -point.right) return { y: game.track.y, wet: false }
		const sand = heightAt(px, pz)
		return { y: Math.max(0, sand), wet: sand <= 0.005 }
	}

	/** Keep a point out of everything solid. Returns true if it had to be moved. */
	function clear(point: { x: number; z: number }, margin: number): boolean {
		let moved = false
		for (const collider of game.colliders()) {
			const dx = point.x - collider.x
			const dz = point.z - collider.z
			const distance = Math.hypot(dx, dz)
			const reach = collider.r + margin
			if (distance >= reach || distance === 0) continue
			point.x = collider.x + (dx / distance) * reach
			point.z = collider.z + (dz / distance) * reach
			moved = true
		}
		return moved
	}

	/**
	 * If something solid lies between him and the goal, move the goal to a point beside it, so he runs
	 * round. He keeps to the side he first chose until the way is open, or a row of things would have
	 * him dithering in front of it.
	 */
	function detour(dt: number): void {
		let blocked = false
		for (let pass = 0; pass < 3; pass++) {
			const dx = goal.x - x
			const dz = goal.z - z
			const distance = Math.hypot(dx, dz)
			if (distance < 0.05) break
			let nearest = Infinity
			let found: { x: number; z: number; r: number } | null = null
			let across = 0
			for (const collider of game.colliders()) {
				const cx = collider.x - x
				const cz = collider.z - z
				const along = (cx * dx + cz * dz) / distance
				const reach = collider.r + 0.45
				if (along < 0 || along > distance + reach * 0.5 || along >= nearest) continue
				const lateral = (cx * dz - cz * dx) / distance
				if (Math.abs(lateral) >= reach) continue
				// Standing right beside it, already past its middle: it is no longer in the way.
				if (Math.hypot(cx, cz) < reach && along < 0.1) continue
				nearest = along
				found = collider
				across = lateral
			}
			if (!found) break
			blocked = true
			if (side === 0) side = across > 0 ? -1 : 1
			// A point abreast of it, at right angles to the way he wants to go.
			const out = found.r + 0.8
			goal.x = found.x + (dz / distance) * out * side
			goal.z = found.z - (dx / distance) * out * side
		}
		open = blocked ? 0 : open + dt
		if (open > 0.6) side = 0
	}

	function hold(): void {
		carried = true
		chasing = 0
		posted = false
		dog.mouth.add(ball)
		ball.position.set(0, 0, 0)
	}

	/** The player takes the ball from him and throws it the way they are looking. */
	function fetch(): void {
		carried = false
		chasing = 0
		still = 0
		game.camera.getWorldDirection(facing)
		root.add(ball)
		ball.position.copy(game.camera.position).addScaledVector(facing, 0.7)
		ball.position.y -= 0.25
		velocity.copy(facing).multiplyScalar(12.5)
		velocity.y = Math.max(velocity.y + 4.2, 2.5)
		game.audio.click(0.7)
	}

	function fly(dt: number): void {
		const position = ball.position
		// Small steps, so a slow frame does not put it through the ground.
		for (let left = dt; left > 0; left -= 1 / 90) {
			const step = Math.min(left, 1 / 90)
			velocity.y -= G * step
			position.addScaledVector(velocity, step)
			const under = ground(position.x, position.z)
			const floor = under.y + BALL_RADIUS
			if (position.y < floor) {
				position.y = floor
				if (velocity.y < -1.2) {
					if (under.wet) game.ripple(position.x, position.z, clamp(-velocity.y / 5, 0.4, 2))
					else game.audio.click(0.5)
				}
				// Water takes the bounce out of it; sand and tarmac give some back.
				velocity.y = velocity.y < -1 ? -velocity.y * (under.wet ? 0.18 : 0.48) : 0
				const keep = under.wet ? 0.5 : 0.82
				velocity.x *= velocity.y > 0 ? keep : Math.exp(-step * (under.wet ? 5 : 1.4))
				velocity.z *= velocity.y > 0 ? keep : Math.exp(-step * (under.wet ? 5 : 1.4))
			}
			if (position.y < 2.4 && clear(position, BALL_RADIUS)) {
				velocity.x *= -0.4
				velocity.z *= -0.4
			}
		}
		const pace = Math.hypot(velocity.x, velocity.z)
		if (pace > 0.05) {
			ball.rotateOnWorldAxis(spin.set(velocity.z / pace, 0, -velocity.x / pace), (pace * dt) / BALL_RADIUS)
		} else if (position.y <= ground(position.x, position.z).y + BALL_RADIUS + 0.001) {
			velocity.set(0, 0, 0)
		}
	}

	game.listen('takeoff', () => {
		// He is not being left behind: into the right-hand seat, ball and all.
		aboard = true
		hold()
		plane.root.updateMatrixWorld(true)
		plane.root.worldToLocal(plane.model.pilotEye.getWorldPosition(seat))
		plane.root.add(body)
		body.position.set(-seat.x, seat.y - 0.8, seat.z - 0.12)
		body.rotation.set(0, 0, 0)
		speed = 0
	})
	game.listen('landed', () => {
		aboard = false
		root.add(body)
		body.rotation.set(0, heading, 0)
		// Out on the far side from the pilot's door.
		const yaw = plane.root.rotation.y
		x = plane.root.position.x - Math.cos(yaw) * 2.4
		z = plane.root.position.z + Math.sin(yaw) * 2.4
		still = 0
	})

	const centre = new THREE.Vector3(x, 0.5, z)
	// For tests in the dev server: what he is doing.
	if (import.meta.env.DEV) root.userData.peek = () => ({ sit, speed, carried, aboard, still })
	return {
		root,
		centre,
		radius: 1.6,
		colliders: [],

		update(t, dt) {
			dog.update(t, dt)
			if (aboard) {
				plane.root.getWorldPosition(centre)
				dog.move(0, 0, 0)
				dog.setSit((sit = damp(sit, 1, 6, dt)))
				dog.setLook((lookYaw = damp(lookYaw, Math.sin(t * 0.4) * 0.5, 2, dt)), (lookPitch = damp(lookPitch, 0.05, 2, dt)))
				dog.setTail(Math.sin(t * 9) * 0.4, 0.3)
				dog.setJaw(0.45)
				dog.setEars(1)
				return
			}

			// Where the player is, how fast they are going, and which way they face.
			before.copy(viewer)
			viewer.copy(game.camera.position)
			const viewerPace = dt > 0 ? Math.hypot(viewer.x - before.x, viewer.z - before.z) / dt : 0
			stopped = viewerPace < 0.4 ? stopped + dt : 0
			if (stopped === 0) {
				// Which way they are going, smoothed, so a sidestep does not send him round in circles.
				posted = false
				wayX = damp(wayX, (viewer.x - before.x) / (viewerPace * dt), 3, dt)
				wayZ = damp(wayZ, (viewer.z - before.z) / (viewerPace * dt), 3, dt)
				const way = Math.hypot(wayX, wayZ) || 1
				wayX /= way
				wayZ /= way
			}
			game.camera.getWorldDirection(facing)
			const flat = Math.hypot(facing.x, facing.z) || 1
			const fx = facing.x / flat
			const fz = facing.z / flat
			let away = Math.hypot(viewer.x - x, viewer.z - z)
			const walking = game.controller() === null

			if (walking && away > LOST) {
				x = viewer.x - fx * 22
				z = viewer.z - fz * 22
				away = 22
			}

			if (!carried) {
				fly(dt)
				chasing += dt
				const reach = Math.hypot(ball.position.x - x, ball.position.z - z)
				const low = ball.position.y - ground(ball.position.x, ball.position.z).y < 0.55
				if ((reach < 0.5 && low) || chasing > 25) hold()
			}

			// Where he wants to be.
			let tx = x
			let tz = z
			let top = GALLOP
			let match = 0
			const waking = game.time < 8
			if (!carried) {
				// After the ball, and a little ahead of it while it is still moving.
				tx = ball.position.x + velocity.x * 0.35
				tz = ball.position.z + velocity.z * 0.35
			} else if (waking) {
				// He stays where he is while the player comes round.
			} else if (stopped > 1.2 || !walking) {
				// The player has stopped: round to where they can see him, and stay there while they look
				// about. Beside them, if they are sat at something.
				if (!posted) {
					posted = true
					const ahead = walking ? 2.6 : 0.25
					const aside = walking ? 0.6 : 1.25
					post.x = viewer.x + fx * ahead - fz * aside
					post.z = viewer.z + fz * ahead + fx * aside
				}
				tx = post.x
				tz = post.z
				// A car or a plane is not worth chasing for long.
				if (viewerPace > 14 && away > 60) top = 0
			} else {
				// The player is walking: he trots along at their right hand, a little ahead, where they can see him.
				tx = viewer.x + wayX * 2.3 - wayZ * 1.25
				tz = viewer.z + wayZ * 2.3 + wayX * 1.25
				if (Math.hypot(tx - x, tz - z) < 3) {
					// In his place, or nearly: he keeps their pace and their line, not making for a point.
					match = clamp(viewerPace + ((tx - x) * wayX + (tz - z) * wayZ) * 2.5, 0.8, top)
					tx += wayX * 2
					tz += wayZ * 2
				}
			}
			goal.x = tx
			goal.z = tz
			clear(goal, 0.35)
			const distance = Math.hypot(goal.x - x, goal.z - z)
			if (distance > 0.3) detour(dt)
			const dx = goal.x - x
			const dz = goal.z - z

			// Up off his haunches before he moves; down onto them when he has been still a while.
			const wantsToGo = (match > 0 || distance > 0.3) && top > 0
			const sitting = !wantsToGo && still > 0.7 && carried
			sit = damp(sit, sitting ? 1 : 0, sitting ? 5 : 9, dt)
			let wanted = 0
			if (wantsToGo && sit < 0.25) wanted = match > 0 ? match : clamp(distance * (carried ? 1.9 : 3), WALK, top)
			if (!carried && distance < 3) wanted = Math.min(wanted, 2.5 + distance * 2)
			speed = damp(speed, wanted, wanted > speed ? 3.5 : 7, dt)
			if (speed < 0.05 && wanted === 0) speed = 0
			still = speed < 0.1 ? still + dt : 0

			// Turn towards where he is going; when he is still, towards the player.
			const aim = speed > 0.1 || wantsToGo ? Math.atan2(dx, dz) : Math.atan2(viewer.x - x, viewer.z - z)
			let turn = Math.atan2(Math.sin(aim - heading), Math.cos(aim - heading))
			if (speed <= 0.1 && !wantsToGo && Math.abs(turn) < 0.5) turn = 0
			const rate = clamp(turn * 6, -5.5, 5.5)
			heading += rate * dt
			// No running sideways: slow down for a sharp turn.
			const stride = speed * dt * clamp(1.3 - Math.abs(turn), 0.25, 1)
			here.x = x + Math.sin(heading) * stride
			here.z = z + Math.cos(heading) * stride
			clear(here, 0.3)
			// Round the player, not through them.
			const gap = Math.hypot(here.x - viewer.x, here.z - viewer.z)
			if (gap < 0.75 && gap > 0) {
				here.x = viewer.x + ((here.x - viewer.x) / gap) * 0.75
				here.z = viewer.z + ((here.z - viewer.z) / gap) * 0.75
			}
			// How far he really got: his legs keep time with that, and it shows when he is getting nowhere.
			const advance = Math.hypot(here.x - x, here.z - z)
			x = here.x
			z = here.z
			stuck = speed > 1 && advance < stride * 0.3 ? stuck + dt : 0
			if (stuck > 0.8 && stuck - dt <= 0.8) {
				// Try the other way round; and if that fails too, he turns up behind the player.
				side = side > 0 ? -1 : 1
				speed = Math.min(speed, 2)
			}
			if (stuck > 4 && walking && carried) {
				x = viewer.x - fx * 6
				z = viewer.z - fz * 6
				stuck = 0
			}

			const under = ground(x, z)
			body.position.set(x, under.y, z)
			body.rotation.y = heading
			centre.set(x, under.y + 0.5, z)
			if (under.wet && speed > 1 && Math.random() < dt * speed) game.ripple(x, z, 0.5)

			// He watches the player, or the ball.
			const lx = carried ? viewer.x - x : ball.position.x - x
			const lz = carried ? viewer.z - z : ball.position.z - z
			const forward = lx * Math.sin(heading) + lz * Math.cos(heading)
			const left = lx * Math.cos(heading) - lz * Math.sin(heading)
			const height = (carried ? viewer.y : ball.position.y) - under.y - 0.62 - sit * 0.12
			lookYaw = damp(lookYaw, clamp(Math.atan2(left, forward), -1.1, 1.1), 7, dt)
			lookPitch = damp(lookPitch, clamp(Math.atan2(height, Math.hypot(lx, lz)), -0.4, 0.9), 7, dt)

			const pleased = carried && away < 4.5 ? (sit > 0.5 ? 1 : 0.55) : 0.12
			wagging = damp(wagging, pleased, 3, dt)
			tailLift = damp(tailLift, speed > 3 ? 0.75 : 0.3 + wagging * 0.25, 3, dt)

			dog.move(advance + Math.abs(rate) * dt * 0.12 * (speed < 0.1 ? 1 : 0), speed, clamp(rate / 4, -1, 1) * Math.min(1, speed / 3))
			dog.setSit(sit)
			dog.setLook(lookYaw, lookPitch)
			dog.setTail(Math.sin(t * 11) * wagging, tailLift)
			dog.setJaw(carried ? 0.45 : 0.3)
			dog.setEars(speed > 7 ? 0.4 : 1)
		},

		// The ball can be had while he is holding it and standing by.
		usable: (part) => (part === 'dog' || part === 'ball') && carried && !aboard && speed < 2 && game.time > 8,

		use: fetch,
	}
}
