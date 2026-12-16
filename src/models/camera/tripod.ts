// A carbon photo tripod with a ball head and a quick-release clamp, in millimetres.
// The origin is on the ground under the centre column.
import * as THREE from 'three'
import { RoundedBoxGeometry } from '../kit'
import type { Mats } from './materials'
import { BACK, LEFT, RAD, UP, bandDecal, decal, latheY, part, place, ribbed, tube } from './parts'
import type { Cells } from './parts'

/** The centre of the ball, which `setAim` turns the camera about. */
export const BALL_Y = 1398
/** The top of the quick-release plate, where the camera's base sits. */
export const PLATE_Y = 1465.5

const HINGE_Y = 1150
const SPLAY = 24 * RAD
const WEAVE = 20

/** A rubber grip ring around +Y, ribbed along its length. */
function grip(y0: number, y1: number, radius: number, ribs: number, depth = 0.8): THREE.BufferGeometry {
	return ribbed(y0, y1, radius, depth, ribs, { chamfer: 2, wall: 4 }).rotateX(-Math.PI / 2)
}

/** A knob with a ribbed rubber rim, standing on z = 0 and pointing along +Z. */
function knob(parent: THREE.Object3D, m: Mats, radius: number, length: number, ribs: number, position: [number, number, number], normal: THREE.Vector3): void {
	const group = new THREE.Group()
	place(group, position, normal, UP)
	parent.add(group)
	part(group, new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, 6, 20).rotateX(Math.PI / 2), m.dark, [0, 0, 2])
	part(group, ribbed(4, 4 + length, radius, radius * 0.09, ribs, { chamfer: 1.2, wall: radius * 0.6 }), m.rubber)
	part(group, new THREE.CircleGeometry(radius * 0.72, 28), m.dark, [0, 0, 4 + length - 0.3])
	part(group, new THREE.CircleGeometry(radius * 0.72, 28).rotateY(Math.PI), m.dark, [0, 0, 4.3])
}

/**
 * `base` takes the legs, column and the fixed base of the head; `pan` the body of the head, which
 * turns about the column; `tilt` the ball, its stem, the clamp and the plate.
 */
export function buildTripod(base: THREE.Object3D, pan: THREE.Object3D, tilt: THREE.Object3D, m: Mats, cells: Cells): void {
	// Three legs, the first pointing the way the lens does.
	for (let i = 0; i < 3; i++) {
		const angle = Math.PI / 2 + (i * Math.PI * 2) / 3
		const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle))
		const yaw = Math.atan2(out.x, out.z)

		const yoke = new THREE.Group()
		yoke.position.set(out.x * 33, HINGE_Y, out.z * 33)
		yoke.rotation.y = yaw
		base.add(yoke)
		part(yoke, new RoundedBoxGeometry(40, 26, 30, 2, 4), m.dark)
		part(yoke, new THREE.CylinderGeometry(3.4, 3.4, 43, 16).rotateZ(Math.PI / 2), m.dark, [0, 0, 7])

		const leg = new THREE.Group()
		leg.position.set(out.x * 40, HINGE_Y, out.z * 40)
		leg.rotation.set(-SPLAY, yaw, 0, 'YXZ')
		base.add(leg)
		part(
			leg,
			latheY([
				[-52, 14.2],
				[-50, 16.6],
				[-22, 16.6],
				[-10, 13],
				[6, 11.5],
				[10, 8],
				[10, 0],
			], 32),
			m.dark,
		)
		const sections: [number, number, number][] = [
			[14, -372, -40],
			[12.3, -690, -372],
			[10.6, -1000, -690],
			[9, -1238, -1000],
		]
		for (const [radius, y0, y1] of sections) part(leg, tube(radius, y0, y1, WEAVE, 24), m.carbon)
		// A twist lock at the foot of each section: a metal collar and a ribbed rubber sleeve.
		for (const [y, radius] of [
			[-372, 17.6],
			[-690, 15.8],
			[-1000, 14],
		]) {
			part(leg, grip(y - 22, y + 16, radius, 12), m.rubber)
			part(
				leg,
				latheY([
					[y + 14, radius - 1.4],
					[y + 21, radius - 1.4],
					[y + 22.5, radius - 3.2],
				], 28),
				m.dark,
			)
			part(
				leg,
				latheY([
					[y - 27, radius - 6],
					[y - 25.5, radius - 2],
					[y - 20, radius - 1.6],
				], 28),
				m.dark,
			)
		}
		// The rubber foot. Its round end touches the ground exactly.
		const end = -(HINGE_Y - 11) / Math.cos(SPLAY)
		const foot: [number, number][] = []
		for (let k = 0; k <= 7; k++) foot.push([end - 11 * Math.cos((k / 7) * 90 * RAD), 11 * Math.sin((k / 7) * 90 * RAD) + 0.001])
		foot.push([end + 8, 11.6], [end + 20, 10.6], [end + 22, 9.2])
		part(leg, latheY(foot, 24), m.rubber)
		// A foam sleeve on the two legs nearest the photographer.
		if (i > 0)
			part(
				leg,
				latheY([
					[-330, 14.2],
					[-327, 16.8],
					[-75, 16.8],
					[-72, 14.2],
				], 28),
				m.rubber,
			)
	}

	// The spider, the centre column with its lock, and the platform under the head.
	part(
		base,
		latheY([
			[1131, 14.6],
			[1134, 24],
			[1138, 26],
			[1160, 26],
			[1165, 23],
			[1167, 14.6],
		]),
		m.dark,
	)
	part(base, tube(14, 1012, 1340, WEAVE), m.carbon)
	part(base, grip(1170, 1200, 20.5, 14, 1), m.rubber)
	part(
		base,
		latheY([
			[1166, 18],
			[1172, 18],
			[1198, 18.4],
			[1204, 18.4],
			[1206, 14.6],
		]),
		m.dark,
	)
	part(
		base,
		latheY([
			[1000, 0.001],
			[1000, 5],
			[1004, 15],
			[1013, 15],
			[1014, 14.2],
		]),
		m.dark,
	)
	part(base, new THREE.TorusGeometry(6, 1.6, 8, 16, Math.PI * 1.5).rotateY(Math.PI / 2), m.dark, [0, 993, 0])
	part(
		base,
		latheY([
			[1332, 14.6],
			[1336, 17],
			[1340, 29],
			[1341, 30],
			[1346.5, 30],
			[1347.5, 29],
			[1348, 26.4],
			[1349, 27],
			[1355.6, 27],
			[1356.2, 26.4],
			[1356.2, 0],
		]),
		m.dark,
	)
	part(base, bandDecal(cells.scale, 27.06, 0, 4, 0, Math.PI * 2, 72), m.decal, [0, 1350.4, 0], UP, BACK)

	// The body of the ball head, which pans on the base.
	part(
		pan,
		latheY([
			[1356.6, 24.4],
			[1357.4, 25.6],
			[1400, 25.6],
			[1404.2, 24.4],
			[1406.2, 21.6],
			[1406.4, 18.2],
			[1404, 17.9],
			[1396, 19.4],
			[1388, 19.4],
		]),
		m.dark,
	)
	part(pan, decal(cells.white, 0.8, 3), m.decal, [0, 1359.4, -25.66], BACK, UP)
	knob(pan, m, 11.5, 15, 14, [24, 1383, 0], LEFT)
	knob(pan, m, 6.2, 9, 10, [-17, 1366, -17], new THREE.Vector3(-1, 0, -1).normalize())
	knob(pan, m, 5, 5, 8, [-24, 1388, 0], new THREE.Vector3(-1, 0, 0))

	// The ball and its stem, the clamp, and the plate screwed under the camera.
	part(tilt, new THREE.SphereGeometry(19, 40, 22), m.metal, [0, BALL_Y, 0])
	part(
		tilt,
		latheY([
			[1408, 6.4],
			[1418, 6.4],
			[1438, 8],
			[1443, 15],
			[1445, 18],
			[1449.4, 18],
		]),
		m.dark,
	)
	part(tilt, new RoundedBoxGeometry(58, 12.4, 44, 2, 2.4), m.dark, [0, 1455.2, 0])
	for (const side of [-1, 1]) part(tilt, new RoundedBoxGeometry(7, 4.6, 44, 2, 1.1), m.dark, [side * 22.8 + (side > 0 ? 1 : 0), 1462.6, 0])
	part(tilt, new RoundedBoxGeometry(38, 4.6, 41, 2, 1), m.dark, [0, PLATE_Y - 2.3, 0])
	knob(tilt, m, 9, 13, 12, [28, 1455.2, 0], LEFT)
}
