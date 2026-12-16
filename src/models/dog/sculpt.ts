// The dog is sculpted from soft primitives: tapered capsules and ellipsoids that melt into each
// other like clay. This file turns a list of them into a skinned surface: it samples their
// combined distance field on a grid, wraps a quad mesh around the zero level (surface nets), then
// slides every vertex onto the exact surface and reads its normal and its bone weights there.
// Only the dog's left half (x >= 0) is meshed; `Half` is mirrored by the caller.

/** A tapered capsule from a to b with radii ra and rb, squashed by (sx, sy, sz) about the origin. */
export interface Prim {
	sub: boolean
	/** How far this primitive melts into its neighbours, in metres. */
	k: number
	/** Bones at the a and b ends, and how far from its surface it still pulls on the skin. */
	b0: number
	b1: number
	reach: number
	part: number
	// Ends in squashed space, and the terms of the distance formula.
	pax: number
	pay: number
	paz: number
	bax: number
	bay: number
	baz: number
	ra: number
	rb: number
	l2: number
	il2: number
	a2: number
	rr: number
	ix: number
	iy: number
	iz: number
	unit: number
	/** How much wider the bounding box is than the primitive's effect on the surface needs. */
	slack: number
	// Bounding box in real space, padded by `k` and `reach`.
	x0: number
	x1: number
	y0: number
	y1: number
	z0: number
	z1: number
	/** The real-space ends, kept for mirroring. */
	src: number[]
}

export function prim(
	a: readonly number[],
	b: readonly number[],
	ra: number,
	rb: number,
	sx: number,
	sy: number,
	sz: number,
	k: number,
	sub: boolean,
	b0: number,
	b1: number,
	reach: number,
	part: number,
): Prim {
	const ix = 1 / sx
	const iy = 1 / sy
	const iz = 1 / sz
	const pax = a[0] * ix
	const pay = a[1] * iy
	const paz = a[2] * iz
	let bax = b[0] * ix - pax
	let bay = b[1] * iy - pay
	let baz = b[2] * iz - paz
	let l2 = bax * bax + bay * bay + baz * baz
	const rr = ra - rb
	// One end swallowed by the other: keep it a plain capsule of the larger radius.
	if (l2 > 0 && l2 - rr * rr < l2 * 0.02) {
		ra = rb = Math.max(ra, rb)
	}
	if (l2 < 1e-10) {
		l2 = 0
		bax = bay = baz = 0
	}
	const rr2 = ra - rb
	const pad = Math.max(k, reach) + 0.004
	const lo = (i: number, s: number) => Math.min(a[i] - ra * s, b[i] - rb * s) - pad
	const hi = (i: number, s: number) => Math.max(a[i] + ra * s, b[i] + rb * s) + pad
	return {
		sub,
		k,
		b0,
		b1,
		reach,
		part,
		pax,
		pay,
		paz,
		bax,
		bay,
		baz,
		ra,
		rb,
		l2,
		il2: l2 > 0 ? 1 / l2 : 0,
		a2: l2 - rr2 * rr2,
		rr: rr2,
		ix,
		iy,
		iz,
		unit: Math.min(sx, sy, sz),
		slack: pad - k - 0.004,
		x0: lo(0, sx),
		x1: hi(0, sx),
		y0: lo(1, sy),
		y1: hi(1, sy),
		z0: lo(2, sz),
		z1: hi(2, sz),
		src: [a[0], a[1], a[2], b[0], b[1], b[2], ra, rb, sx, sy, sz],
	}
}

/** The same primitive on the other side of the body. */
export function mirrored(p: Prim, mirrorBone: readonly number[]): Prim {
	const s = p.src
	return prim([-s[0], s[1], s[2]], [-s[3], s[4], s[5]], s[6], s[7], s[8], s[9], s[10], p.k, p.sub, mirrorBone[p.b0], mirrorBone[p.b1], p.reach, p.part)
}

/** Where along a→b the last `dist` call landed, from 0 to 1. */
let along = 0

/** Distance from a point to a primitive's surface: negative inside. Exact for an unsquashed one. */
function dist(p: Prim, x: number, y: number, z: number): number {
	const px = x * p.ix - p.pax
	const py = y * p.iy - p.pay
	const pz = z * p.iz - p.paz
	const l2 = p.l2
	if (l2 === 0) {
		along = 0
		return (Math.sqrt(px * px + py * py + pz * pz) - p.ra) * p.unit
	}
	const h = px * p.bax + py * p.bay + pz * p.baz
	const g = h - l2
	const qx = px * l2 - p.bax * h
	const qy = py * l2 - p.bay * h
	const qz = pz * l2 - p.baz * h
	const x2 = qx * qx + qy * qy + qz * qz
	const y2 = h * h * l2
	const z2 = g * g * l2
	const rr = p.rr
	const a2 = p.a2
	const c = (rr < 0 ? -1 : rr > 0 ? 1 : 0) * rr * rr * x2
	const t = h * p.il2
	along = t < 0 ? 0 : t > 1 ? 1 : t
	if ((g < 0 ? -1 : 1) * a2 * z2 > c) return (Math.sqrt(x2 + z2) * p.il2 - p.rb) * p.unit
	if ((h < 0 ? -1 : 1) * a2 * y2 < c) return (Math.sqrt(x2 + y2) * p.il2 - p.ra) * p.unit
	return ((Math.sqrt(x2 * a2 * p.il2) + h * rr) * p.il2 - p.ra) * p.unit
}

const FAR = 100

/** Melt primitive distance d into the running field f. */
function blend(f: number, d: number, p: Prim): number {
	const k = p.k
	if (p.sub) {
		// Carve: the smooth maximum of f and -d.
		const e = -d
		const diff = f > e ? f - e : e - f
		if (diff >= k) return f > e ? f : e
		const h = (k - diff) / k
		return (f > e ? f : e) + h * h * k * 0.25
	}
	const diff = f > d ? f - d : d - f
	if (diff >= k) return f < d ? f : d
	const h = (k - diff) / k
	return (f < d ? f : d) - h * h * k * 0.25
}

/** The combined field of all the primitives at a point: negative inside the body. */
export function fieldAt(prims: Prim[], x: number, y: number, z: number): number {
	let f = FAR
	for (const p of prims) f = blend(f, dist(p, x, y, z), p)
	return f
}

export interface Volume {
	/** The box to mesh. It starts at x = 0. */
	x1: number
	y0: number
	y1: number
	z0: number
	z1: number
	/** Cell size in metres. */
	h: number
	/** Keep only the surface where this holds. */
	keep?: (x: number, y: number, z: number) => boolean
}

export interface Half {
	count: number
	position: Float32Array
	normal: Float32Array
	/** Four bones and weights a vertex. */
	bone: Uint8Array
	weight: Float32Array
	part: Uint8Array
	/** 1 where the vertex lies on the mirror plane. */
	centre: Uint8Array
	index: Uint32Array
}

const EDGE_A = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3]
const EDGE_B = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7]

const candidate = new Int32Array(512)
const loose = new Int32Array(512)
const candD = new Float32Array(512)
const candT = new Float32Array(512)

function field(prims: Prim[], count: number, x: number, y: number, z: number, record: boolean): number {
	let f = FAR
	for (let c = 0; c < count; c++) {
		const p = prims[candidate[c]]
		const d = dist(p, x, y, z)
		if (record) {
			candD[c] = d
			candT[c] = along
		}
		f = blend(f, d, p)
	}
	return f
}

/**
 * Mesh the left half of the surface of `prims` inside `volume`. `prims` must already hold the
 * mirrored twin of every primitive that comes near the mirror plane. `allow[part]` is a bit mask of
 * the parts whose primitives may pull on skin that belongs to `part`, so that a tail hanging
 * against a leg does not follow the leg.
 */
export function meshVolume(prims: Prim[], volume: Volume, boneCount: number, allow: readonly number[]): Half {
	const { h, keep } = volume
	const ox = -h / 2
	const oy = volume.y0
	const oz = volume.z0
	const nx = Math.ceil((volume.x1 - ox) / h) + 1
	const ny = Math.ceil((volume.y1 - oy) / h) + 1
	const nz = Math.ceil((volume.z1 - oz) / h) + 1
	const nxy = nx * ny
	const grid = new Float32Array(nxy * nz).fill(FAR)
	const inv = 1 / h

	const used: Prim[] = []
	for (const p of prims) {
		if (p.x1 < 0 || p.x0 > volume.x1 || p.y1 < volume.y0 || p.y0 > volume.y1 || p.z1 < volume.z0 || p.z0 > volume.z1) continue
		used.push(p)
		// The primitive only shapes the surface within `k` of itself; the rest of its box is for the weights.
		const pad = h * 1.5 - p.slack
		const i0 = Math.max(1, Math.floor((p.x0 - pad - ox) * inv))
		const i1 = Math.min(nx - 1, Math.ceil((p.x1 + pad - ox) * inv))
		const j0 = Math.max(0, Math.floor((p.y0 - pad - oy) * inv))
		const j1 = Math.min(ny - 1, Math.ceil((p.y1 + pad - oy) * inv))
		const k0 = Math.max(0, Math.floor((p.z0 - pad - oz) * inv))
		const k1 = Math.min(nz - 1, Math.ceil((p.z1 + pad - oz) * inv))
		for (let k = k0; k <= k1; k++) {
			const z = oz + k * h
			for (let j = j0; j <= j1; j++) {
				const y = oy + j * h
				let at = k * nxy + j * nx + i0
				for (let i = i0; i <= i1; i++, at++) {
					grid[at] = blend(grid[at], dist(p, ox + i * h, y, z), p)
				}
			}
		}
	}
	// The plane half a cell behind the mirror is the reflection of the one half a cell in front.
	for (let at = 0; at < grid.length; at += nx) grid[at] = grid[at + 1]

	// One vertex in every cell the surface passes through.
	const cx = nx - 1
	const cy = ny - 1
	const cz = nz - 1
	const cell = new Int32Array(cx * cy * cz).fill(-1)
	const corner = new Float32Array(8)
	const spot: number[] = []
	const onCentre: number[] = []
	for (let k = 0; k < cz; k++) {
		for (let j = 0; j < cy; j++) {
			let at = k * nxy + j * nx
			for (let i = 0; i < cx; i++, at++) {
				const f0 = grid[at]
				const f1 = grid[at + 1]
				const f2 = grid[at + nx]
				const f3 = grid[at + nx + 1]
				const f4 = grid[at + nxy]
				const f5 = grid[at + nxy + 1]
				const f6 = grid[at + nxy + nx]
				const f7 = grid[at + nxy + nx + 1]
				const inside = (f0 < 0 ? 1 : 0) + (f1 < 0 ? 1 : 0) + (f2 < 0 ? 1 : 0) + (f3 < 0 ? 1 : 0) + (f4 < 0 ? 1 : 0) + (f5 < 0 ? 1 : 0) + (f6 < 0 ? 1 : 0) + (f7 < 0 ? 1 : 0)
				if (inside === 0 || inside === 8) continue
				corner[0] = f0
				corner[1] = f1
				corner[2] = f2
				corner[3] = f3
				corner[4] = f4
				corner[5] = f5
				corner[6] = f6
				corner[7] = f7
				let sx = 0
				let sy = 0
				let sz = 0
				let crossings = 0
				for (let e = 0; e < 12; e++) {
					const a = EDGE_A[e]
					const b = EDGE_B[e]
					const fa = corner[a]
					const fb = corner[b]
					if (fa < 0 === fb < 0) continue
					const t = fa / (fa - fb)
					sx += (a & 1) + t * ((b & 1) - (a & 1))
					sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1))
					sz += (a >> 2) + t * ((b >> 2) - (a >> 2))
					crossings++
				}
				cell[(k * cy + j) * cx + i] = spot.length / 3
				spot.push(i === 0 ? 0 : ox + (i + sx / crossings) * h, oy + (j + sy / crossings) * h, oz + (k + sz / crossings) * h)
				onCentre.push(i === 0 ? 1 : 0)
			}
		}
	}

	// One quad round every grid edge that crosses the surface.
	const quads: number[] = []
	const cxy = cx * cy
	const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
		a = cell[a]
		b = cell[b]
		c = cell[c]
		d = cell[d]
		if (a < 0 || b < 0 || c < 0 || d < 0) return
		if (flip) quads.push(a, d, c, a, c, b)
		else quads.push(a, b, c, a, c, d)
	}
	for (let k = 1; k < cz; k++) {
		for (let j = 1; j < cy; j++) {
			let at = k * nxy + j * nx + 1
			for (let i = 1; i < cx; i++, at++) {
				const f = grid[at]
				const neg = f < 0
				const c = (k * cy + j) * cx + i
				if (neg !== grid[at + 1] < 0 && (!keep || keep(ox + (i + 0.5) * h, oy + j * h, oz + k * h))) {
					quad(c - cx - cxy, c - cxy, c, c - cx, !neg)
				}
				if (neg !== grid[at + nx] < 0 && (!keep || keep(ox + i * h, oy + (j + 0.5) * h, oz + k * h))) {
					quad(c - 1 - cxy, c - cxy, c, c - 1, neg)
				}
				if (neg !== grid[at + nxy] < 0 && (!keep || keep(ox + i * h, oy + j * h, oz + (k + 0.5) * h))) {
					quad(c - 1 - cx, c - cx, c, c - 1, !neg)
				}
			}
		}
	}

	// Drop the vertices no quad uses.
	const total = spot.length / 3
	const remap = new Int32Array(total).fill(-1)
	let count = 0
	for (let i = 0; i < quads.length; i++) {
		const v = quads[i]
		if (remap[v] < 0) remap[v] = count++
		quads[i] = remap[v]
	}
	const half: Half = {
		count,
		position: new Float32Array(count * 3),
		normal: new Float32Array(count * 3),
		bone: new Uint8Array(count * 4),
		weight: new Float32Array(count * 4),
		part: new Uint8Array(count),
		centre: new Uint8Array(count),
		index: Uint32Array.from(quads),
	}

	// Slide each vertex onto the exact surface, and read the normal and the bone weights there.
	const pull = new Float32Array(boneCount)
	const e = 0.0004
	for (let v = 0; v < total; v++) {
		const o = remap[v]
		if (o < 0) continue
		let x = spot[v * 3]
		let y = spot[v * 3 + 1]
		let z = spot[v * 3 + 2]
		// The primitives near the vertex: first those that shape the surface here, then those that only pull on it.
		let near = 0
		let n = 0
		for (let c = 0; c < used.length && n < 256; c++) {
			const p = used[c]
			if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1 || z < p.z0 || z > p.z1) continue
			const slack = p.slack - h
			if (x < p.x0 + slack || x > p.x1 - slack || y < p.y0 + slack || y > p.y1 - slack || z < p.z0 + slack || z > p.z1 - slack) loose[n - near] = c
			else candidate[near++] = c
			n++
		}
		for (let c = near; c < n; c++) candidate[c] = loose[c - near]
		const centre = onCentre[v] === 1
		let f = field(used, near, x, y, z, false)
		let gx = centre ? 0 : (field(used, near, x + e, y, z, false) - f) / e
		const gy = (field(used, near, x, y + e, z, false) - f) / e
		const gz = (field(used, near, x, y, z + e, false) - f) / e
		// A crease in the field can leave no slope across the mirror plane; never divide by nothing.
		let g2 = gx * gx + gy * gy + gz * gz
		if (g2 < 1e-6) {
			gx = centre ? 0 : 1
			g2 = gx * gx + gy * gy + gz * gz + 1e-6
		}
		for (let step = 0; step < 2; step++) {
			let s = f / g2
			const limit = h / Math.sqrt(g2)
			if (s > limit) s = limit
			else if (s < -limit) s = -limit
			x -= gx * s
			y -= gy * s
			z -= gz * s
			f = step === 0 ? field(used, near, x, y, z, false) : field(used, n, x, y, z, true)
		}
		const gl = 1 / Math.sqrt(g2)
		half.position[o * 3] = centre ? 0 : x
		half.position[o * 3 + 1] = y
		half.position[o * 3 + 2] = z
		half.normal[o * 3] = gx * gl
		half.normal[o * 3 + 1] = gy * gl
		half.normal[o * 3 + 2] = gz * gl
		half.centre[o] = centre ? 1 : 0

		// Every primitive near the vertex pulls on it, less the further its surface is from the nearest one.
		let nearest = FAR
		let part = 0
		for (let c = 0; c < n; c++) {
			const p = used[candidate[c]]
			if (!p.sub && candD[c] < nearest) {
				nearest = candD[c]
				part = p.part
			}
		}
		half.part[o] = part
		const mask = allow[part]
		for (let c = 0; c < n; c++) {
			const p = used[candidate[c]]
			if (p.sub || ((mask >> p.part) & 1) === 0) continue
			let w = 1 - (candD[c] - nearest) / p.reach
			if (w <= 0) continue
			w *= w
			if (p.b0 === p.b1) pull[p.b0] += w
			else {
				const t = candT[c]
				const s = t * t * (3 - 2 * t)
				pull[p.b0] += w * (1 - s)
				pull[p.b1] += w * s
			}
		}
		let sum = 0
		for (let slot = 0; slot < 4; slot++) {
			let best = 0
			let bestW = 0
			for (let b = 0; b < boneCount; b++) {
				if (pull[b] > bestW) {
					bestW = pull[b]
					best = b
				}
			}
			half.bone[o * 4 + slot] = best
			half.weight[o * 4 + slot] = bestW
			pull[best] = 0
			sum += bestW
		}
		pull.fill(0)
		for (let slot = 0; slot < 4; slot++) half.weight[o * 4 + slot] /= sum
	}
	return half
}
