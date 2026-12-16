// Centre-lock racing wheel on a slick tyre, with its brake disc and caliper.
import * as THREE from 'three'
import { mergeStatic } from '../kit'

export interface WheelSpec {
	radius: number
	width: number
	disc: number
}
export interface WheelMats {
	rubber: THREE.Material
	rim: THREE.Material
	steel: THREE.Material
	caliper: THREE.Material
}

const lathe = (keys: number[][], steps: number, segments: number) => {
	const profile = new THREE.SplineCurve(keys.map(([r, x]) => new THREE.Vector2(r, x))).getPoints(steps)
	// The lathe turns around Y; lay the axle along X with the outer face towards +X.
	return new THREE.LatheGeometry(profile, segments).rotateZ(-Math.PI / 2)
}
const alongX = (geometry: THREE.BufferGeometry, x: number) => geometry.rotateZ(-Math.PI / 2).translate(x, 0, 0)

/** Everything that rolls, as one group around the axle (X), outer face towards +X. */
export function buildRolling(spec: WheelSpec, mats: WheelMats): THREE.Group {
	const spin = new THREE.Group()
	const R = spec.radius
	const h = spec.width / 2
	const w = h - 0.02
	const bead = 0.238
	const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => spin.add(new THREE.Mesh(geometry, material))

	add(
		lathe(
			[
				[bead, -h + 0.03],
				[bead + 0.012, -h + 0.012],
				[bead + 0.05, -h + 0.002],
				[R - 0.04, -h + 0.004],
				[R - 0.012, -h + 0.022],
				[R, -h + 0.06],
				[R, 0],
				[R, h - 0.06],
				[R - 0.012, h - 0.022],
				[R - 0.04, h - 0.004],
				[bead + 0.05, h - 0.002],
				[bead + 0.012, h - 0.012],
				[bead, h - 0.03],
			],
			28,
			64,
		),
		mats.rubber,
	)
	add(
		lathe(
			[
				[0.246, -w - 0.006],
				[0.243, -w],
				[0.232, -w + 0.01],
				[0.216, -w + 0.035],
				[0.212, -0.02],
				[0.214, w - 0.06],
				[0.224, w - 0.03],
				[0.236, w - 0.012],
				[0.243, w - 0.002],
				[0.247, w + 0.004],
			],
			16,
			64,
		),
		mats.rim,
	)

	// Ten spokes: a disc with ten windows cut out of it.
	const face = w - 0.045
	const shape = new THREE.Shape().absarc(0, 0, 0.221, 0, Math.PI * 2, false)
	const r0 = 0.068
	const r1 = 0.2
	for (let k = 0; k < 10; k++) {
		const a0 = (k * Math.PI) / 5
		const a1 = ((k + 1) * Math.PI) / 5
		const d0 = Math.asin(0.012 / r0)
		const d1 = Math.asin(0.009 / r1)
		const hole = new THREE.Path()
		hole.absarc(0, 0, r0, a0 + d0, a1 - d0, false)
		hole.absarc(0, 0, r1, a1 - d1, a0 + d1, true)
		hole.closePath()
		shape.holes.push(hole)
	}
	const spokes = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 9 })
	spokes.rotateY(Math.PI / 2).translate(face - 0.02, 0, 0)
	add(spokes, mats.rim)
	add(alongX(new THREE.CylinderGeometry(0.05, 0.064, 0.03, 28), face + 0.012), mats.rim)
	add(new THREE.TorusGeometry(0.2455, 0.0028, 6, 64).rotateY(Math.PI / 2).translate(w + 0.003, 0, 0), mats.steel)
	const nut = new THREE.CylinderGeometry(0.029, 0.033, 0.034, 6).toNonIndexed()
	nut.computeVertexNormals()
	add(alongX(nut, face + 0.04), mats.steel)

	add(alongX(new THREE.CylinderGeometry(spec.disc, spec.disc, 0.034, 48), w - 0.13), mats.steel)
	add(alongX(new THREE.CylinderGeometry(0.095, 0.1, 0.07, 28), w - 0.1), mats.rim)
	mergeStatic(spin)
	spin.userData.dynamic = true
	return spin
}

export function buildCaliper(spec: WheelSpec, mats: WheelMats, ahead: boolean): THREE.Mesh {
	const shape = new THREE.Shape()
	shape.absarc(0, 0, 0.207, -0.62, 0.62, false)
	shape.absarc(0, 0, 0.125, 0.62, -0.62, true)
	shape.closePath()
	const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 16 })
	// The shape's +x becomes the back of the wheel (-z); the extrusion runs along the axle.
	geometry.rotateY(Math.PI / 2).translate(spec.width / 2 - 0.02 - 0.13 - 0.04, 0, 0)
	const mesh = new THREE.Mesh(geometry, mats.caliper)
	if (ahead) mesh.rotation.x = Math.PI
	return mesh
}
