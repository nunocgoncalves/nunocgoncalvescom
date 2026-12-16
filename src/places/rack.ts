import type { Game, Place } from '../game'
import type { Rack } from '../models/api'
import { loadModel } from '../models/load'
import { heightAt } from '../world/land'
import { bounds, damp, facing, footprint, seated } from './util'

const AT = { x: -49, z: -21 }
const GPUS = ['train.py', 'train.py', 'embed.py', 'serve.py']

/** The rack in the tall grass, with a console that answers when typed at. */
export async function createRack(game: Game): Promise<Place> {
	const rack = await loadModel<Rack>('rack', [0.6, 2, 1.1])
	const root = rack.group
	root.position.set(AT.x, Math.max(0, heightAt(AT.x, AT.z)), AT.z)
	root.rotation.y = facing(AT.x, AT.z, 0, 0)
	root.updateMatrixWorld(true)

	let load = 0.35
	let surge = 0
	let outage = 0
	const started = performance.now()

	// The console: typing goes into an unseen text field, and the screen is drawn from it.
	const lines: string[] = ['nuno-rack-01', 'type help', '']
	const field = document.createElement('input')
	const form = document.createElement('form')
	field.setAttribute('autocapitalize', 'off')
	field.setAttribute('autocomplete', 'off')
	field.setAttribute('autocorrect', 'off')
	field.spellcheck = false
	field.ariaLabel = 'Console'
	form.style.cssText = 'position:fixed;left:0;bottom:0;opacity:0;pointer-events:none'
	field.style.fontSize = '16px'
	form.append(field)
	document.body.append(form)
	let typing = false
	let dirty = true

	function run(raw: string): string | null {
		const [name, ...args] = raw.split(/\s+/)
		switch (name.toLowerCase()) {
			case 'help':
				return 'help  ls  cat  whoami  pwd  nvidia-smi  uptime  clear  exit'
			case 'ls':
				return 'about.txt'
			case 'cat':
				if (args[0] === 'about.txt') return 'Nuno Gonçalves\nPorto, Portugal'
				return args[0] ? `cat: ${args[0]}: no such file` : 'cat: which file?'
			case 'whoami':
				return 'guest'
			case 'pwd':
				return '/home/nuno'
			case 'nvidia-smi':
				surge = 1
				return ['GPU  TEMP  UTIL  PROCESS', ...GPUS.map((job, i) => `${i}    ${Math.round(48 + load * 34 + i * 2)}C   ${String(Math.round(40 + load * 60)).padStart(3)}%  ${job}`)].join('\n')
			case 'uptime': {
				const seconds = Math.round((performance.now() - started) / 1000)
				return `up ${Math.floor(seconds / 60)} min ${seconds % 60} s`
			}
			case 'sudo':
				return 'guest is not in the sudoers file.'
			case 'clear':
				return null
			case 'exit':
				game.control(null)
				return ''
			// Not listed anywhere: words that wake things up elsewhere.
			case 'chopin':
			case 'rave':
				game.signal(name.toLowerCase())
				return ''
			default:
				return `${name}: command not found`
		}
	}

	form.addEventListener('submit', (event) => {
		event.preventDefault()
		const raw = field.value.trim()
		field.value = ''
		lines.push(`$ ${raw}`)
		if (raw) {
			const out = run(raw)
			if (out === null) lines.length = 0
			else if (out) lines.push(...out.split('\n'))
		}
		dirty = true
	})
	field.addEventListener('input', () => (dirty = true))

	function draw(t: number): void {
		const { canvas, texture } = rack.console
		const pen = canvas.getContext('2d')!
		const size = Math.round(canvas.height / 22)
		pen.fillStyle = '#0c0f0e'
		pen.fillRect(0, 0, canvas.width, canvas.height)
		pen.font = `${size}px ui-monospace, Menlo, Consolas, monospace`
		pen.textBaseline = 'top'
		pen.fillStyle = '#c5d2c6'
		const rows = Math.floor(canvas.height / (size * 1.35)) - 2
		const shown = lines.slice(-rows)
		shown.forEach((line, i) => pen.fillText(line, size, size + i * size * 1.35))
		const cursor = typing && Math.floor(t * 2) % 2 ? '_' : ''
		pen.fillText(`$ ${field.value}${cursor}`, size, size + shown.length * size * 1.35)
		texture.needsUpdate = true
	}

	const seat = seated(
		game,
		rack.consoleEye,
		{
			click(part) {
				if (part === 'battery') pull()
				else if (part.startsWith('gpu')) surge = 1
				else field.focus({ preventScroll: true })
			},
			leave() {
				typing = false
				field.blur()
			},
		},
		0.12,
	)

	function pull(): void {
		if (game.parts.battery !== 'missing') return
		game.take('battery', rack.battery)
		// The UPS drops out for a moment, then the rack comes back on mains.
		rack.setPower(false)
		outage = 2.4
	}

	let blink = 0
	return {
		root,
		...bounds(root),
		colliders: footprint(root, 0.1),

		update(t, dt, distance) {
			surge = Math.max(0, surge - dt * 0.25)
			load = damp(load, 0.35 + surge * 0.65, 2, dt)
			rack.setLoad(load)
			if (outage > 0 && (outage -= dt) <= 0) rack.setPower(true)
			rack.update(t, dt)

			if (distance > 12) return
			const tick = Math.floor(t * 2)
			if (dirty || (typing && tick !== blink)) {
				blink = tick
				dirty = false
				draw(t)
			}
		},

		usable: (part) => part !== 'battery' || game.parts.battery === 'missing',

		use(part) {
			if (part === 'battery') {
				pull()
				return
			}
			game.control(seat, 1.2)
			typing = true
			dirty = true
			field.focus({ preventScroll: true })
		},
	}
}
