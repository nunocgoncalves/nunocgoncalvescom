// What stands around the players and the mixer: the booth table, the PA stacks and the headphones.
// The table and the stacks are built in metres; the headphones in millimetres and scaled.
import * as THREE from 'three'
import { LoftGeometry, mat, tag } from '../kit'
import { Batch, INK, TAU, barrel, join, revolve, slab, swatch, tube, type Shared } from './parts'

export const TABLE = { top: 0.92, width: 1.9, depth: 0.74, thick: 0.04 }
/** Where the cables go down through the table top. */
export const GROMMETS = [-0.36, 0, 0.36].map((x) => ({ x, z: -0.27 }))

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)

export function buildTable(shared: Shared): THREE.Group {
	const group = new THREE.Group()
	const batch = new Batch()
	const laminate = mat.plastic(0x232326, 0.72)
	const { top, width, depth, thick } = TABLE
	const legX = width / 2 - 0.06
	const legZ = depth / 2 - 0.06

	batch.add(laminate, slab(width, thick, depth, 0.004), 0, top - thick, 0)
	// Aluminium edging round the top.
	for (const z of [-depth / 2, depth / 2]) batch.add(shared.silver, box(width + 0.004, thick - 0.012, 0.003), 0, top - thick / 2, z)
	for (const x of [-width / 2, width / 2]) batch.add(shared.silver, box(0.003, thick - 0.012, depth + 0.004), x, top - thick / 2, 0)
	// Frame: legs on levelling feet, aprons under the top, a low stretcher each end and one along the back.
	for (const x of [-legX, legX]) {
		for (const z of [-legZ, legZ]) {
			batch.add(shared.body, slab(0.05, top - thick - 0.03, 0.05, 0.005), x, 0.03, z)
			batch.add(shared.steel, new THREE.CylinderGeometry(0.008, 0.008, 0.03, 12), x, 0.018, z)
			batch.add(shared.rubber, new THREE.CylinderGeometry(0.024, 0.027, 0.012, 20), x, 0.006, z)
		}
		batch.add(shared.body, box(0.03, 0.07, legZ * 2 - 0.05), x, top - thick - 0.035, 0)
		batch.add(shared.body, box(0.03, 0.04, legZ * 2 - 0.05), x, 0.16, 0)
	}
	for (const z of [-legZ, legZ]) batch.add(shared.body, box(legX * 2 - 0.05, 0.07, 0.03), 0, top - thick - 0.035, z)
	batch.add(shared.body, box(legX * 2 - 0.05, 0.04, 0.03), 0, 0.16, -legZ)
	// The front of the booth, towards the crowd: three panels in an aluminium frame.
	const frontZ = -depth / 2 + 0.012
	for (const x of [-0.6, 0, 0.6]) batch.add(laminate, slab(0.592, 0.76, 0.014, 0.003), x, 0.09, frontZ)
	for (const y of [0.085, 0.853]) batch.add(shared.silver, box(1.8, 0.008, 0.02), 0, y, frontZ)
	// Cable grommets, and a power strip on the floor.
	for (const { x, z } of GROMMETS) {
		batch.add(shared.rubber, new THREE.TorusGeometry(0.032, 0.005, 8, 32).rotateX(Math.PI / 2), x, top + 0.001, z)
		batch.add(shared.pit, new THREE.CircleGeometry(0.031, 32).rotateX(-Math.PI / 2), x, top + 0.0012, z)
	}
	batch.add(shared.control, swatch(slab(0.42, 0.045, 0.06, 0.006), INK.lightGrey), 0, 0, -0.22)
	for (let i = 0; i < 6; i++) batch.add(shared.pit, new THREE.CircleGeometry(0.019, 20).rotateX(-Math.PI / 2), -0.15 + i * 0.06, 0.0455, -0.22)
	batch.into(group)
	return group
}

/** A loudspeaker driver facing -Z with its rim on z = 0: the parts that move, and the pressed steel rim. */
function driver(radius: number): { moving: THREE.BufferGeometry; rim: THREE.BufferGeometry; inner: number; outer: number } {
	const outer = radius * 0.885
	const inner = radius * 0.757
	const roll = (outer - inner) / 2
	const depth = radius * 0.36
	const cap = radius * 0.27
	const surround: number[][] = []
	for (let i = 0; i <= 6; i++) {
		const a = (i / 6) * Math.PI
		surround.push([inner + roll + roll * Math.cos(a), 0.003 + roll * 0.8 * Math.sin(a)])
	}
	const cone: number[][] = []
	for (let i = 0; i <= 4; i++) {
		const t = i / 4
		cone.push([inner - (inner - cap) * t, 0.003 - depth * t ** 0.86])
	}
	const dome: number[][] = []
	for (let i = 0; i <= 4; i++) {
		const a = (i / 4) * 1.1
		dome.push([(cap * 1.03 * Math.sin(1.1 - a)) / Math.sin(1.1), 0.003 - depth * 0.96 + cap * 0.55 * (1 - Math.cos(1.1 - a) / 1) * -1 + cap * 0.55])
	}
	const moving = join([swatch(revolve([surround], 48), INK.pit), swatch(revolve([cone], 48), INK.lightGrey), swatch(revolve([dome], 48), INK.black)])
	const rim = revolve(
		[
			[
				[radius, 0],
				[radius, 0.006],
				[radius - 0.004, 0.009],
				[outer + 0.004, 0.009],
				[outer, 0.005],
				[outer, 0],
			],
		],
		48,
	)
	for (const geometry of [moving, rim]) geometry.rotateX(-Math.PI / 2)
	return { moving, rim, inner, outer }
}

/** A constant-directivity horn facing -Z with its mouth on z = 0. */
function horn(w: number, h: number, depth: number): THREE.BufferGeometry {
	const sections: THREE.Vector3[][] = []
	for (let i = 0; i <= 6; i++) {
		const t = i / 6
		const flare = (1 - t) ** 2.2
		const a = 0.022 + (w / 2 - 0.022) * flare
		const b = 0.022 + (h / 2 - 0.022) * flare ** 1.5
		const n = 2 + 6 * flare
		const points: THREE.Vector3[] = []
		for (let j = 0; j < 40; j++) {
			const angle = -(j / 40) * TAU
			const c = Math.cos(angle)
			const s = Math.sin(angle)
			points.push(new THREE.Vector3(a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(s) * Math.abs(s) ** (2 / n), depth * t))
		}
		sections.push(points)
	}
	return new LoftGeometry(sections, { capEnd: true })
}

/** The front of a cabinet: four walls round a recessed baffle with openings for the drivers. */
function front(batch: Batch, cabinet: THREE.Material, w: number, h: number, y0: number, z: number, holes: THREE.Path[]): void {
	const wall = 0.024
	const deep = 0.12
	for (const x of [-w / 2 + wall / 2, w / 2 - wall / 2]) batch.add(cabinet, swatch(slab(wall, h, deep, 0.006), INK.soft), x, y0, z + deep / 2)
	for (const y of [y0, y0 + h - wall]) batch.add(cabinet, swatch(slab(w - wall * 1.5, wall, deep, 0.006), INK.soft), 0, y, z + deep / 2)
	const shape = new THREE.Shape()
	shape.moveTo(-w / 2 + 0.01, 0.01)
	shape.lineTo(w / 2 - 0.01, 0.01)
	shape.lineTo(w / 2 - 0.01, h - 0.01)
	shape.lineTo(-w / 2 + 0.01, h - 0.01)
	shape.closePath()
	shape.holes.push(...holes)
	batch.add(cabinet, swatch(new THREE.ShapeGeometry(shape, 24).rotateY(Math.PI), INK.soft), 0, y0, z + 0.022)
}

function circleHole(y: number, radius: number): THREE.Path {
	return new THREE.Path().absarc(0, y, radius, 0, TAU, false)
}

/**
 * One PA stack facing -Z: a double 18-inch subwoofer with a two-way top (15-inch and horn) on it.
 * Returns the stack and the mesh whose first morph target pushes the cones out.
 */
export function buildStack(shared: Shared): { group: THREE.Group; cones: THREE.Mesh } {
	const group = new THREE.Group()
	const batch = new Batch()
	const cabinet = shared.matte
	const paint = (geometry: THREE.BufferGeometry) => swatch(geometry, INK.soft)
	const moving: THREE.BufferGeometry[] = []
	const spots: { y: number; z: number; inner: number; outer: number; throw: number }[] = []
	const mount = (radius: number, y: number, z: number, excursion: number) => {
		const unit = driver(radius)
		batch.add(shared.body, unit.rim, 0, y, z)
		for (let i = 0; i < 8; i++) {
			const a = ((i + 0.5) / 8) * TAU
			batch.add(shared.steel, barrel(0.0055, 0.004, 8), Math.cos(a) * (radius - 0.013), y + Math.sin(a) * (radius - 0.013), z - 0.009)
		}
		moving.push(unit.moving.translate(0, y, z))
		spots.push({ y, z, inner: unit.inner, outer: unit.outer, throw: excursion })
	}
	const feet = (w: number, d: number, y: number, zc: number) => {
		for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) {
			for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) batch.add(shared.rubber, new THREE.CylinderGeometry(0.028, 0.03, 0.03, 20), x, y + 0.015, zc + z)
		}
	}
	const handle = (x: number, y: number, z: number) => {
		const side = Math.sign(x)
		batch.add(shared.body, slab(0.012, 0.13, 0.2, 0.004), x + side * 0.003, y - 0.065, z)
		batch.add(shared.pit, box(0.004, 0.085, 0.15), x + side * 0.0095, y, z)
		batch.add(shared.steel, new THREE.CylinderGeometry(0.009, 0.009, 0.15, 10).rotateX(Math.PI / 2), x + side * 0.012, y, z)
	}

	// Subwoofer.
	const sub = { w: 0.62, h: 1.12, d: 0.72, y: 0.03 }
	const subFront = -sub.d / 2
	feet(sub.w, sub.d, 0, 0)
	batch.add(cabinet, paint(slab(sub.w, sub.h, sub.d - 0.12, 0.01)), 0, sub.y, 0.06)
	front(batch, cabinet, sub.w, sub.h, sub.y, subFront, [circleHole(0.3, 0.212), circleHole(0.82, 0.212)].map((hole) => hole))
	mount(0.235, sub.y + 0.3, subFront + 0.022, 0.03)
	mount(0.235, sub.y + 0.82, subFront + 0.022, 0.03)
	for (const x of [-sub.w / 2, sub.w / 2]) handle(x, sub.y + 0.78, 0.08)
	// Amplifier plate on the back: heat sink, inputs, mains.
	const rear = sub.d / 2
	batch.add(shared.steel, slab(0.34, 0.46, 0.004, 0.001), 0, sub.y + 0.3, rear + 0.002)
	for (let i = 0; i < 12; i++) batch.add(shared.body, box(0.006, 0.2, 0.024), -0.11 + i * 0.02, sub.y + 0.43, rear + 0.016)
	for (const x of [-0.1, -0.04]) batch.add(shared.silver, barrel(0.012, 0.006, 20).rotateY(Math.PI), x, sub.y + 0.6, rear + 0.004)
	batch.add(shared.control, swatch(slab(0.036, 0.024, 0.006, 0.002), INK.blue), 0.1, sub.y + 0.59, rear + 0.004)
	batch.add(shared.control, swatch(new THREE.CylinderGeometry(0.011, 0.012, 0.014, 20).rotateX(Math.PI / 2), INK.black), 0.03, sub.y + 0.6, rear + 0.011)

	// Two-way top, on its feet on the subwoofer.
	const top = { w: 0.5, h: 0.79, d: 0.42, y: sub.y + sub.h + 0.03 }
	const topFront = subFront + 0.03
	feet(top.w, top.d, sub.y + sub.h, topFront + top.d / 2)
	const plan = new THREE.Shape()
	const back = top.d - 0.12
	plan.moveTo(-top.w / 2, 0)
	plan.lineTo(top.w / 2, 0)
	plan.lineTo(0.17, -back)
	plan.lineTo(-0.17, -back)
	plan.closePath()
	const body = new THREE.ExtrudeGeometry(plan, { depth: top.h - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelOffset: -0.006, bevelSegments: 2 })
	batch.add(cabinet, paint(body.rotateX(-Math.PI / 2)), 0, top.y + 0.006, topFront + 0.12)
	const mouth = new THREE.Path()
	mouth.moveTo(-0.15, 0.545)
	mouth.lineTo(0.15, 0.545)
	mouth.lineTo(0.15, 0.705)
	mouth.lineTo(-0.15, 0.705)
	mouth.closePath()
	front(batch, cabinet, top.w, top.h, top.y, topFront, [circleHole(0.27, 0.176), mouth])
	mount(0.195, top.y + 0.27, topFront + 0.022, 0.016)
	batch.add(shared.body, horn(0.32, 0.18, 0.1), 0, top.y + 0.625, topFront + 0.02)
	for (const x of [-top.w / 2, top.w / 2]) handle(x, top.y + 0.42, topFront + 0.06)
	batch.add(shared.steel, slab(0.2, 0.26, 0.004, 0.001), 0, top.y + 0.2, topFront + top.d + 0.002)
	batch.add(shared.silver, barrel(0.012, 0.006, 20).rotateY(Math.PI), 0, top.y + 0.33, topFront + top.d + 0.004)

	// Link lead from the subwoofer's amplifier up to the top.
	const topRear = topFront + top.d
	batch.add(shared.silver, barrel(0.0095, 0.045, 14).rotateY(Math.PI), -0.1, sub.y + 0.6, rear + 0.006)
	batch.add(shared.silver, barrel(0.0095, 0.045, 14).rotateY(Math.PI), 0, top.y + 0.33, topRear + 0.006)
	batch.add(
		shared.rubber,
		tube(
			[
				[-0.1, sub.y + 0.6, rear + 0.05],
				[-0.1, sub.y + 0.58, rear + 0.1],
				[-0.12, sub.y + 0.8, rear + 0.09],
				[-0.1, sub.y + 1.05, rear + 0.03],
				[-0.06, top.y + 0.1, topRear + 0.09],
				[-0.01, top.y + 0.3, topRear + 0.11],
				[0, top.y + 0.33, topRear + 0.05],
			],
			0.0035,
			60,
			8,
		),
	)

	// The cones as one mesh. Its morph target moves each cone out along -Z and stretches its surround.
	const geometry = join(moving)
	const position = geometry.getAttribute('position')
	const push = new Float32Array(position.count * 3)
	for (let i = 0; i < position.count; i++) {
		const spot = spots.reduce((best, s) => (Math.abs(s.y - position.getY(i)) < Math.abs(best.y - position.getY(i)) ? s : best))
		const r = Math.hypot(position.getX(i), position.getY(i) - spot.y)
		push[i * 3 + 2] = -spot.throw * THREE.MathUtils.clamp((spot.outer - r) / (spot.outer - spot.inner), 0, 1)
	}
	geometry.morphAttributes.position = [new THREE.BufferAttribute(push, 3)]
	geometry.morphTargetsRelative = true
	const cones = new THREE.Mesh(geometry, shared.matte)
	cones.userData.dynamic = true
	group.add(cones)

	batch.into(group)
	return { group, cones }
}

/** Closed-back DJ headphones lying on the table, resting on their yokes and the top of the headband. */
export function buildHeadphones(shared: Shared): THREE.Group {
	const outer = tag(new THREE.Group(), 'headphones')
	const group = new THREE.Group()
	group.scale.setScalar(0.001)
	const gloss: THREE.BufferGeometry[] = []
	const matte: THREE.BufferGeometry[] = []

	// Headband: a flat sprung band with a cushion under the crown. Worn upright, the cups hang at y = 0.
	const band: THREE.Vector3[][] = []
	const pad: THREE.Vector3[][] = []
	for (let i = 0; i <= 28; i++) {
		const a = -1.95 + (i / 28) * 3.9
		const centre = new THREE.Vector3(Math.sin(a) * 82, 36 + Math.cos(a) * 82, 0)
		const out = new THREE.Vector3(Math.sin(a), Math.cos(a), 0)
		const crown = Math.max(0, 1 - Math.abs(a) / 1.15)
		const ring = (wide: number, thick: number, shift: number) => {
			const points: THREE.Vector3[] = []
			for (let j = 0; j < 12; j++) {
				const t = (j / 12) * TAU
				points.push(
					centre
						.clone()
						.addScaledVector(out, Math.cos(t) * thick + shift)
						.add(new THREE.Vector3(0, 0, Math.sin(t) * wide)),
				)
			}
			return points
		}
		band.push(ring(15 - Math.abs(a) * 1.6, 2.4, 0))
		if (crown > 0) pad.push(ring(13.5, 1 + 4.2 * Math.sqrt(crown), -3.4 - 2.2 * Math.sqrt(crown)))
	}
	gloss.push(swatch(new LoftGeometry(band, { capStart: true, capEnd: true }), INK.black))
	matte.push(swatch(new LoftGeometry(pad, { capStart: true, capEnd: true }), INK.pit))

	for (const side of [-1, 1]) {
		const part: THREE.BufferGeometry[] = []
		const soft: THREE.BufferGeometry[] = []
		// Yoke: a hinge block on the band end and a fork round the cup.
		part.push(swatch(slab(9, 26, 22, 3).translate(0, 30, 0), INK.grey))
		part.push(swatch(new THREE.TorusGeometry(45, 3.4, 10, 28, Math.PI).rotateY(Math.PI / 2), INK.silver))
		for (const z of [-45, 45]) part.push(swatch(new THREE.CylinderGeometry(4.6, 4.6, 6, 16).rotateZ(Math.PI / 2).translate(0, 0, z), INK.grey))
		// Cup: housing with a turned plate on the outside, ear pad on the inside. Built pointing +Y, outside up.
		const cup = revolve(
			[
				[
					[40, -12],
					[41, -4],
					[40.5, 4],
					[37, 10.5],
					[31, 13.4],
				],
				[
					[31, 13.4],
					[30, 14.6],
					[0, 14.6],
				],
			],
			48,
		)
		const plate = revolve(
			[
				[
					[30, 14.6],
					[28.5, 15.6],
					[20, 15.9],
					[0, 15.9],
				],
			],
			48,
		)
		const cushion = new THREE.TorusGeometry(28, 12.5, 14, 40).rotateX(Math.PI / 2).scale(1, 0.8, 1).translate(0, -19, 0)
		const cloth = new THREE.CircleGeometry(20, 24).rotateX(Math.PI / 2).translate(0, -22, 0)
		for (const geometry of [cup, plate, cushion, cloth]) geometry.rotateZ(-Math.PI / 2)
		part.push(swatch(cup, INK.black), swatch(plate, INK.lightGrey))
		soft.push(swatch(cushion, INK.pit), swatch(cloth, INK.grey))
		for (const geometry of [...part, ...soft]) {
			if (side < 0) geometry.scale(-1, 1, 1)
			geometry.translate(side * 76, 0, 0)
		}
		gloss.push(...part.map((geometry) => (side < 0 ? flip(geometry) : geometry)))
		matte.push(...soft.map((geometry) => (side < 0 ? flip(geometry) : geometry)))
	}

	group.add(new THREE.Mesh(join(gloss), shared.control), new THREE.Mesh(join(matte), shared.matte))
	// Lay them down: the crown of the band and both yokes touch the table.
	group.rotation.x = -1.985
	group.position.y = 0.0489
	outer.add(group)

	// Coiled lead from the left cup to a jack plug lying on the table. Built lying down, y above the table.
	const lead: number[][] = [
		[-78, 65, 37],
		[-79, 71, 52],
		[-82, 61, 70],
		[-86, 31, 85],
		[-90, 10, 97],
	]
	const turns = 26
	for (let i = 0; i <= turns * 8; i++) {
		const t = i / (turns * 8)
		const a = t * turns * TAU
		lead.push([-92 - Math.sin(t * 2.2) * 34 + Math.cos(a) * 4.2, 5.8 + Math.sin(a) * 4.2, 106 + t * 140])
	}
	lead.push([-120, 3.4, 252], [-121, 3.6, 262])
	const wire = [
		swatch(tube(lead, 1.5, turns * 9 + 16, 5), INK.pit),
		swatch(barrel(3.5, 26, 12).rotateY(Math.PI), INK.black).translate(-121, 3.6, 262),
		swatch(barrel(1.7, 15, 10).rotateY(Math.PI), INK.silver).translate(-121, 3.6, 288),
	]
	const cable = new THREE.Mesh(join(wire), shared.control)
	cable.scale.setScalar(0.001)
	outer.add(cable)
	return outer
}

/** Turn a mirrored geometry's triangles the right way round again. */
function flip(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
	const flat = geometry.index ? geometry.toNonIndexed() : geometry
	for (const name of ['position', 'normal', 'uv']) {
		const attribute = flat.getAttribute(name)
		if (!attribute) continue
		const size = attribute.itemSize
		const array = attribute.array
		for (let i = 0; i < attribute.count; i += 3) {
			for (let k = 0; k < size; k++) {
				const a = (i + 1) * size + k
				const b = (i + 2) * size + k
				const swap = array[a]
				array[a] = array[b]
				array[b] = swap
			}
		}
	}
	return flat
}

/**
 * The leads behind the gear: audio from each player to its mixer channel, mains and network down
 * through the table to a power strip and a switch on the floor, and the master outputs to the stacks.
 * `rear` values are the Z of each rear panel; all in metres.
 */
export function buildCables(shared: Shared, at: { playerX: number; playerRear: number; mixerRear: number; stackX: number; stackRear: number }): THREE.Group {
	const group = new THREE.Group()
	const batch = new Batch()
	const T = TABLE.top
	const lead = (points: number[][], radius: number, ink: number) => batch.add(shared.matte, swatch(tube(points, radius, Math.max(24, points.length * 6), 6), ink))
	/** A plug in a rear-panel socket, sticking out towards -Z. */
	const plug = (x: number, y: number, z: number, radius: number, length: number, ink: number) => {
		batch.add(shared.control, swatch(barrel(radius, length, 14), ink), x, y, z)
		batch.add(shared.control, swatch(barrel(radius * 0.62, length * 0.35, 12), INK.pit), x, y, z - length)
	}
	const block = (x: number, y: number, z: number, w: number, h: number, d: number, ink: number) =>
		batch.add(shared.control, swatch(slab(w, h, d, Math.min(w, h) * 0.2).translate(0, -h / 2, -d / 2), ink), x, y, z)
	/** From a point behind a rear panel, over the table and down through a grommet to 0.2 m above the floor. */
	const down = (x: number, y: number, z: number, g: { x: number; z: number }, dx: number, dz: number) => {
		const gx = g.x + dx
		const gz = g.z + dz
		return [
			[x, y, z],
			[x + (gx - x) * 0.04, y - 0.006, z - 0.03],
			[x + (gx - x) * 0.45, T + 0.007, z + (gz - z) * 0.55],
			[gx + (x - gx) * 0.12, T + 0.009, gz + 0.035],
			[gx, T - 0.03, gz],
			[gx, 0.55, gz - 0.006],
			[gx, 0.24, gz + 0.01],
		]
	}
	const strip = (i: number) => -0.15 + i * 0.06
	const mains = (path: number[][], socket: number) => {
		const x = strip(socket)
		lead([...path, [x + (path[6][0] - x) * 0.4, 0.2, -0.235], [x, 0.14, -0.22], [x, 0.074, -0.22]], 0.0036, INK.pit)
		batch.add(shared.control, swatch(new THREE.CylinderGeometry(0.014, 0.019, 0.032, 20).translate(0, 0.061, -0.22), INK.black), x, 0, 0)
	}
	// A network switch on the floor beside the power strip.
	const hub = { x: 0.36, z: -0.2 }
	batch.add(shared.control, swatch(slab(0.15, 0.028, 0.085, 0.004), INK.grey), hub.x, 0, hub.z)
	const network = (path: number[][], port: number) => {
		const x = hub.x - 0.045 + port * 0.022
		const z = hub.z - 0.0425
		lead([...path, [x + (path[6][0] - x) * 0.5, 0.03, z - 0.09], [x, 0.014, z - 0.05], [x, 0.014, z - 0.02]], 0.0027, INK.blue)
		block(x, 0.021, z, 0.013, 0.012, 0.022, INK.blue)
	}
	lead(
		[
			[hub.x + 0.06, 0.014, hub.z + 0.045],
			[hub.x + 0.05, 0.01, hub.z + 0.09],
			[strip(4) + 0.06, 0.06, -0.15],
			[strip(4), 0.13, -0.21],
			[strip(4), 0.074, -0.22],
		],
		0.003,
		INK.pit,
	)
	batch.add(shared.control, swatch(new THREE.CylinderGeometry(0.014, 0.019, 0.032, 20).translate(0, 0.061, -0.22), INK.black), strip(4), 0, 0)

	const pr = at.playerRear
	const mr = at.mixerRear
	for (const side of [-1, 1]) {
		const px = side * at.playerX
		const g = GROMMETS[side + 1]
		// Audio: a red and a white phono lead from the player to LINE on channel 2 (left) or 3 (right).
		const channel = side < 0 ? -0.0442 : -0.0043
		;[
			[px + 0.0947, T + 0.053, INK.red],
			[px + 0.0815, T + 0.067, INK.white],
		].forEach(([sx, ey, ink], i) => {
			plug(sx, T + 0.0511, pr, 0.0055, 0.036, ink)
			plug(channel, ey, mr, 0.0055, 0.036, ink)
			const dir = Math.sign(channel - sx)
			lead(
				[
					[sx, T + 0.0511, pr - 0.04],
					[sx, T + 0.046, pr - 0.075],
					[sx + dir * 0.03, T + 0.012, pr - 0.11 - i * 0.006],
					[(sx + channel) / 2, T + 0.006, -0.3 + i * 0.008 + (side > 0 ? 0.03 : 0)],
					[channel - dir * 0.03, T + 0.012, mr - 0.13 + i * 0.006],
					[channel, ey - 0.006, mr - 0.08],
					[channel, ey, mr - 0.04],
				],
				0.0026,
				INK.grey,
			)
		})
		// Mains and network.
		block(px + 0.061, T + 0.028, pr, 0.03, 0.021, 0.04, INK.black)
		mains(down(px + 0.061, T + 0.018, pr - 0.04, g, -0.008 * side, 0.006), side < 0 ? 0 : 5)
		block(px + 0.0023, T + 0.059, pr + 0.004, 0.013, 0.012, 0.024, INK.blue)
		network(down(px + 0.0023, T + 0.053, pr - 0.02, g, 0.01 * side, -0.008), side < 0 ? 0 : 4)
	}
	// Mixer: mains, network, and the two master outputs.
	const centre = GROMMETS[1]
	block(0.1378, T + 0.031, mr, 0.03, 0.021, 0.04, INK.black)
	mains(down(0.1378, T + 0.021, mr - 0.04, centre, 0.014, 0.008), 2)
	block(-0.0834, T + 0.0275, mr + 0.003, 0.013, 0.012, 0.024, INK.blue)
	network(down(-0.0834, T + 0.0215, mr - 0.021, centre, -0.004, -0.014), 2)
	for (const side of [-1, 1]) {
		const x = side < 0 ? 0.0284 : 0.0542
		plug(x, T + 0.026, mr, 0.0095, 0.05, INK.silver)
		const sx = side * at.stackX - 0.04
		batch.add(shared.control, swatch(barrel(0.0095, 0.05, 14).rotateY(Math.PI), INK.silver), sx, 0.63, at.stackRear + 0.006)
		lead(
			[
				...down(x, T + 0.026, mr - 0.055, centre, side * 0.012, -0.004),
				[side * 0.1, 0.05, -0.2],
				[side * 0.24, 0.012, -0.1],
				[side * 0.45, 0.009, 0.08],
				[side * 0.74, 0.009, 0.3],
				[side * 0.84, 0.009, 0.47],
				[sx - side * 0.12, 0.009, 0.56],
				[sx, 0.03, at.stackRear + 0.19],
				[sx, 0.4, at.stackRear + 0.13],
				[sx, 0.6, at.stackRear + 0.1],
				[sx, 0.63, at.stackRear + 0.056],
			],
			0.0034,
			INK.pit,
		)
	}
	batch.into(group)
	return group
}
