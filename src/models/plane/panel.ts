// The instrument panel's artwork: the round-dial 172S panel with the battery out, so every display
// is dark and the gyros have run down. Drawn once into the top of the parts atlas.
type Pen = CanvasRenderingContext2D

/** The panel's size in atlas pixels; it is 0.98 m wide and 0.40 m tall. */
export const PANEL_ART = { width: 2048, height: 836 }
/** Where things that have a solid part in front of them sit, in panel pixels. */
export const PANEL_SPOTS = {
	yokes: [[491, 566], [1557, 566]],
	key: [112, 728],
	throttle: [1092, 752],
	mixture: [1214, 752],
	flaps: [1368, 726],
	heat: [[1500, 772], [1580, 772]],
}

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const INK = '#e6e6e0'
const rad = (deg: number) => (deg * Math.PI) / 180

function text(pen: Pen, value: string, x: number, y: number, size: number, colour = INK, weight = 600): void {
	pen.fillStyle = colour
	pen.font = `${weight} ${size}px ${FONT}`
	pen.textAlign = 'center'
	pen.textBaseline = 'middle'
	pen.fillText(value, x, y)
}

function disc(pen: Pen, x: number, y: number, r: number, colour: string): void {
	pen.fillStyle = colour
	pen.beginPath()
	pen.arc(x, y, r, 0, Math.PI * 2)
	pen.fill()
}

function plate(pen: Pen, x: number, y: number, w: number, h: number, r: number, colour: string, edge?: string): void {
	pen.beginPath()
	pen.roundRect(x, y, w, h, r)
	pen.fillStyle = colour
	pen.fill()
	if (edge) {
		pen.strokeStyle = edge
		pen.lineWidth = 2
		pen.stroke()
	}
}

/** Angles on a dial run clockwise from twelve o'clock, in degrees. */
function ticks(pen: Pen, inner: number, outer: number, from: number, to: number, count: number, width = 2, colour = INK): void {
	pen.strokeStyle = colour
	pen.lineWidth = width
	pen.beginPath()
	for (let i = 0; i <= count; i++) {
		const a = rad(from + ((to - from) * i) / count)
		pen.moveTo(Math.sin(a) * inner, -Math.cos(a) * inner)
		pen.lineTo(Math.sin(a) * outer, -Math.cos(a) * outer)
	}
	pen.stroke()
}

function around(pen: Pen, values: string[], radius: number, from: number, to: number, size: number): void {
	values.forEach((value, i) => {
		const a = rad(from + ((to - from) * i) / Math.max(values.length - 1, 1))
		text(pen, value, Math.sin(a) * radius, -Math.cos(a) * radius, size)
	})
}

function sweep(pen: Pen, radius: number, from: number, to: number, colour: string, width: number): void {
	pen.strokeStyle = colour
	pen.lineWidth = width
	pen.beginPath()
	pen.arc(0, 0, radius, rad(from - 90), rad(to - 90))
	pen.stroke()
}

function needle(pen: Pen, deg: number, length: number, width = 6, colour = '#f4f4ef', tail = 16): void {
	pen.save()
	pen.rotate(rad(deg))
	pen.fillStyle = colour
	pen.beginPath()
	pen.moveTo(-width / 2, tail)
	pen.lineTo(-width / 2, -length + 10)
	pen.lineTo(0, -length)
	pen.lineTo(width / 2, -length + 10)
	pen.lineTo(width / 2, tail)
	pen.closePath()
	pen.fill()
	pen.restore()
	disc(pen, 0, 0, 8, '#060606')
}

/** A round instrument: square bezel with four screws, then `face` drawn about its centre. */
function dial(pen: Pen, cx: number, cy: number, r: number, face: () => void): void {
	plate(pen, cx - r - 12, cy - r - 12, 2 * r + 24, 2 * r + 24, 26, '#0c0c0d', '#2a2a2c')
	for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
		disc(pen, cx + sx * (r - 2), cy + sy * (r - 2), 5.5, '#4a4b4d')
		pen.fillStyle = '#18181a'
		pen.fillRect(cx + sx * (r - 2) - 4, cy + sy * (r - 2) - 0.8, 8, 1.6)
	}
	disc(pen, cx, cy, r + 3, '#232325')
	disc(pen, cx, cy, r, '#101011')
	pen.save()
	pen.translate(cx, cy)
	pen.beginPath()
	pen.arc(0, 0, r, 0, Math.PI * 2)
	pen.clip()
	face()
	// The glass: a soft reflection across the top.
	const shine = pen.createLinearGradient(0, -r, 0, r)
	shine.addColorStop(0, 'rgba(255,255,255,0.10)')
	shine.addColorStop(0.45, 'rgba(255,255,255,0)')
	pen.fillStyle = shine
	pen.fillRect(-r, -r, 2 * r, 2 * r)
	pen.restore()
}

function airspeed(pen: Pen): void {
	const at = (knots: number) => 28 + ((knots - 40) / 160) * 304
	sweep(pen, 59, at(40), at(85), '#f1f1ec', 6)
	sweep(pen, 68, at(48), at(129), '#3f9c4c', 9)
	sweep(pen, 68, at(129), at(163), '#e2b21c', 9)
	ticks(pen, 60, 73, at(40), at(200), 16, 3)
	ticks(pen, 65, 73, at(40), at(200), 32, 1.5)
	ticks(pen, 56, 76, at(163), at(163), 0, 4, '#d8261c')
	around(pen, ['40', '60', '80', '100', '120', '140', '160', '180', '200'], 44, at(40), at(200), 13)
	text(pen, 'AIRSPEED', 0, -18, 9)
	text(pen, 'KNOTS', 0, 22, 9)
	needle(pen, 2, 66)
}

function attitude(pen: Pen): void {
	// The gyro has run down, so the horizon has toppled to one side.
	pen.save()
	pen.rotate(rad(-17))
	pen.translate(0, 13)
	pen.fillStyle = '#4f7fa8'
	pen.fillRect(-140, -140, 280, 140)
	pen.fillStyle = '#5d4128'
	pen.fillRect(-140, 0, 280, 140)
	pen.fillStyle = INK
	pen.fillRect(-140, -1.5, 280, 3)
	for (const [pitch, half] of [[-34, 26], [-17, 14], [17, 14], [34, 26]]) pen.fillRect(-half, pitch - 1, half * 2, 2)
	pen.restore()
	pen.save()
	pen.rotate(rad(-17))
	sweep(pen, 71, -90, 90, '#4f7fa8', 14)
	sweep(pen, 71, 90, 270, '#5d4128', 14)
	ticks(pen, 64, 78, -60, 60, 4, 3)
	ticks(pen, 68, 78, -20, 20, 4, 2)
	pen.restore()
	pen.fillStyle = '#e88b1a'
	pen.beginPath()
	pen.moveTo(0, -64)
	pen.lineTo(-7, -50)
	pen.lineTo(7, -50)
	pen.fill()
	pen.fillRect(-48, -2.5, 30, 5)
	pen.fillRect(18, -2.5, 30, 5)
	disc(pen, 0, 0, 4, '#e88b1a')
}

function altimeter(pen: Pen): void {
	ticks(pen, 62, 75, 0, 360, 10, 3)
	ticks(pen, 68, 75, 0, 360, 50, 1.5)
	around(pen, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], 49, 0, 324, 18)
	plate(pen, 30, -9, 30, 18, 2, '#050505', '#3a3a3a')
	text(pen, '1013', 45, 0, 10)
	text(pen, 'ALT', 0, -24, 9)
	text(pen, '100 FEET', 0, 26, 8)
	needle(pen, 11, 40, 9)
	needle(pen, 112, 66, 5)
}

function turn(pen: Pen): void {
	ticks(pen, 62, 76, -90, 90, 1, 5)
	ticks(pen, 62, 76, -110, 110, 1, 5)
	text(pen, 'L', -52, 34, 14)
	text(pen, 'R', 52, 34, 14)
	text(pen, '2 MIN', 0, -50, 10)
	text(pen, 'TURN COORDINATOR', 0, 66, 7)
	// The miniature aeroplane seen from behind, leaning as the gyro left it.
	pen.save()
	pen.rotate(rad(-6))
	pen.fillStyle = '#f4f4ef'
	pen.fillRect(-56, -3, 112, 6)
	pen.fillRect(-16, -22, 32, 4)
	pen.fillRect(-2, -22, 4, 22)
	disc(pen, 0, 0, 9, '#f4f4ef')
	pen.restore()
	// The slip ball in its curved tube.
	pen.strokeStyle = '#d9d6c4'
	pen.lineWidth = 17
	pen.lineCap = 'round'
	pen.beginPath()
	pen.arc(0, -70, 118, rad(72), rad(108))
	pen.stroke()
	pen.lineCap = 'butt'
	disc(pen, 0, 48, 7.5, '#0b0b0b')
	pen.fillStyle = '#0b0b0b'
	pen.fillRect(-11, 39, 1.5, 18)
	pen.fillRect(9.5, 39, 1.5, 18)
}

function heading(pen: Pen): void {
	pen.save()
	pen.rotate(rad(-243))
	ticks(pen, 60, 73, 0, 360, 36, 2.5)
	ticks(pen, 66, 73, 0, 360, 72, 1.2)
	const marks = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33']
	marks.forEach((mark, i) => {
		pen.save()
		pen.rotate(rad(i * 30))
		text(pen, mark, 0, -48, 15)
		pen.restore()
	})
	pen.restore()
	pen.strokeStyle = '#e88b1a'
	pen.lineWidth = 2.5
	pen.beginPath()
	for (const [x, y, move] of [[0, -34, 1], [0, 30, 0], [-26, 2, 1], [0, -10, 0], [26, 2, 0], [-10, 26, 1], [0, 20, 0], [10, 26, 0]]) {
		if (move) pen.moveTo(x, y)
		else pen.lineTo(x, y)
	}
	pen.stroke()
	ticks(pen, 68, 78, 0, 315, 7, 3, '#e88b1a')
}

function climb(pen: Pen): void {
	const up = (rate: number) => 270 + rate * 8.6
	ticks(pen, 62, 75, up(-20), up(20), 8, 3)
	ticks(pen, 68, 75, up(-10), up(10), 20, 1.5)
	around(pen, ['5', '10', '15'], 48, up(5), up(15), 14)
	around(pen, ['5', '10', '15'], 48, up(-5), up(-15), 14)
	text(pen, '20', 50, 0, 14)
	text(pen, '0', -52, 0, 14)
	text(pen, 'UP', -30, -22, 9)
	text(pen, 'DN', -30, 22, 9)
	text(pen, 'VERTICAL SPEED', 10, -8, 7)
	text(pen, '100 FT PER MIN', 10, 8, 7)
	needle(pen, 270, 64)
}

function course(pen: Pen, glideslope: boolean): void {
	ticks(pen, 62, 75, 0, 360, 36, 2.5)
	ticks(pen, 68, 75, 0, 360, 72, 1.2)
	const marks = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33']
	marks.forEach((mark, i) => {
		pen.save()
		pen.rotate(rad(i * 30))
		text(pen, mark, 0, -51, 12)
		pen.restore()
	})
	disc(pen, 0, 0, 38, '#070707')
	for (let i = -5; i <= 5; i++) if (i) disc(pen, i * 6.4, 0, 1.6, INK)
	if (glideslope) for (let i = -4; i <= 4; i++) if (i) disc(pen, 0, i * 6.4, 1.6, INK)
	pen.strokeStyle = INK
	pen.lineWidth = 1.5
	pen.beginPath()
	pen.arc(0, 0, 6, 0, Math.PI * 2)
	pen.stroke()
	pen.fillStyle = '#f4f4ef'
	pen.fillRect(9, -34, 2.5, 68)
	if (glideslope) pen.fillRect(-34, -12, 68, 2.5)
	// Flag showing: no signal.
	plate(pen, 16, 12, 16, 11, 1, '#c8281e')
	text(pen, 'NAV', 24, 18, 6, '#ffffff', 700)
	pen.fillStyle = '#e2b21c'
	pen.beginPath()
	pen.moveTo(0, -76)
	pen.lineTo(-6, -64)
	pen.lineTo(6, -64)
	pen.fill()
}

function tachometer(pen: Pen): void {
	const at = (hundreds: number) => 225 + (hundreds / 35) * 270
	sweep(pen, 62, at(21), at(27), '#3f9c4c', 8)
	ticks(pen, 54, 66, at(0), at(35), 7, 3)
	ticks(pen, 59, 66, at(0), at(35), 35, 1.4)
	ticks(pen, 50, 68, at(27), at(27), 0, 4, '#d8261c')
	around(pen, ['0', '5', '10', '15', '20', '25', '30', '35'], 41, at(0), at(35), 12)
	text(pen, 'RPM', 0, -17, 9)
	text(pen, 'X 100', 0, 40, 7)
	plate(pen, -24, 17, 48, 14, 1, '#050505', '#3a3a3a')
	text(pen, '0412.7', 0, 24.5, 10, '#d8d8d2', 500)
	needle(pen, at(0), 56, 5)
}

/** One of the square twin gauges down the left of the panel. */
function twin(pen: Pen, x: number, y: number, title: string, left: string, right: string, marks: [string, string]): void {
	plate(pen, x, y, 146, 132, 10, '#0c0c0d', '#2a2a2c')
	plate(pen, x + 8, y + 8, 130, 116, 6, '#111112')
	text(pen, title, x + 73, y + 20, 10)
	for (const [side, name] of [[-1, left], [1, right]] as const) {
		const cx = x + 73 + side * 62
		pen.save()
		pen.translate(cx, y + 76)
		const from = side < 0 ? 50 : -130
		ticks(pen, 40, 50, from, from + 80, 4, 2.5)
		ticks(pen, 44, 50, from, from + 80, 8, 1.2)
		sweep(pen, 53, from + 20, from + 80, '#3f9c4c', 4)
		sweep(pen, 53, from, from + 8, '#d8261c', 4)
		// At rest on the bottom stop.
		pen.rotate(rad(side < 0 ? 128 : -128))
		pen.fillStyle = '#f4f4ef'
		pen.fillRect(-1.5, -47, 3, 47)
		pen.restore()
		text(pen, name, x + 73 + side * 36, y + 112, 9)
		text(pen, marks[0], x + 73 + side * 12, y + 98, 8)
		text(pen, marks[1], x + 73 + side * 16, y + 48, 8)
	}
}

/** A dark display behind glass: switched off, catching a little light. */
function display(pen: Pen, x: number, y: number, w: number, h: number): void {
	plate(pen, x, y, w, h, 3, '#0b0d0c', '#000000')
	const shine = pen.createLinearGradient(x, y, x + w, y + h)
	shine.addColorStop(0, 'rgba(120,135,130,0.20)')
	shine.addColorStop(0.5, 'rgba(120,135,130,0.03)')
	shine.addColorStop(1, 'rgba(120,135,130,0.10)')
	pen.fillStyle = shine
	pen.fillRect(x, y, w, h)
}

function knob(pen: Pen, x: number, y: number, r: number): void {
	disc(pen, x, y, r + 2, '#050505')
	const shade = pen.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r)
	shade.addColorStop(0, '#4a4a4c')
	shade.addColorStop(1, '#1b1b1d')
	disc(pen, x, y, r, shade as unknown as string)
	pen.fillStyle = '#d8d8d2'
	pen.fillRect(x - 1, y - r + 2, 2, r * 0.5)
}

function radios(pen: Pen, x: number, y: number): void {
	const w = 320
	plate(pen, x - 8, y - 8, w + 16, 592, 8, '#111112', '#2a2a2c')
	const unit = (top: number, height: number) => plate(pen, x, y + top, w, height, 4, '#1c1c1e', '#050505')
	// Audio panel.
	unit(0, 52)
	const sources = ['COM1', 'COM2', 'COM3', 'NAV1', 'NAV2', 'MKR', 'DME', 'ADF', 'SPKR', 'PILOT']
	sources.forEach((name, i) => {
		plate(pen, x + 10 + i * 30.5, y + 24, 24, 18, 2, '#2c2c2f', '#000000')
		text(pen, name, x + 22 + i * 30.5, y + 13, 6.5)
	})
	// GPS, communication and navigation unit, with its moving-map display.
	unit(58, 176)
	display(pen, x + 12, y + 70, 222, 122)
	for (let i = 0; i < 6; i++) plate(pen, x + 14 + i * 37, y + 202, 30, 20, 2, '#2c2c2f', '#000000')
	;['CDI', 'OBS', 'MSG', 'FPL', 'PROC', 'ENT'].forEach((name, i) => text(pen, name, x + 29 + i * 37, y + 212, 7.5))
	knob(pen, x + 280, y + 100, 17)
	knob(pen, x + 280, y + 160, 21)
	text(pen, 'COM', x + 280, y + 126, 7)
	text(pen, 'PUSH CRSR', x + 280, y + 190, 6)
	plate(pen, x + 248, y + 204, 58, 18, 2, '#2c2c2f', '#000000')
	text(pen, 'D▸  MENU', x + 277, y + 213, 7)
	// Second communication and navigation radio.
	unit(240, 84)
	display(pen, x + 12, y + 252, 132, 42)
	display(pen, x + 150, y + 252, 110, 42)
	text(pen, 'COMM', x + 78, y + 306, 8)
	text(pen, 'NAV', x + 205, y + 306, 8)
	knob(pen, x + 290, y + 266, 15)
	knob(pen, x + 290, y + 302, 11)
	// ADF receiver.
	unit(330, 70)
	display(pen, x + 12, y + 342, 150, 40)
	;['ADF', 'BFO', 'FRQ', 'FLT', 'SET'].forEach((name, i) => {
		plate(pen, x + 170 + i * 22, y + 362, 18, 22, 2, '#2c2c2f', '#000000')
		text(pen, name, x + 179 + i * 22, y + 352, 6)
	})
	knob(pen, x + 296, y + 368, 12)
	// Transponder.
	unit(406, 76)
	display(pen, x + 86, y + 416, 120, 34)
	for (let i = 0; i < 8; i++) {
		plate(pen, x + 14 + i * 28, y + 456, 22, 18, 2, '#2c2c2f', '#000000')
		text(pen, String(i), x + 25 + i * 28, y + 465, 10)
	}
	;['IDENT', 'VFR'].forEach((name, i) => {
		plate(pen, x + 14 + i * 34, y + 420, 30, 26, 2, '#2c2c2f', '#000000')
		text(pen, name, x + 29 + i * 34, y + 433, 7)
	})
	;['ON', 'ALT', 'OFF'].forEach((name, i) => {
		plate(pen, x + 216 + i * 32, y + 420, 28, 26, 2, '#2c2c2f', '#000000')
		text(pen, name, x + 230 + i * 32, y + 433, 8)
	})
	text(pen, 'CRSR', x + 268, y + 465, 7)
	// Autopilot.
	unit(488, 88)
	display(pen, x + 12, y + 500, 140, 40)
	;['AP', 'HDG', 'NAV', 'APR', 'REV', 'ALT'].forEach((name, i) => {
		plate(pen, x + 12 + i * 50, y + 548, 44, 20, 2, '#2c2c2f', '#000000')
		text(pen, name, x + 34 + i * 50, y + 558, 9)
	})
	;['UP', 'DN'].forEach((name, i) => {
		plate(pen, x + 256, y + 500 + i * 22, 44, 18, 2, '#2c2c2f', '#000000')
		text(pen, name, x + 278, y + 509 + i * 22, 8)
	})
	knob(pen, x + 210, y + 520, 16)
}

export function drawPanel(pen: Pen): void {
	const { width, height } = PANEL_ART
	pen.save()
	pen.beginPath()
	pen.rect(0, 0, width, height)
	pen.clip()

	// The panel itself: grey-beige moulding, with a black sub-panel under the flight instruments.
	pen.fillStyle = '#8f8f89'
	pen.fillRect(0, 0, width, height)
	const fall = pen.createLinearGradient(0, 0, 0, height)
	fall.addColorStop(0, 'rgba(0,0,0,0.22)')
	fall.addColorStop(0.12, 'rgba(0,0,0,0)')
	fall.addColorStop(1, 'rgba(0,0,0,0.08)')
	pen.fillStyle = fall
	pen.fillRect(0, 0, width, height)
	plate(pen, 204, 30, 754, 598, 18, '#1a1a1c', '#3a3a3c')
	for (const [sx, sy] of [[216, 42], [946, 42], [216, 616], [946, 616], [581, 42], [581, 616]]) disc(pen, sx, sy, 5, '#55565a')

	// Annunciators above the attitude indicator, all out.
	plate(pen, 386, 38, 210, 22, 3, '#0d0d0e', '#000000')
	;['L FUEL R', 'OIL PRESS', 'L VAC R', 'VOLTS'].forEach((name, i) => {
		plate(pen, 390 + i * 51.5, 41, 48, 16, 2, '#2a1d12')
		text(pen, name, 414 + i * 51.5, 49.5, 7, '#7d6a50')
	})

	// The six flight instruments.
	dial(pen, 303, 152, 76, () => airspeed(pen))
	dial(pen, 491, 152, 76, () => attitude(pen))
	dial(pen, 679, 152, 76, () => altimeter(pen))
	dial(pen, 303, 340, 76, () => turn(pen))
	dial(pen, 491, 340, 76, () => heading(pen))
	dial(pen, 679, 340, 76, () => climb(pen))
	knob(pen, 240, 420, 9)
	knob(pen, 428, 420, 9)
	knob(pen, 554, 420, 9)
	knob(pen, 616, 232, 9)
	// Course indicators and the tachometer.
	dial(pen, 867, 152, 76, () => course(pen, true))
	dial(pen, 867, 340, 76, () => course(pen, false))
	knob(pen, 804, 232, 9)
	knob(pen, 804, 420, 9)
	text(pen, 'OBS', 828, 240, 7)
	text(pen, 'OBS', 828, 428, 7)
	dial(pen, 867, 520, 68, () => tachometer(pen))

	// Around the control column.
	const [yx, yy] = PANEL_SPOTS.yokes[0]
	disc(pen, yx, yy, 34, '#0b0b0c')
	disc(pen, yx, yy, 27, '#2b2b2d')
	plate(pen, 232, 470, 150, 60, 4, '#0d0d0e', '#3a3a3c')
	text(pen, 'MANEUVERING SPEED', 307, 488, 9)
	text(pen, '105 KIAS AT 2550 LBS', 307, 503, 9)
	text(pen, 'SEE POH FOR OTHER WEIGHTS', 307, 518, 6.5)
	plate(pen, 600, 470, 150, 60, 4, '#0d0d0e', '#3a3a3c')
	text(pen, 'CS-NCG', 675, 492, 20, '#f4f4ef', 700)
	text(pen, 'CHARLIE SIERRA - NCG', 675, 516, 7)
	// Vacuum gauge and ammeter by the column.
	plate(pen, 590, 548, 170, 70, 6, '#0c0c0d', '#2a2a2c')
	for (const [cx, name] of [[632, 'VAC'], [718, 'AMP']] as const) {
		pen.save()
		pen.translate(cx, 598)
		ticks(pen, 30, 38, -50, 50, 4, 2)
		sweep(pen, 41, -15, 25, '#3f9c4c', 3)
		pen.rotate(rad(name === 'VAC' ? -50 : 0))
		pen.fillStyle = '#f4f4ef'
		pen.fillRect(-1.2, -36, 2.4, 36)
		pen.restore()
		text(pen, name, cx, 610, 8)
	}

	// Engine and fuel gauges down the left side, with the clock above them.
	plate(pen, 30, 30, 146, 66, 8, '#0c0c0d', '#2a2a2c')
	display(pen, 42, 40, 122, 30)
	for (const bx of [50, 156]) disc(pen, bx, 83, 6, '#2c2c2f')
	text(pen, 'O.A.T.  VOLTS  CLOCK', 103, 83, 6.5)
	twin(pen, 30, 108, 'FUEL QTY', 'L', 'R', ['E', 'F'])
	twin(pen, 30, 252, 'EGT  ·  FUEL FLOW', '°F', 'GPH', ['', ''])
	twin(pen, 30, 396, 'OIL', 'TEMP', 'PRESS', ['', ''])

	// The switch panel along the bottom.
	plate(pen, 30, 650, 928, 172, 10, '#161618', '#3a3a3c')
	const [kx, ky] = PANEL_SPOTS.key
	text(pen, 'MAGNETOS', kx, ky - 62, 10)
	disc(pen, kx, ky, 31, '#0a0a0b')
	;[['OFF', -62], ['R', -22], ['L', 22], ['BOTH', 62], ['START', 104]].forEach(([name, deg]) => {
		const a = rad(deg as number)
		text(pen, name as string, kx + Math.sin(a) * 45, ky - Math.cos(a) * 45, 8.5)
	})
	// Rocker switches. The split master is red; the rest are white.
	const rocker = (x: number, name: string, colour: string, on = false) => {
		plate(pen, x - 13, 700, 26, 52, 3, '#060606')
		plate(pen, x - 10, 703, 20, 46, 2, colour)
		pen.fillStyle = 'rgba(0,0,0,0.28)'
		pen.fillRect(x - 10, on ? 703 : 726, 20, 23)
		const lines = name.split(' ')
		lines.forEach((line, i) => text(pen, line, x, 688 - (lines.length - 1 - i) * 10, 8.5))
	}
	text(pen, 'MASTER', 215, 668, 9)
	rocker(200, 'ALT', '#b3261e')
	rocker(230, 'BAT', '#b3261e')
	text(pen, 'AVIONICS', 300, 668, 9)
	rocker(285, 'BUS 1', '#deded8')
	rocker(315, 'BUS 2', '#deded8')
	;['FUEL PUMP', 'BEACON', 'LAND', 'TAXI', 'NAV', 'STROBE', 'PITOT HEAT'].forEach((name, i) => rocker(392 + i * 56, name, '#deded8'))
	text(pen, 'OFF', 760, 740, 8)
	text(pen, 'ON', 760, 712, 8)
	// Dimmers, then the circuit breakers underneath.
	knob(pen, 836, 716, 15)
	knob(pen, 904, 716, 15)
	text(pen, 'PANEL LT', 836, 688, 8)
	text(pen, 'RADIO LT', 904, 688, 8)
	const breakers = ['FLAP', 'FUEL PUMP', 'INST', 'AVN BUS 1', 'AVN BUS 2', 'TURN COORD', 'BCN', 'LAND', 'NAV', 'STROBE', 'PITOT', 'ALT FLD', 'WARN', 'AP']
	const amps = ['10', '10', '5', '20', '20', '5', '5', '15', '5', '10', '10', '5', '5', '5']
	breakers.forEach((name, i) => {
		const x = 196 + i * 55
		disc(pen, x, 796, 10, '#050505')
		disc(pen, x, 796, 7.5, '#242426')
		text(pen, amps[i], x, 796.5, 7.5)
		text(pen, name, x, 778, 6.2)
	})
	text(pen, 'CIRCUIT BREAKERS', 100, 796, 7)

	// The radio stack.
	radios(pen, 990, 44)

	// Engine controls below it.
	plate(pen, 982, 650, 480, 172, 10, '#161618', '#3a3a3c')
	const [tx, ty] = PANEL_SPOTS.throttle
	const [mx, my] = PANEL_SPOTS.mixture
	disc(pen, tx, ty, 26, '#060606')
	disc(pen, mx, my, 26, '#060606')
	text(pen, 'THROTTLE', tx, ty - 44, 10)
	text(pen, 'PUSH OPEN', tx, ty - 32, 6.5)
	text(pen, 'MIXTURE', mx, my - 44, 10)
	text(pen, 'PUSH RICH', mx, my - 32, 6.5)
	text(pen, 'ALT STATIC AIR', 1018, 690, 6.5)
	text(pen, 'PULL ON', 1018, 700, 6)
	knob(pen, 1018, 726, 12)
	// Flap selector, in its gated slot.
	const [fx, fy] = PANEL_SPOTS.flaps
	text(pen, 'WING FLAPS', fx + 10, fy - 54, 10)
	plate(pen, fx - 8, fy - 40, 16, 118, 6, '#050505')
	;[['UP', -30], ['10°', 2], ['20°', 34], ['FULL', 66]].forEach(([name, dy]) => {
		pen.fillStyle = INK
		pen.fillRect(fx + 12, fy + (dy as number) - 1, 12, 2)
		text(pen, name as string, fx + 46, fy + (dy as number), 9)
	})
	text(pen, '110 KIAS', fx - 40, fy + 2, 6.5)
	text(pen, '85 KIAS', fx - 40, fy + 50, 6.5)

	// The right-hand side: cabin air, the hour meter, and the map compartment.
	plate(pen, 1484, 650, 534, 172, 10, '#161618', '#3a3a3c')
	;['CABIN HT', 'CABIN AIR'].forEach((name, i) => {
		const [hx, hy] = PANEL_SPOTS.heat[i]
		disc(pen, hx, hy, 15, '#060606')
		text(pen, name, hx, hy - 34, 8)
		text(pen, 'PULL ON', hx, hy - 24, 6)
	})
	plate(pen, 1660, 690, 100, 44, 4, '#0b0b0c', '#3a3a3c')
	plate(pen, 1672, 704, 76, 18, 1, '#e8e8e2')
	text(pen, '0 4 1 2 7', 1706, 713.5, 12, '#111111', 700)
	text(pen, 'HOURS', 1710, 746, 8)
	disc(pen, 1830, 726, 17, '#060606')
	disc(pen, 1830, 726, 12, '#202022')
	text(pen, '12V  10A', 1830, 756, 7)
	plate(pen, 1900, 696, 90, 70, 4, '#0b0b0c', '#3a3a3c')
	text(pen, 'ELT', 1945, 710, 9)
	plate(pen, 1934, 722, 22, 34, 2, '#c8281e')
	text(pen, 'ON', 1976, 728, 6.5)
	text(pen, 'ARM', 1976, 750, 6.5)
	const [cx, cy] = PANEL_SPOTS.yokes[1]
	disc(pen, cx, cy, 34, '#0b0b0c')
	disc(pen, cx, cy, 27, '#2b2b2d')
	plate(pen, 1340, 44, 678, 410, 16, '#85857f', '#5c5c58')
	plate(pen, 1370, 74, 618, 350, 10, '#8b8b85', '#6a6a66')
	plate(pen, 1652, 84, 54, 16, 3, '#1a1a1c')
	disc(pen, 1679, 92, 5, '#a8a8a4')
	text(pen, 'MAP COMPARTMENT - 5 LBS MAX', 1679, 440, 7, '#30302e')
	plate(pen, 1372, 480, 120, 52, 4, '#0d0d0e', '#3a3a3c')
	text(pen, 'NO SMOKING', 1432, 498, 9)
	text(pen, 'FASTEN SEAT BELTS', 1432, 514, 7)
	// Air vents at the outer corners.
	for (const vx of [1986]) {
		disc(pen, vx, 520, 30, '#0a0a0b')
		for (let i = -2; i <= 2; i++) {
			pen.fillStyle = '#2c2c2f'
			pen.fillRect(vx - 22, 518 + i * 9, 44, 4)
		}
	}
	pen.restore()
}

/** The pedestal's placard: elevator trim scale and the fuel selector's legend. Drawn below the panel in the atlas. */
export const PEDESTAL_ART = { x: 0, y: 860, width: 256, height: 512 }
export function drawPedestal(pen: Pen): void {
	const { x, y, width, height } = PEDESTAL_ART
	pen.save()
	pen.translate(x, y)
	pen.fillStyle = '#19191b'
	pen.fillRect(0, 0, width, height)
	// Trim: a slot the indicator rides in, beside the wheel.
	text(pen, 'ELEV TRIM', 128, 22, 13)
	plate(pen, 150, 44, 16, 170, 4, '#050505')
	pen.fillStyle = INK
	pen.fillRect(146, 120, 24, 4)
	text(pen, 'NOSE', 96, 58, 11)
	text(pen, 'DN', 96, 72, 11)
	text(pen, 'TAKE', 96, 116, 11)
	text(pen, 'OFF', 96, 130, 11)
	text(pen, 'NOSE', 96, 186, 11)
	text(pen, 'UP', 96, 200, 11)
	pen.fillRect(124, 122, 20, 2)
	// Fuel selector.
	text(pen, 'FUEL SELECTOR', 128, 262, 13)
	text(pen, 'BOTH', 128, 290, 15, '#f4f4ef', 700)
	text(pen, '53 GAL', 128, 306, 8)
	text(pen, 'LEFT', 42, 372, 13, '#f4f4ef', 700)
	text(pen, '26.5 GAL', 42, 388, 7.5)
	text(pen, 'RIGHT', 214, 372, 13, '#f4f4ef', 700)
	text(pen, '26.5 GAL', 214, 388, 7.5)
	pen.strokeStyle = INK
	pen.lineWidth = 2
	pen.beginPath()
	pen.arc(128, 388, 62, rad(-150), rad(-30))
	pen.stroke()
	disc(pen, 128, 388, 40, '#0a0a0b')
	text(pen, 'FUEL SHUTOFF', 128, 462, 11, '#e0463c', 700)
	text(pen, 'PULL OFF', 128, 478, 9, '#e0463c')
	pen.restore()
}
