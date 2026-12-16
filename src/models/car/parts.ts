// Everything fitted to the body shell: aero, lights, interior, mirrors and small parts.
import * as THREE from 'three'
import { RoundedBoxGeometry, mat, mergeStatic, printed } from '../kit'
import { FRONT_WHEEL, HEADLIGHT, LOUVRE, REAR_WHEEL, type Shell } from './shell'
import { lerp, path, roundRect } from './surf'

export interface Mats {
	paint: THREE.Material
	glass: THREE.Material
	black: THREE.Material
	liner: THREE.Material
	grille: THREE.Material
	cover: THREE.Material
	metal: THREE.Material
	red: THREE.Material
	head: THREE.MeshStandardMaterial
	brake: THREE.MeshStandardMaterial
}

/** A plate cut from an outline given as [z, y] points, `thickness` wide across the car, centred on x = 0. */
function plateZY(points: number[][], thickness: number, hole?: number[][]): THREE.BufferGeometry {
	const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)))
	if (hole) shape.holes.push(new THREE.Path(hole.map(([z, y]) => new THREE.Vector2(z, y))))
	return new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(thickness / 2, 0, 0)
}
/** A plate cut from a plan outline given as [x, z] points, with its top face at `top`. */
function plan(points: number[][], thickness: number, top: number): THREE.BufferGeometry {
	const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)))
	return new THREE.ExtrudeGeometry(shape, { depth: thickness - 0.006, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 })
		.rotateX(Math.PI / 2)
		.translate(0, top - 0.003, 0)
}
/** Quads between two rows of points. */
function band(a: number[][], b: number[][]): THREE.BufferGeometry {
	const position: number[] = []
	const index: number[] = []
	for (let i = 0; i < a.length; i++) position.push(...a[i], ...b[i])
	for (let i = 0; i < a.length - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
	geometry.setIndex(index)
	geometry.computeVertexNormals()
	return geometry
}
/** Give a geometry uvs in metres over `pitch` along two axes, for a repeating texture. */
function tile(geometry: THREE.BufferGeometry, u: number, v: number, pitch = 0.014): THREE.BufferGeometry {
	const position = geometry.getAttribute('position')
	const uv = new Float32Array(position.count * 2)
	for (let i = 0; i < position.count; i++) {
		uv[i * 2] = position.getComponent(i, u) / pitch
		uv[i * 2 + 1] = position.getComponent(i, v) / pitch
	}
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
	return geometry
}
const tube = (points: number[][], radius = 0.02) =>
	new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.12), points.length * 6, radius, 8)

export function buildParts(shell: Shell, body: THREE.Group, door: THREE.Object3D, m: Mats): { steering: THREE.Object3D } {
	const put = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, rx = 0) => {
		const mesh = new THREE.Mesh(geometry, material)
		mesh.position.set(x, y, z)
		mesh.rotation.x = rx
		parent.add(mesh)
		return mesh
	}
	/** The same geometry on both sides of the car. */
	const pair = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
		put(body, geometry, material)
		put(body, geometry, material).scale.x = -1
	}
	const box = (w: number, h: number, d: number, r = 0.01) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1))
	const { top, side, front, rear, skin } = shell

	// ---- Floor, splitter, side skirts, diffuser ----
	const nose: number[][] = []
	for (let k = 0; k <= 24; k++) {
		const x = -0.86 + (1.72 * k) / 24
		nose.push([x, 2.306 - 0.075 * (x / 0.86) ** 2])
	}
	put(body, plan([...nose, [0.99, 2.12], [1.01, 1.66], [0.7, 1.62], [-0.7, 1.62], [-1.01, 1.66], [-0.99, 2.12]], 0.02, 0.105), m.black)
	const half = [
		[0.66, 1.63],
		[0.66, 0.86],
		[1.0, 0.84],
		[1.0, -0.82],
		[0.66, -0.85],
		[0.66, -1.72],
	]
	put(body, plan([...half, ...half.map(([x, z]) => [-x, z]).reverse()], 0.016, 0.1), m.black)
	const rise = Math.atan2(0.2, 0.6)
	put(body, new THREE.BoxGeometry(1.26, 0.012, 0.64), m.black, 0, 0.2, -2.0, rise)
	const fin = plateZY(
		[
			[-1.75, 0.07],
			[-2.28, 0.1],
			[-2.28, 0.29],
			[-1.75, 0.12],
		],
		0.008,
	)
	for (const x of [0, 0.3, -0.3, 0.63, -0.63]) put(body, fin, m.black, x)
	const pipe = new THREE.CylinderGeometry(0.043, 0.043, 0.14, 32, 1, true).rotateX(Math.PI / 2)
	put(body, pipe, m.metal, 0.056, 0.34, -2.19)
	put(body, pipe, m.metal, -0.056, 0.34, -2.19)
	// Dividers of the nose intake: two posts either side of the centre section and two thin bars in it.
	for (const [x, width] of [
		[0.38, 0.02],
		[0.125, 0.008],
	]) {
		const z = front.at(x, 0.2)
		pair(box(width, 0.215, 0.1, 0.003).translate(x, 0.2, z - 0.095), m.black)
	}
	// Two dive planes on each front corner, following the bumper. Picture axes of `side` are [y, z].
	for (const [y0, rise] of [
		[0.15, 0.07],
		[0.3, 0.09],
	]) {
		const inner: number[][] = []
		const outer: number[][] = []
		for (let n = 0; n <= 10; n++) {
			const t = n / 10
			const z = 2.0 - 0.27 * t
			const y = y0 + rise * t ** 1.6
			const x = side.at(y, z)
			inner.push([x - 0.006, y, z])
			outer.push([Math.min(x + 0.055 * Math.sin(Math.PI * (0.15 + 0.85 * t)), 1.022), y + 0.006, z])
		}
		pair(band(inner, outer), m.liner)
	}

	// ---- Wheel arch liners ----
	for (const [wheel, inner] of [
		[FRONT_WHEEL, 0.6],
		[REAR_WHEEL, 0.5],
	] as const) {
		const r = wheel.arch + 0.005
		const outer = shell.waist(wheel.z)[0] - 0.02
		const liner = new THREE.CylinderGeometry(r, r, outer - inner, 40, 1, true, -0.35, Math.PI + 0.7).rotateZ(Math.PI / 2).translate((outer + inner) / 2, wheel.y, wheel.z)
		pair(liner, m.liner)
		pair(new THREE.CircleGeometry(r, 40, -0.35, Math.PI + 0.7).rotateY(Math.PI / 2).translate(inner, wheel.y, wheel.z), m.liner)
	}

	// ---- Detail dropped onto the body ----
	// Headlights: a bowl sunk into the wing (shell.ts), four LED modules standing in it, a clear cover
	// flush with the wing and a dark bezel. Picture axes of `top` and `skin` are [z, x].
	const H = HEADLIGHT
	const oval = (rho: number, t: number): [number, number] => [H.z + H.a * rho * Math.cos(t * Math.PI * 2), H.x + H.b * rho * Math.sin(t * Math.PI * 2)]
	pair(
		skin.patch(
			(s, t) => oval(s * 0.88, t),
			8,
			48,
			(s) => 0.0045 + 0.014 * (1 - s * s),
		),
		m.cover,
	)
	pair(
		skin.patch((s, t) => oval(0.85 + 0.15 * s, t), 2, 48, 0.0035),
		m.black,
	)
	pair(
		skin.patch((s, t) => oval(0.995 + 0.14 * s, t), 2, 48, 0.002),
		m.paint,
	)
	const normal = new THREE.Vector3(...H.normal).normalize()
	const ahead = new THREE.Vector3(0, 0, 1).addScaledVector(normal, -normal.z).normalize()
	const across = new THREE.Vector3().crossVectors(normal, ahead)
	const floor = top.point(H.z, H.x, 0, [0, 0, 0])
	const frame = new THREE.Matrix4().makeBasis(across, normal, ahead).setPosition(floor[0], floor[1], floor[2])
	for (const dz of [-0.052, 0.052]) {
		for (const dx of [-0.034, 0.034]) {
			pair(box(0.05, 0.03, 0.074, 0.006).translate(dx, 0.015, dz).applyMatrix4(frame), m.metal)
			pair(new THREE.PlaneGeometry(0.036, 0.058).rotateX(-Math.PI / 2).translate(dx, 0.0308, dz).applyMatrix4(frame), m.head)
		}
	}
	// Louvres over the front wheel arches: a dark tray (shell.ts) with body-coloured blades across it.
	const V = LOUVRE
	// A painted frame around the tray, from just inside its edge outwards.
	const edge = roundRect(V.z0, V.x0, V.z1, V.x1, 0.04, 8)
	pair(
		skin.patch(
			(s, t) => {
				const i = Math.round(s * edge.length) % edge.length
				const [u, v] = edge[i]
				const before = edge[(i - 1 + edge.length) % edge.length]
				const after = edge[(i + 1) % edge.length]
				const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1
				const inwards = lerp(-0.052, 0.008, t)
				return [u - ((after[1] - before[1]) / length) * inwards, v + ((after[0] - before[0]) / length) * inwards]
			},
			edge.length,
			4,
			0.002,
		),
		m.paint,
	)
	for (let k = 0; k < 6; k++) {
		const z = V.z1 - 0.03 - k * 0.056
		const low: number[][] = []
		const high: number[][] = []
		for (let n = 0; n <= 8; n++) {
			const x = V.x0 + 0.014 + (n / 8) * (V.x1 - V.x0 - 0.028)
			low.push([x, skin.at(z, x) - 0.026, z])
			high.push([x, skin.at(z - 0.03, x) + 0.001, z - 0.03])
		}
		pair(band(low, high), m.paint)
	}
	// One thin dark stripe down the centre of the bonnet and roof.
	for (const [z0, z1, n] of [
		[2.15, 1.53, 30],
		[1.45, 0.99, 22],
		[0.2, -0.88, 50],
	]) {
		pair(
			top.patch((s, t) => [z0 + (z1 - z0) * s, t * 0.03], n, 1, 0.0015),
			m.black,
		)
	}
	// Single wiper, parked across the windscreen.
	put(
		body,
		top.ribbon(
			path([
				[0.93, 0.03],
				[0.56, -0.1],
			]),
			0.022,
			0.012,
		),
		m.black,
	)
	// Roof hatch over the driver.
	put(body, top.ribbon(roundRect(-0.6, 0.1, -0.15, 0.47, 0.04), 0.006, 0.0015, true), m.black)
	// Wire mesh in the scoop ahead of each rear wheel. Picture axes of `side` are [y, z].
	const { intake } = shell
	pair(
		tile(
			side.patch(
				(s, t) => {
					const y = lerp(intake.bottom + 0.012, intake.top - 0.008, t)
					return [y, lerp(intake.front(y) - 0.012, intake.rear(y) + 0.006, s)]
				},
				14,
				18,
				0.0015,
			),
			2,
			1,
		),
		m.grille,
	)
	// Blades in the cut-out behind each front wheel.
	for (let k = 0; k < 4; k++) {
		const y = 0.63 - k * 0.05
		pair(box(0.1, 0.007, 0.128, 0.002).rotateZ(-0.6).translate(side.at(y, 0.8) - 0.05, y, 0.802), m.paint)
	}

	// ---- Swan-neck rear wing ----
	const foil = new THREE.Shape()
	foil.moveTo(0, 0)
	foil.splineThru(
		[
			[-0.03, 0.022],
			[-0.1, 0.031],
			[-0.2, 0.034],
			[-0.3, 0.046],
			[-0.34, 0.062],
		].map(([z, y]) => new THREE.Vector2(z, y)),
	)
	foil.lineTo(-0.34, 0.054)
	foil.splineThru(
		[
			[-0.28, 0.02],
			[-0.18, -0.012],
			[-0.08, -0.02],
			[-0.02, -0.013],
			[0, 0],
		].map(([z, y]) => new THREE.Vector2(z, y)),
	)
	const span = 1.94
	put(body, new THREE.ExtrudeGeometry(foil, { depth: span, bevelEnabled: false, curveSegments: 20 }).rotateY(-Math.PI / 2).translate(span / 2, 0, 0), m.black, 0, 1.2, -2.0)
	// Endplates: straight along the top, cut away towards the rear along the bottom.
	const outline = new THREE.CatmullRomCurve3(
		[
			[-1.975, 1.266],
			[-2.2, 1.27],
			[-2.4, 1.266],
			[-2.425, 1.235],
			[-2.42, 1.13],
			[-2.33, 1.07],
			[-2.17, 1.035],
			[-2.03, 1.03],
			[-1.98, 1.065],
			[-1.968, 1.2],
		].map(([z, y]) => new THREE.Vector3(z, y, 0)),
		true,
		'catmullrom',
		0.25,
	)
	const endplate = plateZY(
		outline.getPoints(60).map((p) => [p.x, p.y]),
		0.007,
	)
	put(body, endplate, m.black, 0.972)
	put(body, endplate, m.black, -0.972)
	const neck = plateZY(
		[
			[-1.64, 0.8],
			[-1.7, 1.0],
			[-1.78, 1.22],
			[-1.86, 1.285],
			[-1.98, 1.3],
			[-2.12, 1.262],
			[-2.14, 1.238],
			[-2.0, 1.255],
			[-1.9, 1.245],
			[-1.86, 1.2],
			[-1.84, 1.0],
			[-1.82, 0.8],
		],
		0.012,
		[
			[-1.7, 0.88],
			[-1.775, 0.88],
			[-1.815, 1.17],
			[-1.79, 1.17],
		],
	)
	put(body, neck, m.black, 0.46)
	put(body, neck, m.black, -0.46)

	// ---- Mirrors (the left one is on the door) and tow hooks ----
	const doorParts = new THREE.Group()
	doorParts.position.copy(door.position).negate()
	door.add(doorParts)
	// A flat housing on a thin blade that grows out of the door.
	const housing = new RoundedBoxGeometry(0.15, 0.082, 0.11, 4, 0.034)
	const mirrorGlass = new THREE.PlaneGeometry(0.118, 0.052).rotateY(Math.PI)
	for (const s of [1, -1]) {
		const parent = s === 1 ? doorParts : body
		put(parent, housing, m.black, s * 0.945, 0.858, 0.4)
		put(parent, mirrorGlass, m.metal, s * 0.945, 0.858, 0.3445)
		put(parent, box(0.15, 0.012, 0.05, 0.005), m.black, s * 0.865, 0.812, 0.405)
	}
	// Door handle.
	const grip = side.point(0.63, -0.37, 0.012, [0, 0, 0])
	put(doorParts, box(0.016, 0.022, 0.17, 0.007), m.black, grip[0], grip[1], grip[2])
	const hook = new THREE.TorusGeometry(0.028, 0.007, 8, 24)
	put(body, hook, m.red, 0.3, 0.355, front.at(0.3, 0.355) + 0.022)
	put(body, hook, m.red, 0.42, 0.56, rear.at(0.42, 0.56) - 0.022)

	// ---- Cabin ----
	put(body, box(1.6, 0.02, 1.95), m.liner, 0, 0.125, -0.02)
	put(body, box(1.4, 0.7, 0.02), m.liner, 0, 0.45, 0.93)
	put(body, box(1.5, 0.7, 0.02), m.liner, 0, 0.47, -0.97)
	put(body, box(1.24, 0.02, 0.7), m.liner, 0, 0.83, -1.3)
	put(body, box(1.28, 0.2, 0.5, 0.04), m.black, 0, 0.685, 0.68)

	// Roll cage.
	const hoop = [
		[0.68, 0.14, -0.72],
		[0.66, 0.75, -0.72],
		[0.54, 1.0, -0.72],
		[0.42, 1.1, -0.72],
		[0, 1.12, -0.72],
	]
	put(body, tube([...hoop, ...hoop.slice(0, 4).map(([x, y, z]) => [-x, y, z]).reverse()]), m.paint)
	put(
		body,
		tube([
			[0.54, 1.0, -0.72],
			[-0.62, 0.16, -0.72],
		]),
		m.paint,
	)
	put(
		body,
		tube([
			[0.56, 1.04, 0.1],
			[0, 1.09, 0.14],
			[-0.56, 1.04, 0.1],
		]),
		m.paint,
	)
	for (const bar of [
		[
			[0.5, 1.07, -0.72],
			[0.535, 1.105, -0.2],
			[0.56, 1.04, 0.1],
			[0.63, 0.86, 0.42],
			[0.68, 0.7, 0.6],
			[0.7, 0.14, 0.68],
		],
		[
			[0.72, 0.55, 0.62],
			[0.74, 0.4, 0],
			[0.7, 0.2, -0.68],
		],
		[
			[0.72, 0.22, 0.62],
			[0.74, 0.4, 0],
			[0.7, 0.6, -0.68],
		],
		[
			[0.45, 1.08, -0.72],
			[0.4, 0.8, -1.4],
		],
	]) {
		pair(tube(bar), m.paint)
	}

	// Race seat, on the left.
	const SX = 0.36
	put(body, box(0.4, 0.1, 0.46, 0.04), m.black, SX, 0.22, -0.18, -0.15)
	put(body, box(0.42, 0.68, 0.09, 0.04), m.black, SX, 0.56, -0.5, -0.33)
	for (const s of [1, -1]) {
		put(body, box(0.05, 0.16, 0.42, 0.02), m.black, SX + s * 0.2, 0.27, -0.16, -0.15)
		put(body, box(0.05, 0.3, 0.2, 0.02), m.black, SX + s * 0.21, 0.58, -0.42, -0.33)
		put(body, box(0.045, 0.2, 0.24, 0.02), m.black, SX + s * 0.16, 0.93, -0.53)
	}

	// Dash display, drawn in code.
	const display = printed(768, 320, (pen) => {
		pen.fillStyle = '#05070a'
		pen.fillRect(0, 0, 768, 320)
		for (let k = 0; k < 24; k++) {
			pen.fillStyle = k < 14 ? '#1f8f3a' : k < 20 ? '#c9a21a' : '#b3261e'
			pen.globalAlpha = k < 7 ? 1 : 0.28
			pen.fillRect(24 + k * 30, 16, 24, 30)
		}
		pen.globalAlpha = 1
		pen.textAlign = 'center'
		pen.fillStyle = '#f2f4f6'
		pen.font = 'bold 170px sans-serif'
		pen.fillText('N', 384, 232)
		pen.font = 'bold 30px sans-serif'
		pen.textAlign = 'left'
		const cells: [string, string, number, number][] = [
			['SPEED', '0 km/h', 28, 100],
			['WATER', '82 °C', 28, 180],
			['OIL', '96 °C', 28, 260],
			['LAP', '2:17.4', 548, 100],
			['FUEL', '74.0 L', 548, 180],
			['TC 4', 'ABS 5', 548, 260],
		]
		for (const [label, value, x, y] of cells) {
			pen.fillStyle = '#7f8a94'
			pen.font = '22px sans-serif'
			pen.fillText(label, x, y - 30)
			pen.fillStyle = '#f2f4f6'
			pen.font = 'bold 34px sans-serif'
			pen.fillText(value, x, y)
		}
		pen.strokeStyle = '#2b3138'
		pen.lineWidth = 3
		pen.strokeRect(250, 62, 268, 236)
	})
	const screenMaterial = mat.lamp(0xffffff, 0.55)
	screenMaterial.emissiveMap = display
	const eye = new THREE.Vector3(SX, 0.98, -0.4)
	const panel = put(body, new THREE.PlaneGeometry(0.264, 0.11), screenMaterial, SX, 0.878, 0.33)
	panel.lookAt(eye)
	const bezel = put(body, box(0.29, 0.135, 0.03, 0.008), m.black, SX, 0.876, 0.347)
	bezel.lookAt(eye)

	// Steering wheel: it leans away from the driver and turns around its own column.
	const column = new THREE.Group()
	column.position.set(SX, 0.76, 0.04)
	column.rotation.x = 0.3
	body.add(column)
	put(column, new THREE.CylinderGeometry(0.024, 0.03, 0.34, 20).rotateX(Math.PI / 2), m.black, 0, 0, 0.19)
	const steering = new THREE.Group()
	steering.userData.dynamic = true
	column.add(steering)
	put(steering, new THREE.TorusGeometry(0.138, 0.016, 12, 56).scale(1, 0.8, 1), m.black)
	put(steering, box(0.27, 0.1, 0.026, 0.012), m.black)
	const buttons = printed(512, 200, (pen) => {
		pen.fillStyle = '#131416'
		pen.fillRect(0, 0, 512, 200)
		const dots: [number, number, string, string][] = [
			[60, 52, '#b3261e', 'PIT'],
			[150, 52, '#1f8f3a', 'RADIO'],
			[362, 52, '#2a62c9', 'DRINK'],
			[452, 52, '#c9a21a', 'FLASH'],
			[60, 138, '#d9dbde', 'TC-'],
			[150, 138, '#d9dbde', 'TC+'],
			[362, 138, '#d9dbde', 'ABS-'],
			[452, 138, '#d9dbde', 'ABS+'],
		]
		pen.textAlign = 'center'
		pen.font = 'bold 17px sans-serif'
		for (const [x, y, colour, label] of dots) {
			pen.fillStyle = colour
			pen.beginPath()
			pen.arc(x, y, 21, 0, Math.PI * 2)
			pen.fill()
			pen.fillStyle = '#c8ccd0'
			pen.fillText(label, x, y + 44)
		}
		pen.strokeStyle = '#3a3d41'
		pen.lineWidth = 4
		pen.strokeRect(206, 40, 100, 120)
		pen.fillStyle = '#c8ccd0'
		pen.fillText('N', 256, 108)
	})
	put(steering, new THREE.PlaneGeometry(0.25, 0.09).rotateY(Math.PI), new THREE.MeshStandardMaterial({ map: buttons, roughness: 0.6 }), 0, 0, -0.0135)
	// The rim and the hub become one mesh; the group itself is what turns.
	steering.userData.dynamic = false
	mergeStatic(steering)
	steering.userData.dynamic = true

	return { steering }
}
