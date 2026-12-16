// Geometry helpers shared by the parts of the Cessna 172S.
import * as THREE from 'three'
import { LoftGeometry } from '../kit'

export const DEG = Math.PI / 180
export const lerp = THREE.MathUtils.lerp
export const clamp = THREE.MathUtils.clamp
export const smooth = THREE.MathUtils.smoothstep
export const v3 = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z)

/** A smooth curve through [x, y] points that never overshoots them (monotone cubic). */
export function spline(points: number[][]): (x: number) => number {
	const p = points.slice().sort((a, b) => a[0] - b[0])
	const n = p.length
	const h: number[] = []
	const d: number[] = []
	const m: number[] = []
	for (let i = 0; i < n - 1; i++) {
		h[i] = p[i + 1][0] - p[i][0]
		d[i] = (p[i + 1][1] - p[i][1]) / h[i]
	}
	m[0] = d[0]
	m[n - 1] = d[n - 2]
	for (let i = 1; i < n - 1; i++) {
		if (d[i - 1] * d[i] <= 0) m[i] = 0
		else {
			const a = 2 * h[i] + h[i - 1]
			const b = h[i] + 2 * h[i - 1]
			m[i] = (a + b) / (a / d[i - 1] + b / d[i])
		}
	}
	return (x) => {
		if (x <= p[0][0]) return p[0][1]
		if (x >= p[n - 1][0]) return p[n - 1][1]
		let i = 0
		while (x > p[i + 1][0]) i++
		const t = (x - p[i][0]) / h[i]
		const t2 = t * t
		const t3 = t2 * t
		return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h[i] * m[i + 1]
	}
}

/** Height of a NACA four-digit section's upper or lower surface at chord fraction s, in chords. */
export function naca(s: number, upper: boolean, t = 0.12, m = 0.02, p = 0.4): number {
	const yt = 5 * t * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1036 * s ** 4)
	const yc = m === 0 ? 0 : s < p ? (m / (p * p)) * (2 * p * s - s * s) : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * s - s * s)
	return upper ? yc + yt : yc - yt
}

/**
 * The outline of an aerofoil between chord fractions `from` and `to` as [s, upper?] pairs: along the
 * lower surface from `to` forwards to `from`, then back along the upper surface. Points bunch
 * at both ends, where the curvature is.
 */
export function foil(count: number, from = 0, to = 1): [number, boolean][] {
	const points: [number, boolean][] = []
	const at = (k: number) => from + ((to - from) * (1 - Math.cos((Math.PI * k) / count))) / 2
	for (let k = count; k >= 1; k--) points.push([at(k), false])
	for (let k = 0; k <= count; k++) points.push([at(k), true])
	return points
}

/** Pick `count` points along a polyline, evenly by length plus `bend` metres per radian turned. */
export function resample(points: THREE.Vector3[], count: number, bend = 0): THREE.Vector3[] {
	const n = points.length
	const measure = [0]
	for (let i = 1; i < n; i++) {
		let step = points[i].distanceTo(points[i - 1])
		if (bend > 0 && i < n - 1) {
			const a = points[i].clone().sub(points[i - 1])
			const b = points[i + 1].clone().sub(points[i])
			if (a.lengthSq() > 1e-12 && b.lengthSq() > 1e-12) step += bend * a.angleTo(b)
		}
		measure.push(measure[i - 1] + step)
	}
	const total = measure[n - 1]
	const out: THREE.Vector3[] = []
	let i = 0
	for (let k = 0; k < count; k++) {
		const target = (total * k) / (count - 1)
		while (i < n - 2 && measure[i + 1] < target) i++
		const span = measure[i + 1] - measure[i]
		out.push(points[i].clone().lerp(points[i + 1], span > 0 ? clamp((target - measure[i]) / span, 0, 1) : 0))
	}
	return out
}

interface LoftOptions {
	closed?: boolean
	capStart?: boolean
	capEnd?: boolean
	/** Open strips: reverse the winding. Closed rings face outwards by themselves. */
	flip?: boolean
	/** Closed rings: face inwards instead. */
	inside?: boolean
}

/** Skin a surface through cross sections. Closed rings are wound so the surface faces outwards. */
export function loft(sections: THREE.Vector3[][], options: LoftOptions = {}): THREE.BufferGeometry {
	const { closed = true, capStart = false, capEnd = false, flip = false, inside = false } = options
	let reverse = flip
	if (closed) {
		let sum = 0
		const n = sections[0].length
		for (let k = 0; k < sections.length - 1; k++) {
			const a = sections[k]
			const b = sections[k + 1]
			const centre = v3()
			for (const p of a) centre.add(p)
			for (const p of b) centre.add(p)
			centre.divideScalar(2 * n)
			for (let j = 0; j < n; j++) {
				const tangent = a[(j + 1) % n].clone().sub(a[j])
				const along = b[j].clone().sub(a[j])
				sum += tangent.cross(along).dot(a[j].clone().sub(centre))
			}
		}
		reverse = sum < 0 !== inside
	}
	return new LoftGeometry(reverse ? sections.map((s) => s.slice().reverse()) : sections, { closed, capStart, capEnd })
}

export function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position?: THREE.Vector3, rotation?: [number, number, number]): THREE.Mesh {
	const object = new THREE.Mesh(geometry, material)
	if (position) object.position.copy(position)
	if (rotation) object.rotation.set(rotation[0], rotation[1], rotation[2])
	parent.add(object)
	return object
}

/** A round tube through points. `radius` may vary along it. */
export function tube(points: THREE.Vector3[], radius: number | ((t: number) => number), sides = 12, steps = 0): THREE.BufferGeometry {
	const curve = points.length === 2 ? new THREE.LineCurve3(points[0], points[1]) : new THREE.CatmullRomCurve3(points, false, 'centripetal')
	const count = steps || (points.length === 2 ? 1 : points.length * 6)
	if (typeof radius === 'number') return new THREE.TubeGeometry(curve, count, radius, sides, false)
	const frames = curve.computeFrenetFrames(count, false)
	const sections: THREE.Vector3[][] = []
	for (let i = 0; i <= count; i++) {
		const t = i / count
		const centre = curve.getPointAt(t)
		const r = radius(t)
		const ring: THREE.Vector3[] = []
		for (let j = 0; j < sides; j++) {
			const a = (j / sides) * Math.PI * 2
			ring.push(centre.clone().addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r))
		}
		sections.push(ring)
	}
	return loft(sections, { capStart: true, capEnd: true })
}

/** A cylinder between two points. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, sides = 12, radiusB = radius): THREE.BufferGeometry {
	const length = a.distanceTo(b)
	const geometry = new THREE.CylinderGeometry(radiusB, radius, length, sides)
	geometry.translate(0, length / 2, 0)
	geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize()))
	geometry.translate(a.x, a.y, a.z)
	return geometry
}

/** A streamlined (lens-section) fairing between two points, its chord along `forward`. */
export function streamline(a: THREE.Vector3, b: THREE.Vector3, chord: number, thickness: number, forward = v3(0, 0, 1), steps = 1, sides = 20): THREE.BufferGeometry {
	const axis = b.clone().sub(a).normalize()
	const fwd = forward.clone().addScaledVector(axis, -forward.dot(axis)).normalize()
	const across = axis.clone().cross(fwd).normalize()
	const sections: THREE.Vector3[][] = []
	for (let i = 0; i <= steps; i++) {
		const centre = a.clone().lerp(b, i / steps)
		const ring: THREE.Vector3[] = []
		for (let j = 0; j < sides; j++) {
			const angle = (j / sides) * Math.PI * 2
			// A teardrop: blunt at the front, drawn out towards the back.
			const c = Math.cos(angle)
			const along = c > 0 ? c * 0.38 : c * 0.62
			ring.push(centre.clone().addScaledVector(fwd, along * chord).addScaledVector(across, (Math.sin(angle) * thickness) / 2))
		}
		sections.push(ring)
	}
	return loft(sections, { capStart: true, capEnd: true })
}

/**
 * A hinge: returns a holder placed on the hinge line and a `leaf` inside it. Geometry built in the
 * parent's coordinates and passed through `into` ends up in the leaf's coordinates, where the
 * hinge line is the leaf's X axis (or Y with `upright`), so `leaf.rotation.x` swings it.
 */
export function hinge(parent: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, upright = false): { leaf: THREE.Group; into: (geometry: THREE.BufferGeometry) => THREE.BufferGeometry } {
	const axis = to.clone().sub(from).normalize()
	const basis = new THREE.Matrix4()
	if (upright) {
		const z = v3(0, 0, 1).addScaledVector(axis, -axis.z).normalize()
		basis.makeBasis(axis.clone().cross(z), axis, z)
	} else {
		const z = v3(0, 0, 1).addScaledVector(axis, -axis.z).normalize()
		basis.makeBasis(axis, z.clone().cross(axis), z)
	}
	basis.setPosition(from)
	const holder = new THREE.Group()
	holder.applyMatrix4(basis)
	const leaf = new THREE.Group()
	leaf.userData.dynamic = true
	leaf.userData.axis = upright ? 'y' : 'x'
	holder.add(leaf)
	parent.add(holder)
	const inverse = basis.clone().invert()
	return { leaf, into: (geometry) => geometry.applyMatrix4(inverse) }
}

/** Sample a polygon of [a, b, radius] corners into a closed outline with rounded corners. */
export function rounded(corners: number[][], steps = 6): number[][] {
	const out: number[][] = []
	const n = corners.length
	for (let i = 0; i < n; i++) {
		const [px, py] = corners[(i + n - 1) % n]
		const [cx, cy, r = 0] = corners[i]
		const [nx, ny] = corners[(i + 1) % n]
		if (r <= 0) {
			out.push([cx, cy])
			continue
		}
		const a = new THREE.Vector2(px - cx, py - cy).normalize()
		const b = new THREE.Vector2(nx - cx, ny - cy).normalize()
		const half = Math.acos(clamp(a.dot(b), -1, 1)) / 2
		const cut = r / Math.tan(half)
		const start = new THREE.Vector2(cx, cy).addScaledVector(a, cut)
		const end = new THREE.Vector2(cx, cy).addScaledVector(b, cut)
		for (let k = 0; k <= steps; k++) {
			// A quadratic curve through the corner is close enough to an arc at this size.
			const t = k / steps
			const u = 1 - t
			out.push([u * u * start.x + 2 * u * t * cx + t * t * end.x, u * u * start.y + 2 * u * t * cy + t * t * end.y])
		}
	}
	return out
}
