// Everything printed on the camera, the lens and the tripod, drawn once into one atlas, plus the surface grain.
import * as THREE from 'three'
import { printed } from '../kit'
import type { Cells } from './parts'

const SIZE = 2048
const FONT = "'Helvetica Neue', Helvetica, Arial, FreeSans, 'Liberation Sans', sans-serif"
const WHITE = '#f1f1ee'

/** The legend atlas. Legends are white on clear, so one see-through material prints them all. */
export function buildAtlas(): { texture: THREE.CanvasTexture; cells: Cells } {
	const cells: Cells = {}
	const texture = printed(SIZE, SIZE, (pen) => {
		let x = 0
		let y = 0
		let row = 0
		// A trace of white everywhere, so the clear parts do not darken the edges of the print.
		pen.fillStyle = 'rgba(255,255,255,0.0045)'
		pen.fillRect(0, 0, SIZE, SIZE)

		/** Reserve w x h millimetres at `density` pixels per millimetre and draw into it. */
		const cell = (name: string, w: number, h: number, density: number, draw: (w: number, h: number) => void, ink = WHITE) => {
			const pw = Math.ceil(w * density)
			const ph = Math.ceil(h * density)
			if (x + pw > SIZE) {
				x = 0
				y += row + 6
				row = 0
			}
			pen.save()
			pen.translate(x, y)
			pen.beginPath()
			pen.rect(0, 0, pw, ph)
			pen.clip()
			// Dark print must not pick up the white of the clear ground at its edges.
			if (ink !== WHITE) pen.clearRect(0, 0, pw, ph)
			pen.fillStyle = pen.strokeStyle = ink
			pen.lineCap = pen.lineJoin = 'round'
			draw(pw, ph)
			pen.restore()
			cells[name] = { u0: x / SIZE, u1: (x + pw) / SIZE, v0: 1 - (y + ph) / SIZE, v1: 1 - y / SIZE, w, h }
			x += pw + 6
			row = Math.max(row, ph)
		}
		const type = (px: number, weight = 'bold') => {
			pen.font = `${weight} ${px}px ${FONT}`
			pen.textAlign = 'center'
			pen.textBaseline = 'middle'
		}
		/** A word, `size` millimetres tall including descenders. */
		const label = (name: string, text: string, size: number, density = 40) => {
			type(size * density)
			const width = pen.measureText(text).width / density + size * 0.3
			cell(name, width, size * 1.2, density, (w, h) => {
				type(size * density)
				pen.fillText(text, w / 2, h * 0.54)
			})
		}
		/** Text set round a circle, tops outwards, centred `at` radians clockwise from twelve o'clock. */
		const arcText = (text: string, cx: number, cy: number, radius: number, at: number, px: number) => {
			type(px, '600')
			pen.textBaseline = 'alphabetic'
			const widths = [...text].map((ch) => pen.measureText(ch).width * 1.1)
			let angle = at - widths.reduce((a, b) => a + b, 0) / 2 / radius
			;[...text].forEach((ch, i) => {
				angle += widths[i] / 2 / radius
				pen.save()
				pen.translate(cx, cy)
				pen.rotate(angle)
				pen.fillText(ch, 0, -radius)
				pen.restore()
				angle += widths[i] / 2 / radius
			})
		}
		const line = (...points: number[]) => {
			pen.beginPath()
			pen.moveTo(points[0], points[1])
			for (let i = 2; i < points.length; i += 2) pen.lineTo(points[i], points[i + 1])
			pen.stroke()
		}
		const spun = (cx: number, cy: number, radius: number) => {
			const sheen = pen.createConicGradient(0.6, cx, cy)
			for (let i = 0; i <= 16; i++) sheen.addColorStop(i / 16, i % 2 ? '#3b3b3f' : '#0c0c0d')
			pen.fillStyle = sheen
			pen.beginPath()
			pen.arc(cx, cy, radius, 0, Math.PI * 2)
			pen.fill()
		}

		// The ring round the front element: aperture and focal length, closest focus, filter size.
		cell('nameRing', 66, 66, 15.5, (w) => {
			const c = w / 2
			arcText('2.8/16-55', c, c, 28.9 * 15.5, 0, 36)
			arcText('0.33m/1.09ft', c, c, 28.9 * 15.5, 2.15, 34)
			arcText('\u00f867', c, c, 28.9 * 15.5, 4.1, 36)
		})

		// The stills / movie / S&Q dial under the mode dial, as seen from above with the lens at the top.
		cell('sqRing', 24, 24, 24, (w) => {
			const c = w / 2
			const at = (angle: number, draw: () => void) => {
				pen.save()
				pen.translate(c, c)
				pen.rotate(angle)
				pen.translate(0, 10.45 * 24)
				draw()
				pen.restore()
			}
			pen.lineWidth = 3.4
			at(0.62, () => {
				pen.fillRect(-19, -11, 38, 24)
				pen.fillRect(-9, -17, 16, 8)
				pen.globalCompositeOperation = 'destination-out'
				pen.beginPath()
				pen.arc(0, 1, 7.5, 0, Math.PI * 2)
				pen.fill()
				pen.globalCompositeOperation = 'source-over'
			})
			at(0, () => {
				pen.fillRect(-18, -11, 24, 22)
				pen.beginPath()
				pen.moveTo(8, 0)
				pen.lineTo(19, -10)
				pen.lineTo(19, 10)
				pen.fill()
			})
			at(-0.66, () => {
				type(31)
				pen.fillText('S&Q', 0, 2)
			})
		})

		cell('spun', 17, 17, 12, (w) => spun(w / 2, w / 2, w / 2 - 1))

		// The mode dial, as seen from above with the lens at the top. The index is at nine o'clock,
		// and each legend reads upright when it is turned to the index.
		cell('modeTop', 17, 17, 30, (w) => {
			const c = w / 2
			const mm = 30
			spun(c, c, c - 1)
			pen.fillStyle = pen.strokeStyle = WHITE
			const at = (degrees: number, draw: () => void) => {
				pen.save()
				pen.translate(c, c)
				pen.rotate((degrees * Math.PI) / 180)
				draw()
				pen.restore()
			}
			at(0, () => {
				pen.fillStyle = '#10a79b'
				pen.beginPath()
				pen.roundRect(-7.9 * mm, -1.3 * mm, 5.7 * mm, 2.6 * mm, 0.35 * mm)
				pen.fill()
				pen.fillStyle = WHITE
				type(1.75 * mm)
				pen.fillText('AUTO', -5.05 * mm, 0.1 * mm)
			})
			;[
				['P', 42],
				['A', 82],
				['S', 122],
				['M', 164],
			].forEach(([letter, degrees]) =>
				at(degrees as number, () => {
					type(2.7 * mm)
					pen.fillText(letter as string, -5.8 * mm, 0.1 * mm)
				}),
			)
			const from = ((196 + 180) * Math.PI) / 180
			const to = ((328 + 180) * Math.PI) / 180
			pen.lineWidth = 0.34 * mm
			pen.beginPath()
			pen.arc(c, c, 7.5 * mm, from, to)
			pen.arc(c, c, 4.1 * mm, to, from, true)
			pen.closePath()
			pen.stroke()
			;[
				['1', 217],
				['2', 262],
				['3', 307],
			].forEach(([digit, degrees]) =>
				at(degrees as number, () => {
					type(2.4 * mm)
					pen.fillText(digit as string, -5.8 * mm, 0.1 * mm)
				}),
			)
		})

		// The seams of the terminal covers on the side of the body.
		cell(
			'doors',
			26,
			46,
			12,
			(w, h) => {
				pen.lineWidth = 2
				pen.beginPath()
				pen.roundRect(w * 0.12, h * 0.04, w * 0.6, h * 0.4, 10)
				pen.roundRect(w * 0.12, h * 0.47, w * 0.6, h * 0.5, 10)
				pen.stroke()
				pen.lineWidth = 3.4
				line(w * 0.72, h * 0.2, w * 0.72, h * 0.28)
				line(w * 0.72, h * 0.66, w * 0.72, h * 0.76)
			},
			'rgba(0,0,0,0.8)',
		)

		// The red ring on the movie button.
		cell(
			'movie',
			5.4,
			5.4,
			30,
			(w) => {
				pen.lineWidth = w * 0.09
				pen.beginPath()
				pen.arc(w / 2, w / 2, w * 0.4, 0, Math.PI * 2)
				pen.stroke()
			},
			'#e8392c',
		)

		const icon = (name: string, draw: (s: number) => void) =>
			cell(name, 3, 3, 40, (s) => {
				pen.lineWidth = s * 0.075
				draw(s)
			})
		icon('play', (s) => {
			pen.beginPath()
			pen.roundRect(s * 0.1, s * 0.2, s * 0.8, s * 0.6, s * 0.1)
			pen.stroke()
			pen.beginPath()
			pen.moveTo(s * 0.4, s * 0.34)
			pen.lineTo(s * 0.66, s * 0.5)
			pen.lineTo(s * 0.4, s * 0.66)
			pen.fill()
		})
		icon('trash', (s) => {
			line(s * 0.18, s * 0.3, s * 0.82, s * 0.3)
			line(s * 0.4, s * 0.3, s * 0.4, s * 0.18, s * 0.6, s * 0.18, s * 0.6, s * 0.3)
			line(s * 0.27, s * 0.3, s * 0.32, s * 0.86, s * 0.68, s * 0.86, s * 0.73, s * 0.3)
			line(s * 0.43, s * 0.44, s * 0.44, s * 0.72)
			line(s * 0.57, s * 0.44, s * 0.56, s * 0.72)
		})
		icon('zoom', (s) => {
			pen.beginPath()
			pen.arc(s * 0.42, s * 0.42, s * 0.27, 0, Math.PI * 2)
			pen.stroke()
			line(s * 0.63, s * 0.63, s * 0.88, s * 0.88)
			line(s * 0.3, s * 0.42, s * 0.54, s * 0.42)
			line(s * 0.42, s * 0.3, s * 0.42, s * 0.54)
		})
		icon('send', (s) => {
			pen.beginPath()
			pen.roundRect(s * 0.5, s * 0.12, s * 0.38, s * 0.76, s * 0.06)
			pen.stroke()
			line(s * 0.08, s * 0.5, s * 0.4, s * 0.5)
			line(s * 0.27, s * 0.36, s * 0.41, s * 0.5, s * 0.27, s * 0.64)
		})
		icon('timer', (s) => {
			pen.beginPath()
			pen.arc(s * 0.5, s * 0.57, s * 0.3, 0, Math.PI * 2)
			pen.stroke()
			line(s * 0.5, s * 0.57, s * 0.63, s * 0.43)
			line(s * 0.5, s * 0.27, s * 0.5, s * 0.14)
			line(s * 0.4, s * 0.13, s * 0.6, s * 0.13)
		})
		icon('drive', (s) => {
			pen.strokeRect(s * 0.12, s * 0.36, s * 0.56, s * 0.44)
			line(s * 0.3, s * 0.36, s * 0.3, s * 0.2, s * 0.88, s * 0.2, s * 0.88, s * 0.64, s * 0.68, s * 0.64)
		})
		icon('expo', (s) => {
			pen.strokeRect(s * 0.14, s * 0.14, s * 0.72, s * 0.72)
			line(s * 0.14, s * 0.86, s * 0.86, s * 0.14)
			line(s * 0.24, s * 0.36, s * 0.46, s * 0.36)
			line(s * 0.35, s * 0.25, s * 0.35, s * 0.47)
			line(s * 0.56, s * 0.68, s * 0.76, s * 0.68)
		})
		icon('index', (s) => {
			for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) pen.fillRect(s * (0.12 + i * 0.28), s * (0.24 + j * 0.3), s * 0.2, s * 0.22)
		})
		cell('sensor', 4.4, 2.4, 40, (w, h) => {
			pen.lineWidth = h * 0.09
			pen.beginPath()
			pen.arc(w / 2, h / 2, h * 0.3, 0, Math.PI * 2)
			pen.stroke()
			line(h * 0.1, h / 2, w - h * 0.1, h / 2)
		})
		cell('white', 1, 1, 16, (w, h) => pen.fillRect(0, 0, w, h))
		cell('dot', 2.4, 2.4, 40, (w) => {
			pen.beginPath()
			pen.arc(w / 2, w / 2, w * 0.46, 0, Math.PI * 2)
			pen.fill()
		})
		cell(
			'mic',
			3.2,
			1.3,
			40,
			(w, h) => {
				pen.beginPath()
				pen.roundRect(w * 0.05, h * 0.1, w * 0.9, h * 0.8, h * 0.4)
				pen.fill()
			},
			'rgba(0,0,0,0.9)',
		)
		cell(
			'dots',
			3.8,
			0.9,
			40,
			(w, h) => {
				for (let i = 0; i < 3; i++) {
					pen.beginPath()
					pen.arc(w * (0.18 + i * 0.32), h / 2, h * 0.32, 0, Math.PI * 2)
					pen.fill()
				}
			},
			'rgba(0,0,0,0.9)',
		)

		label('menu', 'MENU', 1.9)
		label('afon', 'AF-ON', 1.75)
		label('fn', 'Fn', 2.2)
		label('c1', 'C1', 1.9)
		label('c2', 'C2', 2.1)
		label('c3', 'C3', 1.7)
		label('disp', 'DISP', 1.9)
		label('iso', 'ISO', 1.9)
		label('on', 'ON', 1.7)
		label('off', 'OFF', 1.7)
		cell('afmf', 11, 2.1, 40, (w, h) => {
			type(h * 0.86)
			pen.fillText('AF', w * 0.16, h * 0.54)
			pen.fillText('MF', w * 0.83, h * 0.54)
			pen.fillRect(w * 0.37, h * 0.2, w * 0.045, h * 0.6)
			pen.fillRect(w * 0.59, h * 0.2, w * 0.045, h * 0.6)
		})

		// The focal length scale on the zoom ring. It wraps 100 degrees of the ring; 16 sits at the index.
		cell('focal', 62, 3.6, 28, (w, h) => {
			type(h * 0.82, '600')
			;[
				['16', 0],
				['24', 22],
				['35', 45],
				['45', 62],
				['55', 78],
			].forEach(([text, degrees]) => pen.fillText(text as string, w * (0.9 - (degrees as number) / 100), h * 0.54))
		})

		// The panning scale round the base of the tripod head.
		cell('scale', 169.6, 4, 12, (w, h) => {
			type(h * 0.46, '600')
			for (let degrees = 0; degrees < 360; degrees += 5) {
				const at = ((degrees + 2.5) / 360) * w
				const major = degrees % 30 === 0
				pen.fillRect(at - 1, 0, 2, h * (major ? 0.4 : degrees % 10 === 0 ? 0.3 : 0.18))
				if (major) pen.fillText(String(degrees), at, h * 0.74)
			}
		})
	})
	return { texture, cells }
}

function random(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/** A tiling normal map from a tiling height field. */
function normalMap(size: number, height: Float32Array, strength: number): THREE.DataTexture {
	const data = new Uint8Array(size * size * 4)
	const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const dx = (at(x + 1, y) - at(x - 1, y)) * strength
			const dy = (at(x, y + 1) - at(x, y - 1)) * strength
			const scale = 127.5 / Math.hypot(dx, dy, 1)
			const i = (y * size + x) * 4
			data[i] = 127.5 - dx * scale
			data[i + 1] = 127.5 - dy * scale
			data[i + 2] = 127.5 + scale
			data[i + 3] = 255
		}
	}
	// Parts without texture coordinates all read the corner of the tile, so keep that corner flat.
	for (const y of [0, size - 1]) for (const x of [0, size - 1]) data.set([128, 128, 255, 255], (y * size + x) * 4)
	const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	texture.magFilter = THREE.LinearFilter
	texture.minFilter = THREE.LinearMipmapLinearFilter
	texture.generateMipmaps = true
	texture.anisotropy = 4
	texture.needsUpdate = true
	return texture
}

/** The fine speckle of the body's paint. */
export function speckle(): THREE.DataTexture {
	const size = 256
	const height = new Float32Array(size * size)
	const next = random(7)
	for (let n = 0; n < 1100; n++) {
		const cx = next() * size
		const cy = next() * size
		const radius = 1.1 + next() * 1.7
		const amount = 0.35 + next() * 0.65
		for (let dy = -5; dy <= 5; dy++) {
			for (let dx = -5; dx <= 5; dx++) {
				const x = Math.floor(cx) + dx
				const y = Math.floor(cy) + dy
				const d2 = (x - cx) ** 2 + (y - cy) ** 2
				height[((y + size) % size) * size + ((x + size) % size)] += amount * Math.exp(-d2 / (radius * radius))
			}
		}
	}
	return normalMap(size, height, 1.6)
}

/** The pebbled leather grain of the grip rubber. */
export function leather(): THREE.DataTexture {
	const size = 256
	const grid = 13
	const next = random(3)
	const points = Array.from({ length: grid * grid }, () => [next(), next()])
	const height = new Float32Array(size * size)
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const px = (x / size) * grid
			const py = (y / size) * grid
			const cx = Math.floor(px)
			const cy = Math.floor(py)
			let nearest = 9
			let second = 9
			for (let j = -1; j <= 1; j++) {
				for (let i = -1; i <= 1; i++) {
					const point = points[((cy + j + grid) % grid) * grid + ((cx + i + grid) % grid)]
					const d = Math.hypot(cx + i + point[0] - px, cy + j + point[1] - py)
					if (d < nearest) {
						second = nearest
						nearest = d
					} else if (d < second) second = d
				}
			}
			height[y * size + x] = THREE.MathUtils.smoothstep(second - nearest, 0.02, 0.32) * (1 - nearest * 0.35)
		}
	}
	return normalMap(size, height, 2.4)
}

/** A 2/2 twill carbon weave, eight tows to the tile. */
export function carbonWeave(): THREE.CanvasTexture {
	const texture = printed(128, 128, (pen) => {
		const tow = 16
		for (let j = 0; j < 8; j++) {
			for (let i = 0; i < 8; i++) {
				const warp = (((i - j) % 4) + 4) % 4 < 2
				const shade = warp ? pen.createLinearGradient(i * tow, 0, (i + 1) * tow, 0) : pen.createLinearGradient(0, j * tow, 0, (j + 1) * tow)
				shade.addColorStop(0, warp ? '#1d1e21' : '#121315')
				shade.addColorStop(0.5, warp ? '#4a4c52' : '#2b2c30')
				shade.addColorStop(1, warp ? '#1d1e21' : '#121315')
				pen.fillStyle = shade
				pen.fillRect(i * tow, j * tow, tow, tow)
			}
		}
	})
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	return texture
}
