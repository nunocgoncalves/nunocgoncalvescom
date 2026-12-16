// The two 4U GPU servers. One is shut; the other is slid out on its rails with the lid off,
// showing four graphics cards, the fan wall, processors, memory and power supplies.
import * as THREE from 'three'
import { Batch, type Ctx, type Rect, LED, NY, NZ, PERF_X, PERF_Y, PX, PZ, RY, T, U, ZF, ZR, facing, ground, once, paint, style, uy } from './batch'
import type { Common } from './enclosure'
import { carrier, ears, handle, hostLabel } from './gear'
import { serverRear } from './rear'

const FONT = 'Arial, Helvetica, sans-serif'
const W = 0.2135
const H = 4 * U - 0.0012
const DEPTH = 0.7

// Graphics card: 310 mm long, 112 mm tall, 2.5 slots thick, three 90 mm fans.
const L = 0.31
const HC = 0.112
const TH = 0.05
const FAN_AT = [0.056, 0.155, 0.254]
const FAN_R = 0.0455

const backplate = style(0x2d2f34, 0.38, 0.85)
const fin = style(0xb9bdc2, 0.42, 1)
const sleeve = style(0x111113, 0.8)

let shroudGeometry: THREE.BufferGeometry | undefined
let frameGeometry: THREE.BufferGeometry | undefined

/** A rectangle with rounded corners and round holes, as straight segments so the triangle count is known. */
function plate(x0: number, y0: number, x1: number, y1: number, r: number, holes: [number, number, number][], segments: number): THREE.Shape {
	const points: THREE.Vector2[] = []
	const corners: [number, number, number][] = [
		[x1 - r, y0 + r, -Math.PI / 2],
		[x1 - r, y1 - r, 0],
		[x0 + r, y1 - r, Math.PI / 2],
		[x0 + r, y0 + r, Math.PI],
	]
	for (const [cx, cy, a0] of corners) {
		for (let i = 0; i <= 3; i++) {
			const a = a0 + (i / 3) * (Math.PI / 2)
			points.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r))
		}
	}
	const shape = new THREE.Shape(points)
	for (const [hx, hy, hr] of holes) {
		const ring: THREE.Vector2[] = []
		for (let i = 0; i < segments; i++) {
			const a = -(i / segments) * Math.PI * 2
			ring.push(new THREE.Vector2(hx + Math.cos(a) * hr, hy + Math.sin(a) * hr))
		}
		shape.holes.push(new THREE.Path(ring))
	}
	return shape
}

function shroud(): THREE.BufferGeometry {
	shroudGeometry ??= new THREE.ExtrudeGeometry(
		plate(
			0,
			0,
			L,
			HC,
			0.007,
			FAN_AT.map((x) => [x, HC / 2, FAN_R]),
			40,
		),
		{ depth: 0.0042, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 1 },
	)
	return shroudGeometry
}

/** A 120 mm fan frame, 38 mm thick, centred on its axis with its back at z = 0. */
function fanFrame(): THREE.BufferGeometry {
	frameGeometry ??= new THREE.ExtrudeGeometry(plate(-0.06, -0.06, 0.06, 0.06, 0.006, [[0, 0, 0.0578]], 36), { depth: 0.038, bevelEnabled: false })
	return frameGeometry
}

function prints(ctx: Ctx): { plate: Rect; bracket: Rect; dimm: Rect; strip: Rect; psu: Rect } {
	const plate = once(ctx, 'gpu-plate', () =>
		ctx.atlas.draw(620, 224, (pen, w, h) => {
			ground(pen, w, h, '#3a3d43')
			// Brushed grain along the card.
			for (let y = 0; y < h; y += 2) {
				pen.fillStyle = y % 4 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'
				pen.fillRect(0, y, w, 1)
			}
			// Flow-through cut-out behind the third fan, with its ribs.
			pen.fillStyle = '#08090a'
			pen.beginPath()
			pen.roundRect(22, 26, 150, h - 52, 10)
			pen.fill()
			pen.fillStyle = '#3a3d43'
			for (let x = 40; x < 170; x += 19) {
				pen.save()
				pen.translate(x, h / 2)
				pen.rotate(0.3)
				pen.fillRect(-2.5, -h / 2, 5, h)
				pen.restore()
			}
			// Pressed stripes, the retention screws round the processor, and the serial label.
			pen.strokeStyle = 'rgba(0,0,0,0.35)'
			pen.lineWidth = 3
			pen.beginPath()
			pen.moveTo(200, 0)
			pen.lineTo(250, h)
			pen.moveTo(214, 0)
			pen.lineTo(264, h)
			pen.moveTo(190, 40)
			pen.lineTo(w, 40)
			pen.stroke()
			pen.fillStyle = '#17181a'
			pen.beginPath()
			pen.roundRect(372, 68, 96, 96, 8)
			pen.fill()
			for (const [x, y] of [
				[378, 74],
				[462, 74],
				[378, 158],
				[462, 158],
				[290, 20],
				[600, 20],
				[290, 204],
				[600, 204],
				[190, 112],
			]) {
				pen.fillStyle = '#b7babd'
				pen.beginPath()
				pen.arc(x, y, 5, 0, Math.PI * 2)
				pen.fill()
				pen.fillStyle = '#2a2b2d'
				pen.fillRect(x - 3.5, y - 0.8, 7, 1.6)
				pen.fillRect(x - 0.8, y - 3.5, 1.6, 7)
			}
			pen.fillStyle = '#e9e9e4'
			pen.fillRect(492, 150, 104, 40)
			pen.fillStyle = '#151515'
			for (let x = 498; x < 590; x += 3) pen.fillRect(x, 154, (x * 7) % 3 ? 2 : 1, 20)
			pen.font = `bold 9px ${FONT}`
			pen.textBaseline = 'middle'
			pen.fillText('S/N 2407 0031 4A', 498, 182)
		}),
	)
	const bracket = once(ctx, 'gpu-bracket', () =>
		ctx.atlas.draw(112, 248, (pen, w, h) => {
			ground(pen, w, h, '#b9bdc0')
			pen.fillStyle = '#141516'
			for (let y = 20; y < h - 20; y += 10) {
				for (let x = 62 + ((y / 10) % 2) * 5; x < 104; x += 10) {
					pen.beginPath()
					pen.arc(x, y, 3.4, 0, Math.PI * 2)
					pen.fill()
				}
			}
			for (let k = 0; k < 4; k++) {
				const y = 26 + k * 54
				pen.beginPath()
				if (k === 3) pen.roundRect(18, y, 26, 34, 3)
				else {
					pen.moveTo(18, y)
					pen.lineTo(42, y)
					pen.lineTo(42, y + 34)
					pen.lineTo(24, y + 34)
					pen.lineTo(18, y + 28)
					pen.closePath()
				}
				pen.fill()
			}
		}),
	)
	const dimm = once(ctx, 'dimm', () =>
		ctx.atlas.draw(266, 62, (pen, w, h) => {
			ground(pen, w, h, '#1f4f31')
			pen.fillStyle = '#0d0e0f'
			for (let k = 0; k < 9; k++) pen.fillRect(8 + k * 28.5 + (k > 4 ? 6 : 0), 12, 21, 30)
			pen.fillStyle = '#ecebe5'
			pen.fillRect(96, 16, 82, 22)
			pen.fillStyle = '#161616'
			pen.font = `bold 9px ${FONT}`
			pen.textBaseline = 'middle'
			pen.fillText('64GB 2Rx4 DDR5', 100, 22)
			pen.fillText('4800 RDIMM ECC', 100, 32)
			pen.fillStyle = '#c9a23f'
			pen.fillRect(4, h - 9, w - 8, 9)
		}),
	)
	const strip = once(ctx, 'gpu-strip', () =>
		ctx.atlas.draw(820, 36, (pen, w, h) => {
			ground(pen, w, h, '#1a1b1e')
			pen.fillStyle = '#c3c5c1'
			pen.strokeStyle = '#c3c5c1'
			pen.font = `bold 10px ${FONT}`
			pen.textBaseline = 'middle'
			pen.textAlign = 'center'
			// Power symbol.
			pen.lineWidth = 1.6
			pen.beginPath()
			pen.arc(690, 9, 4.5, -Math.PI * 0.3, Math.PI * 1.3)
			pen.moveTo(690, 2.5)
			pen.lineTo(690, 9)
			pen.stroke()
			pen.fillText('RST', 742, 9)
			const names = ['PWR', 'DISK', 'LAN1', 'LAN2', 'FAULT']
			names.forEach((text, i) => pen.fillText(text, 40 + i * 50, 9))
			pen.fillText('GPU', 322, 9)
			for (let i = 0; i < 4; i++) pen.fillText(String(i), 362 + i * 34, 9)
			// Two USB sockets.
			for (const x of [540, 586]) {
				pen.fillStyle = '#b9bcbe'
				pen.fillRect(x, 8, 30, 15)
				pen.fillStyle = '#070708'
				pen.fillRect(x + 2, 10, 26, 11)
				pen.fillStyle = '#1d55b5'
				pen.fillRect(x + 4, 15, 22, 4)
			}
		}),
	)
	const psu = once(ctx, 'psu-label', () =>
		ctx.atlas.draw(260, 170, (pen, w, h) => {
			ground(pen, w, h, '#e6e5df')
			pen.fillStyle = '#17181a'
			pen.textBaseline = 'middle'
			pen.font = `bold 20px ${FONT}`
			pen.fillText('2000 W  80+ TITANIUM', 12, 20)
			pen.font = `13px ${FONT}`
			pen.fillText('INPUT 200-240 V~  50/60 Hz  11.5 A', 12, 46)
			pen.fillText('OUTPUT +12 V  163 A    +12 Vsb  3 A', 12, 64)
			pen.fillText('Hot-swap redundant power module', 12, 82)
			pen.fillStyle = '#f2c200'
			pen.fillRect(12, 100, w - 24, 56)
			pen.fillStyle = '#17181a'
			pen.font = `bold 14px ${FONT}`
			pen.fillText('CAUTION  HAZARDOUS VOLTAGE', 22, 116)
			pen.font = `12px ${FONT}`
			pen.fillText('Disconnect all power cords', 22, 134)
			pen.fillText('before servicing. No user parts.', 22, 148)
		}),
	)
	return { plate, bracket, dimm, strip, psu }
}

/** One graphics card as its own tagged object. `frame` puts its tail-end bottom centre; it runs towards -Z. */
function card(ctx: Ctx, frame: THREE.Matrix4, index: number): THREE.Group {
	const p = prints(ctx)
	const origin = new THREE.Vector3(0, HC / 2, -L / 2).applyMatrix4(frame)
	const k = new Batch(ctx.atlas, origin)
	const x0 = -TH / 2
	k.in(frame, () => {
		// Shroud with three fan openings, wrapped a little over the top and bottom edges.
		k.add(shroud(), T(x0 + 0.0008, 0, 0).multiply(RY(Math.PI / 2)), paint.plastic)
		k.span(x0 + 0.004, -0.004, HC - 0.0015, HC + 0.0012, -L, 0, paint.plastic)
		k.span(x0 + 0.004, 0.02, -0.0012, 0.0015, -L, 0, paint.plastic)
		k.span(x0 + 0.006, -0.0055, HC + 0.0012, HC + 0.0016, -L + 0.03, -0.03, paint.grey)
		k.span(x0 + 0.004, 0.0225, 0, HC, -0.003, 0, paint.plastic)
		for (const s of FAN_AT) {
			// Motor hub seen through the rotor, and the three stator arms behind it.
			k.cyl(x0 + 0.012, HC / 2, -s, 0.014, 0.004, 'x', paint.plastic, 16)
			for (let a = 0; a < 3; a++) {
				const m = T(x0 + 0.0125, HC / 2, -s).multiply(new THREE.Matrix4().makeRotationX(a * 2.094 + 0.4))
				k.in(m, () => k.span(-0.001, 0.001, 0, FAN_R, -0.002, 0.002, paint.plastic, NY))
			}
			ctx.fans.add(frame, x0 + 0.0052, HC / 2, -s, 'nx', 1, 0.92 + ((index * 3 + Math.round(s * 100)) % 7) * 0.03)
		}
		// Fin stack with heat pipes through it.
		for (let z = -0.012; z > -L + 0.014; z -= 0.0045) k.span(x0 + 0.0135, 0.016, 0.003, HC - 0.003, z - 0.001, z, fin, PX | NY)
		for (const [x, y] of [
			[-0.004, HC - 0.012],
			[0.004, HC - 0.02],
			[0.011, HC - 0.012],
		]) {
			k.cyl(x, y, -L / 2, 0.003, L - 0.04, 'z', paint.nickel, 8, 1, true)
		}
		// Circuit board, edge connector, backplate.
		k.span(0.0168, 0.0184, -0.004, HC - 0.01, -L + 0.001, -0.07, paint.pcbBlack)
		k.span(0.0168, 0.0184, -0.0125, -0.004, -L + 0.045, -L + 0.134, paint.pcbBlack)
		k.span(0.0165, 0.0187, -0.0125, -0.0065, -L + 0.047, -L + 0.132, paint.gold)
		k.span(0.0222, 0.0238, 0, HC, -L + 0.001, 0, backplate, 0, { px: p.plate })
		for (const z of [-0.02, -0.12, -0.2, -0.29]) for (const y of [0.012, HC - 0.012]) k.cyl(0.0205, y, z, 0.002, 0.004, 'x', paint.darkSteel, 6, 1, true)
		// Slot bracket with the display outputs, and its tab over the retention bar.
		k.span(x0 - 0.004, 0.0265, -0.014, HC + 0.004, -L - 0.001, -L, paint.steel, 0, { nz: p.bracket })
		k.span(x0 - 0.004, 0.0265, HC + 0.003, HC + 0.004, -L - 0.012, -L, paint.steel)
		// Power socket on the top edge.
		k.span(0.004, 0.0165, HC - 0.012, HC + 0.006, -0.142, -0.118, paint.plastic)
		k.in(facing('py', -0.0145, HC + 0.0018, -0.05), () => hostLabel(ctx, k, `GPU ${index}`, 0, 0, 0, 0.0062))
	})
	const group = new THREE.Group()
	group.position.copy(origin)
	group.add(k.mesh(ctx.surface))
	group.userData.part = `gpu:${index}`
	return group
}

/** The front of a GPU server, in the server's frame: drive bays, a perforated grille over three fans, and the control strip. */
function front(ctx: Ctx, u: number, name: string, shut: boolean): void {
	const b = ctx.main
	const p = prints(ctx)
	const frame = b.m.clone()
	// Sheet-metal face around the openings.
	b.span(-W, W, 0, 0.0034, -0.002, 0, paint.coatDark)
	b.span(-W, W, 0.0306, 0.036, -0.002, 0, paint.coatDark)
	for (const sx of [-1, 1]) b.span(Math.min(sx * 0.2045, sx * W), Math.max(sx * 0.2045, sx * W), 0.0034, 0.156, -0.002, 0, paint.coatDark)
	b.span(-W, W, 0.156, H, -0.002, 0, paint.coatDark)
	b.quad([-0.2075, 0.0034, -0.0005], [0.2075, 0.0034, -0.0005], [0.2075, 0.0306, -0.0005], [-0.2075, 0.0306, -0.0005], paint.void)
	for (let col = 0; col < 4; col++) carrier(ctx, frame, -0.2075 + col * 0.1038, 0.0038, 0.0002, 0.1036, 0.0263, u * 31 + col, col !== 3)
	ctx.perf.in(frame, () => {
		ctx.perf.quad([-0.2045, 0.036, -0.0006], [0.2045, 0.036, -0.0006], [0.2045, 0.156, -0.0006], [-0.2045, 0.156, -0.0006], paint.coat, {
			u0: 0,
			v0: 0,
			u1: 0.409 / PERF_X,
			v1: 0.12 / PERF_Y,
		})
	})
	// Fan wall behind the grille.
	for (const x of [-0.135, 0, 0.135]) {
		b.add(fanFrame(), T(x, 0.096, -0.05), paint.plastic)
		b.cyl(x, 0.096, -0.046, 0.02, 0.008, 'z', paint.plastic, 20)
		b.span(x - 0.058, x + 0.058, 0.094, 0.098, -0.05, -0.046, paint.plastic)
		b.span(x - 0.002, x + 0.002, 0.038, 0.154, -0.05, -0.046, paint.plastic)
		b.bevel(x - 0.02, x + 0.02, 0.156, 0.1585, -0.045, -0.02, 0.0006, paint.tab)
		ctx.fans.add(frame, x, 0.096, -0.028, 'pz', 1.26, 0.8 + (x + 0.2) * 0.5)
	}
	for (const x of [-0.2035, -0.0675, 0.0675, 0.2035]) b.span(x - 0.0085, x + 0.0085, 0.036, 0.156, -0.05, -0.012, paint.darkSteel)
	if (shut) b.quad([-W, 0.036, -0.0505], [W, 0.036, -0.0505], [W, 0.156, -0.0505], [-W, 0.156, -0.0505], paint.void)
	// Control strip.
	b.bevel(-0.205, 0.205, 0.1585, 0.1745, 0, 0.003, 0.0008, paint.plastic, p.strip)
	const lx = (px: number): number => -0.205 + (px / 820) * 0.41
	const zl = 0.003
	const modes = [LED.steady, LED.activity, LED.link, LED.link, LED.off]
	const colors = [0x35e05a, 0xffa020, 0x35e05a, 0x35e05a, 0xff3020]
	modes.forEach((mode, i) => ctx.lights.add(frame, lx(40 + i * 50), 0.163, zl, 0.0022, 0.0022, 'pz', colors[i], mode, 0.7))
	for (let i = 0; i < 4; i++) ctx.lights.add(frame, lx(362 + i * 34), 0.163, zl, 0.0022, 0.0022, 'pz', 0x35e05a, LED.busy, 0.9)
	b.cyl(lx(690), 0.1625, zl + 0.0006, 0.0032, 0.0014, 'z', paint.grey, 14)
	b.cyl(lx(742), 0.1625, zl + 0.0004, 0.0016, 0.001, 'z', paint.grey, 10)
	hostLabel(ctx, b, name, lx(790), 0.1665, zl + 0.0002)
	for (const sx of [-1, 1]) handle(b, sx * 0.2265, 0.05, 0.127, 0.0025, 0.03, 0.0045, paint.darkSteel)
}

/** A 4U GPU server whose bottom is at U number u. Pulled out by `pulled` metres, it has its lid off; returns its four cards. */
export function gpuServer(ctx: Ctx, pr: Common, u: number, name: string, pulled = 0): THREE.Group[] {
	const b = ctx.main
	const p = prints(ctx)
	const y0 = uy(u) + 0.0006
	const F = T(0, y0, ZF + pulled)
	const cards: THREE.Group[] = []
	b.in(T(0, 0, pulled), () => ears(b, pr, u, 4))
	b.in(F, () => {
		front(ctx, u, name, pulled === 0)
		if (pulled === 0) {
			b.span(-W, W, 0, H, -DEPTH, -0.002, paint.zinc, PZ | NZ)
			return
		}
		const t = 0.0012
		// The tub: floor, sides with folded lips, rear wall.
		b.span(-W, W, 0, t, -DEPTH, -0.002, paint.zinc)
		for (const sx of [-1, 1]) {
			b.span(Math.min(sx * W, sx * (W - t)), Math.max(sx * W, sx * (W - t)), t, H, -DEPTH, -0.002, paint.zinc)
			b.span(Math.min(sx * (W - t), sx * (W - 0.011)), Math.max(sx * (W - t), sx * (W - 0.011)), H - t, H, -DEPTH, -0.002, paint.zinc)
		}
		b.span(-W, W, t, H, -DEPTH, -DEPTH + t, paint.zinc, NZ)
		// Drive cage under the fan wall.
		b.span(-0.2085, 0.2085, t, 0.0325, -0.155, -0.002, paint.zinc)
		b.span(-0.2085, 0.2085, 0.0325, 0.036, -0.052, -0.01, paint.darkSteel)

		// Riser board with four slots, on standoffs.
		b.span(-0.2, 0.2, 0.02, 0.0216, -0.376, -0.162, paint.pcbBlack)
		for (const x of [-0.19, 0, 0.19]) for (const z of [-0.17, -0.368]) b.cyl(x, 0.0106, z, 0.003, 0.0188, 'y', paint.zinc, 6)
		// Retention bar for the slot brackets.
		b.span(-W + t, W - t, 0.1445, 0.152, -0.3815, -0.3705, paint.darkSteel)
		// Power distribution strip, then the main board behind it.
		b.span(-0.195, 0.195, 0.012, 0.0136, -0.394, -0.379, paint.pcbBlack)
		b.span(-0.205, 0.205, 0.012, 0.0136, -0.548, -0.396, paint.pcb)
		for (let i = 0; i < 4; i++) {
			const xc = -0.145 + i * 0.1
			const yc = 0.036
			const zt = -0.058
			const xb = xc + 0.0176
			b.span(xb - 0.0038, xb + 0.0038, 0.0216, 0.0325, -0.368 + 0.04, -0.368 + 0.139, paint.plastic)
			b.span(xb + 0.0038, xb + 0.0062, 0.0216, 0.0355, -0.368 + 0.134, -0.368 + 0.141, paint.white)
			cards.push(card(ctx, F.clone().multiply(T(xc, yc, zt)), i))
			b.screw(xc, yc + HC + 0.004, -0.376, 0.003, paint.steel, pr.screw)
			// Power lead: a plug on the card's top edge, two sleeved runs back over the bar and down to the strip.
			const px = xc + 0.0102
			const zc = zt - 0.13
			const top = yc + HC
			b.span(px - 0.0065, px + 0.0065, top + 0.006, top + 0.017, zc - 0.011, zc + 0.011, paint.plastic)
			b.span(px - 0.008, px + 0.008, 0.0136, 0.026, -0.392, -0.381, paint.plastic)
			for (const dx of [-0.0032, 0.0032]) {
				const sag = (i % 2) * 0.004 + (dx > 0 ? 0.002 : 0)
				b.tube(
					[
						[px + dx, top + 0.015, zc],
						[px + dx, top + 0.024, zc - 0.006],
						[px + dx, top + 0.027, zc - 0.024],
						[px + dx * 1.4, top + 0.024 - sag, zc - 0.09],
						[px + dx * 1.4, top + 0.023 - sag, -0.33],
						[px + dx, top + 0.02, -0.372],
						[px + dx, top + 0.004, -0.39],
						[px + dx, 0.08, -0.392],
						[px + dx, 0.03, -0.3865],
						[px + dx, 0.022, -0.3865],
					],
					0.003,
					sleeve,
					6,
					40,
				)
			}
			// Signal cable from the riser to the main board.
			b.tube(
				[
					[xc - 0.012, 0.0225, -0.35],
					[xc - 0.012, 0.031, -0.365],
					[xc - 0.012, 0.029, -0.39],
					[xc - 0.012, 0.02, -0.404],
					[xc - 0.012, 0.014, -0.404],
				],
				0.0032,
				style(0x3f6fb5, 0.6),
				6,
				14,
			)
			b.span(xc - 0.019, xc - 0.005, 0.0216, 0.026, -0.354, -0.346, paint.plastic)
			b.span(xc - 0.019, xc - 0.005, 0.0136, 0.018, -0.408, -0.4, paint.plastic)
		}

		// Two processors under passive heatsinks, eight memory modules each.
		for (const sx of [-1, 1]) {
			const cx = sx * 0.105
			const cz = -0.475
			b.span(cx - 0.042, cx + 0.042, 0.0136, 0.019, cz - 0.047, cz + 0.047, paint.grey)
			b.span(cx - 0.046, cx + 0.046, 0.019, 0.025, cz - 0.05, cz + 0.05, paint.alu)
			for (let x = cx - 0.045; x < cx + 0.0452; x += 0.003) b.span(x - 0.0005, x + 0.0005, 0.025, 0.094, cz - 0.05, cz + 0.05, paint.alu, NY)
			for (const dx of [-1, 1]) {
				for (const dz of [-1, 1]) {
					b.cyl(cx + dx * 0.043, 0.0275, cz + dz * 0.055, 0.0035, 0.005, 'y', paint.steel, 10)
				}
				for (let j = 0; j < 4; j++) {
					const x = cx + dx * (0.054 + j * 0.0082)
					b.span(x - 0.003, x + 0.003, 0.0136, 0.019, cz - 0.071, cz + 0.071, paint.plastic)
					b.span(x - 0.0007, x + 0.0007, 0.0175, 0.0485, cz - 0.0665, cz + 0.0665, paint.pcb, NY, { px: p.dimm, nx: p.dimm })
					for (const dz of [-1, 1]) b.span(x - 0.0025, x + 0.0025, 0.019, 0.027, cz + dz * 0.0685 - 0.0025, cz + dz * 0.0685 + 0.0025, paint.white)
				}
			}
			// Voltage regulator: a row of chokes and a small heatsink beside the socket.
			for (let j = 0; j < 6; j++) b.box(cx - 0.035 + j * 0.014, 0.0176, cz + 0.064, 0.01, 0.008, 0.01, paint.grey)
			b.span(cx - 0.04, cx + 0.04, 0.0136, 0.03, cz - 0.068, cz - 0.058, paint.alu)
		}

		// Power supplies in their cage at the back, the wiring forward from them, and the I/O block.
		b.span(0.0575, 0.2105, t, 0.085, -DEPTH + t, -0.556, paint.zinc)
		b.span(0.1335, 0.1345, 0.085, 0.0855, -DEPTH + t, -0.556, paint.darkSteel)
		b.in(facing('py', 0, 0.0853, 0), () => {
			for (const x of [0.096, 0.172]) b.label(x, 0.582, 0, 0.062, 0.0405, paint.white, p.psu)
		})
		for (let j = 0; j < 3; j++) {
			const x = 0.176 + j * 0.011
			b.tube(
				[
					[x, 0.05 + j * 0.008, -0.556],
					[x + 0.006, 0.04 + j * 0.006, -0.535],
					[0.199 + j * 0.003, 0.024 + j * 0.006, -0.5],
					[0.2 + j * 0.003, 0.022 + j * 0.006, -0.42],
					[0.192, 0.022, -0.393],
					[0.18 - j * 0.012, 0.017, -0.387],
				],
				0.0042,
				sleeve,
				6,
				24,
			)
		}
		b.span(-0.2, -0.07, 0.0136, 0.05, -DEPTH + t, -0.66, paint.steel)
		b.span(-0.05, 0.04, 0.0136, 0.0152, -0.69, -0.56, paint.pcb)
		b.span(-0.03, 0.02, 0.0152, 0.024, -0.64, -0.59, paint.alu)
	})
	serverRear(ctx, F.clone().multiply(T(0, 0, -DEPTH)), 4)

	if (pulled > 0) {
		// Three-part slides: the outer member stays on the rack rails, the inner is screwed to the chassis.
		const yc = y0 + H / 2
		for (const sx of [-1, 1]) {
			const s = (a: number, c: number): [number, number] => [Math.min(sx * a, sx * c), Math.max(sx * a, sx * c)]
			b.span(...s(0.2214, 0.2254), yc - 0.02, yc + 0.02, ZR + 0.002, ZF - 0.003, paint.zinc)
			b.span(...s(0.2176, 0.2214), yc - 0.016, yc + 0.016, ZF - 0.36, ZF + pulled - 0.31, paint.steel)
			b.span(...s(0.2136, 0.2176), yc - 0.012, yc + 0.012, ZF + pulled - DEPTH, ZF + pulled - 0.02, paint.zinc)
			for (let z = ZF + pulled - 0.6; z < ZF + pulled - 0.05; z += 0.18) b.cyl(sx * 0.2178, yc, z, 0.004, 0.0012, 'x', paint.steel, 10)
		}
	}
	return cards
}
