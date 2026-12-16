const TAP_SLOP = 8
const TAP_MS = 400

/**
 * Keyboard, mouse and touch, reduced to what the game asks for: a movement stick, a look delta,
 * and clicks. While `capture` is on, the mouse (or the right half of a touch screen) steers the
 * view and clicks land in the centre; while it is off, the pointer is an ordinary cursor.
 */
export class Input {
	readonly keys = new Set<string>()
	readonly touch = matchMedia('(pointer: coarse)').matches
	/** Look movement since the last frame, in pixels. */
	lookX = 0
	lookY = 0
	/** Where the cursor is, from -1 to 1 across the screen. */
	cursorX = 0
	cursorY = 0
	locked = false
	capture = false

	onKey: (code: string, down: boolean) => void = () => {}
	/** A click or tap. In capture mode on a desktop x and y are the centre of the screen. */
	onClick: (x: number, y: number) => void = () => {}
	onPress: (x: number, y: number) => void = () => {}
	onDrag: (dx: number, dy: number) => void = () => {}
	onRelease: () => void = () => {}
	onWheel: (delta: number) => void = () => {}
	onContext: () => void = () => {}
	/** The mouse was taken for looking around, or given back (by Escape, or by the browser). */
	onLock: (locked: boolean) => void = () => {}

	private stickX = 0
	private stickY = 0
	private releasing = false

	constructor(private surface: HTMLElement) {
		addEventListener('keydown', (event) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return
			if (event.target instanceof HTMLInputElement && event.code !== 'Escape') return
			if (!event.repeat) {
				this.keys.add(event.code)
				this.onKey(event.code, true)
			}
			if (event.code.startsWith('Arrow') || event.code === 'Space' || event.code === 'Tab') event.preventDefault()
		})
		addEventListener('keyup', (event) => {
			this.keys.delete(event.code)
			this.onKey(event.code, false)
		})
		addEventListener('blur', () => this.keys.clear())
		document.addEventListener('pointerlockchange', () => {
			const was = this.locked
			this.locked = document.pointerLockElement === surface
			// The browser keeps Escape for itself while the pointer is locked; losing the lock is how it shows.
			if (was && !this.locked && !this.releasing) this.onKey('Escape', true)
			this.releasing = false
			if (was !== this.locked) this.onLock(this.locked)
		})

		const pointers = new Map<number, { x: number; y: number; startX: number; startY: number; at: number; moved: number; stick: boolean }>()
		surface.addEventListener('pointerdown', (event) => {
			if (event.button === 2) return
			const stick = this.capture && event.pointerType === 'touch' && event.clientX < innerWidth * 0.45
			pointers.set(event.pointerId, {
				x: event.clientX,
				y: event.clientY,
				startX: event.clientX,
				startY: event.clientY,
				at: performance.now(),
				moved: 0,
				stick,
			})
			if (!this.locked) surface.setPointerCapture(event.pointerId)
			if (!this.capture) this.onPress(event.clientX, event.clientY)
		})
		surface.addEventListener('pointermove', (event) => {
			this.cursorX = (event.clientX / innerWidth) * 2 - 1
			this.cursorY = (event.clientY / innerHeight) * 2 - 1
			if (this.locked) {
				this.lookX += event.movementX
				this.lookY += event.movementY
				return
			}
			const pointer = pointers.get(event.pointerId)
			if (!pointer) return
			const dx = event.clientX - pointer.x
			const dy = event.clientY - pointer.y
			pointer.x = event.clientX
			pointer.y = event.clientY
			pointer.moved += Math.abs(dx) + Math.abs(dy)
			if (pointer.stick) {
				this.stickX = Math.max(-1, Math.min(1, (event.clientX - pointer.startX) / 60))
				this.stickY = Math.max(-1, Math.min(1, (pointer.startY - event.clientY) / 60))
			} else if (this.capture) {
				// No pointer lock (touch, or a browser that refused it): drag to look.
				this.lookX += dx * 1.6
				this.lookY += dy * 1.6
			} else {
				this.onDrag(dx, dy)
			}
		})
		const release = (event: PointerEvent) => {
			const pointer = pointers.get(event.pointerId)
			if (!pointer) return
			pointers.delete(event.pointerId)
			if (pointer.stick) {
				this.stickX = this.stickY = 0
				return
			}
			if (!this.capture) this.onRelease()
			const tap = event.type === 'pointerup' && pointer.moved <= TAP_SLOP && performance.now() - pointer.at < TAP_MS
			if (!tap) return
			if (this.capture && event.pointerType === 'mouse') {
				if (!this.locked) this.lock()
				this.onClick(innerWidth / 2, innerHeight / 2)
			} else {
				this.onClick(event.clientX, event.clientY)
			}
		}
		surface.addEventListener('pointerup', release)
		surface.addEventListener('pointercancel', release)
		surface.addEventListener('wheel', (event) => {
			event.preventDefault()
			this.onWheel(event.deltaY)
		}, { passive: false })
		surface.addEventListener('contextmenu', (event) => {
			event.preventDefault()
			this.onContext()
		})
	}

	/** Movement as two axes from -1 to 1: x to the right, y forwards. */
	axes(): { x: number; y: number } {
		const key = (...codes: string[]) => (codes.some((code) => this.keys.has(code)) ? 1 : 0)
		return {
			x: Math.max(-1, Math.min(1, key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') + this.stickX)),
			y: Math.max(-1, Math.min(1, key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown') + this.stickY)),
		}
	}

	lock(): void {
		if (this.touch || this.locked) return
		// Browsers refuse a lock for a moment after the last one ended; dragging still looks around.
		try {
			void (this.surface.requestPointerLock() as Promise<void> | undefined)?.catch?.(() => {})
		} catch {
			// Not supported here.
		}
	}

	unlock(): void {
		if (!this.locked) return
		this.releasing = true
		document.exitPointerLock()
	}

	/** Call once a frame, after everything has read the look delta. */
	endFrame(): void {
		this.lookX = this.lookY = 0
	}
}
