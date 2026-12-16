// The printed top of a CDJ-3000 and the idle picture on its touch display.
// Coordinates are millimetres from the centre of the player, seen from above: +X right, +Z towards the DJ.
import { LEGEND, TAU, arrow, circle, panel, rect, ring, type Panel, type Shape, type TextStyle } from './parts'

export const W = 329
export const D = 453
export const JOG_Z = 84
/** Where the tilted display housing meets the top plate; legends on the housing are drawn at z = HOUSING_Z - distance up the slope. */
export const HOUSING_Z = -72
export const HOT_X = [-104.5, -74.6, -44.8, -14.9, 14.9, 44.8, 74.6, 104.5]
export const SOFT_X = [-90, -54, -18, 18, 54, 90]
export const TEMPO = { x: 137.4, z: 145, travel: 100 }
/** The rear panel is printed below the top view, as seen from behind: REAR.z0 is its top edge, x runs from the viewer's left. */
export const REAR = { z0: D / 2 + 2, h: 58 }
/** Length of the tilted display housing's top, measured up the slope from HOUSING_Z. */
export const SLOPE = 156.6

const ORANGE = '#ff9a1c'
const BLUE = '#3aa0ff'
const RED = '#ff4034'
const GREEN = '#35e05a'
const KEY = '#1c1c1f'
const GAP = '#050506'
const FRAME = '#303034'
const HOT_COLOURS = ['#ff4034', '#22d3ee', '#4ade80', '#b06cff', '#22c55e', '#ff9a1c', '#3b82f6', '#facc15']

export function playerFace(): Panel {
	const face = panel(-W / 2, -D / 2 - 6, W / 2, REAR.z0 + REAR.h + 2, 6, { base: '#161618', grain: 0.045, rough: 0.45 })
	const p = face.print
	const t = (text: string, x: number, z: number, size = 2.8, style: TextStyle = {}) => p.text(text, x, z, size, style)
	const key = (x: number, z: number, w: number, d: number, radius = 0.9, colour = KEY) => {
		p.cover(GAP, rect(x, z, w + 1.2, d + 1.2, radius + 0.6))
		p.fill(colour, rect(x, z, w, d, radius))
	}
	const dome = (x: number, z: number, r: number, colour = KEY) => {
		p.cover(GAP, circle(x, z, r + 0.7))
		p.fill(colour, circle(x, z, r))
	}
	const badge = (text: string, x: number, z: number, w: number) => {
		p.fill('#b4b4b6', rect(x, z, w, 3.1, 0.5))
		t(text, x, z + 0.15, 1.9, { colour: '#111', weight: 700 })
	}
	const link = (x0: number, x1: number, z: number) => p.line(LEGEND, 0.3, x0, z, x1, z)
	const spun = (x: number, z: number, r: number) => {
		p.cover(GAP, circle(x, z, r + 4.6))
		p.both(0, (pen) => {
			const gradient = pen.createConicGradient(0.4, x, z)
			for (let i = 0; i <= 12; i++) gradient.addColorStop(i / 12, i % 2 ? '#8e9095' : '#3b3c40')
			pen.fillStyle = gradient
			pen.beginPath()
			pen.arc(x, z, r, 0, TAU)
			pen.fill()
		})
	}
	const seek = (x: number, z: number, dir: number, bar: boolean) => {
		p.fill(ORANGE, arrow(x - dir * 1.5, z, 2.3, dir), 0.8)
		p.fill(ORANGE, arrow(x + dir * 0.8, z, 2.3, dir), 0.8)
		if (bar) p.fill(ORANGE, rect(x + dir * 2.6, z, 0.6, 2.9), 0.8)
	}

	// Media: USB port, SD slot, time mode, slip and quantize.
	p.cover('#040405', rect(-147.6, -182, 20, 19, 1.5))
	p.stroke(BLUE, 1, rect(-147.6, -182, 20, 19, 1.5), 0.9)
	t('USB', -127.6, -183.6, 2.2)
	t('STOP', -127.6, -180.9, 2.2)
	dome(-127.6, -167.8, 5.2)
	t('5V  1A', -147.6, -168.6, 1.8)
	p.cover('#070708', rect(-139.8, -143.6, 35, 21, 1.5))
	p.stroke(FRAME, 0.5, rect(-139.8, -143.6, 35, 21, 1.5))
	p.fill('#111113', rect(-139.8, -146, 29, 9, 1))
	p.fill(BLUE, rect(-139.8, -136, 22, 1.2, 0.6), 0.9)
	t('SD', -136, -127.5, 2.5)
	t('TIME', -151, -111, 2)
	t('MODE', -151, -108.5, 2)
	dome(-140, -109.7, 4)
	t('AUTO', -129, -111, 2)
	t('CUE', -129, -108.5, 2)
	key(-149.9, -89.5, 14, 6.5)
	t('SLIP', -149.9, -89.4, 2.5, { colour: RED, lit: 0.9, weight: 700 })
	key(-130, -89.5, 14, 6.5)
	t('QUANTIZE', -130, -89.4, 1.9, { colour: RED, lit: 0.9, weight: 700 })

	// Hot cues.
	link(-116, -12, -67.9)
	link(12, 116, -67.9)
	t('HOT CUE', 0, -67.8, 2.6)
	t('CALL /', -154.5, -67.8, 1.8)
	badge('DELETE', -143.8, -67.9, 9.5)
	key(-145.7, -58, 21, 11)
	p.stroke(LEGEND, 0.4, rect(-145.7, -58, 8, 5, 1))
	link(-132.5, -118, -58)
	HOT_X.forEach((x, i) => {
		key(x, -58, 21, 12, 1.1)
		t('ABCDEFGH'[i], x - 7.6, -61.3, 2.6, { colour: HOT_COLOURS[i], lit: 0.9, weight: 700 })
		p.fill(HOT_COLOURS[i], rect(x, -54, 15, 0.9, 0.4), 0.9)
	})

	// Loops.
	t('IN/CUE', -147.6, -45.3)
	t('OUT', -122, -45.3)
	t('RELOOP/EXIT', -91.7, -45.3)
	for (const x of [-147.6, -122]) {
		dome(x, -33.4, 7.8)
		p.fill('#ffa630', circle(x, -33.4, 7.3), 0.8)
	}
	dome(-91.7, -33.4, 7.8)
	p.fill(ORANGE, circle(-91.7, -33.4, 1.8), 0.9)
	link(-138.5, -131, -33.4)
	link(-113, -100.6, -33.4)
	link(-82.6, -70, -33.4)
	t('LOOP', -62.5, -33.3)
	badge('IN ADJUST', -147.6, -20.9, 13.5)
	badge('OUT ADJUST', -122, -20.9, 15)
	for (const [x, label] of [
		[-147.6, '4'],
		[-122, '8'],
	] as const) {
		dome(x, -6.8, 4.7)
		t(label, x, -6.6, 4.6, { colour: ORANGE, lit: 0.9, weight: 700 })
	}
	link(-141.5, -128, -6.8)
	link(-116, -104.5, -6.8)
	t('BEAT LOOP', -102.5, -6.7, 2.8, { align: 'left' })
	badge('1/2X', -147.6, 2.6, 7.5)
	badge('2X', -122, 2.6, 6)
	for (const [x, dir] of [
		[-147.6, -1],
		[-122, 1],
	]) {
		key(x, 16.9, 14, 11)
		p.fill('#e4e4e4', arrow(x, 16.9, 2.6, dir))
	}
	t('BEAT', -134.8, 15.6, 2.2)
	t('JUMP', -134.8, 18.3, 2.2)

	// Direction lever and search buttons.
	t('DIRECTION', -137.5, 35.2)
	p.stroke(FRAME, 0.5, rect(-137.5, 50.7, 37.6, 21.5, 1.5))
	p.cover('#050506', rect(-146.5, 50.7, 17, 18.5, 1))
	t('SLIP REV', -128, 44.6, 2.2)
	t('FWD', -128, 50.7, 2.6, { colour: '#f2f2f2' })
	t('REV', -128, 56.8, 2.6, { colour: RED, lit: 0.45, weight: 700 })
	t('TRACK SEARCH', -137.5, 75.4)
	t('SEARCH', -137.5, 102.2)
	for (const [z, bar] of [
		[87.9, true],
		[114.7, false],
	] as const) {
		p.cover('#0a0a0b', rect(-137.5, z, 38, 17, 8.5))
		p.stroke(FRAME, 0.5, rect(-137.5, z, 38, 17, 8.5))
		for (const dir of [-1, 1]) {
			dome(-137.5 + dir * 10.1, z, 6.5)
			seek(-137.5 + dir * 10.1, z, dir, bar)
		}
	}

	// Cue and play.
	spun(-137.5, 153, 14)
	t('CUE', -137.5, 153.2, 3.6, { colour: '#f0f0f0', weight: 700 })
	t('PLAY / PAUSE', -137.5, 177.2)
	spun(-137.5, 199.3, 14)
	p.fill('#f0f0f0', arrow(-141.2, 199.3, 3.2, 1))
	p.line('#f0f0f0', 0.5, -138.4, 201.2, -136.6, 197.4)
	p.fill('#f0f0f0', rect(-134.6, 199.3, 1, 3.8))
	p.fill('#f0f0f0', rect(-132.7, 199.3, 1, 3.8))

	// Jog wheel surround and its centre display.
	p.cover('#09090a', circle(0, JOG_Z, 112))
	for (const [from, to, sign, label, x] of [
		[2.06, 2.5, '−', 'REV', -84],
		[0.64, 1.08, '+', 'FWD', 84],
	] as const) {
		p.stroke(LEGEND, 0.4, (pen) => pen.arc(0, JOG_Z, 116, from, to))
		const tip = x < 0 ? from : to
		p.fill(LEGEND, circle(Math.cos(tip) * 116, JOG_Z + Math.sin(tip) * 116, 0.9))
		t(sign, x, 168.6, 3)
		t(label, x, 172.6, 2.6)
	}
	const wedge =
		(from: number, to: number, inner: number, outer: number): Shape =>
		(pen) => {
			pen.arc(0, JOG_Z, outer, from, to)
			pen.arc(0, JOG_Z, inner, to, from, true)
			pen.closePath()
		}
	p.cover('#060607', circle(0, JOG_Z, 37))
	p.fill('#1a7fe0', wedge(Math.PI - 0.5, Math.PI + 0.5, 25.5, 34), 0.75)
	p.fill('#1a7fe0', wedge(-0.5, 0.5, 25.5, 34), 0.75)
	p.fill('#17171a', ring(0, JOG_Z, 20.5, 25.2))
	p.fill('#e8203a', ring(0, JOG_Z, 17.6, 19.6), 0.75)
	p.both(0.55, (pen) => {
		const art = pen.createLinearGradient(-17, JOG_Z - 17, 17, JOG_Z + 17)
		art.addColorStop(0, '#ff7a1a')
		art.addColorStop(0.5, '#e11d74')
		art.addColorStop(1, '#5b21b6')
		pen.fillStyle = art
		pen.beginPath()
		pen.arc(0, JOG_Z, 17.2, 0, TAU)
		pen.fill()
		pen.fillStyle = 'rgba(255,255,255,0.75)'
		pen.beginPath()
		pen.ellipse(3, JOG_Z + 4, 9, 4, -0.5, 0, TAU)
		pen.fill()
	})
	p.arc('MODE', 0, JOG_Z, 30.6, 0, 2.3)
	p.arc('SLIP', 0, JOG_Z, 30.6, -0.82, 2.3, { colour: RED, lit: 0.8 })
	p.arc('VINYL', 0, JOG_Z, 30.6, 0.82, 2.3, { colour: BLUE, lit: 0.8 })
	p.arc('BEAT SYNC', 0, JOG_Z, 30.6, Math.PI, 2.2, { flip: true })
	p.arc('SYNC', 0, JOG_Z, 30.6, Math.PI + 0.82, 2.2, { flip: true })
	p.arc('MASTER', 0, JOG_Z, 30.6, Math.PI - 0.82, 2.2, { colour: ORANGE, lit: 0.8, flip: true })

	// Browse controls, right of the display.
	p.stroke(LEGEND, 0.4, (pen) => pen.arc(133.4, -190, 1.6, -Math.PI / 2 + 0.6, Math.PI * 1.5 - 0.6))
	p.line(LEGEND, 0.4, 133.4, -192.4, 133.4, -190)
	p.cover('#0a0a0b', rect(130.4, -140, 40, 80, 8))
	p.cover('#070708', circle(130.4, -140, 22.5))
	key(121.6, -171, 15.5, 13, 2)
	t('BACK', 121.6, -170.9, 2.1)
	key(139.1, -171, 15.5, 13, 2)
	t('TAG TRACK', 139.1, -172.1, 1.7)
	t('/ REMOVE', 139.1, -169.8, 1.7)
	key(121.6, -109, 15.5, 13, 2)
	t('TRACK', 121.6, -111.6, 1.8)
	t('FILTER', 121.6, -109.2, 1.8)
	t('EDIT', 121.6, -106.8, 1.8)
	key(139.1, -109, 15.5, 13, 2)
	t('SHORT', 139.1, -110.2, 1.9)
	t('CUT', 139.1, -107.8, 1.9)
	t('MP3/AAC/WAV/', 137.4, -90.4, 2.3, { weight: 700 })
	t('AIFF/FLAC/ALAC', 137.4, -86.9, 2.3, { weight: 700 })
	t('VINYL SPEED ADJ.', 137.4, -73.6, 2.4)
	t('TOUCH / BRAKE', 137.4, -70.4, 1.9)
	p.dots(137.4, -57.8, 8.6, 11, 300, 0.3)

	// Cue memory, jog mode, sync.
	t('CUE/LOOP', 54.9, -46.2, 2.6)
	t('CALL', 54.9, -43, 2.6)
	for (const dir of [-1, 1]) {
		dome(54.9 + dir * 9, -33.4, 4.3)
		p.fill(ORANGE, arrow(54.9 + dir * 9, -33.4, 2.2, dir), 0.8)
	}
	link(51.4, 58.4, -33.4)
	link(69, 77, -33.4)
	link(93.3, 98.5, -33.4)
	t('DELETE', 85.3, -45.3)
	dome(85.3, -33.4, 7)
	t('MEMORY', 104.5, -45.3)
	dome(103.6, -33.4, 4.3)
	p.stroke(FRAME, 0.5, rect(137, -33.4, 38, 15.5, 1.5))
	p.cover('#070708', rect(128, -33.4, 17, 12.5, 1))
	t('VINYL', 128, -36.2, 2.4, { colour: BLUE, lit: 0.9, weight: 700 })
	t('CDJ', 128, -30.4, 2.4, { colour: '#5d4a1c', weight: 700 })
	key(146.6, -33.4, 15, 11.5)
	t('JOG', 146.6, -34.8, 2.2)
	t('MODE', 146.6, -32, 2.2)
	t('JOG ADJUST', 90.7, -16.4, 2.5)
	p.dots(90.7, -4.9, 7.8, 11, 300, 0.28)
	t('LIGHT', 83.5, 4.2, 1.5)
	t('HEAVY', 98, 4.2, 1.5)
	p.line(LEGEND, 0.4, 120, -17.1, 123.5, -17.1)
	t('INST. DOUBLES', 141, -17, 2.2)
	p.stroke(FRAME, 0.5, rect(137.1, 2.6, 38, 33.5, 1.5))
	key(127.1, -4.2, 14.5, 11)
	t('BEAT', 127.1, -5.6, 2.2, { weight: 700 })
	t('SYNC', 127.1, -2.8, 2.2, { weight: 700 })
	key(147.1, -4.2, 14.5, 11)
	t('MASTER', 147.1, -4.1, 2, { colour: ORANGE, lit: 0.85, weight: 700 })
	key(137.1, 12.2, 20, 7.5)
	t('KEY SYNC', 137.1, 12.3, 2.2, { colour: BLUE, lit: 0.85, weight: 700 })

	// Tempo.
	t('TEMPO', 137.2, 33.8)
	t('±6 / ±10 / ±16 / WIDE', 137.2, 37.6, 1.75)
	dome(137.2, 45.6, 4)
	t('MASTER', 137.2, 56.6, 2.5)
	t('TEMPO', 137.2, 59.8, 2.5)
	dome(137.2, 69.1, 4)
	p.fill(RED, circle(137.2, 69.1, 1.3), 0.9)
	p.cover('#0b0b0c', rect(TEMPO.x, TEMPO.z + 1, 24, 128, 2.5))
	p.stroke(FRAME, 0.5, rect(TEMPO.x, TEMPO.z + 1, 24, 128, 2.5))
	for (let k = -11; k <= 11; k++) {
		const z = TEMPO.z + k * 4.5
		const long = k % 5 === 0 ? 1 : 0
		p.line(k === 0 ? '#f0f0f0' : '#8a8a8c', k === 0 ? 0.45 : 0.3, TEMPO.x - 9.5 - long * 0.8, z, TEMPO.x - 2.6, z)
		p.line(k === 0 ? '#f0f0f0' : '#8a8a8c', k === 0 ? 0.45 : 0.3, TEMPO.x + 2.6, z, TEMPO.x + 9.5 + long * 0.8, z)
	}
	p.cover('#010101', rect(TEMPO.x, TEMPO.z, 3.2, TEMPO.travel + 8, 1.6))
	t('TEMPO', TEMPO.x, 204.6, 2.5)
	for (let z = 96; z <= 194; z += 3.5) p.fill('#8a8a8c', circle(121.6, z, 0.28))
	p.cover('#161618', rect(120.4, TEMPO.z, 7, 4))
	p.fill(GREEN, rect(118, TEMPO.z, 3.4, 1.2, 0.5), 0.9)
	t('0', 122.2, TEMPO.z + 0.1, 2.5)
	t('+', 118, 196.5, 3)
	t('−', 118, 94, 3)
	dome(106.2, TEMPO.z, 5)
	t('TEMPO', 106.2, 153.6, 1.9)
	t('RESET', 106.2, 156.2, 1.9)

	// The strip of soft keys above the screen, on the tilted housing.
	p.cover('#050506', rect(0, HOUSING_Z - SLOPE / 2, 234, SLOPE + 8))
	const soft = ['SOURCE', 'BROWSE', 'TAG LIST', 'PLAY LIST', 'SEARCH', 'MENU']
	SOFT_X.forEach((x, i) => {
		p.fill('#3a3a3f', rect(x, HOUSING_Z - 134, 29.6, 7.6, 1))
		p.fill('#111113', rect(x, HOUSING_Z - 134, 28.6, 6.6, 0.8))
		const plain = i === 0 || i === 5
		t(soft[i], x, HOUSING_Z - 133.9, 2.6, plain ? { colour: '#f0f0f0', weight: 700 } : { colour: BLUE, lit: 0.9, weight: 700 })
	})
	p.line(LEGEND, 0.4, 80, HOUSING_Z - 141.5, 83, HOUSING_Z - 141.5)
	t('UTILITY', 91, HOUSING_Z - 141.4, 2.2)
	p.fill(BLUE, rect(0, HOUSING_Z - 146.5, 34, 1.1, 0.5), 0.9)

	// Rear panel, as seen from behind.
	const r0 = REAR.z0
	p.cover('#0e0e10', rect(0, r0 + REAR.h / 2, W + 4, REAR.h + 4))
	const screw = (x: number, v: number) => {
		p.fill('#2c2c30', circle(x, r0 + v, 1.7))
		p.line('#08080a', 0.35, x - 1.1, r0 + v, x + 1.1, r0 + v)
		p.line('#08080a', 0.35, x, r0 + v - 1.1, x, r0 + v + 1.1)
	}
	const socket = (x0: number, x1: number, label: string) => {
		p.stroke('#b9b9bb', 0.45, rect((x0 + x1) / 2, r0 + 36.5, x1 - x0, 29))
		p.fill('#b9b9bb', rect((x0 + x1) / 2, r0 + 48.9, x1 - x0, 4.2))
		t(label, (x0 + x1) / 2, r0 + 49.1, 2.5, { colour: '#0c0c0c', weight: 700 })
	}
	p.fill('#060607', rect(0, r0 + 6, 232, 5))
	for (const x of [-97, -33, 33, 97]) screw(x, 13)
	for (const x of [-112, -40, -22]) screw(x, 38)
	p.cover('#050506', rect(-134.4, r0 + 37.6, 18, 15, 1))
	p.fill('#1a1a1d', rect(-134.4, r0 + 37.6, 14.5, 11.5, 0.8))
	socket(-105.7, -70, 'AUDIO OUT')
	t('R', -100.5, r0 + 26.5, 2.3)
	t('L', -76, r0 + 26.5, 2.3)
	p.fill('#d0342c', circle(-94.7, r0 + 36.9, 5.6))
	p.fill('#e9e9e9', circle(-81.5, r0 + 36.9, 5.6))
	screw(-88.1, 30)
	socket(-70, -46.5, 'DIGITAL OUT')
	p.fill('#f07a1c', circle(-59, r0 + 36.9, 5.6))
	screw(-51, 30)
	socket(-14, 9.5, 'LINK')
	p.cover('#030304', rect(-2.3, r0 + 35, 16, 14, 0.8))
	p.fill('#7a6a3a', rect(-2.3, r0 + 38.5, 9, 1.2))
	p.fill('#131316', rect(69, r0 + 33, 43, 37, 1))
	for (const [x, v] of [
		[53.5, 20],
		[84.5, 20],
		[53.5, 38],
		[53.5, 46],
		[84.5, 46],
	]) screw(x, v)
	p.stroke('#b9b9bb', 0.45, rect(67, r0 + 34.5, 13, 25))
	p.fill('#b9b9bb', rect(67, r0 + 48.9, 13, 4.2))
	t('USB', 67, r0 + 49.1, 2.5, { colour: '#0c0c0c', weight: 700 })
	p.cover('#030304', rect(67, r0 + 36.5, 8.5, 9, 0.8))
	p.fill('#2f6fd8', rect(67, r0 + 36.5, 5.5, 4.5, 0.5))
	return face
}

/** A loaded track waiting at its first beat: what a CDJ shows before the DJ presses play. */
export function drawIdle(pen: CanvasRenderingContext2D, index: number): void {
	const w = pen.canvas.width
	const h = pen.canvas.height
	let seed = 97 + index * 7919
	const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
	const text = (value: string, x: number, y: number, size: number, colour = '#e8e8e8', align: CanvasTextAlign = 'left', weight = 500) => {
		pen.font = `${weight} ${size}px "Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif`
		pen.fillStyle = colour
		pen.textAlign = align
		pen.textBaseline = 'middle'
		pen.fillText(value, x, y)
	}
	const frame = (x: number, y: number, bw: number, bh: number, colour = '#9a9a9a') => {
		pen.strokeStyle = colour
		pen.lineWidth = 2
		pen.strokeRect(x, y, bw, bh)
	}
	pen.fillStyle = '#020203'
	pen.fillRect(0, 0, w, h)

	// Title bar.
	pen.fillStyle = '#15171b'
	pen.fillRect(0, 0, w, 92)
	pen.fillStyle = '#2f6fbf'
	pen.fillRect(14, 14, 62, 64)
	text('USB', 45, 60, 17, '#fff', 'center', 700)
	text(String(index + 1), 45, 34, 24, '#fff', 'center', 700)
	text(index === 0 ? '♪  Morning Mist (Original Mix)' : '♪  Still Water (Original Mix)', 100, 32, 31)
	text(index === 0 ? '05:12     170.0     Am' : '04:48     170.0     Fm', 104, 70, 26, '#cfcfcf')
	for (const [i, label] of ['BEAT\nLOOP', 'KEY\nSHIFT', 'BEAT\nJUMP'].entries()) {
		const x = w - 392 + i * 128
		pen.fillStyle = '#24272d'
		pen.fillRect(x, 10, 116, 72)
		const [a, b] = label.split('\n')
		text(a, x + 58, 34, 20, '#e8e8e8', 'center', 700)
		text(b, x + 58, 58, 20, '#e8e8e8', 'center', 700)
	}

	// The zoomed waveform, standing at the first beat under the playhead.
	const mid = 262
	const head = Math.round(w * 0.37)
	const beat = 96
	for (let x = head; x < w - 10; x += 3) {
		const phase = ((x - head) % beat) / beat
		const bar = Math.floor((x - head) / beat)
		const kick = Math.exp(-phase * 5.5)
		const body = 0.28 + 0.2 * Math.sin(bar * 0.7 + index) ** 2
		const low = (0.25 + 0.75 * kick) * (0.85 + random() * 0.15) * 118
		const midBand = (body + 0.45 * kick + random() * 0.18) * 70
		const high = (phase > 0.45 && phase < 0.6 ? 0.9 : 0.25 + random() * 0.3) * 34
		pen.fillStyle = '#1f5fff'
		pen.fillRect(x, mid - low, 2, low * 2)
		pen.fillStyle = '#ff9a2e'
		pen.fillRect(x, mid - midBand, 2, midBand * 2)
		pen.fillStyle = '#fff6e6'
		pen.fillRect(x, mid - high, 2, high * 2)
	}
	for (let x = head, i = 0; x < w; x += beat, i++) {
		pen.fillStyle = i % 4 === 0 ? '#ff4034' : '#d8d8d8'
		pen.fillRect(x - 1, mid - 148, 2, i % 4 === 0 ? 16 : 10)
		pen.fillRect(x - 1, mid + (i % 4 === 0 ? 132 : 138), 2, i % 4 === 0 ? 16 : 10)
	}
	pen.fillStyle = '#ffffff'
	pen.fillRect(head - 1, mid - 152, 3, 304)
	pen.fillStyle = '#ff9a1c'
	pen.beginPath()
	pen.moveTo(head, mid + 150)
	pen.lineTo(head - 9, mid + 166)
	pen.lineTo(head + 9, mid + 166)
	pen.fill()
	text('170.0', 30, mid - 126, 24, '#ff9a2e')
	text('1.1 Bars', 30, mid - 98, 20, '#5aa2ff')

	// Player, track, time, tempo, BPM.
	const row = 452
	frame(22, row, 84, 96)
	text('PLAYER', 64, row + 18, 15, '#cfcfcf', 'center', 700)
	text(String(index + 1), 64, row + 60, 50, '#fff', 'center')
	text('TRACK', 170, row + 18, 15, '#cfcfcf', 'center', 700)
	text('01', 170, row + 60, 46, '#fff', 'center')
	frame(236, row + 8, 96, 28, '#cfcfcf')
	text('A.HOT CUE', 284, row + 23, 14, '#e8e8e8', 'center', 700)
	text('00:00', 372, row + 54, 78, '#fff', 'left', 300)
	text('.000', 572, row + 66, 40, '#fff', 'left', 300)
	text('TEMPO', 760, row + 14, 15, '#cfcfcf', 'center', 700)
	pen.fillStyle = '#e8e8e8'
	pen.fillRect(804, row + 2, 70, 24)
	text('±10', 839, row + 15, 18, '#111', 'center', 700)
	text('0.00%', 706, row + 62, 48, '#fff')
	frame(908, row, 172, 96, '#e8e8e8')
	text('BPM', 924, row + 16, 15, '#cfcfcf', 'left', 700)
	text('170.0', 1068, row + 60, 60, '#fff', 'right', 300)
	frame(1104, row + 4, 80, 28, '#ff4034')
	text('MT', 1144, row + 19, 18, '#ff4034', 'center', 700)
	text('KEY', 1144, row + 50, 14, '#cfcfcf', 'center', 700)
	text(index === 0 ? 'Am' : 'Fm', 1144, row + 78, 30, '#fff', 'center')

	// The whole track, with its cue points.
	const base = 668
	const left = 150
	const span = w - left - 40
	for (let x = 0; x < span; x += 2) {
		const f = x / span
		const section = f < 0.08 || (f > 0.42 && f < 0.52) || f > 0.93 ? 0.35 : 1
		const amp = section * (0.55 + random() * 0.45) * 34
		pen.fillStyle = section < 1 ? '#ff9a2e' : '#2f6fff'
		pen.fillRect(left + x, base - amp, 2, amp)
		pen.fillStyle = '#c9d8ff'
		pen.fillRect(left + x, base - amp * 0.35, 2, amp * 0.35)
	}
	pen.fillStyle = '#d8d8d8'
	pen.fillRect(left, base + 6, span, 2)
	for (let i = 0; i <= 5; i++) {
		pen.fillRect(left + (i / 5.2) * span, base + 6, 2, 10)
		text(`${i}:00`, left + (i / 5.2) * span + 6, base + 22, 14, '#9a9a9a')
	}
	;[0.0, 0.08, 0.3, 0.42, 0.52, 0.78].forEach((f, i) => {
		pen.fillStyle = HOT_COLOURS[i]
		pen.fillRect(left + f * span - 7, base - 58, 14, 14)
		text('ABCDEF'[i], left + f * span, base - 50, 12, '#000', 'center', 700)
	})
	pen.fillStyle = '#ffffff'
	pen.fillRect(left - 1, base - 42, 3, 48)
	frame(22, base - 48, 96, 56)
	text('BEAT JUMP', 70, base - 34, 13, '#cfcfcf', 'center', 700)
	text('16', 70, base - 8, 30, '#fff', 'center')
}
