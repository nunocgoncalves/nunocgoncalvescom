// The adjustable concert bench: a button-tufted black leather cushion on a frame that rises on a
// mechanism turned by the two side knobs, on four tapered legs.
import * as THREE from 'three'
import type { Materials } from './materials'
import { Batch, part, place, post, slab, stepped, v2, v3 } from './shape'

/** Where the bench stands, and the height of the top of its cushion. */
export const BENCH_Z = 0.68
export const SEAT_HEIGHT = 0.5
const HALF_WIDTH = 0.28
const HALF_DEPTH = 0.19
const CUSHION = 0.072

/** The cushion: a pillow whose edges roll over, pulled down at each button and along the folds between them. */
function cushion(buttons: [number, number][]): { geometry: THREE.BufferGeometry; height: (x: number, z: number) => number } {
	const folds: [number, number, number, number][] = []
	for (const [x, z] of buttons) {
		for (const [bx, bz] of buttons) if (bz > z && Math.abs(bx - x) < 0.1 && bz - z < 0.12) folds.push([x, z, bx, bz])
		if (Math.abs(z) > 0.05) folds.push([x, z, x * 1.06, Math.sign(z) * HALF_DEPTH])
		if (Math.abs(x) > 0.17 || (Math.abs(z) < 0.05 && Math.abs(x) > 0.1)) folds.push([x, z, Math.sign(x) * HALF_WIDTH, z * 1.1])
	}
	const pull = (x: number, z: number) => {
		let button = 0
		let fold = 0
		for (const [bx, bz] of buttons) button = Math.max(button, Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (2 * 0.017 ** 2)))
		for (const [x0, z0, x1, z1] of folds) {
			const dx = x1 - x0
			const dz = z1 - z0
			const u = THREE.MathUtils.clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
			fold = Math.max(fold, Math.exp(-((x - x0 - dx * u) ** 2 + (z - z0 - dz * u) ** 2) / (2 * 0.008 ** 2)))
		}
		return Math.max(0.4 * button, 0.13 * fold) + 0.06 * button * fold
	}
	// Along each axis: flat across the middle, then a quarter turn over the edge.
	const edge = (u: number, half: number): [number, number] => {
		const a = Math.abs(u)
		if (a <= 0.84) return [(u / 0.84) * 0.87 * half, 1 - 0.07 * (a / 0.84) ** 2]
		const phi = ((a - 0.84) / 0.16) * (Math.PI / 2)
		return [Math.sign(u) * half * (0.87 + 0.13 * Math.sin(phi)), 0.93 * Math.max(0, Math.cos(phi)) ** 0.8]
	}
	const nx = 76
	const nz = 54
	const positions: number[] = []
	const indices: number[] = []
	for (let j = 0; j <= nz; j++) {
		const [z, wz] = edge((j / nz) * 2 - 1, HALF_DEPTH)
		for (let i = 0; i <= nx; i++) {
			const [x, wx] = edge((i / nx) * 2 - 1, HALF_WIDTH)
			positions.push(x, CUSHION * wx * wz * (1 - pull(x, z)), z)
		}
	}
	for (let j = 0; j < nz; j++) {
		for (let i = 0; i < nx; i++) {
			const a = j * (nx + 1) + i
			indices.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2)
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setIndex(indices)
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	geometry.computeVertexNormals()
	return { geometry, height: (x, z) => CUSHION * (1 - 0.07 * ((x / (0.87 * HALF_WIDTH)) ** 2 + (z / (0.87 * HALF_DEPTH)) ** 2)) * (1 - pull(x, z)) }
}

export function buildBench(group: THREE.Group, m: Materials): void {
	const bench = new THREE.Group()
	bench.position.set(0, 0, BENCH_Z)
	group.add(bench)
	const rect = (hx: number, hz: number) => [v2(-hx, -hz), v2(hx, -hz), v2(hx, hz), v2(-hx, hz)]
	const top = SEAT_HEIGHT - CUSHION

	// Legs, the lower frame, the dark gap where the lifting mechanism sits, and the frame under the cushion.
	const brass = new Batch()
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			const leg = post(stepped([[0.3, 0.014, 0.027, 0.0175]], 0.002), 0.004)
			leg.translate(sx * 0.236, 0, sz * 0.146)
			part(bench, leg, m.ebony)
			brass.rod(v3(sx * 0.236, 0, sz * 0.146), v3(sx * 0.236, 0.014, sz * 0.146), 0.013, 0.016, 16, false, true)
		}
	}
	part(bench, slab(rect(0.266, 0.176), 0.292, 0.372, { radius: 0.005 }), m.ebony)
	part(bench, slab(rect(0.243, 0.153), 0.37, top - 0.03, {}), m.dark)
	part(bench, slab(rect(HALF_WIDTH - 0.004, HALF_DEPTH - 0.004), top - 0.031, top + 0.001, { radius: 0.006 }), m.ebony)

	// The knobs that raise and lower the seat, one each side, on a nickel spindle.
	const knob = new THREE.LatheGeometry([v2(0.0001, 0), v2(0.017, 0), v2(0.019, 0.006), v2(0.036, 0.008), v2(0.041, 0.011), v2(0.043, 0.016), v2(0.043, 0.026), v2(0.041, 0.031), v2(0.036, 0.034), v2(0.012, 0.036), v2(0.0001, 0.036)], 40)
	const knobs = new Batch()
	for (const side of [-1, 1]) {
		knobs.add(knob, place(side * 0.272, 0.332, 0, 1, 1, 1, new THREE.Euler(0, 0, (-side * Math.PI) / 2)))
		brass.rod(v3(side * 0.264, 0.332, 0), v3(side * 0.273, 0.332, 0), 0.011, 0.011, 16)
		brass.rod(v3(side * 0.3075, 0.332, 0), v3(side * 0.3105, 0.332, 0), 0.008, 0.006, 16, false, true)
	}
	part(bench, knobs.build(), m.ebony)
	part(bench, brass.build(), m.nickel)

	// The cushion and its buttons.
	const buttons: [number, number][] = []
	for (const z of [-0.088, 0, 0.088]) {
		const count = z === 0 ? 3 : 4
		for (let i = 0; i < count; i++) buttons.push([(i - (count - 1) / 2) * 0.124, z])
	}
	const seat = cushion(buttons)
	seat.geometry.translate(0, top, 0)
	part(bench, seat.geometry, m.leather)
	const studs = new Batch()
	const stud = new THREE.SphereGeometry(0.0095, 14, 8)
	for (const [x, z] of buttons) studs.add(stud, place(x, top + seat.height(x, z) - 0.0005, z, 1, 0.55, 1))
	part(bench, studs.build(), m.leather)
}
