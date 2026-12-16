// Cessna 172S Skyhawk.
import * as THREE from 'three'
import type { Plane } from './api'
import { anchor, mergeStatic, tag } from './kit'
import { fuse, rehome } from './plane/aero'
import { buildCabin } from './plane/cabin'
import { AXLE, PITCH, materials, wingPoint } from './plane/frame'
import { buildFuselage } from './plane/fuselage'
import { buildGear } from './plane/gear'
import { buildNose } from './plane/nose'
import { v3 } from './plane/shape'
import { buildTail } from './plane/tail'
import { buildWing, FILLER } from './plane/wing'

export function buildPlane(): Plane {
	const group = new THREE.Group()
	// Everything is built in the airframe's own axes, which sit nose-up on the ground. The fixed
	// structure and the hinged surfaces are then moved into `shell`, in ground axes.
	const shell = tag(new THREE.Group(), 'plane')
	const airframe = new THREE.Group()
	airframe.position.y = AXLE
	airframe.rotation.x = -PITCH
	group.add(shell)
	shell.add(airframe)

	const m = materials()
	const fuselage = buildFuselage(airframe)
	const wings = [buildWing(airframe, true), buildWing(airframe, false)]
	const tail = buildTail(airframe)
	buildGear(airframe)
	const nose = buildNose(airframe)
	const cabin = buildCabin(airframe, fuselage.doorFrame)

	const propeller = tag(nose.propeller, 'propeller')
	const bladeMetal = nose.blades.material as THREE.MeshStandardMaterial
	const haze = nose.blur.material as THREE.MeshBasicMaterial

	// The fuel filler on top of the left wing; the spot's Y axis stands on the wing skin.
	const fuelSpot = new THREE.Object3D()
	fuelSpot.position.copy(wingPoint(FILLER.x, FILLER.s, true, 0.016))
	airframe.add(fuelSpot)
	const pilotEye = anchor(airframe, cabin.pilotEye, cabin.pilotEye.clone().add(v3(0, -0.06, 1)))

	const door = rehome(fuselage.door, shell)
	const cowl = rehome(fuselage.cowl, shell)
	const ailerons = wings.map((wing) => rehome(wing.aileron, shell))
	const flaps = wings.map((wing) => {
		const pivot = rehome(wing.flap, shell)
		return { pivot, slide: pivot.direction(0, -0.035, -0.2) }
	})
	const elevator = rehome(tail.elevator, shell)
	const rudder = rehome(tail.rudder, shell)
	for (const yoke of cabin.yokes) fuse(yoke)
	fuse(airframe, shell)
	mergeStatic(shell)

	// Window glass and the propeller's blur never cast shadows, whatever the scene asks of them,
	// so that sunlight reaches the cabin.
	group.traverse((object) => {
		const material = (object as THREE.Mesh).material
		if (material === m.glass || material === haze) Object.defineProperty(object, 'castShadow', { get: () => false, set: () => {} })
	})

	const lights = { nav: false, beacon: false, strobe: false, landing: false }

	return {
		group,
		propeller,
		update(t) {
			// The beacon flashes about once a second; the strobes fire a double flash.
			const beat = t % 1.1
			m.beacon.emissiveIntensity = lights.beacon && beat < 0.14 ? 2.2 : 0
			const flash = (t + 0.4) % 1.3
			m.strobe.emissiveIntensity = lights.strobe && (flash < 0.05 || (flash > 0.13 && flash < 0.18)) ? 3 : 0
		},
		spinPropeller(delta, blur) {
			propeller.rotation.z += delta
			const amount = Math.min(Math.max(blur, 0), 1)
			bladeMetal.opacity = 1 - amount
			nose.blades.visible = amount < 0.97
			haze.opacity = amount * 0.3
			nose.blur.visible = amount > 0.01
		},
		setControls(controls) {
			if (controls.aileron !== undefined) {
				// Positive rolls to the right: left aileron down, right aileron up, yoke turned to the right.
				ailerons[0].turn(-controls.aileron * 0.3)
				ailerons[1].turn(controls.aileron * 0.3)
				for (const yoke of cabin.yokes) yoke.rotation.z = controls.aileron * 0.9
			}
			if (controls.elevator !== undefined) {
				// Positive pitches the nose up: elevator trailing edge up, yoke pulled back.
				elevator.turn(controls.elevator * 0.42)
				for (const yoke of cabin.yokes) yoke.position.z = cabin.yokeZ - controls.elevator * 0.07
			}
			// Positive yaws to the left: rudder trailing edge to the left.
			if (controls.rudder !== undefined) rudder.turn(controls.rudder * 0.3)
			if (controls.flaps !== undefined) {
				for (const { pivot, slide } of flaps) {
					pivot.turn(-controls.flaps * 0.52)
					pivot.leaf.position.copy(pivot.origin).addScaledVector(slide, controls.flaps)
				}
			}
		},
		setDoor(open) {
			door.turn(-open * 1.3)
		},
		setCowl(open) {
			cowl.turn(-open)
		},
		setLights(next) {
			Object.assign(lights, next)
			m.nav.emissiveIntensity = lights.nav ? 1.2 : 0
			m.landing.emissiveIntensity = lights.landing ? 2.5 : 0
		},
		batterySpot: nose.batterySpot,
		fuelSpot,
		headsetSpot: cabin.headsetSpot,
		keySpot: cabin.keySpot,
		pilotEye,
	}
}
