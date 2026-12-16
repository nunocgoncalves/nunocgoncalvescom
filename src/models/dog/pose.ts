// How the dog moves: the gaits, sitting, looking about, the tail, the jaw and the ears.
// The trunk is posed directly; each foot is given a place on the ground (or a path through the air)
// and its leg is bent to reach it. Everything here runs every frame and allocates nothing.
import * as THREE from 'three'
import { B, J, PARENT, REST, TAIL_REST, headShift } from './rig'

const PI = Math.PI
const TAU = PI * 2
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
const smooth = (a: number, b: number, x: number) => {
	const t = clamp((x - a) / (b - a), 0, 1)
	return t * t * (3 - 2 * t)
}
const frac = (x: number) => x - Math.floor(x)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** A value read off a list of [pace, value] pairs. */
function keyed(keys: readonly number[], x: number): number {
	if (x <= keys[0]) return keys[1]
	for (let i = 2; i < keys.length; i += 2) {
		if (x <= keys[i]) return keys[i - 1] + ((keys[i + 1] - keys[i - 1]) * (x - keys[i - 2])) / (keys[i] - keys[i - 2])
	}
	return keys[keys.length - 1]
}

/** Metres covered by one full cycle of the legs, by pace. A walk is about 1.9 strides a second, a trot 2.6, a gallop 3.3. */
const STRIDE = [0, 0.5, 1.5, 0.78, 4, 1.55, 10, 3, 16, 3.6]
/** Metres a foot stays on the ground for, by pace. Divided by the stride it is the share of the cycle spent on the ground. */
const TRAVEL = [0, 0.3, 1.5, 0.46, 4, 0.52, 10, 0.58, 16, 0.6]

/** Sitting: where the pelvis and the chest go, how far the back rounds, and where the feet are. */
const SIT = { hipY: 0.158, hipZ: -0.1, chestY: 0.395, flex: -0.5, frontX: 0.085, hindX: 0.145, hindZ: 0.07, toesOut: 0.2, step: 0.03 }

/** The tail's segments as angles from straight down: carried level with the back, and lying on the ground. */
const TAIL_LEVEL = [1.3, 1.42, 1.5, 1.55, 1.6]
const TAIL_GROUND = [1.81, 1.58, 1.55, 1.5, 1.5]
const TAIL_WAG = [0.3, 0.3, 0.28, 0.24, 0.2]

/** From the toes' knuckles to their tips: the paw rolls about its toes as the heel lifts. */
const TOE = 0.05
/** Where the upper and lower teeth grip a ball, on the closed mouth. */
const GRIP_UPPER = headShift([0, 0.741, 0.582])
const GRIP_LOWER = headShift([0, 0.75, 0.582])
const JAW_GAPE = 1.15

export interface Pose {
	move(distance: number, pace: number, lean: number): void
	setSit(amount: number): void
	setLook(yaw: number, pitch: number): void
	setTail(wag: number, lift: number): void
	setJaw(open: number): void
	setEars(up: number): void
	update(t: number, dt: number): void
}

export function createPose(bones: THREE.Bone[], mouth: THREE.Object3D): Pose {
	/** Each joint's place relative to its parent, at rest. */
	const off = REST.map((p, i) => {
		const q = PARENT[i] < 0 ? [0, 0, 0] : REST[PARENT[i]]
		return new THREE.Vector3(p[0] - q[0], p[1] - q[1], p[2] - q[2])
	})
	const ARM = off[B.forearmL].length()
	const FOREARM = off[B.pasternL].length()
	const THIGH = off[B.shinL].length()
	const SHIN = off[B.hockL].length()
	const spine = [off[B.spine1], off[B.spine2], off[B.chest]]
	const chordY = spine[0].y + spine[1].y + spine[2].y
	const chordZ = spine[0].z + spine[1].z + spine[2].z
	const CHORD = Math.hypot(chordY, chordZ)
	const CHORD_REST = Math.atan2(chordY, chordZ)
	const tailAxis = TAIL_REST.map((a) => new THREE.Vector3(0, -Math.sin(a), Math.cos(a)))

	const X = new THREE.Vector3(1, 0, 0)
	const Y = new THREE.Vector3(0, 1, 0)
	const euler = new THREE.Euler()
	const q = Array.from({ length: 12 }, () => new THREE.Quaternion())
	const v = Array.from({ length: 12 }, () => new THREE.Vector3())
	const [qHips, qSpine1, qSpine2, qChest, qHipsFlat, qChestFlat, qA, qB, qC, qD, qE, qT] = q
	const [pHips, pChest, root, foot, joint, mid, end, dir, side, pole, va, vb] = v

	// What the game asked for.
	let phase = 0
	let pace = 0
	let lean = 0
	let sit = 0
	let lookYaw = 0
	let lookPitch = 0
	let wag = 0
	let wagTip = 0
	let lift = 0
	let jawOpen = 0
	let ears = 1
	// What `update` runs by itself.
	let breath = 0
	let pant = 0
	let tongue = 0
	let stir = 0
	let blinkAt = 2.5
	// What the trunk passes on to the neck and the tail.
	let chestPitch = 0
	let hipsPitch = 0
	let neckDrop = 0
	let nod = 0
	let tailLift = 0
	let tailSway = 0
	let sitEase = 0

	const offset = [0, 0, 0, 0]
	/** Per leg (left fore, right fore, left hind, right hind): stance progress from 0 to 1, or 1 + swing progress. */
	const cycle = [0, 0, 0, 0]
	/** How far ahead of its place under the body each foot is, in metres. */
	const legZ = [0, 0, 0, 0]
	/** For a foot on the ground, how far it travels before it lifts; for one in the air, where it left the ground. */
	const planted = [0, 0, 0, 0]
	// The gait at the present pace.
	let trot = 0
	let gallop = 0
	let travel = 0
	let duty = 0
	let cadence = 0
	let follow = 0

	/** Read the gait off the pace: stride, time on the ground, and when each foot lands as a share of the cycle. */
	function gait(): void {
		trot = smooth(1.9, 3.1, pace)
		gallop = smooth(5.5, 8.5, pace)
		travel = keyed(TRAVEL, pace)
		cadence = keyed(STRIDE, pace)
		duty = travel / cadence
		// Walk: left hind, left fore, right hind, right fore. Trot: diagonal pairs together. Rotary
		// gallop: left hind, right hind, right fore, left fore.
		offset[0] = 0.25 + 0.25 * trot + 0.05 * gallop
		offset[1] = 0.75 + 0.25 * trot + 0.45 * gallop
		offset[2] = 0
		offset[3] = 0.5 - 0.4 * gallop
		// After it leaves the ground a foot carries on backwards for a moment, and it is already moving
		// back when it lands.
		follow = -Math.min(1.2, (1 - duty) / duty)
	}

	/** Where a foot in the air is: from where it lifted to where it will land, half a step ahead. */
	function carry(i: number): void {
		const u = cycle[i] - 1
		const u2 = u * u
		const u3 = u2 * u
		legZ[i] = planted[i] * (2 * u3 - 3 * u2 + 1) + 0.5 * travel * (3 * u2 - 2 * u3) + (2 * u3 - 3 * u2 + u) * follow * travel
	}

	/** Put every foot where the gait's timetable has it. */
	function inStep(): void {
		for (let i = 0; i < 4; i++) {
			const s = frac(phase - offset[i])
			if (s < duty) {
				cycle[i] = s / duty
				planted[i] = travel
				legZ[i] = (0.5 - cycle[i]) * travel
			} else {
				cycle[i] = 1 + (s - duty) / (1 - duty)
				planted[i] = -0.5 * travel
				carry(i)
			}
		}
	}

	/**
	 * Go forwards by `distance`. A foot on the ground stays exactly where it is on the ground until it
	 * has done the step it landed with, whatever the pace does meanwhile; a foot in the air hurries
	 * or lingers so that it lands when the gait, as it is now, has it land.
	 */
	function stride(distance: number): void {
		const steps = Math.min(48, Math.ceil(distance / (cadence * 0.02)))
		const d = distance / steps
		const swing = d / (cadence * (1 - duty))
		for (let step = 0; step < steps; step++) {
			phase = frac(phase + d / cadence)
			for (let i = 0; i < 4; i++) {
				let c = cycle[i]
				if (c < 1) {
					c += d / planted[i]
					if (c < 1) {
						cycle[i] = c
						legZ[i] = (0.5 - c) * planted[i]
						continue
					}
					c = 1 + ((c - 1) * planted[i]) / (cadence * (1 - duty))
					planted[i] *= -0.5
				} else {
					// Spread what is left of the swing over the time until the timetable has this foot land.
					// If it should be down already, bring it down quickly.
					const s = frac(phase - offset[i])
					const left = s < duty * 0.6 ? 0 : 1 - s + d / cadence
					c += Math.min(4 * swing, ((2 - c) * d) / (cadence * Math.max(left, 1e-4)))
				}
				if (c >= 2) {
					cycle[i] = Math.min(c - 2, swing) * (1 - duty) / duty
					planted[i] = travel
					legZ[i] = (0.5 - cycle[i]) * travel
				} else {
					cycle[i] = c
					carry(i)
				}
			}
		}
	}

	/** q = turn about y, then roll about z, then pitch nose-up by `up`. */
	function attitude(out: THREE.Quaternion, yaw: number, roll: number, up: number): void {
		out.setFromEuler(euler.set(-up, yaw, roll, 'YZX'))
	}

	function local(bone: number, parent: THREE.Quaternion, world: THREE.Quaternion): void {
		bones[bone].quaternion.copy(parent).invert().multiply(world)
	}

	/**
	 * Bend two bones of lengths l1 and l2 from `root` to `joint`, the middle towards `pole`.
	 * Leaves the middle joint in `mid` and the end in `end`. If the target is just out of reach the
	 * bones stretch a little rather than let the foot leave the ground; returns by how much.
	 */
	function reach(l1: number, l2: number): number {
		dir.subVectors(joint, root)
		let d = dir.length()
		dir.multiplyScalar(1 / d)
		const straight = (l1 + l2) * 0.995
		const stretch = clamp(d / straight, 1, 1.08)
		l1 *= stretch
		l2 *= stretch
		d = clamp(d, Math.abs(l1 - l2) + 0.002, straight * stretch)
		const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
		const h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
		side.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize()
		mid.copy(root).addScaledVector(dir, a).addScaledVector(side, h)
		end.copy(root).addScaledVector(dir, d)
		return stretch
	}

	/** Turn a bone that points along `rest` so that it points from `from` to `to`, starting from the attitude `base`. */
	function aim(out: THREE.Quaternion, base: THREE.Quaternion, rest: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3): void {
		va.copy(rest).applyQuaternion(base).normalize()
		vb.subVectors(to, from).normalize()
		out.setFromUnitVectors(va, vb).multiply(base)
	}

	/** Bones first…first+4: shoulder blade, upper arm, forearm, pastern, paw. The paw goes to `foot`. */
	function foreleg(first: number, yaw: number, blade: number, pastern: number, paw: number): void {
		root.copy(off[first]).applyQuaternion(qChest).add(pChest)
		qA.copy(qChestFlat).multiply(qT.setFromAxisAngle(X, clamp(blade - 0.9 * (foot.z - root.z - 0.058), -0.5, 0.5)))
		local(first, qChest, qA)
		root.addScaledVector(va.copy(off[first + 1]).applyQuaternion(qA), 1)
		qE.setFromAxisAngle(Y, yaw)
		qD.copy(qE).multiply(qT.setFromAxisAngle(X, pastern))
		qE.multiply(qT.setFromAxisAngle(X, paw))
		joint.copy(off[first + 4]).applyQuaternion(qD).negate().add(foot)
		pole.set(0, -0.15, -1)
		const stretch = reach(ARM, FOREARM)
		aim(qB, qChestFlat, off[first + 2], root, mid)
		aim(qC, qChestFlat, off[first + 3], mid, end)
		local(first + 1, qA, qB)
		local(first + 2, qB, qC)
		local(first + 3, qC, qD)
		local(first + 4, qD, qE)
		bones[first + 2].position.copy(off[first + 2]).multiplyScalar(stretch)
		bones[first + 3].position.copy(off[first + 3]).multiplyScalar(stretch)
	}

	/** Bones first…first+3: thigh, second thigh, hock (the rear pastern), paw. The paw goes to `foot`. */
	function hindleg(first: number, out: number, yaw: number, pastern: number, paw: number, folded: number): void {
		root.copy(off[first]).applyQuaternion(qHips).add(pHips)
		qE.setFromAxisAngle(Y, yaw)
		qD.copy(qE).multiply(qT.setFromAxisAngle(X, pastern))
		qE.multiply(qT.setFromAxisAngle(X, paw))
		joint.copy(off[first + 3]).applyQuaternion(qD).negate().add(foot)
		// The stifle points forwards. Sitting, the thigh lies along the flank with the stifle a little
		// out and above the hock.
		pole.set(out * mix(0.04, 0.3, folded), 0.45 * folded, 1)
		const stretch = reach(THIGH, SHIN)
		aim(qA, qHipsFlat, off[first + 1], root, mid)
		aim(qB, qHipsFlat, off[first + 2], mid, end)
		local(first, qHips, qA)
		local(first + 1, qA, qB)
		local(first + 2, qB, qD)
		local(first + 3, qD, qE)
		bones[first + 1].position.copy(off[first + 1]).multiplyScalar(stretch)
		bones[first + 2].position.copy(off[first + 2]).multiplyScalar(stretch)
	}

	/** The trunk and the legs. */
	function solve(): void {
		const sitE = (sitEase = sit * sit * (3 - 2 * sit))
		const go = smooth(0, 0.7, pace) * (1 - sitE)
		const swing = travel * go * 2
		const lifting = Math.max(go, stir * 0.35 * (1 - sitE))
		let loadFront = 0
		let loadHind = 0
		for (let i = 0; i < 4; i++) {
			if (cycle[i] >= 1) continue
			if (i < 2) loadFront += Math.sin(PI * cycle[i])
			else loadHind += Math.sin(PI * cycle[i])
		}

		// Each end of the trunk sinks as its legs take the weight and rises as they push off. At the
		// gallop the back also arches as the legs gather under the body and hollows as they stretch out.
		const bob = (0.004 + 0.012 * trot + 0.02 * gallop) * go
		const low = (0.02 * trot + 0.015 * gallop) * go
		const rest = duty * 1.27
		const hipY = mix(REST[B.hips][1] - low + bob * (rest - loadHind), SIT.hipY, sitE)
		const hipZ = mix(REST[B.hips][2], SIT.hipZ, sitE)
		const chestY = mix(REST[B.chest][1] - low + bob * (rest - loadFront), SIT.chestY, sitE)
		const flex = mix(-0.5 * gallop * go * Math.cos(TAU * (phase - 0.89)), SIT.flex, sitE)
		let pitch = Math.asin(clamp((chestY - hipY) / CHORD, -0.98, 0.98)) - CHORD_REST + 0.115 * flex
		for (let pass = 0; pass < 2; pass++) {
			let y = 0
			for (let k = 0; k < 3; k++) {
				const e = pitch + flex * (k / 3 - 0.5)
				y += spine[k].y * Math.cos(e) + spine[k].z * Math.sin(e)
			}
			pitch += (chestY - hipY - y) / (CHORD * Math.max(0.3, Math.cos(pitch + CHORD_REST)))
		}
		hipsPitch = pitch - flex / 2
		chestPitch = pitch + flex / 2

		// Turning: the spine curves into the turn and the whole body banks. Walking and trotting, the
		// pelvis and the shoulders also swing with the legs.
		const bend = lean * 0.3
		const bank = -lean * 0.14
		const sway = 0.06 * go * (1 - gallop)
		const yawHips = -bend - sway * Math.cos(TAU * (phase - offset[2]))
		const yawChest = bend - sway * 0.6 * Math.cos(TAU * (phase - offset[0]))
		attitude(qHips, yawHips, bank, hipsPitch)
		attitude(qSpine1, mix(yawHips, yawChest, 1 / 3), bank, pitch - flex / 6)
		attitude(qSpine2, mix(yawHips, yawChest, 2 / 3), bank, pitch + flex / 6)
		attitude(qChest, yawChest, bank, chestPitch)
		attitude(qHipsFlat, yawHips, bank, 0)
		attitude(qChestFlat, yawChest, bank, 0)
		pHips.set(0.1 * Math.sin(bend) - Math.sin(bank) * hipY * 0.5, hipY, hipZ)
		bones[B.hips].position.copy(pHips)
		bones[B.hips].quaternion.copy(qHips)
		local(B.spine1, qHips, qSpine1)
		local(B.spine2, qSpine1, qSpine2)
		local(B.chest, qSpine2, qChest)
		pChest.copy(pHips)
		pChest.add(va.copy(spine[0]).applyQuaternion(qHips))
		pChest.add(va.copy(spine[1]).applyQuaternion(qSpine1))
		pChest.add(va.copy(spine[2]).applyQuaternion(qSpine2))

		// The legs. At speed the feet fall closer to the centre line.
		const narrow = 1 - 0.3 * go * trot
		const height = (0.032 + 0.038 * trot + 0.05 * gallop) * lifting
		const turnSin = Math.sin(bend * 0.6)
		const turnCos = Math.cos(bend * 0.6)
		for (let i = 0; i < 4; i++) {
			const fore = i < 2
			const out = i % 2 === 0 ? 1 : -1
			const c = cycle[i]
			const u = c - 1
			const fold = c < 1 ? 0 : Math.sin(PI * Math.pow(u, 0.7))
			// The pastern slopes forwards as the foot lands and stands up as it pushes off; then the heel
			// lifts and the paw rolls onto its toes. In the air the joints fold.
			let pastern: number
			let heel: number
			let paw: number
			if (fore) {
				pastern = c < 1 ? -0.3 + 0.85 * c : 0.55 - 0.85 * u + 0.9 * fold
				heel = c < 1 ? smooth(0.7, 1, c) * 0.65 : 0.65 * (1 - u) * (1 - u)
				paw = heel + fold
			} else {
				pastern = c < 1 ? -0.12 + 0.75 * Math.pow(c, 1.3) : 0.63 - 0.75 * u + 0.55 * fold
				heel = c < 1 ? smooth(0.6, 1, c) * 0.6 : 0.6 * (1 - u) * (1 - u)
				paw = heel + 0.8 * fold
			}
			pastern *= swing
			heel *= swing
			paw *= swing
			const home = fore ? J.frontPaw : J.hindPaw
			let x = out * home[0] * narrow
			let z = home[2] - (fore ? 0.02 : 0.015) * go + legZ[i] * go + TOE * (1 - Math.cos(heel))
			const y = home[1] + (c < 1 ? 0 : Math.sin(PI * u)) * height * (fore ? 1 : 0.85) + TOE * Math.sin(heel)
			// Round a turn the fore feet step into it and the hind feet away from it.
			const rz = z + 0.05
			const s = fore ? turnSin : -turnSin
			z = rz * turnCos - x * s - 0.05
			x = x * turnCos + rz * s
			let yaw = (fore ? 0.6 : -0.6) * bend
			if (fore) {
				foot.set(mix(x, out * SIT.frontX, sitE), y, mix(z, J.frontPaw[2], sitE))
				foreleg(i === 0 ? B.scapulaL : B.scapulaR, yaw, -0.33 * chestPitch * sitE, pastern, paw)
			} else {
				// Sitting, the hind feet lie flat just outside and behind the fore feet, hocks on the ground.
				// On the way down they step forwards under the body, the left one first.
				const tuck = i === 2 ? smooth(0, 0.8, sit) : smooth(0.2, 1, sit)
				foot.set(mix(x, out * SIT.hindX, tuck), y + SIT.step * Math.sin(PI * tuck), mix(z, SIT.hindZ, tuck))
				yaw += out * SIT.toesOut * tuck
				hindleg(i === 2 ? B.thighL : B.thighR, out, yaw, mix(pastern, -1.5, sitE), paw, sitE)
			}
		}

		// What the neck and tail do in each gait: a nod at the walk, the head pushed forwards at the
		// trot, and stretched out and pumping at the gallop; the tail streams out behind.
		neckDrop = go * (0.18 * trot + gallop * (0.22 + 0.1 * Math.cos(TAU * (phase - 0.4))))
		nod = go * (1 - trot) * 0.04 * Math.cos(2 * TAU * (phase - offset[0]))
		tailLift = go * (0.1 * trot + gallop * (0.3 + 0.12 * Math.sin(TAU * (phase - 0.3))))
		tailSway = go * (1 - gallop) * 0.1 * Math.cos(TAU * (phase - offset[2]))
		neck()
		tail()
	}

	/** q = pitch nose-down by `down`, then turn by `yaw`, then lift the nose by `up`. */
	function turn(bone: number, down: number, yaw: number, up: number): void {
		qT.setFromAxisAngle(X, down)
		bones[bone].quaternion.setFromEuler(euler.set(-up, yaw, 0, 'YXZ')).premultiply(qT)
	}

	/** The neck and head keep level whatever the chest does, then look where they are told. */
	function neck(): void {
		const yaw = lookYaw + lean * 0.15
		const up = lookPitch + nod
		turn(B.neck1, chestPitch * 0.3 + neckDrop * 0.75, yaw * 0.22, up * 0.22)
		turn(B.neck2, chestPitch * 0.3 + neckDrop * 0.05, yaw * 0.33, up * 0.3)
		turn(B.head, chestPitch * 0.4 - neckDrop * 0.8, yaw * 0.45, up * 0.48)
	}

	function tail(): void {
		const up = clamp(lift + tailLift, 0, 1)
		// Sitting, the angles are exact, so that the tail lies on the ground and not in it.
		let before = -hipsPitch * mix(0.9, 1, sitEase)
		for (let i = 0; i < 5; i++) {
			const angle = mix(mix(TAIL_REST[i], TAIL_LEVEL[i], up), TAIL_GROUND[i], sitEase) - TAIL_REST[i]
			const swing = ((i < 2 ? wag : wagTip) + tailSway) * TAIL_WAG[i]
			// Hanging, the tail swings like a pendulum; lying on the ground it sweeps across it.
			va.set(0, -Math.cos(angle), Math.sin(angle)).lerp(tailAxis[i], 1 - sitEase).normalize()
			bones[B.tail1 + i].quaternion.setFromAxisAngle(X, angle - before).multiply(qT.setFromAxisAngle(va, swing))
			before = angle
		}
	}

	function jaw(): void {
		const angle = jawOpen * JAW_GAPE + pant
		bones[B.jaw].quaternion.setFromAxisAngle(X, angle)
		// The ball sits half way between the upper and the lower teeth.
		const s = Math.sin(angle)
		const c = Math.cos(angle)
		const y = GRIP_LOWER[1] - J.jaw[1]
		const z = GRIP_LOWER[2] - J.jaw[2]
		const head = REST[B.head]
		mouth.position.set(0, (GRIP_UPPER[1] + J.jaw[1] + y * c - z * s) / 2 - head[1], (GRIP_UPPER[2] + J.jaw[2] + y * s + z * c) / 2 - head[2])
		mouth.quaternion.setFromAxisAngle(X, angle / 2)
		// Panting, the tongue lolls out over the front teeth.
		const bone = bones[B.tongue]
		bone.position.copy(off[B.tongue])
		bone.position.y += tongue * 0.004
		bone.position.z += tongue * (0.03 + pant * 0.1)
		bone.quaternion.setFromAxisAngle(X, tongue * (0.5 - jawOpen * 0.35) + pant)
	}

	function ear(bone: number, out: number): void {
		const back = 1 - ears
		bones[bone].quaternion
			.setFromAxisAngle(Y, out * 0.25 * back)
			.multiply(qT.setFromAxisAngle(X, -1.25 * back))
			.multiply(qT.setFromAxisAngle(Y, out * 0.9 * back))
	}

	gait()
	inStep()
	solve()
	jaw()

	return {
		move(distance, speed, turning) {
			pace = Math.max(0, speed)
			lean = clamp(turning, -1, 1)
			gait()
			// Hardly moving, or going backwards, the feet simply keep to the timetable.
			if (pace < 0.05 || distance < 0) {
				phase = frac(phase + distance / cadence)
				inStep()
			} else if (distance > 0) stride(distance)
			if (distance > 1e-5 && pace < 0.7) stir = 1
			solve()
		},
		setSit(amount) {
			amount = clamp(amount, 0, 1)
			if (amount === sit) return
			sit = amount
			solve()
		},
		setLook(yaw, up) {
			lookYaw = clamp(yaw, -1.3, 1.3)
			lookPitch = clamp(up, -1.3, 1.3)
			neck()
		},
		setTail(swing, raise) {
			wag = clamp(swing, -1, 1)
			// The end of the tail follows the root a moment later.
			wagTip += (wag - wagTip) * 0.45
			lift = clamp(raise, 0, 1)
			tail()
		},
		setJaw(open) {
			jawOpen = clamp(open, 0, 1)
			jaw()
		},
		setEars(up) {
			ears = clamp(up, 0, 1)
			ear(B.earL, 1)
			ear(B.earR, -1)
		},
		update(t, dt) {
			// Breathing: slow and deep with the mouth shut, fast and shallow when it hangs open.
			const hot = smooth(0.12, 0.3, jawOpen)
			const rate = mix(0.4, 3.2, hot)
			breath = dt > 0 ? breath + dt * rate : t * rate
			const swell = (0.5 - 0.5 * Math.cos(TAU * breath)) * mix(1, 0.5, hot)
			bones[B.ribs].scale.set(1 + 0.035 * swell, 1 + 0.02 * swell, 1)
			pant = hot * 0.04 * Math.sin(TAU * breath)
			// The tongue stays in while there is a ball in the mouth.
			const out = mouth.children.length > 0 ? 0 : smooth(0.2, 0.4, jawOpen)
			tongue = dt > 0 ? tongue + (out - tongue) * (1 - Math.exp(-dt * 5)) : out
			jaw()
			// A blink every few seconds.
			if (t > blinkAt + 0.2 || t < blinkAt - 8) blinkAt = t + 2 + 4 * frac(Math.sin(t * 12.9898) * 43758.5453)
			const shut = clamp(1 - Math.abs((t - blinkAt) / 0.09 - 1), 0, 1)
			bones[B.lids].quaternion.setFromAxisAngle(X, shut * 1.15)
			stir = Math.max(0, stir - dt * 3)
		},
	}
}
