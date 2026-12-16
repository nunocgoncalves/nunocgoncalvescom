import { PARTS, type Part, type PartState } from './game'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const MAX_PRINTS = 4

/** The little that is drawn over the world: a reticle, five part icons, a few digits. No words. */
export class Hud {
	private partsTimer: ReturnType<typeof setTimeout> | undefined
	private prints = 0

	private asked = false
	private ready = false

	constructor(on: { start(): void; back(): void }) {
		$('start').addEventListener('click', () => {
			if (this.asked) return
			this.asked = true
			$('start').classList.add('asked')
			on.start()
			this.settle()
		})
		$('back').addEventListener('click', () => on.back())
	}

	/** How much of the world is ready, 0 to 1, drawn as a ring closing round the dot. At 1 the dot can be followed. */
	loading(fraction: number): void {
		const start = $('start')
		start.style.setProperty('--loaded', String(fraction))
		if (fraction < 1) return
		this.ready = true
		start.classList.remove('loading')
		this.settle()
	}

	/** The dot goes once it has been clicked and there is a world to go to; not before, or there is nothing to look at. */
	private settle(): void {
		if (this.asked && this.ready) $('start').classList.add('gone')
	}

	/** Fade the whole picture towards white (1) or back to the world (0). */
	veil(amount: number, seconds: number): Promise<void> {
		const veil = $('veil')
		veil.style.transitionDuration = `${seconds}s`
		veil.style.opacity = String(amount)
		return new Promise((resolve) => setTimeout(resolve, seconds * 1000))
	}

	/** The mark in the middle of the view: hidden, a dot, or a ring when something can be used. */
	reticle(state: 'off' | 'dot' | 'use'): void {
		$('reticle').dataset.state = state
	}

	/** Show which parts of the plane have been found. The row fades again unless `stay` is set. */
	parts(states: Record<Part, PartState>, stay = false): void {
		const row = $('parts')
		for (const part of PARTS) row.querySelector<HTMLElement>(`[data-part="${part}"]`)!.dataset.state = states[part]
		row.classList.add('show')
		clearTimeout(this.partsTimer)
		if (!stay) this.partsTimer = setTimeout(() => row.classList.remove('show'), 4000)
	}

	hideParts(): void {
		clearTimeout(this.partsTimer)
		$('parts').classList.remove('show')
	}

	/** Digits for the car and the plane, or null for none. */
	dash(left: string | null, right = ''): void {
		const dash = $('dash')
		dash.hidden = left === null
		if (left === null) return
		dash.firstElementChild!.textContent = left
		dash.lastElementChild!.textContent = right
	}

	/** The way out of a seat, for people without an Escape key. */
	back(show: boolean): void {
		$('back').hidden = !show
	}

	/** Viewfinder frame lines. */
	frame(show: boolean): void {
		$('frame').hidden = !show
	}

	/** The name and links, shown while the game is not holding the mouse. */
	idle(show: boolean): void {
		$('about').classList.toggle('show', show)
	}

	/** White out the screen for an instant. */
	flash(): void {
		const flash = $('flash')
		flash.classList.remove('fire')
		void flash.offsetWidth
		flash.classList.add('fire')
	}

	/** Drop a print in the corner. Clicking it downloads the photo. */
	print(url: string): void {
		const stack = $('prints')
		const print = document.createElement('a')
		print.className = 'print'
		print.href = url
		print.download = `nuno-${++this.prints}.jpg`
		const image = document.createElement('img')
		image.src = url
		image.alt = 'A photo taken in the game'
		print.append(image)
		print.style.rotate = `${(Math.random() * 10 - 5).toFixed(1)}deg`
		// A print stays a while, then fades; see `leave` in the style sheet.
		print.addEventListener('animationend', (event) => event.animationName === 'leave' && print.remove())
		stack.prepend(print)
		while (stack.children.length > MAX_PRINTS) stack.lastElementChild!.remove()
	}

	/** A picture of the keys and the mouse, for the first steps. */
	keys(show: boolean): void {
		$('keys').classList.toggle('show', show)
	}

	/** The end: the name and the links, for good. */
	credits(show = true): void {
		$('about').classList.toggle('end', show)
		if (!show) $('about').classList.remove('show')
	}
}
