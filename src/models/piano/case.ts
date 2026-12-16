// The case: bent rim and arms, key bed, key slip, cheek blocks, fallboard, and the lid on its long stick.
import * as THREE from 'three'
import { LoftGeometry } from '../kit'
import * as L from './layout'
import type { Materials } from './materials'
import { Batch, part, place, roundCorners, roundRect, section, slab, sweep, v2, v3 } from './shape'

/** Inner face of the arms beside the keyboard. */
const ARM_INNER = L.HALF - 0.067

export function buildCase(group: THREE.Group, m: Materials): void {
	// The rim: one wall swept round the plan, its top sweeping down to the cheeks at the front of each arm.
	const path = L.outline.map((p) => v3(p.x, 0, p.y))
	part(
		group,
		sweep(path, (i) => {
			const z = L.outline[i].y
			const nose = L.noseInset(z)
			return roundRect(nose, L.rimBottom(z) + nose, L.rimThickness(z) - nose, L.rimTop(z) - nose, [0.006, 0.002, 0.003, 0.005])
		}),
		m.ebony,
	)

	// Veneer on the inside of the rim, above the soundboard.
	const inner = L.inset((z) => L.rimThickness(z) + 0.0006).filter((p) => p.y < L.PLATE_FRONT + 0.004)
	part(group, new LoftGeometry(inner.map((p) => [v3(p.x, L.SOUNDBOARD_TOP - 0.01, p.y), v3(p.x, L.RIM_TOP - 0.012, p.y)]), { closed: false }), m.veneer)

	// Key bed, key slip and cheek blocks.
	const rect = (x0: number, x1: number, z0: number, z1: number) => [v2(x0, z0), v2(x1, z0), v2(x1, z1), v2(x0, z1)]
	part(group, slab(rect(-ARM_INNER - 0.002, ARM_INNER + 0.002, -0.4, L.FRONT), L.KEYBED_BOTTOM, L.KEYBED_TOP, { radius: 0.005 }), m.ebony)
	part(group, slab(rect(-ARM_INNER - 0.002, ARM_INNER + 0.002, 0.0035, L.FRONT - 0.001), L.KEYBED_TOP - 0.002, 0.709, { radius: 0.004 }), m.ebony)
	for (const side of [-1, 1]) {
		const x0 = side * (26 * L.WHITE + 0.0012)
		const x1 = side * (ARM_INNER + 0.002)
		part(group, slab(rect(Math.min(x0, x1), Math.max(x0, x1), -0.156, 0.003), L.KEYBED_TOP - 0.002, 0.7435, { radius: 0.004 }), m.ebony)
	}
	// The key frame under the keys, and the red felt strip along the foot of the fallboard, just clear of the black keys.
	part(group, slab(rect(-26 * L.WHITE - 0.001, 26 * L.WHITE + 0.001, -0.2, 0.003), L.KEYBED_TOP - 0.002, 0.7, {}), m.dark)
	part(group, slab(rect(-26 * L.WHITE - 0.001, 26 * L.WHITE + 0.001, -0.172, -0.1555), 0.7438, 0.7468, {}), m.redFelt)

	// Fallboard: a bullnose above the keys, a hollow face, and a flat top under the lid's front flap.
	const profile = roundCorners(
		[v2(0.149, 0.7465), v2(0.149, 0.772), v2(0.157, 0.8), v2(0.16, 0.9), v2(0.152, 0.928), v2(0.148, 0.945), v2(0.216, 0.945), v2(0.216, 0.82), v2(0.176, 0.82), v2(0.176, 0.7465)],
		[0.006, 0.02, 0.03, 0.03, 0.012, 0.003, 0.003, 0, 0, 0.003],
		4,
	)
	part(group, sweep([v3(-ARM_INNER - 0.002, 0, 0), v3(ARM_INNER + 0.002, 0, 0)], section(profile)), m.ebony)

	// The underside: a closed belly a little above the bottom of the rim, with the braces that fan out from the front.
	part(group, slab(L.plan(-0.36, 0.03), L.RIM_BOTTOM + 0.03, L.RIM_BOTTOM + 0.04, {}), m.satin)
	const braces = new Batch()
	const box = new THREE.BoxGeometry(1, 1, 1)
	for (const [x0, z0, x1, z1] of [
		[-0.45, -0.4, -0.66, -2.4],
		[-0.15, -0.4, -0.3, -2.62],
		[0.1, -0.4, 0.06, -2.55],
		[0.4, -0.4, 0.3, -1.5],
		[0.62, -0.4, 0.66, -0.9],
	]) {
		const length = Math.hypot(x1 - x0, z1 - z0)
		braces.add(box, place((x0 + x1) / 2, L.RIM_BOTTOM + 0.0, (z0 + z1) / 2, 0.075, 0.07, length, new THREE.Euler(0, Math.atan2(x1 - x0, z1 - z0), 0)))
	}
	braces.add(box, place(0, L.RIM_BOTTOM - 0.005, -0.43, 2 * ARM_INNER, 0.06, 0.1))
	part(group, braces.build(), m.satin)
}

export function buildLid(group: THREE.Group, m: Materials): void {
	// The hinge line runs along the top outside corner of the spine.
	const hingeX = -L.HALF - 0.005
	const hingeY = L.RIM_TOP + 0.003
	const lid = new THREE.Group()
	lid.position.set(hingeX, hingeY, 0)
	lid.rotation.z = L.LID_ANGLE
	group.add(lid)

	const main = slab(L.plan(L.LID_FOLD, -0.005), 0, L.LID_THICK, { radius: 0.008, segments: 4 })
	main.translate(-hingeX, 0, 0)
	part(lid, main, m.ebony)

	// The front flap, folded back flat on top of the lid.
	const depth = L.LID_FRONT - L.LID_FOLD
	const flap = slab(
		[v2(0, L.LID_FOLD - depth), v2(2 * L.HALF + 0.01, L.LID_FOLD - depth), v2(2 * L.HALF + 0.01, L.LID_FOLD - 0.002), v2(0, L.LID_FOLD - 0.002)],
		L.LID_THICK + 0.004,
		2 * L.LID_THICK + 0.004,
		{ radius: 0.008, segments: 4 },
	)
	part(lid, flap, m.ebony)

	const brass = new Batch()
	// The flap's piano hinge along the fold, and felt buttons the flap rests on.
	brass.rod(v3(0.02, L.LID_THICK + 0.002, L.LID_FOLD + 0.001), v3(2 * L.HALF - 0.01, L.LID_THICK + 0.002, L.LID_FOLD + 0.001), 0.0032, 0.0032, 10, true, true)
	const box = new THREE.BoxGeometry(1, 1, 1)
	brass.add(box, place(L.HALF, L.LID_THICK + 0.002, L.LID_FOLD - 0.012, 2 * L.HALF - 0.03, 0.0035, 0.022))

	// Three hinges on the spine: a leaf on the lid, a leaf on the case and the knuckle between them.
	const fixed = new Batch()
	for (const z of [-2.39, -1.548, -0.686]) {
		brass.rod(v3(-0.001, 0, z - 0.03), v3(-0.001, 0, z + 0.03), 0.0048, 0.0048, 12, true, true)
		brass.add(box, place(-0.0015, 0.012, z, 0.003, 0.022, 0.056))
		fixed.add(box, place(-L.HALF - 0.0012, L.RIM_TOP - 0.013, z, 0.003, 0.028, 0.056))
		for (const dz of [-0.018, 0.018]) fixed.rod(v3(-L.HALF - 0.0025, L.RIM_TOP - 0.015, z + dz), v3(-L.HALF - 0.0036, L.RIM_TOP - 0.015, z + dz), 0.0035, 0.003, 8, false, true)
	}

	// The long prop stick, from its block inside the treble rim to a cup under the lid.
	const reach = 1.32
	const foot = v3(0.708, L.RIM_TOP - 0.012, -0.74)
	const cup = v3(hingeX + reach * Math.cos(L.LID_ANGLE), hingeY + reach * Math.sin(L.LID_ANGLE), -0.775)
	const along = cup.clone().sub(foot).normalize()
	part(group, sweep([foot, cup.clone().addScaledVector(along, -0.004)], roundRect(-0.016, -0.0085, 0.016, 0.0085, 0.004)), m.ebony)
	part(group, slab([v2(0.676, -0.775), v2(0.738, -0.775), v2(0.738, -0.705), v2(0.676, -0.705)], L.RIM_TOP - 0.05, L.RIM_TOP - 0.02, { radius: 0.004 }), m.ebony)
	fixed.rod(v3(0.708, L.RIM_TOP - 0.014, -0.76), v3(0.708, L.RIM_TOP - 0.014, -0.72), 0.005, 0.005, 10, true, true)
	fixed.add(box, place(0.708, L.RIM_TOP - 0.0195, -0.74, 0.036, 0.002, 0.03))
	// The cup is fixed to the lid, so it is placed in the lid's own space.
	const cupLocal = lid.worldToLocal(cup.clone())
	const lathe = new THREE.LatheGeometry([v2(0.0001, 0), v2(0.021, 0), v2(0.021, -0.004), v2(0.016, -0.009), v2(0.011, -0.009), v2(0.009, -0.003), v2(0.0001, -0.003)], 20)
	lathe.computeVertexNormals()
	brass.add(lathe, place(cupLocal.x, 0, cupLocal.z))

	part(lid, brass.build(), m.brass)
	part(group, fixed.build(), m.brass)
}
