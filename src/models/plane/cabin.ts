// The cabin: floor, headliner, seats, the instrument panel under its glareshield, the yokes,
// pedestal, pedals and door trim; and the small fittings on the outside of the fuselage.
import * as THREE from 'three'
import { RoundedBoxGeometry } from '../kit'
import { D, NOSE, WING, materials, painted, part, printedOn, wingPoint, type Swatch } from './frame'
import { body } from './fuselage'
import { drawPanel, drawPedestal, PANEL_ART, PANEL_SPOTS, PEDESTAL_ART } from './panel'
import { loft, mesh, rod, streamline, tube, v3 } from './shape'

/** The instrument panel's face: 0.98 m wide, and the seats either side of the centreline. */
const PANEL = { z: 0.86, top: 1.1, bottom: 0.7, half: 0.49 }
const SEAT_X = 0.255
/** How far behind the panel the yoke's hub rests. */
const YOKE_REST = 0.23

export interface Cabin {
	/** Left then right. `position.z` slides them and `rotation.z` turns them. */
	yokes: THREE.Group[]
	yokeZ: number
	pilotEye: THREE.Vector3
	headsetSpot: THREE.Object3D
	keySpot: THREE.Object3D
}

/** The cabin floor's height at station z. */
const floor = (z: number) => body.bottom(z) + 0.055

/** A panel pixel in the airframe frame. */
const onPanel = ([px, py]: number[], out = 0) => v3(PANEL.half - (px / PANEL_ART.width) * 2 * PANEL.half, PANEL.top - (py / PANEL_ART.height) * (PANEL.top - PANEL.bottom), PANEL.z - out)

/** A sheet through rows of points, facing `towards`. */
function sheet(rows: THREE.Vector3[][], towards: THREE.Vector3): THREE.BufferGeometry {
	// Judge the facing in the middle of the sheet, where a rolled edge cannot mislead.
	const k = Math.floor((rows.length - 1) / 2)
	const normal = rows[k][1].clone().sub(rows[k][0]).cross(rows[k + 1][0].clone().sub(rows[k][0]))
	return loft(rows, { closed: false, flip: normal.dot(towards) < 0 })
}

function seat(parent: THREE.Object3D, x: number, z: number, width: number, headrests: number[]): void {
	const y = floor(z + 0.2)
	const soft = (w: number, h: number, d: number, at: THREE.Vector3, tilt: number, swatch: Swatch, r = 0.045) => part(parent, new RoundedBoxGeometry(w, h, d, 2, r), swatch, at, [tilt, 0, 0])
	soft(width, 0.12, 0.47, v3(x, y + 0.2, z + 0.235), -0.07, 'leather')
	soft(width - 0.02, 0.6, 0.1, v3(x, y + 0.53, z - 0.03), -0.2, 'leather')
	// Darker inserts where you sit, and the frame underneath.
	for (const hx of headrests) {
		part(parent, new RoundedBoxGeometry(0.3, 0.02, 0.36, 1, 0.008), 'leatherDark', v3(x + hx, y + 0.256, z + 0.24), [-0.07, 0, 0])
		part(parent, new RoundedBoxGeometry(0.3, 0.42, 0.02, 1, 0.008), 'leatherDark', v3(x + hx, y + 0.5, z + 0.018), [-0.2, 0, 0])
		soft(0.25, 0.17, 0.09, v3(x + hx, y + 0.92, z - 0.115), -0.12, 'leatherDark', 0.04)
		for (const dx of [-0.05, 0.05]) part(parent, rod(v3(x + hx + dx, y + 0.78, z - 0.085), v3(x + hx + dx, y + 0.86, z - 0.105), 0.006, 6), 'chrome')
	}
	// The frame and rails stay inboard, where the floor is flat.
	const reach = Math.min(width / 2 - 0.1, 0.36 - Math.abs(x))
	part(parent, new THREE.BoxGeometry(2 * reach + 0.03, 0.09, 0.34), 'grey', v3(x, y + 0.095, z + 0.22))
	for (const dx of [-1, 1]) part(parent, new THREE.BoxGeometry(0.025, 0.05, 0.6), 'alu', v3(x + dx * reach, y + 0.027, z + 0.25))
}

function yoke(parent: THREE.Object3D, at: THREE.Vector3): THREE.Group {
	const group = new THREE.Group()
	group.position.copy(at)
	group.userData.dynamic = true
	parent.add(group)
	const add = (geometry: THREE.BufferGeometry, swatch: Swatch) => part(group, geometry, swatch)
	// The shaft runs on into the panel so that it never pulls out of it.
	add(rod(v3(0, 0, 0.01), v3(0, 0, YOKE_REST + 0.12), 0.013, 14), 'chrome')
	add(rod(v3(0, 0, 0.0), v3(0, 0, 0.045), 0.02, 14, 0.015), 'black')
	add(new RoundedBoxGeometry(0.1, 0.055, 0.035, 1, 0.012), 'black')
	// Ram's-horn handle: two grips joined underneath.
	const path = [[0.148, 0.09], [0.156, 0.03], [0.146, -0.028], [0.1, -0.05], [0.05, -0.024], [0, -0.012], [-0.05, -0.024], [-0.1, -0.05], [-0.146, -0.028], [-0.156, 0.03], [-0.148, 0.09]].map(([x, y]) => v3(x, y, -0.012))
	const grip = (t: number) => 0.0115 + 0.006 * Math.min(1, Math.abs(t - 0.5) * 2 > 0.52 ? 1 : 0)
	add(tube(path, grip, 14, 44), 'black')
	add(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 10), 'red').position.set(0.148, 0.103, -0.012)
	return group
}

export function buildCabin(airframe: THREE.Group, doorFrame: THREE.Group): Cabin {
	const m = materials()
	const pen = (m.atlas.image as HTMLCanvasElement).getContext('2d')!
	drawPanel(pen)
	drawPedestal(pen)
	m.atlas.needsUpdate = true

	const box = (w: number, h: number, d: number, at: THREE.Vector3, swatch: Swatch, r = 0, tilt = 0) =>
		part(airframe, r > 0 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), swatch, at, [tilt, 0, 0])

	// Floor, from the firewall to the baggage bulkhead.
	const BULKHEAD = -1.72
	const floorRows: THREE.Vector3[][] = []
	for (let i = 0; i <= 16; i++) {
		const z = NOSE.firewall + ((BULKHEAD - NOSE.firewall) * i) / 16
		const y = floor(z)
		const half = body.side(z, y, 0.028)
		floorRows.push([-1, -0.5, 0, 0.5, 1].map((t) => v3(t * half, y, z)))
	}
	part(airframe, sheet(floorRows, v3(0, 1, 0)), 'carpet')
	const wall = new THREE.Shape(Array.from({ length: 48 }, (_, j) => {
		const p = body.ring(BULKHEAD, (j / 48) * Math.PI * 2, 0.029)
		return new THREE.Vector2(p.x, p.y)
	}))
	part(airframe, new THREE.ShapeGeometry(wall), 'liner', v3(0, 0, BULKHEAD))

	// Headliner under the wing's centre section, closed off at the windscreen and at the rear window.
	const ceiling = (z: number) => wingPoint(0.5, (WING.leZ - z) / WING.chord, false).y - 0.018
	const roofRows: THREE.Vector3[][] = []
	for (let i = 0; i <= 8; i++) {
		const z = 0.8 + ((-0.6 - 0.8) * i) / 8
		const y = ceiling(Math.min(z, 0.78))
		const half = body.side(z, y, 0.026)
		roofRows.push([-1, -0.5, 0, 0.5, 1].map((t) => v3(t * half, y, z)))
	}
	part(airframe, sheet(roofRows, v3(0, -1, 0)), 'liner')
	for (const [row, towards] of [[roofRows[0], 1], [roofRows[8], -1]] as const) {
		const z = row[0].z
		const up = row.map((p) => v3(p.x, Math.min(body.top(z, 0.026), p.y + 0.2), z))
		part(airframe, sheet([row, up], v3(0, 0, towards)), 'liner')
	}

	// Glareshield: the deck under the windscreen, with a padded lip over the top of the panel.
	const deckY = (z: number) => {
		const [z0, y0] = D(0.8, 1.4)
		const [z1, y1] = D(1.21, 1.585)
		return z <= z0 ? y0 + 0.008 : y0 + 0.008 + ((y1 - y0 - 0.02) * (z - z0)) / (z1 - z0)
	}
	const deckRows: THREE.Vector3[][] = []
	const lip = PANEL.z - 0.075
	for (const [z, drop] of [[lip + 0.004, 0.04], [lip, 0.022], [lip + 0.008, 0.006], [lip + 0.022, 0], [0.92, 0], [1.02, 0], [1.12, 0], [1.22, 0], [1.3, 0], [1.365, 0]]) {
		const y = deckY(z) - drop + (z < 0.92 ? 0.012 : 0)
		const half = body.side(z, y, 0.026)
		deckRows.push([-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((t) => v3(t * half, y + 0.012 * (1 - t * t), z)))
	}
	part(airframe, sheet(deckRows, v3(0, 1, 0)), 'glare')

	// Instrument panel, and a lower edge rolled under it.
	const face = new THREE.PlaneGeometry(2 * PANEL.half, PANEL.top - PANEL.bottom)
	face.rotateY(Math.PI)
	mesh(airframe, printedOn(face, 0, 0, PANEL_ART.width, PANEL_ART.height), m.parts, v3(0, (PANEL.top + PANEL.bottom) / 2, PANEL.z))
	box(2 * PANEL.half, 0.03, 0.05, v3(0, PANEL.bottom - 0.012, PANEL.z + 0.02), 'grey', 0.012)
	// Above the panel, under the glareshield's lip.
	box(2 * PANEL.half, 0.05, 0.01, v3(0, PANEL.top + 0.02, PANEL.z + 0.004), 'glare')

	// Solid controls on the panel: ignition switch, throttle, mixture, flap lever, cabin air knobs.
	const out = (spot: number[], length: number, radius: number, swatch: Swatch, sides = 16) => part(airframe, rod(onPanel(spot), onPanel(spot, length), radius, sides), swatch)
	out(PANEL_SPOTS.key, 0.012, 0.014, 'steel', 20)
	out(PANEL_SPOTS.key, 0.016, 0.009, 'stainless', 14)
	box(0.002, 0.006, 0.004, onPanel(PANEL_SPOTS.key, 0.017), 'matte')
	const keySpot = new THREE.Object3D()
	keySpot.position.copy(onPanel(PANEL_SPOTS.key, 0.016))
	keySpot.rotation.y = Math.PI
	airframe.add(keySpot)
	out(PANEL_SPOTS.throttle, 0.07, 0.005, 'chrome', 8)
	part(airframe, rod(onPanel(PANEL_SPOTS.throttle, 0.07), onPanel(PANEL_SPOTS.throttle, 0.1), 0.019, 20, 0.021), 'black')
	out(PANEL_SPOTS.throttle, 0.01, 0.011, 'steel', 12)
	out(PANEL_SPOTS.mixture, 0.085, 0.005, 'chrome', 8)
	part(airframe, rod(onPanel(PANEL_SPOTS.mixture, 0.085), onPanel(PANEL_SPOTS.mixture, 0.112), 0.017, 8, 0.019), 'red')
	out(PANEL_SPOTS.mixture, 0.01, 0.011, 'steel', 12)
	const flap = onPanel([PANEL_SPOTS.flaps[0], PANEL_SPOTS.flaps[1] - 30])
	part(airframe, rod(flap, flap.clone().add(v3(0, 0, -0.03)), 0.004, 8), 'steel')
	box(0.012, 0.03, 0.022, flap.clone().add(v3(0, 0, -0.04)), 'white', 0.004)
	for (const spot of PANEL_SPOTS.heat) {
		out(spot, 0.03, 0.004, 'chrome', 8)
		part(airframe, rod(onPanel(spot, 0.03), onPanel(spot, 0.045), 0.012, 14), 'black')
	}

	// Yokes.
	const yokeZ = PANEL.z - YOKE_REST
	const yokes = PANEL_SPOTS.yokes.map((spot) => yoke(airframe, onPanel(spot, YOKE_REST)))

	// Pedestal below the middle of the panel: trim wheel on its left, the placard on its sloping face, and the fuel selector on the floor behind it.
	const base = floor(0.74)
	const slope: THREE.Vector3[][] = [-0.085, 0.085].map((x) => [v3(x, PANEL.bottom, PANEL.z), v3(x, PANEL.bottom - 0.02, PANEL.z - 0.03), v3(x, base, PANEL.z - 0.22), v3(x, base, PANEL.z + 0.02), v3(x, PANEL.bottom, PANEL.z + 0.02)])
	part(airframe, loft(slope, { capStart: true, capEnd: true }), 'black')
	const placard = new THREE.PlaneGeometry(0.15, 0.3)
	const drop = Math.atan2(0.19, PANEL.bottom - 0.02 - base)
	placard.rotateX(-drop)
	placard.rotateY(Math.PI)
	mesh(airframe, printedOn(placard, PEDESTAL_ART.x, PEDESTAL_ART.y, PEDESTAL_ART.width, PEDESTAL_ART.height), m.parts, v3(0, (PANEL.bottom - 0.02 + base) / 2 + 0.012, PANEL.z - 0.127))
	const wheel = new THREE.CylinderGeometry(0.075, 0.075, 0.016, 28)
	wheel.rotateZ(Math.PI / 2)
	part(airframe, wheel, 'matte', v3(0.03, PANEL.bottom - 0.09, PANEL.z - 0.055))
	const selector = v3(0, (PANEL.bottom - 0.02 + base) / 2 - 0.068, PANEL.z - 0.165)
	part(airframe, rod(selector, selector.clone().add(v3(0, 0.012, -0.022)), 0.022, 16), 'red')
	part(airframe, new THREE.BoxGeometry(0.014, 0.06, 0.012), 'red', selector.clone().add(v3(0, 0.03, -0.035)), [-drop, 0, 0])

	// Rudder pedals in each footwell.
	for (const sx of [1, -1]) {
		for (const dx of [-0.085, 0.085]) {
			const x = sx * SEAT_X + dx
			box(0.085, 0.11, 0.012, v3(x, floor(1.12) + 0.12, 1.12), 'alu', 0, -0.35)
			part(airframe, rod(v3(x, floor(1.12) + 0.07, 1.14), v3(x, floor(1.2) + 0.005, 1.2), 0.008, 6), 'steel')
		}
	}

	// Seats: two in front, and the rear bench.
	seat(airframe, SEAT_X, 0.08, 0.45, [0])
	seat(airframe, -SEAT_X, 0.08, 0.45, [0])
	seat(airframe, 0, -0.74, 0.9, [SEAT_X - 0.03, -SEAT_X + 0.03])
	const eyeZ = 0.2
	const pilotEye = v3(SEAT_X, floor(0.28) + 0.26 + 0.75, eyeZ)

	// Compass at the top of the windscreen.
	box(0.07, 0.05, 0.05, v3(0, 1.47, 0.8), 'black', 0.012)
	box(0.045, 0.02, 0.003, v3(0, 1.468, 0.774), 'cream')
	part(airframe, rod(v3(0, 1.495, 0.8), v3(0, 1.53, 0.79), 0.006, 6), 'black')

	// A hook on the post between the windscreen and the pilot's door, for the headset.
	const post = v3(body.side(0.572, 1.38, 0.03) - 0.008, 1.38, 0.572)
	part(airframe, tube([post, post.clone().add(v3(-0.03, 0, 0)), post.clone().add(v3(-0.045, -0.012, 0)), post.clone().add(v3(-0.045, -0.03, 0)), post.clone().add(v3(-0.03, -0.04, 0))], 0.004, 8, 14), 'chrome')
	box(0.006, 0.04, 0.03, post.clone().add(v3(-0.002, 0, 0)), 'alu')
	const headsetSpot = new THREE.Object3D()
	headsetSpot.position.copy(post).add(v3(-0.04, -0.034, 0))
	airframe.add(headsetSpot)

	// Door trim, inside and out: armrest, inside handle, map pocket, window latch, and the outside handle.
	for (const [frame, sign] of [[doorFrame, 1], [airframe, -1]] as const) {
		const wallX = (z: number, y: number) => sign * (body.side(z, y, 0.03) - 0.002)
		const on = (geometry: THREE.BufferGeometry, swatch: Swatch, at: THREE.Vector3, rotation?: [number, number, number]) => part(frame, geometry, swatch, at, rotation)
		on(new RoundedBoxGeometry(0.06, 0.05, 0.34, 1, 0.016), 'leatherDark', v3(wallX(0.2, 0.84) - sign * 0.024, 0.84, 0.2))
		on(new RoundedBoxGeometry(0.012, 0.16, 0.42, 1, 0.005), 'trim', v3(wallX(0.2, 0.62) - sign * 0.006, 0.62, 0.2))
		on(new RoundedBoxGeometry(0.014, 0.022, 0.1, 1, 0.005), 'chrome', v3(wallX(0.36, 0.95) - sign * 0.014, 0.95, 0.36))
		on(new THREE.BoxGeometry(0.004, 0.05, 0.13), 'black', v3(wallX(0.36, 0.95) - sign * 0.003, 0.95, 0.36))
		on(new RoundedBoxGeometry(0.014, 0.014, 0.05, 1, 0.004), 'black', v3(wallX(0.1, 1.085) - sign * 0.012, 1.085, 0.1))
		const [hz, hy] = D(-0.11, 1.215)
		const skinX = sign * (body.side(hz, hy) + 0.001)
		on(new THREE.BoxGeometry(0.003, 0.04, 0.13), 'black', v3(skinX, hy, hz))
		on(new RoundedBoxGeometry(0.01, 0.018, 0.1, 1, 0.004), 'chrome', v3(skinX + sign * 0.006, hy, hz - 0.008))
	}
	// Baggage door lock, and the static port ahead of the pilot's door.
	const [lz, ly] = D(-1.28, 0.92)
	part(airframe, new THREE.CylinderGeometry(0.012, 0.012, 0.004, 14), 'chrome', v3(body.side(lz, ly) + 0.001, ly, lz), [0, 0, Math.PI / 2])
	const [sz, sy] = D(1.13, 1.14)
	part(airframe, new THREE.CylinderGeometry(0.014, 0.014, 0.003, 16), 'alu', v3(body.side(sz, sy) + 0.0005, sy, sz), [0, 0, Math.PI / 2])

	// Aerials: two raked communication blades on the cabin roof, the GPS puck between them, the
	// emergency beacon's whip on the tail cone, and the transponder's fin under the belly.
	for (const x of [0.2, -0.2]) {
		const foot = v3(x, body.top(-0.42) - 0.012, -0.42)
		painted(airframe, streamline(foot, foot.clone().add(v3(0, 0.05, -0.04)), 0.07, 0.014, v3(0, 0, 1), 1, 12))
		painted(airframe, rod(foot.clone().add(v3(0, 0.04, -0.035)), foot.clone().add(v3(0, 0.34, -0.3)), 0.006, 8, 0.003))
	}
	const puck = new THREE.SphereGeometry(0.05, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)
	puck.scale(1, 0.4, 1.25)
	painted(airframe, puck, v3(0, body.top(-0.1) - 0.003, -0.1))
	const whip = v3(0.06, body.top(-2.05) - 0.01, -2.05)
	part(airframe, rod(whip, whip.clone().add(v3(0, 0.03, 0)), 0.009, 10), 'black')
	part(airframe, rod(whip.clone().add(v3(0, 0.03, 0)), whip.clone().add(v3(0, 0.3, -0.14)), 0.003, 6, 0.002), 'stainless')
	const fin = v3(0, body.bottom(-0.85) + 0.006, -0.85)
	painted(airframe, streamline(fin, fin.clone().add(v3(0, -0.06, -0.025)), 0.07, 0.008, v3(0, 0, 1), 1, 10))

	return { yokes, yokeZ, pilotEye, headsetSpot, keySpot }
}
