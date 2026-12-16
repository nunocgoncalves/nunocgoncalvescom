// What the case stands on: three legs with brass double casters, and the pedal lyre with its pedals and brace rods.
import * as THREE from 'three'
import { tag } from '../kit'
import * as L from './layout'
import type { Materials } from './materials'
import { Batch, part, place, post, roundRect, slab, stepped, sweep, v2, v3 } from './shape'

/** Centre of the lyre, and where the pedals pivot inside the pedal box. */
const LYRE_Z = -0.215
const PIVOT_Y = 0.108
const PIVOT_Z = LYRE_Z - 0.03
/** How far a pedal turns when it is fully down: its toe drops about 18 mm. */
const PEDAL_TURN = 0.105

export interface Stand {
	/** Press a pedal. depth from 0 to 1. */
	setPedal(index: number, depth: number): void
}

function leg(group: THREE.Group, m: Materials, brass: Batch, x: number, z: number, top: number, turn: number): void {
	const geometry = post(
		stepped(
			[
				[top, top - 0.03, 0.118],
				[top - 0.03, top - 0.078, 0.096],
				[top - 0.078, 0.205, 0.076, 0.052],
				[0.205, 0.192, 0.058],
				[0.192, 0.108, 0.064],
			],
			0.003,
		),
		0.007,
	)
	geometry.translate(x, 0, z)
	part(group, geometry, m.ebony)

	// The caster: a swivel under the foot, a horn, and two wheels on one axle.
	const base = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z)
	const point = (px: number, py: number, pz: number) => v3(px, py, pz).applyMatrix4(base)
	brass.rod(point(0, 0.094, 0), point(0, 0.109, 0), 0.036, 0.036, 24, true, false)
	brass.rod(point(0, 0.07, 0), point(0, 0.094, 0), 0.021, 0.026, 20, false, false)
	const box = new THREE.BoxGeometry(1, 1, 1)
	brass.add(box, base.clone().multiply(place(0, 0.062, -0.014, 0.026, 0.03, 0.06, new THREE.Euler(0.75, 0, 0))))
	const wheel = new THREE.LatheGeometry(
		[v2(0.0001, -0.0125), v2(0.024, -0.0125), v2(0.027, -0.0135), v2(0.033, -0.0135), v2(0.0362, -0.0105), v2(0.0375, -0.006), v2(0.0375, 0.006), v2(0.0362, 0.0105), v2(0.033, 0.0135), v2(0.027, 0.0135), v2(0.024, 0.0125), v2(0.0001, 0.0125)],
		32,
	)
	for (const side of [-1, 1]) brass.add(wheel, base.clone().multiply(place(side * 0.028, 0.0375, -0.034, 1, 1, 1, new THREE.Euler(0, 0, Math.PI / 2))))
	brass.rod(point(-0.046, 0.0375, -0.034), point(0.046, 0.0375, -0.034), 0.0075, 0.0075, 12, true, true)
}

export function buildStand(group: THREE.Group, m: Materials): Stand {
	const brass = new Batch()
	const black = new Batch()
	const box = new THREE.BoxGeometry(1, 1, 1)
	const rect = (x0: number, x1: number, z0: number, z1: number) => [v2(x0, z0), v2(x1, z0), v2(x1, z1), v2(x0, z1)]

	// Two legs under the arms and one under the tail, on a block let into the underside.
	leg(group, m, brass, -0.648, -0.235, L.KEYBED_BOTTOM, 0.5)
	leg(group, m, brass, 0.648, -0.235, L.KEYBED_BOTTOM, -0.35)
	leg(group, m, brass, -0.3, -2.4, L.RIM_BOTTOM - 0.03, 2.6)
	part(group, slab(rect(-0.45, -0.15, -2.55, -2.25), L.RIM_BOTTOM - 0.032, L.RIM_BOTTOM + 0.032, { radius: 0.004 }), m.ebony)

	// The lyre: a block under the key bed, two posts, and the pedal box on its plinth.
	part(group, slab(rect(-0.165, 0.165, LYRE_Z - 0.062, LYRE_Z + 0.062), 0.598, L.KEYBED_BOTTOM + 0.001, { radius: 0.005 }), m.ebony)
	for (const side of [-1, 1]) {
		const column = post(
			stepped(
				[
					[0.599, 0.572, 0.03],
					[0.572, 0.176, 0.021, 0.024],
					[0.176, 0.15, 0.03],
				],
				0.002,
			),
			0.004,
		)
		column.translate(side * 0.112, 0, LYRE_Z)
		part(group, column, m.ebony)
	}
	part(group, slab(rect(-0.148, 0.148, LYRE_Z - 0.066, LYRE_Z + 0.066), 0.078, 0.152, { radius: 0.006 }), m.ebony)
	part(group, slab(rect(-0.158, 0.158, LYRE_Z - 0.076, LYRE_Z + 0.076), 0.05, 0.08, { radius: 0.005 }), m.ebony)

	// The three rods that carry the pedals' movement up into the case.
	for (const x of [-0.045, 0, 0.045]) brass.rod(v3(x, 0.151, LYRE_Z - 0.012), v3(x, L.KEYBED_BOTTOM - 0.03, LYRE_Z - 0.012), 0.0038, 0.0038, 10)
	// Two brace rods from the back of the pedal box up to the cross block under the case.
	for (const side of [-1, 1]) {
		const foot = v3(side * 0.085, 0.14, LYRE_Z - 0.064)
		const head = v3(side * 0.13, 0.628, -0.455)
		black.rod(foot, head, 0.0065, 0.0065, 12, true, true)
		brass.rod(foot.clone().lerp(head, -0.01), foot.clone().lerp(head, 0.045), 0.0085, 0.0085, 12, true, true)
		brass.rod(head.clone().lerp(foot, 0.045), head.clone().lerp(foot, -0.004), 0.0085, 0.0085, 12, true, true)
	}

	// Pedals: brass tongues that leave the box through felt-lined slots and droop to a rounded toe.
	const stations: number[] = []
	for (let k = 0; k <= 24; k++) stations.push(0.06 + (k / 24) * 0.146)
	stations.push(0.2085, 0.2102)
	const drop = (z: number) => -0.032 * THREE.MathUtils.smootherstep(z, 0.1, 0.2)
	const pedal = sweep(
		stations.map((z) => v3(0, drop(z), z)),
		(i) => {
			const z = stations[i]
			const wide = 0.008 + 0.0075 * THREE.MathUtils.smoothstep(z, 0.115, 0.172)
			const half = z > 0.188 ? wide * Math.sqrt(Math.max(0.03, 1 - ((z - 0.188) / 0.0226) ** 2)) : wide
			const thick = THREE.MathUtils.mapLinear(z, 0.06, 0.21, 0.012, 0.007) * (z > 0.209 ? 0.6 : z > 0.207 ? 0.85 : 1)
			return roundRect(-half, -thick / 2, half, thick / 2, Math.min(thick * 0.46, half * 0.9), 3)
		},
	)
	const pedals: THREE.Mesh[] = []
	for (let i = 0; i < 3; i++) {
		const x = (i - 1) * 0.066
		const mesh = tag(new THREE.Mesh(pedal, m.brass), `pedal:${i}`)
		mesh.position.set(x, PIVOT_Y, PIVOT_Z)
		group.add(mesh)
		pedals.push(mesh)
		black.add(box, place(x, PIVOT_Y - 0.004, LYRE_Z + 0.0662, 0.03, 0.04, 0.0012))
	}

	part(group, brass.build(), m.brass)
	part(group, black.build(), m.dark)

	return {
		setPedal(index, depth) {
			const mesh = pedals[index]
			if (mesh) mesh.rotation.x = PEDAL_TURN * Math.min(1, Math.max(0, depth))
		},
	}
}
