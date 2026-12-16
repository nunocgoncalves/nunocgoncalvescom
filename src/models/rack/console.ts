// The 1U console drawer: a tray on slides with a keyboard and touchpad, and a 17-inch LCD
// hinged at the back of the tray, flipped up. The drawer is pulled fully out.
import * as THREE from 'three'
import type { Screen } from '../api'
import { mat } from '../kit'
import { Batch, type Ctx, type V3, LED, RX, T, ZF, ground, paint, style, sub, uy } from './batch'
import type { Common } from './enclosure'
import { ears, hostLabel } from './gear'

const FONT = 'Arial, Helvetica, sans-serif'
const W = 0.2135
const KU = 0.0185
const KS = 2600

type Key = [label: string, width?: number, rows?: number]
const gap: Key = ['', 0.5]
const skip: Key = ['', 1]
const ROWS: Key[][] = [
	[['Esc'], ['F1'], ['F2'], ['F3'], ['F4'], ['F5'], ['F6'], ['F7'], ['F8'], ['F9'], ['F10'], ['F11'], ['F12'], ['Ins'], ['Del'], gap, ['PrtSc'], ['ScrLk'], ['Pause'], ['Home']],
	[['`|~'], ['1|!'], ['2|@'], ['3|#'], ['4|$'], ['5|%'], ['6|^'], ['7|&'], ['8|*'], ['9|('], ['0|)'], ['-|_'], ['=|+'], ['Backspace', 2], gap, ['Num'], ['/'], ['*'], ['-']],
	[['Tab', 1.5], ['Q'], ['W'], ['E'], ['R'], ['T'], ['Y'], ['U'], ['I'], ['O'], ['P'], ['[|{'], [']|}'], ['\\||', 1.5], gap, ['7'], ['8'], ['9'], ['+', 1, 2]],
	[['Caps', 1.75], ['A'], ['S'], ['D'], ['F'], ['G'], ['H'], ['J'], ['K'], ['L'], [';|:'], ["'|\""], ['Enter', 2.25], gap, ['4'], ['5'], ['6'], skip],
	[['Shift', 2.25], ['Z'], ['X'], ['C'], ['V'], ['B'], ['N'], ['M'], [',|<'], ['.|>'], ['/|?'], ['Shift', 1.75], ['\u2191'], gap, ['1'], ['2'], ['3'], ['Enter', 1, 2]],
	[['Ctrl', 1.25], ['Fn'], ['Alt', 1.25], [' ', 5.5], ['Alt', 1.25], ['Ctrl', 1.75], ['\u2190'], ['\u2193'], ['\u2192'], gap, ['0', 2], ['.'], skip],
]
const KW = 19.5 * KU
const KD = 0.6 * KU + 0.002 + 5 * KU
/** The back and front edges of a keyboard row, measured from the back of the keyboard. */
const rowZ = (r: number): [number, number] => (r === 0 ? [0, 0.6 * KU] : [0.6 * KU + 0.002 + (r - 1) * KU, 0.6 * KU + 0.002 + r * KU])

export interface Console {
	drawer: THREE.Group
	/** The lit panel; `setPower` dims it. */
	panel: THREE.MeshStandardMaterial
	eye: THREE.Vector3
	target: THREE.Vector3
}

export function consoleDrawer(ctx: Ctx, pr: Common, u: number, display: Screen): Console {
	const b = ctx.main
	const y0 = uy(u) + 0.0005
	const H = 0.0435
	const zFront = ZF + 0.43
	const zh = zFront - 0.335
	const yd = y0 + 0.0165
	const deck = style(0x212226, 0.55)
	const cap = style(0x2e3035, 0.5)

	// The housing that stays in the rack.
	b.span(-W, W, y0 + H - 0.001, y0 + H, ZF - 0.48, ZF, paint.coat)
	b.span(-W, W, y0, y0 + 0.001, ZF - 0.48, ZF, paint.coat)
	for (const sx of [-1, 1]) b.span(Math.min(sx * W, sx * (W - 0.001)), Math.max(sx * W, sx * (W - 0.001)), y0 + 0.001, y0 + H - 0.001, ZF - 0.48, ZF, paint.coat)
	b.span(-W, W, y0 + 0.001, y0 + H - 0.001, ZF - 0.48, ZF - 0.479, paint.coat)
	b.quad([-W, y0, ZF - 0.14], [W, y0, ZF - 0.14], [W, y0 + H, ZF - 0.14], [-W, y0 + H, ZF - 0.14], paint.void)
	ears(b, pr, u, 1)
	ctx.inlets.push([-0.15, y0 + 0.02, ZF - 0.48])

	const origin = new THREE.Vector3(0, y0 + H / 2, ZF + 0.2)
	const k = new Batch(ctx.atlas, origin)
	const m = new THREE.Matrix4()

	// Slides and the tray.
	for (const sx of [-1, 1]) {
		k.span(Math.min(sx * 0.2085, sx * 0.2118), Math.max(sx * 0.2085, sx * 0.2118), y0 + 0.011, y0 + 0.031, ZF - 0.13, zFront, paint.steel)
		k.span(Math.min(sx * 0.2065, sx * 0.2085), Math.max(sx * 0.2065, sx * 0.2085), y0 + 0.003, y0 + 0.024, ZF - 0.1, zFront, paint.coat)
		for (let z = ZF + 0.04; z < zFront - 0.03; z += 0.12) k.cyl(sx * 0.212, y0 + 0.021, z, 0.003, 0.001, 'x', paint.zinc, 8)
	}
	k.span(-0.2065, 0.2065, y0 + 0.003, y0 + 0.005, ZF - 0.1, zFront, paint.coat)
	k.span(-0.2065, 0.2065, y0 + 0.005, yd, zh - 0.022, zFront, deck)

	// Front panel: full rack width, with thumbscrews and a pull handle.
	k.bevel(-0.2413, 0.2413, y0, y0 + H, zFront, zFront + 0.004, 0.001, paint.coat, undefined, 0)
	const zp = zFront + 0.004
	const hy = y0 + H / 2
	k.tube(
		[
			[-0.07, hy, zp - 0.001],
			[-0.07, hy, zp + 0.012],
			[-0.0675, hy, zp + 0.018],
			[-0.061, hy, zp + 0.021],
			[0, hy, zp + 0.021],
			[0.061, hy, zp + 0.021],
			[0.0675, hy, zp + 0.018],
			[0.07, hy, zp + 0.012],
			[0.07, hy, zp - 0.001],
		],
		0.0042,
		paint.darkSteel,
		8,
		30,
	)
	for (const sx of [-1, 1]) {
		k.cyl(sx * 0.07, hy, zp + 0.001, 0.0065, 0.002, 'z', paint.darkSteel, 12)
		k.cyl(sx * 0.2326, hy, zp + 0.005, 0.006, 0.01, 'z', paint.steel, 16)
		k.screw(sx * 0.2326, hy, zp + 0.01, 0.004, paint.steel, pr.screw)
		// Release catches either side of the handle.
		k.bevel(sx * 0.17 - 0.012, sx * 0.17 + 0.012, hy - 0.008, hy + 0.008, zp, zp + 0.003, 0.001, paint.tab)
	}
	hostLabel(ctx, k, 'kvm-01', 0.115, hy, zp + 0.0002)

	// Keyboard: every key a tapered cap, legends from one print.
	const kx = -KW / 2
	const kz = zh + 0.04
	const legends = ctx.atlas.draw(Math.round(KW * KS), Math.round(KD * KS), (pen, w, h) => {
		ground(pen, w, h, '#2e3035')
		pen.fillStyle = '#e4e4df'
		pen.textAlign = 'center'
		pen.textBaseline = 'middle'
		ROWS.forEach((row, r) => {
			let x = 0
			const [z0, z1] = rowZ(r)
			for (const [label, width = 1, rows = 1] of row) {
				const cx = (x + width / 2) * KU * KS
				const cy = ((z0 + z1 + (rows - 1) * KU) / 2) * KS
				x += width
				if (!label.trim()) continue
				const [main, shift] = label.length > 1 && label.includes('|') ? label.split('|') : [label]
				if (label === '\\||') {
					pen.font = `bold 13px ${FONT}`
					pen.fillText('|', cx - 6, cy - 9)
					pen.font = `bold 16px ${FONT}`
					pen.fillText('\\', cx - 6, cy + 9)
				} else if (shift) {
					pen.font = `bold 13px ${FONT}`
					pen.fillText(shift, cx - 6, cy - 9)
					pen.font = `bold 16px ${FONT}`
					pen.fillText(main, cx - 6, cy + 9)
				} else {
					pen.font = `bold ${main.length > 1 ? (r === 0 ? 10 : 11) : 19}px ${FONT}`
					pen.fillText(main, cx, cy + 1)
				}
			}
		})
		// Homing bars on F and J.
		pen.fillRect((1.75 + 3.5) * KU * KS - 5, (rowZ(3)[1] - 0.0035) * KS, 10, 2)
		pen.fillRect((1.75 + 6.5) * KU * KS - 5, (rowZ(3)[1] - 0.0035) * KS, 10, 2)
	})
	k.span(kx - 0.003, kx + KW + 0.003, yd, yd + 0.0008, kz - 0.003, kz + KD + 0.003, paint.plastic)
	ROWS.forEach((row, r) => {
		let x = 0
		const [z0, z1r] = rowZ(r)
		for (const [label, width = 1, rows = 1] of row) {
			const xa = x * KU
			const xb = (x + width) * KU
			x += width
			if (label === '') continue
			const z1 = z1r + (rows - 1) * KU
			const g = 0.0009
			const inset = 0.0017
			const rect = sub(legends, (xa + g + inset) / KW, 1 - (z1 - g - inset) / KD, (xb - g - inset) / KW, 1 - (z0 + g + inset * 0.6) / KD)
			k.key(kx + (xa + xb) / 2, yd + 0.0008, kz + (z0 + z1) / 2, xb - xa - g * 2, z1 - z0 - g * 2, 0.0042, inset, cap, rect)
		}
	})

	// Touchpad with two buttons, and the lock lights.
	const tx = kx + 6.75 * KU
	const tz = kz + KD + 0.016
	k.in(RX(-Math.PI / 2), () => {
		k.bevel(tx - 0.05, tx + 0.05, -(tz + 0.062), -(tz + 0.002), yd, yd + 0.0009, 0.0003, style(0x17181b, 0.3))
		for (const sx of [-1, 1]) k.bevel(tx + sx * 0.0255 - 0.0245, tx + sx * 0.0255 + 0.0245, -(tz + 0.079), -(tz + 0.066), yd, yd + 0.002, 0.0008, cap)
	})
	const lockPrint = ctx.atlas.draw(150, 22, (pen, w, h) => {
		ground(pen, w, h, '#212226')
		pen.fillStyle = '#c9cac5'
		pen.font = `bold 11px ${FONT}`
		pen.textAlign = 'center'
		pen.textBaseline = 'middle'
		;['NUM', 'CAPS', 'SCROLL'].forEach((text, i) => pen.fillText(text, 25 + i * 50, h / 2 + 1))
	})
	const lx = kx + KW - 0.0375
	k.quad([lx - 0.03, yd + 0.0002, kz - 0.008], [lx + 0.03, yd + 0.0002, kz - 0.008], [lx + 0.03, yd + 0.0002, kz - 0.0168], [lx - 0.03, yd + 0.0002, kz - 0.0168], deck, lockPrint)
	for (let i = 0; i < 3; i++) ctx.lights.add(m, lx - 0.02 + i * 0.02, yd, kz - 0.0215, 0.0022, 0.0022, 'py', 0x35e05a, i === 0 ? LED.steady : LED.off)

	// Hinges, then the LCD lid, tilted back from upright.
	const yh = yd + 0.0065
	for (const sx of [-1, 1]) {
		k.cyl(sx * 0.15, yh, zh, 0.0065, 0.05, 'x', paint.plastic, 16)
		k.span(sx * 0.15 - 0.02, sx * 0.15 + 0.02, yd, yh, zh - 0.012, zh + 0.004, paint.plastic)
	}
	const tilt = THREE.MathUtils.degToRad(18)
	const lid = T(0, yh, zh).multiply(RX(-tilt))
	const bezel = ctx.atlas.draw(676, 72, (pen, w, h) => {
		ground(pen, w, h, '#17181a')
		pen.fillStyle = '#c3c5c1'
		pen.strokeStyle = '#c3c5c1'
		pen.textAlign = 'center'
		pen.textBaseline = 'middle'
		pen.font = `bold 11px ${FONT}`
		for (let i = 0; i < 8; i++) pen.fillText(String(i + 1), 40 + i * 34, 54)
		pen.fillText('PORT', 40, 12)
		;['MENU', '\u25BC', '\u25B2', 'AUTO'].forEach((text, i) => pen.fillText(text, 430 + i * 44, 54))
		pen.lineWidth = 1.6
		pen.beginPath()
		pen.arc(620, 54, 5, -Math.PI * 0.3, Math.PI * 1.3)
		pen.moveTo(620, 47)
		pen.lineTo(620, 54)
		pen.stroke()
	})
	const sw = 0.338
	const sh = 0.2704
	const sy0 = 0.04
	k.in(lid, () => {
		k.rbox(0, 0.164, -0.0085, 0.4, 0.32, 0.013, 0.003, paint.plastic, 2)
		k.span(-0.2, -sw / 2, 0.006, 0.322, -0.003, 0.0008, paint.plastic)
		k.span(sw / 2, 0.2, 0.006, 0.322, -0.003, 0.0008, paint.plastic)
		k.span(-sw / 2, sw / 2, sy0 + sh, 0.322, -0.003, 0.0008, paint.plastic)
		k.span(-sw / 2, sw / 2, 0.006, sy0, -0.003, 0.0008, paint.plastic, 0, { pz: bezel })
		const bx = (px: number): number => -sw / 2 + px / 2000
		for (let i = 0; i < 8; i++) k.rbox(bx(40 + i * 34), 0.0225, 0.0012, 0.009, 0.006, 0.002, 0.0009, paint.grey)
		for (let i = 0; i < 4; i++) k.rbox(bx(430 + i * 44), 0.0225, 0.0012, 0.011, 0.006, 0.002, 0.0009, paint.grey)
		k.cyl(bx(620), 0.0225, 0.0012, 0.004, 0.002, 'z', paint.grey, 14)
		for (let i = 0; i < 8; i++) ctx.lights.add(k.m, bx(40 + i * 34), 0.0295, 0.0008, 0.0018, 0.0018, 'pz', 0xffa020, i === 0 ? LED.steady : LED.off)
		ctx.lights.add(k.m, bx(650), 0.0225, 0.0008, 0.002, 0.002, 'pz', 0x35e05a, LED.steady)
		// Rubber stops that meet the deck when the lid is shut.
		for (const sx of [-1, 1]) k.cyl(sx * 0.185, 0.314, 0.0012, 0.004, 0.0012, 'z', paint.rubber, 10)
	})

	const panel = mat.lamp(0xffffff, 0.9)
	panel.emissiveMap = display.texture
	// A matt panel: under the open sky a glossy one would show nothing but glare.
	panel.roughness = 0.62
	panel.envMapIntensity = 0.3
	const lcd = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), panel)
	const centre: V3 = [0, sy0 + sh / 2, -0.0012]
	lcd.applyMatrix4(lid.clone().multiply(T(...centre)))
	lcd.position.sub(origin)

	const drawer = new THREE.Group()
	drawer.position.copy(origin)
	drawer.add(k.mesh(ctx.surface), lcd)
	return {
		drawer,
		panel,
		eye: new THREE.Vector3(0, 1.6, zFront + 0.33),
		target: new THREE.Vector3(...centre).applyMatrix4(lid),
	}
}
