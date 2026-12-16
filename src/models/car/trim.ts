// Interior materials for the car. The whole cabin is drawn with two of them: a carbon weave that
// repeats, and one atlas of printed cells (paint, padding, webbing, anodised metal, button caps,
// lit legends and a sheet of weave) that every other part points its uvs into.
import * as THREE from 'three'
import { screen } from '../kit'

/** A cell of the atlas as u0, v0, u1, v1. */
export type Rect = [number, number, number, number]
type Pen = CanvasRenderingContext2D
type Draw = (pen: Pen, x: number, y: number, w: number, h: number) => void

/** One repeat of a 2/2 twill, eight tows square, drawn at the pen's origin. */
function twill(pen: Pen, tow: number): void {
	for (let i = 0; i < 8; i++) {
		for (let j = 0; j < 8; j++) {
			const x = i * tow
			const y = j * tow
			// Each thread passes over two and under two, stepping one along per row: the diagonal of a twill.
			const warp = ((i - j) & 3) < 2
			const shade = warp ? pen.createLinearGradient(x, 0, x + tow, 0) : pen.createLinearGradient(0, y, 0, y + tow)
			shade.addColorStop(0, warp ? '#141517' : '#070708')
			shade.addColorStop(0.5, warp ? '#3d4045' : '#1b1d20')
			shade.addColorStop(1, warp ? '#141517' : '#070708')
			pen.fillStyle = shade
			pen.fillRect(x, y, tow, tow)
			// A few fibres along the tow.
			pen.fillStyle = 'rgba(255,255,255,0.05)'
			for (let k = 3; k < tow; k += 5) {
				if (warp) pen.fillRect(x + k, y, 1, tow)
				else pen.fillRect(x, y + k, tow, 1)
			}
		}
	}
}

/** Lacquered carbon weave that repeats, for the large panels. */
export function carbonMaterial(): THREE.MeshPhysicalMaterial {
	const { canvas, texture } = screen(128, 128)
	twill(canvas.getContext('2d')!, 16)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	return new THREE.MeshPhysicalMaterial({ map: texture, roughness: 0.5, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.25, side: THREE.DoubleSide })
}

const SIZE = 1024
/** Metres of carbon across the whole width of the atlas, in its `weave` cell. */
export const WEAVE_SPAN = SIZE * 0.0013

export interface Trim {
	material: THREE.MeshStandardMaterial
	rects: Record<string, Rect>
}

export function trimAtlas(): Trim {
	const colour = screen(SIZE, SIZE)
	const surface = screen(SIZE, SIZE) // roughness in green, metalness in blue
	const glow = screen(SIZE, SIZE)
	const pc = colour.canvas.getContext('2d')!
	const ps = surface.canvas.getContext('2d')!
	const pg = glow.canvas.getContext('2d')!
	ps.fillStyle = '#00ff00'
	ps.fillRect(0, 0, SIZE, SIZE)
	pg.fillStyle = '#000000'
	pg.fillRect(0, 0, SIZE, SIZE)

	const rects: Record<string, Rect> = {}
	let cx = 0
	let cy = 0
	let rowHeight = 0
	const cell = (name: string, w: number, h: number, rough: number, metal: number, draw: Draw, lit?: Draw, inset = 3) => {
		if (cx + w > SIZE) {
			cx = 0
			cy += rowHeight
			rowHeight = 0
		}
		const x = cx
		const y = cy
		cx += w
		rowHeight = Math.max(rowHeight, h)
		for (const [pen, paint] of [
			[pc, draw],
			[pg, lit],
		] as const) {
			if (!paint) continue
			pen.save()
			pen.beginPath()
			pen.rect(x, y, w, h)
			pen.clip()
			paint(pen, x, y, w, h)
			pen.restore()
		}
		ps.fillStyle = `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`
		ps.fillRect(x, y, w, h)
		rects[name] = [(x + inset) / SIZE, 1 - (y + h - inset) / SIZE, (x + w - inset) / SIZE, 1 - (y + inset) / SIZE]
	}
	const fill =
		(style: string): Draw =>
		(pen, x, y, w, h) => {
			pen.fillStyle = style
			pen.fillRect(x, y, w, h)
		}
	const flat = (name: string, style: string, rough: number, metal = 0, lit?: string) => cell(name, 32, 32, rough, metal, fill(style), lit ? fill(lit) : undefined)
	const text = (pen: Pen, lines: string[], x: number, y: number, size: number, style: string) => {
		pen.fillStyle = style
		pen.font = `bold ${size}px sans-serif`
		pen.textAlign = 'center'
		pen.textBaseline = 'middle'
		lines.forEach((line, i) => pen.fillText(line, x, y + (i - (lines.length - 1) / 2) * size * 1.15))
	}
	// A small repeatable random sequence, so the speckle is the same on every build.
	let seed = 7
	const random = () => {
		seed = (seed * 1664525 + 1013904223) >>> 0
		return seed / 4294967296
	}

	// Seat cloth: black with a fine speckle.
	cell('fabric', 256, 256, 1, 0, (pen, x, y, w, h) => {
		fill('#1d1d1f')(pen, x, y, w, h)
		for (let k = 0; k < 5000; k++) {
			pen.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.3)'
			pen.fillRect(x + random() * w, y + random() * h, 2, 1)
		}
	})
	// Pedal faces: a dark plate with drilled holes.
	cell('holes', 128, 128, 0.5, 0.7, (pen, x, y, w, h) => {
		fill('#5d6065')(pen, x, y, w, h)
		pen.fillStyle = '#050506'
		for (let i = 0; i < 6; i++) {
			for (let j = 0; j < 6; j++) {
				pen.beginPath()
				pen.arc(x + 14 + i * 20, y + 14 + j * 20, 5.5, 0, Math.PI * 2)
				pen.fill()
			}
		}
	})
	// The finned lid of an electronics box.
	cell('fins', 128, 128, 0.45, 0.4, (pen, x, y, w, h) => {
		fill('#18191b')(pen, x, y, w, h)
		for (let k = 6; k < w; k += 10) {
			pen.fillStyle = '#2c2e31'
			pen.fillRect(x + k, y + 8, 3, h - 16)
			pen.fillStyle = '#060607'
			pen.fillRect(x + k + 3, y + 8, 3, h - 16)
		}
	})
	// The label on the extinguisher bottle.
	cell('label', 128, 128, 0.6, 0, (pen, x, y, w, h) => {
		fill('#e6e4de')(pen, x, y, w, h)
		pen.fillStyle = '#b0221b'
		pen.fillRect(x, y, w, 34)
		text(pen, ['FIRE EXT.'], x + w / 2, y + 18, 20, '#f4f2ee')
		text(pen, ['3.0 kg', 'TEST 2026'], x + w / 2, y + 66, 16, '#1b1c1e')
		pen.fillStyle = '#1b1c1e'
		for (let k = 0; k < 3; k++) pen.fillRect(x + 14, y + 98 + k * 8, w - 28 - k * 22, 3)
	})
	// Webbing, seen across the strap: a ribbed weave with a stitched edge.
	for (const [name, base, edge] of [
		['web', '#4b4e53', '#2a2c30'],
		['webRed', '#b0261f', '#6e1511'],
	]) {
		cell(name, 64, 64, 0.92, 0, (pen, x, y, w, h) => {
			fill(base)(pen, x, y, w, h)
			pen.fillStyle = edge
			pen.fillRect(x, y, 9, h)
			pen.fillRect(x + w - 9, y, 9, h)
			for (let k = 13; k < w - 12; k += 6) pen.fillRect(x + k, y, 2, h)
		})
	}
	cell('fire', 64, 64, 0.5, 0, (pen, x, y, w, h) => {
		fill('#3a0a08')(pen, x, y, w, h)
		text(pen, ['FIRE'], x + w / 2, y + h / 2, 22, '#ffb0a8')
	}, (pen, x, y, w, h) => {
		fill('#7a1410')(pen, x, y, w, h)
		text(pen, ['FIRE'], x + w / 2, y + h / 2, 22, '#ff8a80')
	})

	flat('white', '#c9cbcb', 0.42)
	// Mirror glass: polished metal, which reflects the sky around the car.
	cell('mirror', 64, 64, 0.03, 1, fill('#f3f5f6'))
	flat('hose', '#1c1d1f', 0.62)
	flat('pad', '#0e0e0f', 0.95)
	flat('rubber', '#131314', 0.78)
	flat('plastic', '#18191b', 0.5)
	flat('flock', '#0a0a0b', 1)
	flat('alu', '#b6b9bd', 0.38, 1)
	flat('steel', '#6c6f73', 0.45, 1)
	flat('redAno', '#c0281f', 0.4, 0.8)
	flat('red', '#ad221b', 0.5)
	flat('yellow', '#d9b21c', 0.5, 0, '#4f4108')
	flat('ringRed', '#c62c24', 0.45, 0, '#5c0f0b')
	flat('ringGreen', '#22a54c', 0.45, 0, '#0b4d22')
	flat('ringBlue', '#2c56dc', 0.45, 0, '#101f6a')
	flat('ringYellow', '#dcb81c', 0.45, 0, '#5c4a08')
	flat('led', '#bcd6ff', 0.4, 0, '#8fb8ff')

	// Push-button caps of the steering wheel.
	const cap = (name: string, style: string, legend: string, ink: string, lit: number) =>
		cell(
			name,
			80,
			80,
			0.4,
			0,
			(pen, x, y, w, h) => {
				fill(style)(pen, x, y, w, h)
				const shine = pen.createRadialGradient(x + w * 0.38, y + h * 0.32, 2, x + w / 2, y + h / 2, w * 0.55)
				shine.addColorStop(0, 'rgba(255,255,255,0.28)')
				shine.addColorStop(1, 'rgba(0,0,0,0.25)')
				pen.fillStyle = shine
				pen.fillRect(x, y, w, h)
				text(pen, [legend], x + w / 2, y + h / 2 + 1, legend.length > 2 ? 24 : 30, ink)
			},
			(pen, x, y, w, h) => {
				pen.globalAlpha = lit
				fill(style)(pen, x, y, w, h)
				text(pen, [legend], x + w / 2, y + h / 2 + 1, legend.length > 2 ? 24 : 30, ink)
			},
			12,
		)
	cap('capN', '#2a5fd0', 'N', '#eef2ff', 0.4)
	cap('capRadio', '#3aa35a', 'RAD', '#0b1a10', 0.4)
	cap('capCrank', '#1b1c1e', 'CRK', '#e8eaec', 0.25)
	cap('capAlt', '#c5302a', 'ALT', '#fff0ee', 0.4)
	cap('capDrink', '#d9822b', 'DRK', '#201004', 0.4)
	cap('capFlash', '#d9cbd9', 'FL', '#201c20', 0.3)
	cap('capPit', '#c5302a', 'PIT', '#fff0ee', 0.4)
	cap('capOk', '#8fc4e8', 'OK', '#0c1a24', 0.35)
	cap('capWiper', '#1b1c1e', 'WIP', '#e8eaec', 0.25)
	cap('capFcy', '#d9c22b', 'FCY', '#1c1804', 0.4)
	cap('capPlus', '#8fc4e8', '+', '#0c1a24', 0.35)
	cap('capMinus', '#d9cbd9', '-', '#201c20', 0.3)

	// Backlit keys of the switch panel.
	const key = (name: string, lines: string[], ink = '#cfe0ff') => {
		const legend: Draw = (pen, x, y, w, h) => {
			pen.strokeStyle = ink
			pen.lineWidth = 4
			pen.strokeRect(x + 13, y + 13, w - 26, h - 26)
			text(pen, lines, x + w / 2, y + h / 2 + 1, lines.length > 1 ? 19 : 21, ink)
		}
		cell(
			name,
			104,
			104,
			0.45,
			0,
			(pen, x, y, w, h) => {
				fill('#0c0d0f')(pen, x, y, w, h)
				legend(pen, x, y, w, h)
			},
			legend,
			6,
		)
	}
	key('keyLight', ['LIGHT'])
	key('keyRain', ['RAIN', 'LIGHT'])
	key('keyFan', ['FAN'])
	key('keyHeat', ['HEAT'])
	key('keyOption1', ['1', 'OPTION'])
	key('keyOption2', ['2', 'OPTION'])
	key('keyWet', ['WET', 'TYRE'])
	key('keyTc', ['TC', 'WET'])
	key('keyFuel', ['FUEL', 'PUMP'])
	key('keyHazard', ['HAZARD'], '#ff8a3a')

	// Parts of the steering wheel: the stippled rubber of its grips, the coloured dial under one rotary
	// switch and the legends of all four, and the gloss black of the mirror housings.
	cell('grip', 96, 96, 0.48, 0, (pen, x, y, w, h) => {
		fill('#1d1e20')(pen, x, y, w, h)
		for (let k = 0; k < 500; k++) {
			pen.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.16)'
			pen.fillRect(x + random() * w, y + random() * h, 1.5, 1.5)
		}
	})
	const sector = (pen: Pen, x: number, y: number, r: number, from: number, to: number, style: string) => {
		pen.fillStyle = style
		pen.beginPath()
		pen.moveTo(x, y)
		pen.arc(x, y, r, from, to)
		pen.fill()
	}
	cell('dial', 64, 64, 0.5, 0, (pen, x, y, w, h) => {
		fill('#0d0e0f')(pen, x, y, w, h)
		sector(pen, x + w / 2, y + h / 2, w / 2, Math.PI, Math.PI * 1.4, '#d9c22b')
		sector(pen, x + w / 2, y + h / 2, w / 2, Math.PI * 1.4, Math.PI * 1.75, '#e4e6e8')
		sector(pen, x + w / 2, y + h / 2, w / 2, Math.PI * 1.75, Math.PI * 2.1, '#4aa3e0')
		sector(pen, x + w / 2, y + h / 2, w * 0.27, 0, Math.PI * 2, '#0d0e0f')
		text(pen, ['MAP'], x + w / 2, y + h * 0.82, 11, '#e4e6e8')
	})
	for (const [name, legend] of [
		['tagTcLat', 'TC-LAT'],
		['tagTcLong', 'TC-LONG'],
		['tagMap', 'MAP'],
		['tagAbs', 'ABS'],
	]) {
		cell(name, 96, 32, 0.5, 0, (pen, x, y, w, h) => {
			fill('#101113')(pen, x, y, w, h)
			text(pen, [legend], x + w / 2, y + h / 2 + 1, 19, '#e6e8ea')
		})
	}
	flat('gloss', '#0c0d0e', 0.22)
	flat('pod', '#242528', 0.4)

	// A sheet of the same weave, for carbon parts that share a mesh with other trim: 1.3 mm to the pixel.
	const tile = document.createElement('canvas')
	tile.width = tile.height = 24
	twill(tile.getContext('2d')!, 3)
	cell('weave', SIZE, 480, 0.42, 0, (pen, x, y, w, h) => {
		pen.fillStyle = pen.createPattern(tile, 'repeat')!
		pen.fillRect(x, y, w, h)
	})

	surface.texture.colorSpace = THREE.NoColorSpace
	const material = new THREE.MeshStandardMaterial({
		map: colour.texture,
		roughnessMap: surface.texture,
		metalnessMap: surface.texture,
		roughness: 1,
		metalness: 1,
		emissive: 0xffffff,
		emissiveMap: glow.texture,
		emissiveIntensity: 0.6,
		side: THREE.DoubleSide,
	})
	return { material, rects }
}
