// The music desk: a shelf across the case behind the fallboard, on two slide rails, with the desk
// panel raised on it and the score standing on the shelf against the panel.
import * as THREE from 'three'
import { tag } from '../kit'
import * as L from './layout'
import type { Materials } from './materials'
import { Batch, part, place, roundCorners, roundRect, slab, spline, sweep, v2, v3 } from './shape'
import { PAGE_HEIGHT, PAGE_WIDTH, scoreTexture } from './score'

const SHELF_TOP = 0.976
const SHELF_FRONT = -0.204
const SHELF_BACK = -0.3
/** Where the foot of the panel stands, and how far it leans back from upright. */
const HINGE_Z = -0.264
const LEAN = THREE.MathUtils.degToRad(19)

export interface Desk {
	sheet: THREE.Object3D
	keySpot: THREE.Object3D
}

export function buildDesk(group: THREE.Group, m: Materials): Desk {
	const inner = L.HALF - 0.067
	const rect = (x0: number, x1: number, z0: number, z1: number) => [v2(x0, z0), v2(x1, z0), v2(x1, z1), v2(x0, z1)]

	// Shelf, with the bead along its front edge that stops the pages sliding off.
	part(group, slab(rect(-inner + 0.004, inner - 0.004, SHELF_BACK, SHELF_FRONT), SHELF_TOP - 0.032, SHELF_TOP, { radius: 0.004 }), m.ebony)
	part(group, sweep([v3(-inner + 0.012, 0, SHELF_FRONT - 0.007), v3(inner - 0.012, 0, SHELF_FRONT - 0.007)], roundRect(-0.005, SHELF_TOP - 0.002, 0.005, SHELF_TOP + 0.0065, 0.004, 3)), m.ebony)
	// Slide rails along the inside of the arms, and the ledges they run on.
	for (const side of [-1, 1]) {
		const x0 = side * (inner - 0.004)
		const x1 = side * (inner - 0.05)
		part(group, slab(rect(Math.min(x0, x1), Math.max(x0, x1), -0.56, SHELF_BACK + 0.004), SHELF_TOP - 0.024, SHELF_TOP - 0.004, { radius: 0.004 }), m.ebony)
		const y0 = side * inner
		const y1 = side * (inner - 0.02)
		part(group, slab(rect(Math.min(y0, y1), Math.max(y0, y1), -0.6, -0.215), SHELF_TOP - 0.05, SHELF_TOP - 0.024, {}), m.satin)
	}

	// The panel: waisted sides, flared top corners and a gently arched top edge.
	const panel = new THREE.Group()
	panel.position.set(0, SHELF_TOP, HINGE_Z)
	panel.rotation.x = -LEAN
	group.add(panel)
	const side = spline(
		[v2(0.41, 0), v2(0.404, 0.05), v2(0.388, 0.11), v2(0.384, 0.165), v2(0.396, 0.215), v2(0.426, 0.258), v2(0.447, 0.283)],
		22,
	)
	const arch: THREE.Vector2[] = []
	for (let i = 1; i < 24; i++) {
		const u = 1 - i / 12
		arch.push(v2(0.447 * u, 0.283 + 0.019 * (1 - u * u)))
	}
	const outline = roundCorners([...side, ...arch, ...side.map((p) => v2(-p.x, p.y)).reverse()], [0.004, ...Array(side.length - 2).fill(0), 0.006, ...Array(arch.length).fill(0), 0.006, ...Array(side.length - 2).fill(0), 0.004], 3)
	const board = slab(outline, 0, 0.011, { radius: 0.0035, segments: 3, crease: 1.2 })
	board.rotateX(-Math.PI / 2)
	part(panel, board, m.ebony)

	// Brass hinges at the foot of the panel, and the prop behind that holds it up.
	const brass = new Batch()
	const box = new THREE.BoxGeometry(1, 1, 1)
	for (const x of [-0.3, 0, 0.3]) {
		brass.rod(v3(x - 0.022, SHELF_TOP + 0.001, HINGE_Z - 0.0135), v3(x + 0.022, SHELF_TOP + 0.001, HINGE_Z - 0.0135), 0.003, 0.003, 10, true, true)
		brass.add(box, place(x, SHELF_TOP + 0.0006, HINGE_Z - 0.024, 0.044, 0.0014, 0.018))
	}
	part(group, brass.build(), m.brass)
	const reach = 0.2
	const hold = v3(0, SHELF_TOP + reach * Math.cos(LEAN), HINGE_Z - 0.011 - reach * Math.sin(LEAN))
	part(group, sweep([v3(0, SHELF_TOP - 0.012, -0.455), hold], roundRect(-0.012, -0.004, 0.012, 0.004, 0.002, 2)), m.ebony)
	// The notched rack the prop stands in, running back from the middle of the shelf.
	part(group, slab(rect(-0.02, 0.02, -0.475, SHELF_BACK + 0.004), SHELF_TOP - 0.026, SHELF_TOP - 0.012, { radius: 0.003 }), m.ebony)

	// The score: a folded copy a few leaves thick, leaning on the panel with its foot on the shelf.
	const sheet = tag(new THREE.Group(), 'sheet')
	sheet.position.set(0, 0.0015, 0.0145)
	sheet.rotation.x = -0.036
	panel.add(sheet)
	const paper = new THREE.MeshStandardMaterial({ color: 0xe9e3d2, roughness: 0.9 })
	const leaves = new THREE.Mesh(new THREE.BoxGeometry(PAGE_WIDTH, PAGE_HEIGHT, 0.0022), paper)
	leaves.position.set(0, PAGE_HEIGHT / 2, -0.0012)
	const page = new THREE.Mesh(new THREE.PlaneGeometry(PAGE_WIDTH, PAGE_HEIGHT), new THREE.MeshStandardMaterial({ map: scoreTexture(), roughness: 0.85 }))
	page.position.set(0, PAGE_HEIGHT / 2, 0)
	sheet.add(leaves, page)

	// A place on the shelf, to the right of the score, where a small thing can lie.
	const keySpot = new THREE.Object3D()
	keySpot.position.set(0.26, SHELF_TOP, (SHELF_FRONT + HINGE_Z) / 2 - 0.004)
	group.add(keySpot)

	return { sheet, keySpot }
}
