// The printed top of a DJM-900NXS2 mixer.
// Coordinates are millimetres from the centre of the mixer, seen from above: +X right, +Z towards the DJ.
import { LEGEND, circle, arrow, panel, rect, type Panel, type TextStyle } from './parts'

export const MW = 333
export const MD = 414.2
/** Centres of the four channel strips, and of the master column. */
export const CH = [-84.4, -41.3, 1.8, 44.9]
export const MASTER_X = 83.4
export const ROW = { select: -166, trim: -136.3, hi: -106, mid: -75.8, low: -45.5, color: -7.3, cue: 19.4, fader: 86.3, assign: 138.2 }
export const FADER_TRAVEL = 44
export const CROSS = { x: -19.8, z: 175.7, travel: 44 }
/** LED meters: segment 0 is the lowest, at z0; each next one is `pitch` further from the DJ. */
export const METER = { z0: -41.5, pitch: 6.5, w: 3.2, d: 4.8, dx: -18.2, master: [75.8, 91.7], count: 15 }
export const LEFT_X = -135.4
export const FX_X = 131

const ORANGE = '#ff9a1c'
const GAP = '#050506'
const KEY = '#1d1d20'
const FRAME = '#77777a'
const BAND = '#333337'

export function mixerFace(): Panel {
	const face = panel(-MW / 2, -MD / 2, MW / 2, MD / 2, 6, { base: '#131315', grain: 0.03, rough: 0.5 })
	const p = face.print
	const t = (text: string, x: number, z: number, size = 2.3, style: TextStyle = {}) => p.text(text, x, z, size, style)
	const b = (text: string, x: number, z: number, size = 2.6) => p.text(text, x, z, size, { weight: 700, colour: '#e6e6e6' })
	const key = (x: number, z: number, w: number, d: number, colour = KEY, lit = 0, radius = 0.9) => {
		p.cover(GAP, rect(x, z, w + 1.2, d + 1.2, radius + 0.6))
		p.fill(colour, rect(x, z, w, d, radius), lit)
	}
	const dome = (x: number, z: number, r: number, colour = KEY, lit = 0) => {
		p.cover(GAP, circle(x, z, r + 0.7))
		p.fill(colour, circle(x, z, r), lit)
	}
	const band = (text: string, x: number, z: number, w: number) => {
		p.fill(BAND, rect(x, z, w, 4.6))
		b(text, x, z + 0.15, 2.8)
	}
	const badge = (text: string, x: number, z: number, w: number) => {
		p.stroke(LEGEND, 0.3, rect(x, z, w, 3.6, 0.5))
		t(text, x, z + 0.1, 1.9, { weight: 700 })
	}
	const ends = (x: number, z: number, r: number, low: string, high: string, size = 1.9) => {
		t(low, x - r * 0.82, z + r * 0.98, size)
		t(high, x + r * 0.82, z + r * 0.98, size)
	}
	const slide = (x: number, z: number, w = 15) => {
		p.cover('#060607', rect(x, z, w, 8.5, 1.2))
		p.stroke('#3a3a3e', 0.4, rect(x, z, w, 8.5, 1.2))
	}
	const meter = (x: number, labels: string[] | null, labelX: number) => {
		p.cover('#070708', rect(x, METER.z0 - METER.pitch * 7, 5.4, METER.pitch * 15 + 1.5, 1.2))
		for (let i = 0; i < METER.count; i++) {
			const z = METER.z0 - i * METER.pitch
			p.fill('#1f2420', rect(x, z, METER.w, METER.d, 0.8))
			if (labels) t(labels[METER.count - 1 - i], labelX, z, 1.9)
		}
	}
	const dB = ['12', '9', '6', '3', '0', '-3', '-6', '-9', '-12', '-15', '-18', '-21', '-24', '-27', '-30']

	// Channel strips.
	CH.forEach((x, c) => {
		t('DIGITAL', x - 4.5, -181.3, 1.8)
		t('LINE', x + 6.5, -181.3, 1.8)
		t('A', x - 13.5, -177.2, 1.8)
		t('B', x - 9.8, -179.6, 1.8)
		t('PHONO', x + 15.8, -176.6, 1.8)
		t('RETURN', x + 16.6, -172.6, 1.6)
		for (const angle of [-1.05, -0.63, -0.21, 0.21, 0.63, 1.05]) p.fill(LEGEND, circle(x + 10.4 * Math.sin(angle), ROW.select - 10.4 * Math.cos(angle), 0.32))
		t(String(c + 1), x + 16.6, -159.6, 10.5, { weight: 700, colour: '#e6e6e6' })
		p.fill('#060607', rect(x - 13.6, -148.3, 8.6, 3.4, 0.4))
		t('CLIP', x - 13.6, -148.2, 1.9, { weight: 700 })
		b('TRIM', x, -148.2)
		t(['DECK 3/C', 'DECK 1/A', 'DECK 2/B', 'DECK 4/D'][c], x + 12.8, -148.1, 1.5)
		p.dots(x, ROW.trim, 8.4, 11, 300, 0.28)
		ends(x, ROW.trim, 10.6, '−∞', '+9', 2.1)
		meter(x + METER.dx, dB, x - 13.7)
		t('dB', x - 13.7, METER.z0 + 6.2, 1.7)

		p.stroke(FRAME, 0.3, rect(x + 4.3, -77.4, 30, 89.6, 1))
		for (const [label, z] of [
			['HI', ROW.hi],
			['MID', ROW.mid],
			['LOW', ROW.low],
		] as const) {
			b(label, x, z - 12.1, 2.5)
			p.dots(x, z, 9.7, 11, 300, 0.3)
			ends(x, z, 11.4, '−26', '+6', 1.8)
		}
		p.line(FRAME, 0.3, x + 12.6, ROW.hi, x + 14.4, ROW.hi)
		p.line(FRAME, 0.3, x + 14.4, ROW.hi, x + 14.4, ROW.mid - 4.5)
		p.line(FRAME, 0.3, x + 14.4, ROW.mid + 4.5, x + 14.4, ROW.low)
		p.line(FRAME, 0.3, x + 12.6, ROW.low, x + 14.4, ROW.low)
		t('EQ/', x + 15.2, ROW.mid - 1.7, 1.7)
		p.fill('#c4c4c6', rect(x + 15.3, ROW.mid + 1.6, 5.2, 2.7, 0.4))
		t('ISO', x + 15.3, ROW.mid + 1.75, 1.7, { colour: '#111', weight: 700 })

		p.fill('#101012', rect(x, -7.6, 40.4, 36.4, 1.6))
		p.stroke(FRAME, 0.3, rect(x, -7.6, 40.4, 36.4, 1.6))
		b('COLOR', x, -21.6, 2.5)
		p.stroke('#dcdcdc', 1.2, (pen) => pen.arc(x, ROW.color, 13, -Math.PI / 2 - 2.5, -Math.PI / 2 + 2.5))
		t('LOW', x - 13, 6.6, 1.9)
		t('HI', x + 13, 6.6, 1.9)

		key(x, ROW.cue, 25, 9, ORANGE, 0.5)
		t('CUE', x, ROW.cue + 0.15, 3.3, { colour: '#1c1204', weight: 700 })
		badge('BEAT FX', x, 34.5, 21)
	})

	// Channel faders and the crossfader, on their own plate.
	p.fill('#0f0f11', rect(-19.8, 119.4, 172, 151, 2))
	p.stroke(FRAME, 0.3, rect(-19.8, 119.4, 172, 151, 2))
	CH.forEach((x, c) => {
		for (let n = 0; n <= 10; n++) {
			const z = ROW.fader + (5 - n) * (FADER_TRAVEL / 10)
			const width = n % 5 === 0 ? 0.5 : 0.3
			p.line(LEGEND, width, x - 14, z, x - 3.2, z)
			p.line(LEGEND, width, x + 3.2, z, x + 14, z)
			if (c < 3) t(String(n), x + 21.5, z, 2.1, { weight: 700 })
		}
		p.cover('#010101', rect(x, ROW.fader, 2.6, FADER_TRAVEL + 9, 1.3))
		t('A   THRU   B', x, 128.4, 2)
		for (const dx of [-3.6, 0, 3.6]) p.fill(LEGEND, circle(x + dx, 131.6, 0.32))
		slide(x, ROW.assign)
	})
	p.line(FRAME, 0.3, -93, 152.3, -40, 152.3)
	p.line(FRAME, 0.3, 0.4, 152.3, 53.4, 152.3)
	p.line(FRAME, 0.3, -93, 152.3, -93, 149.8)
	p.line(FRAME, 0.3, 53.4, 152.3, 53.4, 149.8)
	t('CROSS  FADER  ASSIGN', -19.8, 152.4, 2.2)
	for (let k = -5; k <= 5; k++) {
		const x = CROSS.x + k * (CROSS.travel / 10)
		p.line(LEGEND, k === 0 ? 0.5 : 0.3, x, CROSS.z - (k === 0 ? 11 : 9), x, CROSS.z + (k === 0 ? 11 : 9))
	}
	p.cover('#0f0f11', rect(CROSS.x, CROSS.z, CROSS.travel + 12, 5))
	p.cover('#010101', rect(CROSS.x, CROSS.z, CROSS.travel + 9, 2.6, 1.3))
	p.fill(LEGEND, arrow(-65.5, CROSS.z, 2.2, -1))
	b('A', -60.6, CROSS.z + 0.2, 3.8)
	b('B', 21, CROSS.z + 0.2, 3.8)
	p.fill(LEGEND, arrow(25.9, CROSS.z, 2.2, 1))

	// Master column.
	p.line(FRAME, 0.4, 66.6, -190, 66.6, 190)
	p.line(FRAME, 0.4, 100.4, -190, 100.4, 190)
	band('MASTER', MASTER_X, -182.8, 31)
	b('LEVEL', MASTER_X, -177.4, 2.3)
	p.dots(MASTER_X, ROW.select, 9.2, 11, 300, 0.3)
	ends(MASTER_X, ROW.select, 11.2, '−∞', '0', 2)
	p.fill('#060607', rect(MASTER_X + 4, -148.3, 8.6, 3.4, 0.4))
	t('CLIP', MASTER_X + 4, -148.2, 1.9, { weight: 700 })
	const masterDb = ['15', '12', '9', '6', '3', '0', '-3', '-6', '-9', '-12', '-15', '-18', '-21', '-24', '-27']
	meter(METER.master[0], masterDb, MASTER_X + 0.2)
	meter(METER.master[1], null, 0)
	t('L', METER.master[0], METER.z0 + 6.4, 2)
	t('dB', MASTER_X + 0.2, METER.z0 + 6.4, 1.8)
	t('R', METER.master[1], METER.z0 + 6.4, 2)
	b('BALANCE', MASTER_X, -20.4, 2.3)
	p.dots(MASTER_X, ROW.color, 9, 11, 300, 0.3)
	ends(MASTER_X, ROW.color, 10.8, 'L', 'R', 2)
	key(MASTER_X, ROW.cue, 25, 9, ORANGE, 0.5)
	t('CUE', MASTER_X, ROW.cue + 0.15, 3.3, { colour: '#1c1204', weight: 700 })
	badge('BEAT FX', MASTER_X, 34.5, 21)
	b('BOOTH MONITOR', MASTER_X, 47.6, 2.1)
	p.dots(MASTER_X, 61.8, 8.8, 11, 300, 0.3)
	ends(MASTER_X, 61.8, 10.6, '−∞', '0', 2)
	b('EQ CURVE', MASTER_X, 78.6, 2.1)
	t('ISOLATOR    EQ', MASTER_X, 82.6, 1.7)
	slide(MASTER_X, 92.6)
	b('CH FADER', MASTER_X, 102.6, 2.1)
	b('CROSS FADER', MASTER_X, 125.4, 2.1)
	slide(MASTER_X, 115.9)
	slide(MASTER_X, ROW.assign)
	for (const [z, shapes] of [
		[107.6, [0.15, 0.5, 0.95]],
		[130.2, [0.2, 0.55, 1]],
	] as const) {
		shapes.forEach((bend, i) => {
			const x = MASTER_X - 6 + i * 6
			p.stroke(LEGEND, 0.4, (pen) => {
				pen.moveTo(x - 2.2, z + 1.2)
				pen.quadraticCurveTo(x - 2.2 + 4.4 * (1 - bend), z + 1.2 - 2.4 * bend, x + 2.2, z - 1.2)
			})
		})
	}

	// Left column: USB, microphones, sound colour effects, headphones.
	band('USB', LEFT_X, -182.8, 52)
	for (const [x, label] of [
		[-150.2, 'A'],
		[-120.6, 'B'],
	] as const) {
		p.cover('#040405', rect(x, -164, 15.6, 23, 1.4))
		p.stroke('#8d8d90', 0.5, rect(x, -164, 15.6, 23, 1.4))
		p.fill('#141416', rect(x, -168.5, 11.5, 9, 0.6))
		p.fill('#2b2b2f', rect(x, -158.5, 9.5, 2.2, 0.5))
		b(label, x, -148.4, 2.4)
		key(x, -137.6, 12, 8, '#e8e8e8', 0.25)
		p.fill('#111', rect(x, -137.6, 4, 1.1))
	}
	t('MIDI', LEFT_X, -138.8, 1.7)
	t('ON/OFF', LEFT_X, -136.4, 1.7)
	band('MIC', LEFT_X, -128.2, 52)
	b('LEVEL', LEFT_X, -122.2, 2.2)
	for (const [x, label] of [
		[-148, 'MIC1'],
		[-123.4, 'MIC2'],
	] as const) {
		b(label, x, -118.4, 2.1)
		p.dots(x, -107, 7.8, 11, 300, 0.26)
		ends(x, -107, 9.6, '−∞', '0', 1.8)
	}
	for (const [z, label] of [
		[-87.6, 'HI'],
		[-68.8, 'LOW'],
	] as const) {
		p.dots(LEFT_X, z, 7.8, 11, 300, 0.26)
		ends(LEFT_X, z, 9.8, '−12', '+12', 1.8)
		b(label, LEFT_X - 14, z - 5.6, 2.1)
	}
	b('EQ', LEFT_X + 15.4, -78.2, 2.3)
	t('OFF    ON    TALK OVER', LEFT_X + 1.5, -57.6, 1.7)
	slide(LEFT_X, -49, 17)
	badge('BEAT FX', LEFT_X, -37.6, 21)
	p.stroke(FRAME, 0.3, rect(LEFT_X, -6.6, 54, 37, 1.6))
	const colour = ['SPACE', 'DUB\nECHO', 'SWEEP', 'NOISE', 'CRUSH', 'FILTER']
	colour.forEach((label, i) => {
		const x = LEFT_X + ((i % 3) - 1) * 17.4
		const z = i < 3 ? -17.2 : 3.8
		key(x, z, 12.6, 10.4, i === 5 ? '#dfe9ff' : '#d4d4d6', i === 5 ? 0.55 : 0.12, 1.2)
		const lines = label.split('\n')
		lines.forEach((line, k) => t(line, x, z + 0.1 + (k - (lines.length - 1) / 2) * 2.3, 1.9, { colour: '#111', weight: 700 }))
	})
	b('SOUND COLOR FX', LEFT_X, -6.7, 2.5)
	b('PARAMETER', LEFT_X, 15.4, 2.2)
	p.dots(LEFT_X, 28.3, 9, 11, 300, 0.3)
	ends(LEFT_X, 28.3, 11, 'MIN', 'MAX', 1.8)
	band('LINK', LEFT_X, 46.4, 52)
	key(LEFT_X, 55.4, 15, 10, ORANGE, 0.25)
	t('CUE', LEFT_X, 55.5, 3, { colour: '#1c1204', weight: 700 })
	band('HEADPHONES', LEFT_X, 65.8, 52)
	t('MONO SPLIT           STEREO', LEFT_X, 70.8, 1.7)
	for (const dx of [-2, 2]) p.fill(LEGEND, circle(LEFT_X + dx, 70.8, 0.32))
	slide(LEFT_X, 77.4)
	b('MIXING', LEFT_X, 88.4, 2.2)
	p.dots(LEFT_X, 100.9, 9, 11, 300, 0.3)
	ends(LEFT_X, 100.9, 11, 'CUE', 'MASTER', 1.7)
	b('LEVEL', LEFT_X, 117.2, 2.2)
	p.dots(LEFT_X, 129.3, 9, 11, 300, 0.3)
	ends(LEFT_X, 129.3, 11, '−∞', '0', 2)
	b('PHONES', LEFT_X, 149, 2.2)
	p.cover('#020203', circle(LEFT_X, 161.1, 4))
	p.cover('#020203', circle(LEFT_X, 178.9, 5.8))

	// Right column: send/return and the beat effects.
	t('POWER', 124, -192.6, 1.8)
	p.fill('#35e05a', rect(132, -192.6, 3, 1.2, 0.4), 0.9)
	band('SEND / RETURN', FX_X, -183.2, 60)
	t('1/4" JACK  ● ●  USB', 119.6, -177.6, 1.5)
	slide(119.6, -171.6, 11)
	t('RETURN TYPE', 119.6, -164.6, 1.5)
	t('AUX  ● ●  INSERT', 119.6, -162, 1.5)
	slide(119.6, -156, 11)
	p.cover('#040405', rect(149.6, -169, 17, 22, 1.4))
	p.stroke('#8d8d90', 0.5, rect(149.6, -169, 17, 22, 1.4))
	p.fill('#141416', rect(149.6, -173, 12.5, 9, 0.6))
	t('5V ⎓ 2.1A', 149.6, -155.4, 1.6)
	b('LEVEL', 119.4, -147.4, 2.2)
	p.dots(119.4, -134, 8.6, 11, 300, 0.28)
	ends(119.4, -134, 10.4, 'MIN', 'MAX', 1.7)
	b('ON/OFF', 149, -148.8, 2.2)
	dome(149, -134, 11.6, '#2a6fd0', 0.4)
	band('BEAT FX', FX_X, -119.6, 60)

	// The effects display.
	p.cover('#020203', rect(FX_X, -94.6, 57, 39, 1.2))
	p.stroke('#2c2c30', 0.5, rect(FX_X, -94.6, 57, 39, 1.2))
	const lcd = { colour: '#e9f1ff', lit: 0.85, weight: 600 }
	p.stroke('#9fb4d8', 0.3, rect(FX_X, -103.4, 51, 15.4), 0.6)
	p.stroke('#9fb4d8', 0.3, rect(FX_X, -85.8, 51, 15.4), 0.6)
	t('ECHO', FX_X - 22, -106.4, 4.6, { ...lcd, align: 'left' })
	t('CH 2', FX_X + 22, -107.2, 2.6, { ...lcd, align: 'right' })
	t('AUTO', FX_X - 22, -99.2, 2.2, { ...lcd, colour: '#ff9a1c', align: 'left' })
	t('BPM  170', FX_X + 22, -99.4, 3.4, { ...lcd, align: 'right' })
	t('1/2', FX_X - 22, -86, 7.4, { ...lcd, align: 'left' })
	t('176', FX_X + 14.5, -87, 5.2, { ...lcd, align: 'right' })
	t('ms', FX_X + 22, -85.6, 2.4, { ...lcd, align: 'right' })
	p.fill('#3f9dff', rect(FX_X, -80.2, 46, 0.7), 0.7)

	b('X-PAD', FX_X, -70.2, 2.2)
	p.cover('#030304', rect(FX_X, -49.6, 55, 33, 1.5))
	p.stroke('#3a3a3e', 0.5, rect(FX_X, -49.6, 55, 33, 1.5))
	;['1/16', '1/8', '1/4', '1/2', '3/4', '1', '2', '4'].forEach((label, i) => {
		const x = FX_X + ((i % 4) - 1.5) * 13.2
		const z = i < 4 ? -57 : -42.2
		p.fill('#151518', rect(x, z, 12, 10.6, 0.8))
		t(label, x, z + 0.1, 3, { colour: '#f2f2f2', weight: 700, lit: i === 3 ? 0.8 : 0.25 })
	})
	p.both(0.6, (pen) => {
		const glow = pen.createLinearGradient(FX_X - 26, 0, FX_X + 26, 0)
		glow.addColorStop(0, '#f4f4f4')
		glow.addColorStop(0.6, '#55555a')
		glow.addColorStop(1, '#f4f4f4')
		pen.fillStyle = glow
		pen.fillRect(FX_X - 26, -50.2, 52, 1.2)
	})
	for (const dir of [-1, 1]) {
		key(FX_X + dir * 17.2, -23.2, 14, 8, '#d4d4d6', 0.12)
		p.fill('#111', arrow(FX_X + dir * 17.2, -23.2, 2.6, dir))
	}
	b('BEAT', FX_X, -23.1, 2.3)
	t('AUTO', 111.7, -13.4, 1.7)
	t('/TAP', 111.7, -11, 1.7)
	dome(111.7, -3.4, 4.2, '#d4d4d6', 0.12)
	dome(FX_X, -6, 9.2, '#0c0c0d')
	p.stroke('#8d8d90', 0.5, circle(FX_X, -6, 9.9))
	t('TAP', FX_X, -5.9, 3.6, { colour: '#f2f2f2', weight: 700 })
	t('QUANTIZE', 151.4, -13.4, 1.6)
	t('UTILITY', 151.4, -11, 1.6)
	dome(150.6, -3.4, 4.2, '#d4d4d6', 0.12)
	p.fill('#c4c4c6', rect(150.6, 4.2, 10.5, 2.6, 0.4))
	t('WAKE UP', 150.6, 4.3, 1.6, { colour: '#111', weight: 700 })
	p.stroke(FRAME, 0.3, rect(FX_X, 16.4, 57, 17, 1.2))
	b('FX FREQUENCY', FX_X, 11, 2)
	;['LOW', 'MID', 'HI'].forEach((label, i) => {
		const x = FX_X + (i - 1) * 19.2
		key(x, 19.2, 14.5, 8.4, '#e8e8e8', 0.4)
		t(label, x, 19.3, 2.4, { colour: '#111', weight: 700 })
	})
	const effects = ['DELAY', 'ECHO', 'PING PONG', 'SPIRAL', 'REVERB', 'TRANS', 'FILTER', 'FLANGER', 'PHASER', 'PITCH', 'SLIP ROLL', 'ROLL', 'VINYL BRAKE', 'HELIX']
	effects.forEach((label, i) => {
		const angle = ((i - 6.5) / 6.5) * 2.2
		const right = i > 6
		const r = 12.2
		const x = FX_X - 0.5 + r * Math.sin(angle)
		const z = 44.3 - r * Math.cos(angle) * 1.25
		p.line(FRAME, 0.25, FX_X - 0.5 + 8.6 * Math.sin(angle), 44.3 - 8.6 * Math.cos(angle), FX_X - 0.5 + 10.6 * Math.sin(angle), 44.3 - 10.6 * Math.cos(angle) * 1.1)
		t(label, x + (right ? 0.6 : -0.6), z, label.length > 9 ? 1.5 : 1.75, { align: right ? 'left' : 'right', weight: 700 })
	})
	;['MIC', '1', '2', '3', '4', 'MASTER'].forEach((label, i) => {
		const angle = ((i - 2.5) / 2.5) * 1.25
		const r = 12.4
		t(label, FX_X - 0.5 + r * Math.sin(angle), 73.9 - r * Math.cos(angle), 1.9, { align: i === 0 ? 'right' : i === 5 ? 'left' : 'center', weight: 700 })
	})
	t('CROSS  A', FX_X - 12.4, 76.4, 1.6, { align: 'right' })
	t('FADER  B', FX_X - 11, 80, 1.6, { align: 'right' })
	b('TIME', FX_X, 92.4, 2.3)
	b('LEVEL/DEPTH', FX_X, 124.8, 2.3)
	p.dots(FX_X - 0.5, 137.2, 9.2, 11, 300, 0.3)
	ends(FX_X - 0.5, 137.2, 11.4, 'MIN', 'MAX', 1.7)
	b('ON/OFF', FX_X, 154.6, 2.3)
	dome(FX_X, 170.6, 12.4, '#2a6fd0', 0.4)
	return face
}
