// What is in and on the nose: the propeller and spinner, the flange they bolt to, the flat-four
// engine on its mount, the exhaust, and the battery tray on the firewall.
import * as THREE from 'three'
import { printed, RoundedBoxGeometry } from '../kit'
import { NOSE, painted, part, type Swatch } from './frame'
import { body, COWL, INLET } from './fuselage'
import { loft, mesh, naca, rod, spline, tube, v3 } from './shape'

/** The propeller's plane of rotation, and its radius (a 76 inch propeller). */
const DISC = { z: 2.47, radius: 0.965 }

export interface Nose {
	propeller: THREE.Group
	blades: THREE.Mesh
	blur: THREE.Mesh
	batterySpot: THREE.Object3D
}

function buildPropeller(airframe: THREE.Group): Pick<Nose, 'propeller' | 'blades' | 'blur'> {
	const propeller = new THREE.Group()
	propeller.position.set(0, NOSE.axisY, DISC.z)
	airframe.add(propeller)

	// One forged blade pair. The blade angle follows a 60 inch pitch; the cambered face looks forward.
	const chord = spline([[0.06, 0.08], [0.2, 0.112], [0.42, 0.136], [0.68, 0.126], [0.86, 0.1], [0.94, 0.078], [0.965, 0.04]])
	const thick = spline([[0.06, 0.6], [0.14, 0.34], [0.26, 0.17], [0.5, 0.095], [0.8, 0.065], [0.965, 0.05]])
	const sections: THREE.Vector3[][] = []
	for (let i = 0; i <= 26; i++) {
		const signed = -DISC.radius + (2 * DISC.radius * i) / 26
		const r = Math.max(Math.abs(signed), 0.03)
		const side = signed < 0 ? -1 : 1
		const angle = Math.min(Math.atan(1.524 / (2 * Math.PI * r)), 0.95)
		const c = chord(Math.max(r, 0.06))
		const ring: THREE.Vector3[] = []
		for (let k = 0; k < 20; k++) {
			const upper = k < 10
			const s = upper ? (k / 10) ** 1.5 : ((20 - k) / 10) ** 1.5
			const along = (0.42 - s) * c
			const out = naca(s, upper, thick(Math.max(r, 0.06)), 0.025) * c
			// Leading edge towards the direction of rotation (anticlockwise seen from the front) and forwards.
			ring.push(v3(signed, side * (along * Math.cos(angle) - out * Math.sin(angle)), along * Math.sin(angle) + out * Math.cos(angle)))
		}
		sections.push(ring)
	}
	const metal = new THREE.MeshStandardMaterial({ color: 0x9a9da1, roughness: 0.38, metalness: 1, transparent: true })
	const blades = mesh(propeller, loft(sections, { capStart: true, capEnd: true }), metal)

	// Spinner and its back plate.
	const profile: THREE.Vector2[] = [new THREE.Vector2(0.001, -0.058), new THREE.Vector2(0.13, -0.058), new THREE.Vector2(0.132, -0.05)]
	for (let i = 1; i <= 22; i++) {
		const t = i / 22
		profile.push(new THREE.Vector2(0.132 * (1 - t ** 1.45) ** 0.86 + 0.0005, -0.05 + 0.352 * t))
	}
	const spinner = new THREE.LatheGeometry(profile, 40)
	spinner.rotateX(Math.PI / 2)
	painted(propeller, spinner)

	// The disc a turning propeller blurs into.
	const haze = printed(256, 256, (pen) => {
		const fade = pen.createRadialGradient(128, 128, 14, 128, 128, 128)
		fade.addColorStop(0, 'rgba(255,255,255,0)')
		fade.addColorStop(0.16, 'rgba(255,255,255,0.5)')
		fade.addColorStop(0.7, 'rgba(255,255,255,0.75)')
		fade.addColorStop(0.955, 'rgba(255,255,255,0.9)')
		fade.addColorStop(1, 'rgba(255,255,255,0)')
		pen.fillStyle = fade
		pen.fillRect(0, 0, 256, 256)
	})
	const blur = mesh(propeller, new THREE.CircleGeometry(DISC.radius, 64), new THREE.MeshBasicMaterial({ color: 0x8b8f93, map: haze, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
	blur.visible = false
	blur.userData.dynamic = true
	return { propeller, blades, blur }
}

export function buildNose(airframe: THREE.Group): Nose {
	const y0 = NOSE.axisY
	const cyl = (radius: number, from: THREE.Vector3, to: THREE.Vector3, swatch: Swatch, sides = 20, radiusTo = radius) => part(airframe, rod(from, to, radius, sides, radiusTo), swatch)
	// Thin plates are plain boxes; only the big castings get properly rounded corners.
	const box = (w: number, h: number, d: number, at: THREE.Vector3, swatch: Swatch, r = 0.012) =>
		part(airframe, r < 0.005 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, r < 0.03 ? 1 : 2, r), swatch, at)

	// Crankshaft flange, with its bushings, on the stub of the shaft; the starter ring gear behind the nose bowl.
	cyl(0.032, v3(0, y0, 2.3), v3(0, y0, 2.432), 'cast')
	cyl(0.07, v3(0, y0, 2.432), v3(0, y0, 2.446), 'cast', 32)
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2
		cyl(0.009, v3(Math.cos(a) * 0.05, y0 + Math.sin(a) * 0.05, 2.44), v3(Math.cos(a) * 0.05, y0 + Math.sin(a) * 0.05, 2.456), 'darkMetal', 10)
	}
	const teeth: THREE.Vector2[] = []
	for (let i = 0; i < 120; i++) {
		const a = (i / 120) * Math.PI * 2
		const r = i % 2 ? 0.126 : 0.12
		teeth.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r))
	}
	const gear = new THREE.ExtrudeGeometry(new THREE.Shape(teeth), { depth: 0.012, bevelEnabled: false })
	part(airframe, gear, 'darkMetal', v3(0, y0, 2.345))
	// A lip round each cooling inlet.
	for (const sign of [1, -1]) painted(airframe, new THREE.TorusGeometry(INLET.r, 0.007, 10, 36), v3(sign * INLET.x, INLET.y, 2.398))
	// Induction air box behind the chin inlet, with its filter.
	box(0.15, 0.12, 0.1, v3(0, 0.7, 2.19), 'grey')
	box(0.118, 0.1, 0.012, v3(0, 0.7, 2.243), 'cream', 0.004)

	// Crankcase, sump and accessory case.
	box(0.2, 0.27, 0.66, v3(0, y0, 1.98), 'engine', 0.045)
	cyl(0.07, v3(0, y0, 2.28), v3(0, y0, 2.345), 'engine', 24, 0.05)
	box(0.2, 0.13, 0.42, v3(0, 0.715, 1.93), 'engine', 0.04)
	box(0.24, 0.3, 0.07, v3(0, y0 - 0.01, 1.635), 'cast', 0.02)
	for (const x of [0.07, -0.07]) {
		cyl(0.042, v3(x, y0 + 0.07, 1.6), v3(x, y0 + 0.07, 1.5), 'black', 16)
		cyl(0.03, v3(x, y0 + 0.07, 1.5), v3(x, y0 + 0.07, 1.485), 'steel', 12)
	}
	cyl(0.04, v3(0, y0 - 0.06, 1.6), v3(0, y0 - 0.06, 1.49), 'blue', 18)
	cyl(0.05, v3(-0.17, y0 - 0.12, 2.2), v3(-0.17, y0 - 0.12, 2.31), 'alu', 18)
	cyl(0.04, v3(0.16, y0 - 0.15, 2.1), v3(0.16, y0 - 0.15, 2.3), 'black', 16)

	// Four cylinders: finned steel barrels, finned aluminium heads, rocker covers; the left bank sits a little further back.
	const ports: THREE.Vector3[] = []
	for (const side of [1, -1]) {
		// A little narrower than the real engine, to sit inside this cowling.
		const sign = side * 0.92
		for (const forward of [2.1, 1.885]) {
			const z = forward - (side > 0 ? 0.035 : 0)
			cyl(0.07, v3(sign * 0.09, y0, z), v3(sign * 0.27, y0, z), 'darkMetal', 18)
			for (let i = 0; i < 8; i++) cyl(0.092, v3(sign * (0.118 + i * 0.019), y0, z), v3(sign * (0.123 + i * 0.019), y0, z), 'darkMetal', 18)
			box(0.11, 0.15, 0.15, v3(sign * 0.325, y0, z), 'cast', 0.02)
			for (let i = 0; i < 6; i++) box(0.006, 0.215, 0.2, v3(sign * (0.277 + i * 0.018), y0, z), 'cast', 0.002)
			box(0.035, 0.19, 0.15, v3(sign * 0.398, y0, z), 'engine', 0.016)
			// Pushrod tubes over the top, and the upper spark plug with its lead.
			for (const dz of [0.04, -0.04]) cyl(0.011, v3(sign * 0.095, y0 + 0.115, z + dz * 0.6), v3(sign * 0.375, y0 + 0.1, z + dz), 'alu', 10)
			const plug = v3(sign * 0.325, y0 + 0.105, z)
			cyl(0.009, plug, plug.clone().add(v3(sign * 0.01, 0.03, 0)), 'white', 10)
			cyl(0.011, plug.clone().add(v3(sign * 0.01, 0.03, 0)), plug.clone().add(v3(sign * 0.014, 0.042, 0)), 'steel', 6)
			part(airframe, tube([plug.clone().add(v3(sign * 0.014, 0.04, 0)), v3(sign * 0.3, y0 + 0.17, z - 0.03), v3(sign * 0.13, y0 + 0.16, 1.72), v3(sign * 0.07, y0 + 0.1, 1.6)], 0.0045, 6, 16), 'blue')
			// Fuel injector line from the divider on top of the crankcase.
			part(airframe, tube([v3(0, y0 + 0.15, 1.98), v3(sign * 0.1, y0 + 0.16, (z + 1.98) / 2), v3(sign * 0.27, y0 + 0.118, z + 0.05)], 0.0025, 5, 10), 'stainless')
			// Intake pipe up from the sump.
			part(airframe, tube([v3(sign * 0.07, 0.7, z), v3(sign * 0.2, 0.7, z + 0.01), v3(sign * 0.3, 0.76, z + 0.03), v3(sign * 0.32, y0 - 0.07, z + 0.04)], 0.02, 10, 12), 'alu')
			ports.push(v3(sign * 0.33, y0 - 0.07, z - 0.04))
		}
	}
	cyl(0.022, v3(0, y0 + 0.13, 1.98), v3(0, y0 + 0.155, 1.98), 'alu', 14)
	// Oil filler with its yellow cap and dipstick.
	cyl(0.018, v3(-0.08, y0 + 0.1, 1.75), v3(-0.14, y0 + 0.24, 1.72), 'engine', 12)
	cyl(0.024, v3(-0.14, y0 + 0.24, 1.72), v3(-0.148, y0 + 0.262, 1.716), 'yellow', 14)

	// Exhaust: a pipe down from each head into the muffler across the bottom, and the tailpipe out of the cowling.
	for (const port of ports) {
		const sign = Math.sign(port.x)
		part(airframe, tube([port, v3(port.x, 0.72, port.z - 0.01), v3(sign * 0.25, 0.6, 1.8), v3(sign * 0.15, 0.52, 1.75)], 0.021, 10, 14), 'exhaust')
	}
	cyl(0.058, v3(-0.21, 0.52, 1.75), v3(0.21, 0.52, 1.75), 'exhaust', 20)
	const tail = [v3(-0.19, 0.52, 1.75), v3(-0.235, 0.44, 1.7), v3(-0.25, 0.3, 1.6), v3(-0.25, body.bottom(1.52) - 0.09, 1.5)]
	part(airframe, tube(tail, 0.026, 14, 16), 'exhaust')
	cyl(0.0215, tail[3].clone().add(v3(0, 0.03, 0.03)), tail[3].clone().add(v3(0, -0.001, 0)), 'matte', 14)

	// Engine mount: welded steel tubes from the firewall to the four mounts behind the engine.
	for (const sx of [1, -1]) {
		for (const sy of [1, -1]) {
			const pad = v3(sx * 0.14, y0 + sy * 0.12, 1.61)
			cyl(0.0095, v3(sx * 0.17, y0 + sy * 0.24, NOSE.firewall), pad, 'white', 8)
			cyl(0.0095, v3(sx * 0.17, y0 - sy * 0.24, NOSE.firewall), pad, 'white', 8)
			cyl(0.0095, v3(sx * 0.05, y0 + sy * 0.27, NOSE.firewall), pad, 'white', 8)
			cyl(0.022, pad, pad.clone().add(v3(0, 0, 0.03)), 'rubber', 12)
		}
	}
	// Baffle behind the cylinders, with its rubber seal against the cowling.
	const baffle: THREE.Vector3[][] = [[], []]
	for (let i = 0; i <= 20; i++) {
		const top = body.ring(1.76, (-70 + i * 7) * (Math.PI / 180), 0.016)
		baffle[0].push(v3(top.x, y0 - 0.03, 1.76))
		baffle[1].push(top)
	}
	for (const flip of [false, true]) part(airframe, loft(baffle, { closed: false, flip }), 'alu')
	part(airframe, tube(baffle[1], 0.006, 6, 20), 'rubber')

	// Firewall, seen from the engine bay and from the footwell.
	const wall = new THREE.Shape(Array.from({ length: 64 }, (_, j) => {
		const p = body.ring(NOSE.firewall, (j / 64) * Math.PI * 2, 0.004)
		return new THREE.Vector2(p.x, p.y)
	}))
	part(airframe, new THREE.ShapeGeometry(wall), 'stainless', v3(0, 0, NOSE.firewall + 0.002))
	part(airframe, new THREE.ShapeGeometry(wall), 'matte', v3(0, 0, NOSE.firewall - 0.002), [0, Math.PI, 0])

	// Battery tray on the left of the firewall: an angle-section tray, two hold-down rods with wing nuts, and the two cables waiting.
	const tray = v3(0.29, 0.83, NOSE.firewall + 0.095)
	box(0.2, 0.006, 0.15, tray, 'alu', 0.002)
	for (const [w, d, dx, dz] of [[0.2, 0.005, 0, 0.0725], [0.2, 0.005, 0, -0.0725], [0.005, 0.15, 0.0975, 0], [0.005, 0.15, -0.0975, 0]]) box(w, 0.03, d, tray.clone().add(v3(dx, 0.015, dz)), 'alu', 0.002)
	box(0.19, 0.003, 0.14, tray.clone().add(v3(0, 0.0045, 0)), 'rubber', 0.001)
	// Two brackets carry it off the firewall.
	for (const dx of [-0.07, 0.07]) box(0.022, 0.022, 0.17, v3(tray.x + dx, tray.y - 0.014, NOSE.firewall + 0.085), 'alu', 0.002)
	for (const sign of [1, -1]) {
		const foot = tray.clone().add(v3(sign * 0.108, 0, 0))
		cyl(0.004, foot, foot.clone().add(v3(0, 0.2, 0)), 'steel', 8)
		cyl(0.011, foot.clone().add(v3(0, 0.17, 0)), foot.clone().add(v3(0, 0.178, 0)), 'steel', 6)
		box(0.03, 0.006, 0.008, foot.clone().add(v3(0, 0.184, 0)), 'steel', 0.002)
		box(0.02, 0.02, 0.012, foot.clone().add(v3(0, -0.006, 0)), 'alu', 0.002)
	}
	for (const [sign, swatch] of [[1, 'red'], [-1, 'black']] as const) {
		const end = tray.clone().add(v3(sign * 0.06, 0.2, 0.03))
		part(airframe, tube([v3(tray.x + sign * 0.03, tray.y + 0.3, NOSE.firewall + 0.004), v3(tray.x + sign * 0.04, tray.y + 0.29, NOSE.firewall + 0.05), v3(end.x, end.y + 0.05, end.z + 0.01), end], 0.008, 8, 16), swatch)
		cyl(0.011, end, end.clone().add(v3(0, -0.012, 0)), 'copper', 10)
		box(0.014, 0.002, 0.03, end.clone().add(v3(0, -0.013, 0.008)), 'copper', 0.0005)
	}
	box(0.07, 0.05, 0.03, v3(tray.x, tray.y + 0.3, NOSE.firewall + 0.017), 'black', 0.006)
	const batterySpot = new THREE.Object3D()
	batterySpot.position.copy(tray).add(v3(0, 0.006, 0))
	airframe.add(batterySpot)

	// The top cowling's edge shows where it parts from the lower cowling: quarter-turn fasteners along the seam.
	for (const sign of [1, -1]) {
		for (let i = 0; i < 5; i++) {
			const z = COWL.back + 0.08 + i * 0.17
			const at = v3(sign * (body.side(z, COWL.split - 0.02) + 0.0005), COWL.split - 0.02, z)
			part(airframe, new THREE.CylinderGeometry(0.007, 0.007, 0.002, 12), 'stainless', at, [0, 0, Math.PI / 2])
		}
	}

	return { ...buildPropeller(airframe), batterySpot }
}
