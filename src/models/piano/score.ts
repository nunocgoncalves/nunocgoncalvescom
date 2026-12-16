// The printed score: the first page of Chopin's Nocturne in E flat major, Op. 9 No. 2, engraved in code.
// Bars 1 to 3 follow the piece; the rest keeps its harmony and manner so the page reads as music.
import type * as THREE from 'three'
import { printed } from '../kit'

/** Page size in metres and in pixels. */
export const PAGE_WIDTH = 0.235
export const PAGE_HEIGHT = 0.313
const W = 1536
const H = 2048
/** One staff space. */
const SP = 11
const PAPER = '#f5f0e2'
const INK = '#14110f'

type Note = [midi: number, quavers: number]

/** Right hand, bar by bar; every bar adds up to twelve quavers. */
const RIGHT: Note[][] = [
	[[79, 5], [77, 1], [79, 2], [77, 1], [75, 2], [70, 1]],
	[[79, 2], [72, 1], [84, 2], [79, 1], [82, 3], [80, 2], [79, 1]],
	[[77, 5], [79, 1], [74, 3], [75, 3]],
	[[72, 2], [70, 1], [82, 2], [80, 1], [79, 1], [80, 1], [72, 1], [74, 1], [75, 1], [70, 1]],
	[[79, 3], [80, 1], [79, 1], [77, 1], [79, 2], [77, 1], [75, 2], [70, 1]],
	[[79, 2], [72, 1], [84, 2], [79, 1], [82, 2], [84, 1], [80, 2], [79, 1]],
	[[77, 3], [75, 1], [77, 1], [79, 1], [74, 3], [75, 2], [77, 1]],
	[[72, 2], [70, 1], [86, 1], [84, 1], [82, 1], [80, 1], [79, 1], [77, 1], [75, 3]],
	[[74, 3], [75, 2], [77, 1], [79, 3], [77, 2], [74, 1]],
	[[82, 3], [80, 2], [77, 1], [79, 6]],
]
const PICKUP = 70

/** Left hand: per beat a bass note, then two chords. */
const CHORDS: Record<string, [bass: number, first: number[], second: number[]]> = {
	Eb: [39, [51, 55, 58], [55, 58, 63]],
	Eb1: [39, [55, 58, 63], [55, 58, 63]],
	C7: [48, [52, 55, 58], [55, 58, 64]],
	Fm: [41, [53, 56, 60], [56, 60, 65]],
	Bb7: [34, [50, 53, 56], [53, 56, 62]],
	Bb: [46, [53, 56, 62], [53, 56, 62]],
}
const LEFT: string[][] = [
	['Eb', 'Eb1', 'Eb', 'Eb1'],
	['C7', 'C7', 'Fm', 'Fm'],
	['Bb7', 'Bb', 'Bb7', 'Eb'],
	['Eb', 'Bb', 'Eb', 'Eb1'],
	['Eb', 'Eb1', 'Eb', 'Eb1'],
	['C7', 'C7', 'Fm', 'Fm'],
	['Bb7', 'Bb', 'Bb7', 'Eb'],
	['Eb', 'Bb7', 'Eb', 'Eb1'],
	['Bb7', 'Bb', 'Eb', 'Eb1'],
	['Bb7', 'Bb', 'Eb', 'Eb1'],
]

/** Spelling in E flat major: which line or space a pitch sits on, and the accidental it needs. */
const LETTER = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6]
const ACCIDENTAL = [0, -1, 0, 0, 1, 0, -1, 0, 0, 1, 0, 1]
const step = (midi: number) => (Math.floor(midi / 12) - 1) * 7 + LETTER[midi % 12]

interface Head {
	x: number
	/** Positions on the staff, lowest first: 0 is the bottom line, 8 the top line. */
	ps: number[]
	midis: number[]
	kind: 'quaver' | 'crotchet' | 'minim'
	dotted: boolean
}

export function scoreTexture(): THREE.CanvasTexture {
	return printed(W, H, (pen) => {
		pen.fillStyle = PAPER
		pen.fillRect(0, 0, W, H)
		// A little warmth towards the edges, as on a page that has been played from.
		const shade = pen.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75)
		shade.addColorStop(0, 'rgba(120,90,40,0)')
		shade.addColorStop(1, 'rgba(120,90,40,0.1)')
		pen.fillStyle = shade
		pen.fillRect(0, 0, W, H)
		pen.fillStyle = pen.strokeStyle = INK
		pen.lineCap = 'round'
		pen.lineJoin = 'round'
		const serif = 'Georgia, "Times New Roman", Times, serif'

		pen.textAlign = 'center'
		pen.font = `600 66px ${serif}`
		pen.fillText('Nocturne, Op. 9 No. 2', W / 2, 172)
		pen.font = `italic 600 30px ${serif}`
		pen.fillText('à Madame Camille Pleyel', W / 2, 230)
		pen.textAlign = 'right'
		pen.font = `600 38px ${serif}`
		pen.fillText('F. Chopin', W - 112, 330)
		pen.textAlign = 'left'
		pen.font = `bold 32px ${serif}`
		pen.fillText('Andante', 190, 352)

		const line = (x0: number, y0: number, x1: number, y1: number, width: number) => {
			pen.lineWidth = width
			pen.beginPath()
			pen.moveTo(x0, y0)
			pen.lineTo(x1, y1)
			pen.stroke()
		}
		const y = (top: number, p: number) => top + 4 * SP - (p * SP) / 2

		const trebleClef = (x: number, top: number) => {
			pen.save()
			pen.translate(x, y(top, 2))
			pen.scale(SP, -SP)
			pen.lineWidth = 0.2
			pen.beginPath()
			pen.moveTo(0.02, -0.42)
			pen.bezierCurveTo(-0.05, 0.3, 0.78, 0.42, 0.88, -0.22)
			pen.bezierCurveTo(0.96, -0.86, 0.32, -1.14, -0.24, -1.02)
			pen.bezierCurveTo(-0.98, -0.84, -1.2, 0.12, -0.62, 0.98)
			pen.bezierCurveTo(-0.2, 1.6, 0.58, 2.3, 0.58, 3.3)
			pen.bezierCurveTo(0.58, 4.0, 0.3, 4.5, 0.06, 4.5)
			pen.bezierCurveTo(-0.3, 4.5, -0.44, 3.7, -0.34, 2.9)
			pen.lineTo(0.3, -2.3)
			pen.bezierCurveTo(0.4, -3.0, 0.0, -3.42, -0.42, -3.3)
			pen.stroke()
			pen.beginPath()
			pen.arc(-0.5, -2.92, 0.3, 0, Math.PI * 2)
			pen.fill()
			// Swell the belly and the top loop, as the nib does.
			pen.lineWidth = 0.32
			pen.beginPath()
			pen.moveTo(0.5, -1.04)
			pen.bezierCurveTo(0.1, -1.14, -0.5, -1.02, -0.8, -0.6)
			pen.moveTo(0.57, 3.0)
			pen.bezierCurveTo(0.56, 2.5, 0.3, 2.1, 0.02, 1.76)
			pen.stroke()
			pen.restore()
		}
		const bassClef = (x: number, top: number) => {
			pen.save()
			pen.translate(x, y(top, 6))
			pen.scale(SP, -SP)
			pen.beginPath()
			pen.moveTo(-1.0, 0.0)
			pen.bezierCurveTo(-1.0, 0.9, -0.2, 1.22, 0.36, 0.96)
			pen.bezierCurveTo(1.12, 0.6, 1.12, -0.6, 0.5, -1.46)
			pen.bezierCurveTo(0.1, -2.06, -0.56, -2.6, -1.2, -2.96)
			pen.lineTo(-1.22, -2.84)
			pen.bezierCurveTo(-0.5, -2.44, 0.0, -1.9, 0.24, -1.3)
			pen.bezierCurveTo(0.6, -0.4, 0.54, 0.46, 0.14, 0.72)
			pen.bezierCurveTo(-0.2, 0.94, -0.7, 0.76, -0.8, 0.2)
			pen.closePath()
			pen.fill()
			for (const [cx, cy, r] of [
				[-0.62, -0.04, 0.34],
				[1.42, 0.5, 0.17],
				[1.42, -0.5, 0.17],
			]) {
				pen.beginPath()
				pen.arc(cx, cy, r, 0, Math.PI * 2)
				pen.fill()
			}
			pen.restore()
		}
		const flat = (x: number, yy: number) => {
			pen.save()
			pen.translate(x, yy)
			pen.scale(SP, -SP)
			pen.lineWidth = 0.11
			pen.beginPath()
			pen.moveTo(0, 1.7)
			pen.lineTo(0, -0.55)
			pen.stroke()
			pen.lineWidth = 0.2
			pen.beginPath()
			pen.moveTo(0, 0.28)
			pen.bezierCurveTo(0.3, 0.72, 0.78, 0.5, 0.56, 0.04)
			pen.bezierCurveTo(0.42, -0.24, 0.16, -0.4, 0, -0.52)
			pen.stroke()
			pen.restore()
		}
		const natural = (x: number, yy: number) => {
			pen.save()
			pen.translate(x, yy)
			pen.scale(SP, -SP)
			pen.lineWidth = 0.1
			pen.beginPath()
			pen.moveTo(0, 1.4)
			pen.lineTo(0, -0.62)
			pen.moveTo(0.56, 0.62)
			pen.lineTo(0.56, -1.4)
			pen.stroke()
			pen.lineWidth = 0.26
			pen.beginPath()
			pen.moveTo(0, 0.36)
			pen.lineTo(0.56, 0.62)
			pen.moveTo(0, -0.62)
			pen.lineTo(0.56, -0.36)
			pen.stroke()
			pen.restore()
		}
		const head = (x: number, yy: number, open: boolean) => {
			pen.save()
			pen.translate(x, yy)
			pen.rotate(-0.36)
			pen.beginPath()
			pen.ellipse(0, 0, SP * 0.63, SP * 0.43, 0, 0, Math.PI * 2)
			pen.fill()
			if (open) {
				pen.fillStyle = PAPER
				pen.rotate(-0.3)
				pen.beginPath()
				pen.ellipse(0, 0, SP * 0.47, SP * 0.2, 0, 0, Math.PI * 2)
				pen.fill()
			}
			pen.restore()
		}
		const flag = (x: number, yy: number, up: boolean) => {
			pen.save()
			pen.translate(x, yy)
			pen.scale(SP, up ? SP : -SP)
			pen.beginPath()
			pen.moveTo(0, 0)
			pen.bezierCurveTo(0, 1.0, 1.36, 1.6, 0.86, 3.1)
			pen.bezierCurveTo(1.12, 1.94, 0.3, 1.74, 0, 1.3)
			pen.closePath()
			pen.fill()
			pen.restore()
		}
		const curve = (x0: number, y0: number, x1: number, y1: number, bow: number, thick: number) => {
			const dx = (x1 - x0) * 0.25
			pen.beginPath()
			pen.moveTo(x0, y0)
			pen.bezierCurveTo(x0 + dx, y0 + bow, x1 - dx, y1 + bow, x1, y1)
			pen.bezierCurveTo(x1 - dx, y1 + bow + Math.sign(bow) * thick, x0 + dx, y0 + bow + Math.sign(bow) * thick, x0, y0)
			pen.fill()
		}

		/** Heads, ledger lines, accidentals and dots of one note or chord. Returns nothing; stems come later. */
		const drawHeads = (note: Head, top: number, marked: Set<number>, midis: number[]) => {
			const low = note.ps[0]
			const high = note.ps[note.ps.length - 1]
			for (let p = -2; p >= low; p -= 2) line(note.x - SP, y(top, p), note.x + SP, y(top, p), 1.5)
			for (let p = 10; p <= high; p += 2) line(note.x - SP, y(top, p), note.x + SP, y(top, p), 1.5)
			let shift = 0
			note.ps.forEach((p, i) => {
				head(note.x, y(top, p), note.kind === 'minim')
				const sign = ACCIDENTAL[midis[i] % 12]
				if (sign !== 0 && !marked.has(midis[i])) {
					marked.add(midis[i])
					if (sign < 0) flat(note.x - SP * 1.75 - shift, y(top, p))
					else natural(note.x - SP * 1.7 - shift, y(top, p))
					shift += SP * 0.9
				}
				if (note.dotted) {
					pen.beginPath()
					pen.arc(note.x + SP * 1.25, y(top, p % 2 === 0 ? p + 1 : p), SP * 0.19, 0, Math.PI * 2)
					pen.fill()
				}
			})
		}
		/** Stems and one beam for a group of notes, or a stem and flag for a note on its own. */
		const stems = (notes: Head[], top: number, up: boolean) => {
			const dir = up ? -1 : 1
			const sx = (n: Head) => n.x + (up ? SP * 0.57 : -SP * 0.57)
			const tip = (n: Head) => y(top, up ? n.ps[n.ps.length - 1] : n.ps[0]) + dir * SP * 3.4
			const base = (n: Head) => y(top, up ? n.ps[0] : n.ps[n.ps.length - 1]) + dir * SP * 0.15
			if (notes.length === 1) {
				const n = notes[0]
				line(sx(n), base(n), sx(n), tip(n), 1.5)
				if (n.kind === 'quaver') flag(sx(n), tip(n), up)
				return
			}
			const first = notes[0]
			const last = notes[notes.length - 1]
			const slope = Math.min(0.13, Math.max(-0.13, (tip(last) - tip(first)) / (sx(last) - sx(first))))
			let offset = up ? Infinity : -Infinity
			for (const n of notes) {
				const need = tip(n) - slope * (sx(n) - sx(first))
				offset = up ? Math.min(offset, need) : Math.max(offset, need)
			}
			const beamY = (x: number) => offset + slope * (x - sx(first))
			for (const n of notes) line(sx(n), base(n), sx(n), beamY(sx(n)), 1.5)
			pen.beginPath()
			pen.moveTo(sx(first) - 0.75, beamY(sx(first)))
			pen.lineTo(sx(last) + 0.75, beamY(sx(last)))
			pen.lineTo(sx(last) + 0.75, beamY(sx(last)) - dir * SP * 0.52)
			pen.lineTo(sx(first) - 0.75, beamY(sx(first)) - dir * SP * 0.52)
			pen.closePath()
			pen.fill()
		}

		const left = 118
		const right = W - 112
		const gap = 11 * SP
		let bar = 0
		for (let system = 0; system < 5; system++) {
			const treble = 418 + system * 322
			const bass = treble + 4 * SP + gap
			for (const top of [treble, bass]) for (let i = 0; i < 5; i++) line(left, top + i * SP, right, top + i * SP, 1.25)
			line(left, treble, left, bass + 4 * SP, 1.6)
			// The brace that joins the two staves.
			const mid = (treble + bass + 4 * SP) / 2
			for (const side of [-1, 1]) {
				const end = side < 0 ? treble : bass + 4 * SP
				pen.beginPath()
				pen.moveTo(left - 22, mid)
				pen.bezierCurveTo(left - 2, mid + (end - mid) * 0.28, left - 26, mid + (end - mid) * 0.7, left - 6, end)
				pen.bezierCurveTo(left - 20, mid + (end - mid) * 0.72, left - 9, mid + (end - mid) * 0.3, left - 22, mid)
				pen.fill()
			}
			trebleClef(left + 26, treble)
			bassClef(left + 26, bass)
			for (const [i, p] of [4, 7, 3].entries()) flat(left + 54 + i * 13, y(treble, p))
			for (const [i, p] of [2, 5, 1].entries()) flat(left + 54 + i * 13, y(bass, p))
			let x = left + 104
			if (system === 0) {
				pen.textAlign = 'center'
				pen.textBaseline = 'middle'
				pen.font = `bold ${SP * 2.75}px ${serif}`
				for (const top of [treble, bass]) {
					pen.fillText('12', x + 14, y(top, 6) + 1)
					pen.fillText('8', x + 14, y(top, 2) + 1)
				}
				pen.textBaseline = 'alphabetic'
				x += 48
				// The upbeat.
				const upbeat: Head = { x: x + 14, ps: [step(PICKUP) - 30], midis: [PICKUP], kind: 'quaver', dotted: false }
				drawHeads(upbeat, treble, new Set(), [PICKUP])
				stems([upbeat], treble, false)
				x += 50
				line(x, treble, x, bass + 4 * SP, 1.4)
				pen.textAlign = 'left'
				pen.font = `italic bold 34px ${serif}`
				pen.fillText('p', x - 46, treble + 4 * SP + gap * 0.56)
				pen.font = `italic 600 27px ${serif}`
				pen.fillText('espress. dolce', x + 16, treble + 4 * SP + gap * 0.5)
			}
			const width = (right - x) / 2
			const slurStart = x + 30
			let slurTop = treble
			for (let k = 0; k < 2; k++, bar++) {
				const x0 = x + k * width
				const slot = (t: number) => x0 + 26 + (t * (width - 34)) / 12
				line(x0 + width, treble, x0 + width, bass + 4 * SP, 1.4)

				// Right hand.
				const marked = new Set<number>()
				const beats: Head[][] = [[], [], [], []]
				let t = 0
				for (const [midi, length] of RIGHT[bar]) {
					const p = step(midi) - 30
					const parts: [number, Head['kind'], boolean][] =
						length === 5
							? [
									[0, 'crotchet', true],
									[3, 'crotchet', false],
								]
							: [[0, length === 1 ? 'quaver' : length >= 4 ? 'minim' : 'crotchet', length === 3 || length === 6]]
					const made: Head[] = []
					for (const [at, kind, dotted] of parts) {
						const note: Head = { x: slot(t + at), ps: [p], midis: [midi], kind, dotted }
						drawHeads(note, treble, marked, [midi])
						slurTop = Math.min(slurTop, y(treble, p) - (p < 4 ? 3.8 * SP : SP))
						if (kind === 'quaver') beats[Math.floor((t + at) / 3)].push(note)
						else stems([note], treble, p < 4)
						made.push(note)
					}
					if (made.length === 2) {
						const yy = y(treble, p) + (p < 4 ? SP * 0.9 : -SP * 0.9)
						curve(made[0].x + SP, yy, made[1].x - SP * 0.6, yy, p < 4 ? SP * 0.7 : -SP * 0.7, 2.4)
					}
					t += length
				}
				for (const group of beats) {
					if (group.length === 0) continue
					const average = group.reduce((sum, n) => sum + n.ps[0], 0) / group.length
					stems(group, treble, average < 4)
				}

				// Left hand: four groups of bass note and two chords.
				const seen = new Set<number>()
				LEFT[bar].forEach((name, beat) => {
					const [low, first, second] = CHORDS[name]
					const group = [[low], first, second].map((midis, i): Head => ({ x: slot(beat * 3 + i), ps: midis.map((midi) => step(midi) - 18), midis, kind: 'quaver', dotted: false }))
					for (const note of group) drawHeads(note, bass, seen, note.midis)
					stems(group, bass, true)
				})
				// Pedal marks under each half bar.
				pen.font = `italic 600 25px ${serif}`
				for (const half of [0, 6]) {
					pen.fillText('Ped.', slot(half) - 10, bass + 4 * SP + 62)
					// The release sign: a small star.
					for (let arm = 0; arm < 4; arm++) {
						const angle = (arm * Math.PI) / 4
						const sx = slot(half + 5) + 4
						const sy = bass + 4 * SP + 53
						line(sx - Math.cos(angle) * 8, sy - Math.sin(angle) * 8, sx + Math.cos(angle) * 8, sy + Math.sin(angle) * 8, 2.2)
					}
				}
			}
			// One long slur over the right hand of each line.
			curve(slurStart, slurTop - SP * 0.4, right - 34, slurTop - SP * 0.4, -SP * 2.6, 2.6)
		}
	})
}
