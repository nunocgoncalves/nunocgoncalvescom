// The cabinet: a 42U, 600 x 1070 x 1991 mm enclosure with EIA-310 square-hole rails,
// split side panels, a perforated front door and split perforated rear doors, casters and feet.
import * as THREE from 'three'
import { type Ctx, type Rect, PERF_X, PERF_Y, PZ, RY, T, U, Y0, ZF, ZR, facing, ground, paint, style, uy } from './batch'

export interface Common {
	screw: Rect
	holes: Rect
	numbers: Rect[]
}

const RAIL = '#24262a'
const rail = style(0x24262a, 0.5, 0.2)

/** Prints used all over the rack. */
export function commonPrints(ctx: Ctx): Common {
	const screw = ctx.atlas.draw(40, 40, (pen, w, h) => {
		ground(pen, w, h, '#cfcfcf')
		pen.fillStyle = '#2e2e2e'
		pen.fillRect(8, 17.5, 24, 5)
		pen.fillRect(17.5, 8, 5, 24)
	})
	// One rack unit of rail: three 9.5 mm square holes at 6.35, 22.225 and 38.1 mm from the bottom.
	const holes = ctx.atlas.draw(64, 178, (pen, w, h) => {
		ground(pen, w, h, RAIL)
		for (const mm of [6.35, 22.225, 38.1]) {
			const y = h - (mm / 44.45) * h
			pen.fillStyle = '#4a4d52'
			pen.fillRect(28.6 - 19.5, y - 19.5, 39, 39)
			pen.fillStyle = '#040404'
			pen.fillRect(28.6 - 19, y - 19, 37, 37)
		}
	})
	const numbers: Rect[] = []
	for (let n = 1; n <= 42; n++) {
		numbers.push(
			ctx.atlas.draw(36, 178, (pen, w, h) => {
				ground(pen, w, h, RAIL)
				pen.fillStyle = '#8d8f8c'
				pen.fillRect(0, 0, 14, 1.5)
				pen.fillRect(0, h - 1.5, 14, 1.5)
				pen.fillStyle = '#dcdcd6'
				pen.font = 'bold 17px Arial, Helvetica, sans-serif'
				pen.textAlign = 'center'
				pen.textBaseline = 'middle'
				pen.fillText(String(n), w / 2, h / 2 + 1)
			}),
		)
	}
	return { screw, holes, numbers }
}

function rails(ctx: Ctx, pr: Common, zf: number): void {
	const b = ctx.main
	const top = Y0 + 42 * U
	for (const sx of [-1, 1]) {
		const inner = sx * 0.2254
		const split = sx * 0.2414
		const outer = sx * 0.2505
		b.span(Math.min(inner, outer), Math.max(inner, outer), Y0, top, zf - 0.002, zf, rail, PZ)
		b.span(Math.min(outer, outer - sx * 0.002), Math.max(outer, outer - sx * 0.002), Y0, top, zf - 0.05, zf - 0.002, rail)
		for (let n = 1; n <= 42; n++) {
			const y0 = uy(n)
			const y1 = y0 + U
			const h = pr.holes
			if (sx > 0) {
				b.quad([inner, y0, zf], [split, y0, zf], [split, y1, zf], [inner, y1, zf], rail, h)
				b.quad([split, y0, zf], [outer, y0, zf], [outer, y1, zf], [split, y1, zf], rail, pr.numbers[n - 1])
			} else {
				b.quad([split, y0, zf], [inner, y0, zf], [inner, y1, zf], [split, y1, zf], rail, { u0: h.u1, v0: h.v0, u1: h.u0, v1: h.v1 })
				b.quad([outer, y0, zf], [split, y0, zf], [split, y1, zf], [outer, y1, zf], rail, pr.numbers[n - 1])
			}
		}
	}
}

/** A door leaf: hinge on the local Y axis, leaf towards +X, outside towards +Z. */
function leaf(ctx: Ctx, m: THREE.Matrix4, width: number, handle: boolean): void {
	const b = ctx.main
	const c = paint.coat
	const y0 = 0.058
	const y1 = 1.985
	const t = 0.022
	const f = 0.032
	const build = (): void => {
		b.span(0, f, y0, y1, 0, t, c)
		b.span(width - f, width, y0, y1, 0, t, c)
		b.span(f, width - f, y0, y0 + f, 0, t, c)
		b.span(f, width - f, y1 - f, y1, 0, t, c)
		const w = width - f * 2
		const h = y1 - y0 - f * 2
		ctx.perf.quad([f, y0 + f, t - 0.004], [width - f, y0 + f, t - 0.004], [width - f, y1 - f, t - 0.004], [f, y1 - f, t - 0.004], c, {
			u0: 0,
			v0: 0,
			u1: w / PERF_X,
			v1: h / PERF_Y,
		})
		for (const y of [0.3, 1.02, 1.74]) {
			b.cyl(-0.005, y, t / 2, 0.0065, 0.07, 'y', paint.darkSteel, 12)
			b.span(-0.002, 0.02, y - 0.03, y + 0.03, -0.002, 0, paint.darkSteel)
		}
		if (handle) {
			const x = width - f / 2
			b.rbox(x, 1.05, t + 0.004, 0.026, 0.17, 0.008, 0.003, paint.plastic)
			b.rbox(x, 1.035, t + 0.013, 0.02, 0.12, 0.012, 0.004, paint.grey)
			b.cyl(x, 1.118, t + 0.009, 0.007, 0.004, 'z', paint.steel, 14)
			b.span(x - 0.0008, x + 0.0008, 1.114, 1.122, t + 0.011, t + 0.0113, paint.void)
			// Latch rod on the inside of the stile.
			b.cyl(x, (y0 + y1) / 2, -0.006, 0.004, y1 - y0 - 0.06, 'y', paint.zinc, 8)
			b.span(x - 0.02, x + 0.02, 1.0, 1.09, -0.016, 0, paint.darkSteel)
		}
	}
	b.in(m, () => ctx.perf.in(m, build))
}

export function enclosure(ctx: Ctx, pr: Common): void {
	const b = ctx.main
	const c = paint.coat

	// Frame: four posts, a base and a top ring, and the roof.
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) b.box(sx * 0.269, 1.0215, sz * 0.4875, 0.038, 1.873, 0.045, c)
		b.span(Math.min(sx * 0.25, sx * 0.288), Math.max(sx * 0.25, sx * 0.288), 0.05, 0.09, -0.465, 0.465, c)
		b.span(Math.min(sx * 0.25, sx * 0.288), Math.max(sx * 0.25, sx * 0.288), 1.958, 1.975, -0.465, 0.465, c)
		b.span(Math.min(sx * 0.25, sx * 0.288), Math.max(sx * 0.25, sx * 0.288), 1.0, 1.03, -0.465, 0.465, c)
	}
	for (const sz of [-1, 1]) {
		b.span(-0.288, 0.288, 0.05, 0.09, Math.min(sz * 0.465, sz * 0.51), Math.max(sz * 0.465, sz * 0.51), c)
		b.span(-0.288, 0.288, 1.958, 1.975, Math.min(sz * 0.465, sz * 0.51), Math.max(sz * 0.465, sz * 0.51), c)
	}
	for (const z of [-0.2, 0.2]) b.span(-0.25, 0.25, 0.05, 0.064, z - 0.025, z + 0.025, c)
	b.in(facing('py'), () => {
		b.bevel(-0.3, 0.3, -0.51, 0.51, 1.975, 1.991, 0.004, c, undefined, 0)
		// Cable-entry covers at the back of the roof and a row of fixing screws.
		for (const x of [-0.14, 0.14]) {
			b.bevel(x - 0.11, x + 0.11, 0.36, 0.47, 1.991, 1.9928, 0.0008, paint.coatDark)
			for (const sx of [-1, 1]) for (const y of [0.37, 0.46]) b.screw(x + sx * 0.1, y, 1.9928, 0.0035, paint.darkSteel, pr.screw)
		}
		for (const sx of [-1, 1]) for (const y of [-0.49, 0, 0.49]) b.screw(sx * 0.285, y, 1.991, 0.004, paint.darkSteel, pr.screw)
	})

	// Side panels, split at mid height, each with a lock.
	for (const face of ['px', 'nx'] as const) {
		b.in(facing(face), () => {
			for (const [y0, y1] of [
				[0.056, 1.0205],
				[1.0245, 1.987],
			]) {
				b.bevel(-0.508, 0.508, y0, y1, 0.288, 0.3, 0.003, c, undefined, 0)
				b.cyl(0, y1 - 0.05, 0.3008, 0.009, 0.0016, 'z', paint.steel, 16)
				b.span(-0.001, 0.001, y1 - 0.055, y1 - 0.045, 0.3016, 0.3018, paint.void)
				b.rbox(0, y1 - 0.09, 0.3005, 0.07, 0.022, 0.004, 0.0015, paint.coatDark)
			}
		})
	}

	rails(ctx, pr, ZF)
	b.in(RY(Math.PI), () => rails(ctx, pr, -ZR))

	// Front door on the +X posts, swung right round; rear doors opened wide.
	leaf(ctx, T(0.292, 0, 0.512).multiply(RY(THREE.MathUtils.degToRad(168))).scale(new THREE.Vector3(-1, 1, 1)), 0.584, true)
	leaf(ctx, T(0.292, 0, -0.512).multiply(RY(Math.PI + THREE.MathUtils.degToRad(-112))), 0.2915, true)
	leaf(ctx, T(-0.292, 0, -0.512).multiply(RY(Math.PI + THREE.MathUtils.degToRad(104))).scale(new THREE.Vector3(-1, 1, 1)), 0.2915, false)

	// Casters under the base and a levelling foot at each corner, wound down to the ground.
	const turn = [0.5, -0.9, 2.4, 0.2]
	let k = 0
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			b.in(T(sx * 0.2, 0, sz * 0.4).multiply(RY(turn[k++])), () => {
				b.span(-0.032, 0.032, 0.046, 0.05, -0.038, 0.038, paint.zinc)
				b.cyl(0, 0.041, 0, 0.016, 0.01, 'y', paint.zinc, 16)
				for (const side of [-1, 1]) b.span(side * 0.0125 - 0.0012, side * 0.0125 + 0.0012, 0.012, 0.038, 0.002, 0.036, paint.zinc)
				b.span(-0.0137, 0.0137, 0.036, 0.0385, -0.004, 0.036, paint.zinc)
				b.cyl(0, 0.0235, 0.02, 0.0235, 0.019, 'x', paint.rubber, 24)
				b.cyl(0, 0.0235, 0.02, 0.011, 0.0205, 'x', paint.grey, 16)
				b.cyl(0, 0.0235, 0.02, 0.004, 0.03, 'x', paint.steel, 8)
			})
			const x = sx * 0.269
			const z = sz * 0.4875
			b.cyl(x, 0.031, z, 0.006, 0.04, 'y', paint.zinc, 10)
			b.cyl(x, 0.046, z, 0.011, 0.007, 'y', paint.zinc, 6)
			b.cyl(x, 0.012, z, 0.012, 0.006, 'y', paint.zinc, 6)
			b.cyl(x, 0.005, z, 0.022, 0.01, 'y', paint.darkSteel, 20, 0.82)
		}
	}
}
