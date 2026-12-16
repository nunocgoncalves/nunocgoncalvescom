import * as THREE from 'three'
import { RoundedBoxGeometry, mat, printed, tag } from '../models/kit'

/** A steel jerry can of fuel, tagged `fuel`. Origin on the ground under its centre. */
export function buildFuelCan(): THREE.Group {
	const can = tag(new THREE.Group(), 'fuel')
	const paint = mat.paint(0x6b7359, { rough: 0.55, coat: 0.2 })
	const steel = mat.metal(0x8d8f8c, 0.45)
	const body = new THREE.Mesh(new RoundedBoxGeometry(0.345, 0.4, 0.165, 4, 0.03), paint)
	body.position.y = 0.2
	const shoulder = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.08, 0.15, 3, 0.03), paint)
	shoulder.position.set(-0.015, 0.42, 0)
	can.add(body, shoulder)
	// The pressed X on each side, and the three carrying bars.
	for (const side of [1, -1]) {
		for (const turn of [0.7, -0.7]) {
			const rib = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.022, 0.012, 2, 0.005), paint)
			rib.position.set(0, 0.2, side * 0.084)
			rib.rotation.z = turn
			can.add(rib)
		}
	}
	for (const z of [-0.045, 0, 0.045]) {
		const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.14, 4, 10), paint)
		bar.rotation.z = Math.PI / 2
		bar.position.set(-0.04, 0.475, z)
		can.add(bar)
	}
	const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.06, 20), steel)
	spout.position.set(0.12, 0.47, 0)
	spout.rotation.z = -0.5
	const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.018, 20), steel)
	cap.position.set(0.137, 0.498, 0)
	cap.rotation.z = -0.5
	can.add(spout, cap)
	return can
}

/**
 * An aircraft ignition key, tagged `ignition`, on a ring with a red "remove before flight"
 * streamer: the key is a few centimetres long and would be missed without it. The key lies flat
 * with its blade towards -Z; the streamer runs `run` metres towards +Z, over whatever edge is
 * there, and hangs down from it.
 */
export function buildIgnitionKey(drape: [z: number, y: number][] = [[0.03, 0.004]]): THREE.Group {
	const key = tag(new THREE.Group(), 'ignition')
	const brass = mat.metal(0xb89a5a, 0.35)
	const steel = mat.metal(0xc9cbce, 0.25)
	const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.0022, 24), brass)
	bow.position.y = 0.0011
	const blade = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.002, 0.03), brass)
	blade.position.set(0, 0.0011, -0.024)
	for (let i = 0; i < 4; i++) {
		const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.002 + (i % 2) * 0.0015, 0.002, 0.004), brass)
		tooth.position.set(0.0045, 0.0011, -0.016 - i * 0.006)
		key.add(tooth)
	}
	const ring = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.0008, 6, 28), steel)
	ring.rotation.x = Math.PI / 2
	ring.position.set(0, 0.0012, 0.014)

	// The streamer: a strip of red cloth that lies over whatever the key is on (drape gives the
	// corners it goes over, as distance in front of the key and height), then hangs from the last one.
	const WIDTH = 0.04
	const HANG = 0.15
	let line: [number, number][] = [[0.02, 0.002], ...drape]
	const last = line[line.length - 1]
	line.push([last[0] + 0.004, last[1] - 0.006], [last[0] + 0.004, last[1] - 0.006 - HANG])
	// Cloth does not fold sharply: cut each corner twice.
	for (let pass = 0; pass < 2; pass++) {
		const cut: [number, number][] = [line[0]]
		for (let i = 0; i < line.length - 1; i++) {
			const [z0, y0] = line[i]
			const [z1, y1] = line[i + 1]
			cut.push([z0 + (z1 - z0) * 0.25, y0 + (y1 - y0) * 0.25], [z0 + (z1 - z0) * 0.75, y0 + (y1 - y0) * 0.75])
		}
		cut.push(line[line.length - 1])
		line = cut
	}
	const lengths = [0]
	for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
	const length = lengths[lengths.length - 1]
	const cloth = new THREE.PlaneGeometry(WIDTH, length, 1, line.length - 1)
	const position = cloth.getAttribute('position')
	const uv = cloth.getAttribute('uv')
	for (let i = 0; i < position.count; i++) {
		// Rows run from the ring to the free end.
		const row = i >> 1
		position.setXYZ(i, position.getX(i), line[row][1], line[row][0])
		uv.setY(i, 1 - lengths[row] / length)
	}
	cloth.computeVertexNormals()
	const legend = printed(96, 512, (pen) => {
		pen.fillStyle = '#c4161c'
		pen.fillRect(0, 0, 96, 512)
		pen.strokeStyle = 'rgb(255 255 255 / 0.55)'
		pen.setLineDash([7, 5])
		pen.lineWidth = 2
		pen.strokeRect(7, 7, 82, 498)
		// A brass eyelet where the ring goes through.
		pen.fillStyle = '#d8c48a'
		pen.beginPath()
		pen.arc(48, 30, 13, 0, Math.PI * 2)
		pen.fill()
		pen.fillStyle = '#5a1012'
		pen.beginPath()
		pen.arc(48, 30, 7, 0, Math.PI * 2)
		pen.fill()
		pen.translate(48, 290)
		pen.rotate(Math.PI / 2)
		pen.fillStyle = '#fff'
		pen.font = '700 34px "Helvetica Neue", Arial, sans-serif'
		pen.textAlign = 'center'
		pen.textBaseline = 'middle'
		pen.fillText('REMOVE BEFORE FLIGHT', 0, 2, 400)
	})
	const streamer = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: legend, roughness: 0.85, side: THREE.DoubleSide }))
	key.add(bow, blade, ring, streamer)
	return key
}

/** A tennis ball, tagged `ball`. Origin at its centre. */
export const BALL_RADIUS = 0.0335
export function buildBall(): THREE.Group {
	const ball = tag(new THREE.Group(), 'ball')
	const felt = new THREE.MeshStandardMaterial({ color: 0xc8d936, roughness: 1 })
	ball.add(new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 28, 18), felt))
	// The seam: one closed curve that winds round the ball.
	const points: THREE.Vector3[] = []
	for (let i = 0; i < 96; i++) {
		const t = (i / 96) * Math.PI * 2
		points.push(new THREE.Vector3(0.75 * Math.cos(t) + 0.25 * Math.cos(3 * t), 0.75 * Math.sin(t) - 0.25 * Math.sin(3 * t), 0.866 * Math.sin(2 * t)).multiplyScalar(BALL_RADIUS * 1.004))
	}
	const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 128, 0.0013, 5, true), new THREE.MeshStandardMaterial({ color: 0xf1f0e6, roughness: 0.9 }))
	ball.add(seam)
	return ball
}
