// Porsche 911 GT3 R (type 992). The body surface is in car/shell.ts, the fitted parts in
// car/parts.ts, the cockpit in car/interior.ts and the wheels in car/wheels.ts.
import * as THREE from 'three'
import type { Car } from './api'
import { anchor, mat, mergeStatic, printed, tag } from './kit'
import { EYE } from './car/interior'
import { buildParts, type Mats } from './car/parts'
import { FRONT_WHEEL, REAR_WHEEL, buildShell } from './car/shell'
import { buildCaliper, buildRolling, type WheelMats } from './car/wheels'

const WHEELBASE = 2.507
const WHEEL_RADIUS = 0.3475
const STEERING_RATIO = 9
const DOOR_SWING = 1.15

export function buildCar(): Car {
	const group = new THREE.Group()
	const body = new THREE.Group()
	group.add(body)
	const shell = buildShell()

	const twoSided = <T extends THREE.Material>(material: T): T => {
		material.side = THREE.DoubleSide
		return material
	}
	// Wire mesh for the intakes: one cell of the weave, repeated.
	const wire = printed(64, 64, (pen) => {
		pen.fillStyle = '#050506'
		pen.fillRect(0, 0, 64, 64)
		pen.fillStyle = '#4a4d51'
		pen.fillRect(0, 0, 64, 9)
		pen.fillRect(0, 0, 9, 64)
	})
	wire.wrapS = wire.wrapT = THREE.RepeatWrapping
	const mats: Mats = {
		paint: twoSided(mat.paint(0x6c6f6d, { rough: 0.36 })),
		glass: mat.glass({ opacity: 0.45 }),
		black: mat.plastic(0x101112, 0.45),
		liner: twoSided(mat.plastic(0x0c0c0d, 0.85)),
		grille: twoSided(new THREE.MeshStandardMaterial({ map: wire, roughness: 0.65, metalness: 0.2 })),
		cover: mat.glass({ tint: 0xcfd8dc, opacity: 0.16, rough: 0.03 }),
		metal: twoSided(mat.metal(0xb9bcc2, 0.25)),
		red: mat.plastic(0xa3201a, 0.5),
		head: mat.lamp(0xf2f6ff, 0.06),
		brake: mat.lamp(0xff1a10, 0.08),
	}
	mats.head.color.set(0x6f7377)
	mats.brake.color.set(0x2a0505)

	const door = new THREE.Group()
	door.position.copy(shell.door.hinge)
	body.add(door)
	const lookup = mats as unknown as Record<string, THREE.Material | undefined>
	for (const [name, geometry] of shell.parts) {
		const [material, where] = name.split(':')
		if (where === 'door') {
			geometry.translate(-door.position.x, -door.position.y, -door.position.z)
			door.add(new THREE.Mesh(geometry, lookup[material] ?? mats.black))
		} else body.add(new THREE.Mesh(geometry, lookup[material] ?? mats.black))
	}
	const cabin = buildParts(shell, body, door, mats)
	const { steering } = cabin
	mergeStatic(door)
	tag(door, 'door')
	mergeStatic(body)
	tag(body, 'car')
	// The driver looks seven degrees below the horizon: the road ahead and the whole steering wheel are in view.
	const driverEye = anchor(body, EYE, new THREE.Vector3(EYE.x, EYE.y - Math.tan((7 * Math.PI) / 180) * (5 - EYE.z), 5))

	// Wheels stay on the ground: hub (steers) > side (mirrors the right-hand wheels) > rolling part.
	const wheelMats: WheelMats = {
		rubber: mat.rubber(),
		rim: twoSided(mat.metal(0x1d1e20, 0.45)),
		steel: mat.metal(0x9a9c9f, 0.35),
		caliper: mat.metal(0xb3a78c, 0.4),
	}
	const rolling: { spin: THREE.Object3D; rate: number }[] = []
	const steered: THREE.Object3D[] = []
	for (const [wheel, disc, front] of [
		[FRONT_WHEEL, 0.19, true],
		[REAR_WHEEL, 0.18, false],
	] as const) {
		const spec = { radius: wheel.radius, width: wheel.width, disc }
		const master = buildRolling(spec, wheelMats)
		for (const s of [1, -1]) {
			const hub = new THREE.Group()
			hub.userData.dynamic = true
			tag(hub, 'wheel')
			hub.position.set(s * wheel.x, wheel.y, wheel.z)
			const sideGroup = new THREE.Group()
			sideGroup.scale.x = s
			const spin = s === 1 ? master : master.clone()
			sideGroup.add(spin, buildCaliper(spec, wheelMats, !front))
			hub.add(sideGroup)
			group.add(hub)
			rolling.push({ spin, rate: WHEEL_RADIUS / wheel.radius })
			if (front) steered.push(hub)
		}
	}

	let head = false
	let brake = false
	const applyLights = () => {
		mats.head.emissiveIntensity = head ? 1.3 : 0.06
		mats.brake.emissiveIntensity = brake ? 1.5 : head ? 0.45 : 0.08
	}
	applyLights()

	return {
		group,
		body,
		update(t) {
			cabin.tick(t)
		},
		setSteer(angle) {
			for (const hub of steered) hub.rotation.y = angle
			steering.rotation.z = -angle * STEERING_RATIO
		},
		spinWheels(delta) {
			for (const { spin, rate } of rolling) spin.rotation.x += delta * rate
		},
		setLights(lights) {
			if (lights.head !== undefined) head = lights.head
			if (lights.brake !== undefined) brake = lights.brake
			applyLights()
		},
		setDash(dash) {
			cabin.setDash(dash.speed, dash.gear, dash.revs)
		},
		setDoor(open) {
			door.rotation.y = -Math.min(1, Math.max(0, open)) * DOOR_SWING
		},
		driverEye,
		wheelbase: WHEELBASE,
		wheelRadius: WHEEL_RADIUS,
	}
}
