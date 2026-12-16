const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** Steps of the bar, in sixteenths, on which the right deck's stab plays. */
const STAB = new Set([0, 3, 6, 10, 12])
/** Root note of each bar of the four-bar loop. */
const ROOTS = [41, 41, 44, 39]
/** Seconds of the decks' loops queued ahead of the clock. Long enough to ride out a slow frame. */
const LOOKAHEAD = 0.4

/** A sound source at a place in the world. Connect to `input`; move it with `at`. */
export interface Emitter {
	input: GainNode
	at(x: number, y: number, z: number): void
}

interface Channel {
	bus: GainNode
	low: BiquadFilterNode
	color: BiquadFilterNode
	fader: GainNode
	cross: GainNode
	playing: boolean
}

/** Everything you hear is synthesised here. The site ships no audio files. */
export class AudioEngine {
	private ac: AudioContext | null = null
	private master!: GainNode
	private hall!: GainNode
	private noise!: AudioBuffer
	private piano!: Emitter
	private booth!: Emitter
	private far!: BiquadFilterNode
	private channels: Channel[] = []
	private step = 0
	private nextStep = 0
	private kicks: { at: number; deck: number }[] = []
	private lastKick = [-10, -10]
	private motors = new Map<string, { osc: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode }>()

	muted = false
	bpm = 170

	get ready(): boolean {
		return this.ac !== null
	}

	/** Browsers only allow sound after a click or key press, so call this from one. */
	start(): void {
		if (this.ac) {
			void this.ac.resume()
			return
		}
		const ac = new AudioContext()
		this.ac = ac
		this.master = ac.createGain()
		this.master.gain.value = this.muted ? 0 : 0.85
		const limiter = ac.createDynamicsCompressor()
		limiter.threshold.value = -10
		limiter.ratio.value = 12
		this.master.connect(limiter).connect(ac.destination)

		this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
		const samples = this.noise.getChannelData(0)
		for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

		// Open air over water: a long, soft tail.
		const impulse = ac.createBuffer(2, ac.sampleRate * 3.5, ac.sampleRate)
		for (let channel = 0; channel < 2; channel++) {
			const data = impulse.getChannelData(channel)
			for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.5
		}
		const convolver = ac.createConvolver()
		convolver.buffer = impulse
		this.hall = ac.createGain()
		this.hall.gain.value = 0.5
		this.hall.connect(convolver).connect(this.master)

		this.piano = this.emitter(5, 1.2)
		this.piano.input.connect(this.hall)

		// The booth: two decks into a mixer, heard through its speakers. From far away only the low end carries.
		this.booth = this.emitter(7, 1.1)
		this.far = ac.createBiquadFilter()
		this.far.type = 'lowpass'
		this.far.frequency.value = 20000
		const drive = ac.createWaveShaper()
		const curve = new Float32Array(1024)
		for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(2.5 * (i / 511.5 - 1))
		drive.curve = curve
		drive.connect(this.far).connect(this.booth.input)
		for (let deck = 0; deck < 2; deck++) {
			const bus = ac.createGain()
			const low = ac.createBiquadFilter()
			low.type = 'lowshelf'
			low.frequency.value = 180
			const color = ac.createBiquadFilter()
			color.type = 'allpass'
			const fader = ac.createGain()
			const cross = ac.createGain()
			fader.gain.value = 0.8
			bus.connect(low).connect(color).connect(fader).connect(cross).connect(drive)
			this.channels.push({ bus, low, color, fader, cross, playing: false })
		}
		this.mix('crossfader', 0.5)

		this.ambience(ac)
		setInterval(this.schedule, 25)
		document.addEventListener('visibilitychange', () => void (document.hidden ? ac.suspend() : ac.resume()))
	}

	setMuted(muted: boolean): void {
		this.muted = muted
		if (this.ac) this.master.gain.setTargetAtTime(muted ? 0 : 0.85, this.ac.currentTime, 0.05)
	}

	/** Where the listener stands and which way they face. */
	listen(x: number, y: number, z: number, fx: number, fy: number, fz: number): void {
		const listener = this.ac?.listener
		if (!listener) return
		if (listener.positionX) {
			listener.positionX.value = x
			listener.positionY.value = y
			listener.positionZ.value = z
			listener.forwardX.value = fx
			listener.forwardY.value = fy
			listener.forwardZ.value = fz
		} else {
			// Older Firefox.
			listener.setPosition(x, y, z)
			listener.setOrientation(fx, fy, fz, 0, 1, 0)
		}
	}

	/** A source in the world that fades with distance. `near` is the distance at which it is at full level. */
	emitter(near: number, rolloff = 1): Emitter {
		const ac = this.ac!
		const input = ac.createGain()
		const panner = new PannerNode(ac, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: near, rolloffFactor: rolloff })
		input.connect(panner).connect(this.master)
		return {
			input,
			at: (x, y, z) => {
				panner.positionX.value = x
				panner.positionY.value = y
				panner.positionZ.value = z
			},
		}
	}

	placePiano(x: number, y: number, z: number): void {
		this.piano?.at(x, y, z)
	}

	/** Put the booth's speakers in the world, and tell them how far away the listener is. */
	placeBooth(x: number, y: number, z: number, distance: number): void {
		if (!this.ac) return
		this.booth.at(x, y, z)
		this.far.frequency.setTargetAtTime(Math.min(20000, 240 + 160000 / (1 + distance * distance * 0.05)), this.ac.currentTime, 0.1)
	}

	/** A piano note, heard from where the piano stands. */
	note(midi: number, velocity = 0.6): void {
		const ac = this.ac
		if (!ac) return
		const t = ac.currentTime
		const f = hz(midi)
		// High strings die away faster than low ones.
		const length = 4 * Math.min(1.4, Math.max(0.3, 1.5 - (midi - 48) / 48))

		const out = ac.createGain()
		out.gain.setValueAtTime(0.0001, t)
		out.gain.exponentialRampToValueAtTime(velocity * 0.5, t + 0.005)
		out.gain.exponentialRampToValueAtTime(velocity * 0.16, t + 0.3)
		out.gain.exponentialRampToValueAtTime(0.0001, t + length)
		const filter = ac.createBiquadFilter()
		filter.type = 'lowpass'
		filter.frequency.setValueAtTime(Math.min(11000, f * (3.5 + velocity * 7)), t)
		filter.frequency.exponentialRampToValueAtTime(Math.max(350, f * 1.4), t + length * 0.6)
		filter.connect(out).connect(this.piano.input)

		// Real strings are slightly sharp in their upper partials; that is most of what makes a piano a piano.
		const stretch = 0.00035
		for (const [n, level] of [
			[1, 1],
			[2, 0.42],
			[3, 0.2],
			[4, 0.1],
			[5, 0.05],
			[6, 0.03],
		]) {
			const osc = ac.createOscillator()
			const gain = ac.createGain()
			osc.frequency.value = f * n * Math.sqrt(1 + stretch * n * n)
			osc.detune.value = (n % 2 ? 1 : -1) * 2
			gain.gain.setValueAtTime(level, t)
			gain.gain.exponentialRampToValueAtTime(level * 0.02, t + length / n ** 0.6)
			osc.connect(gain).connect(filter)
			osc.start(t)
			osc.stop(t + length + 0.05)
		}
		// The hammer.
		this.hiss(t, 0.02, velocity * 0.12, Math.min(6000, f * 4), filter, 'bandpass')
	}

	/** Start or stop a deck. Both decks share one clock, so they are always in time. */
	play(deck: number, on: boolean): void {
		const ac = this.ac
		if (!ac) return
		const channel = this.channels[deck]
		if (channel.playing === on) return
		if (on && !this.playing) {
			this.step = 0
			this.nextStep = ac.currentTime + 0.05
		}
		channel.playing = on
		channel.bus.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.012)
	}

	get playing(): boolean {
		return this.channels.some((channel) => channel.playing)
	}

	isPlaying(deck: number): boolean {
		return this.channels[deck]?.playing ?? false
	}

	/** Mixer controls, by the names the model uses, for the two channels the decks feed (2 and 3). Values 0 to 1. */
	mix(name: string, value: number): void {
		const ac = this.ac
		if (!ac) return
		const t = ac.currentTime
		const [kind, id] = name.split(':')
		const channel = this.channels[Number(id) - 2]
		if (kind === 'crossfader') {
			// Equal power across the middle.
			this.channels[0].cross.gain.setTargetAtTime(Math.cos((value * Math.PI) / 2) * 1.2, t, 0.01)
			this.channels[1].cross.gain.setTargetAtTime(Math.sin((value * Math.PI) / 2) * 1.2, t, 0.01)
		} else if (kind === 'master') {
			this.booth.input.gain.setTargetAtTime(value * 1.4, t, 0.01)
		} else if (kind === 'tempo') {
			this.bpm = Math.round(170 * (1 + (value - 0.5) * 0.24))
		} else if (!channel) {
			return
		} else if (kind === 'fader') {
			channel.fader.gain.setTargetAtTime(value * value, t, 0.01)
		} else if (kind === 'trim') {
			channel.bus.gain.setTargetAtTime(channel.playing ? 0.4 + value * 1.2 : 0, t, 0.01)
		} else if (kind === 'low') {
			channel.low.gain.setTargetAtTime(value < 0.5 ? (value - 0.5) * 80 : (value - 0.5) * 12, t, 0.01)
		} else if (kind === 'color') {
			// The filter knob: left of centre closes a low-pass, right of centre opens a high-pass.
			const off = Math.abs(value - 0.5) < 0.04
			channel.color.type = off ? 'allpass' : value < 0.5 ? 'lowpass' : 'highpass'
			channel.color.Q.value = 3
			channel.color.frequency.setTargetAtTime(value < 0.5 ? 120 * 150 ** (value * 2) : 30 * 200 ** ((value - 0.5) * 2), t, 0.01)
		}
	}

	/** 0 to 1 for each deck, jumping to 1 on its kick and falling away after it. */
	beat(deck: number): number {
		if (!this.ac) return 0
		this.schedule()
		const now = this.ac.currentTime
		while (this.kicks.length && this.kicks[0].at <= now) {
			const kick = this.kicks.shift()!
			this.lastKick[kick.deck] = kick.at
		}
		return this.channels[deck].playing ? Math.exp(-(now - this.lastKick[deck]) * 9) : 0
	}

	/** A running engine. kind 'car' or 'plane'; revs from 0 to 1, or null to switch it off. */
	engine(kind: 'car' | 'plane', revs: number | null, load = 0.5): void {
		const ac = this.ac
		if (!ac) return
		let motor = this.motors.get(kind)
		if (!motor) {
			if (revs === null) return
			const filter = ac.createBiquadFilter()
			filter.type = 'lowpass'
			const gain = ac.createGain()
			gain.gain.value = 0
			const shaper = ac.createWaveShaper()
			const curve = new Float32Array(256)
			for (let i = 0; i < 256; i++) curve[i] = Math.tanh(3 * (i / 127.5 - 1))
			shaper.curve = curve
			// A flat six fires three times per crank turn per bank; two detuned saws and a sub get close.
			const osc = (kind === 'car' ? [1, 1.503, 0.5] : [1, 2.01, 0.5]).map((ratio) => {
				const o = ac.createOscillator()
				o.type = ratio === 0.5 ? 'triangle' : 'sawtooth'
				o.connect(shaper)
				o.start()
				o.detune.value = ratio * 7
				;(o as OscillatorNode & { ratio: number }).ratio = ratio
				return o
			})
			shaper.connect(filter).connect(gain).connect(this.master)
			motor = { osc, gain, filter }
			this.motors.set(kind, motor)
		}
		const t = ac.currentTime
		const level = kind === 'car' ? 0.05 + load * 0.07 : 0.07 + load * 0.05
		motor.gain.gain.setTargetAtTime(revs === null ? 0 : level, t, 0.1)
		if (revs === null) return
		const base = kind === 'car' ? 55 + revs * 250 : 38 + revs * 46
		for (const o of motor.osc) o.frequency.setTargetAtTime(base * (o as OscillatorNode & { ratio: number }).ratio, t, 0.04)
		motor.filter.frequency.setTargetAtTime(kind === 'car' ? 400 + revs * 2600 + load * 1500 : 260 + revs * 700, t, 0.05)
	}

	/** A footstep. In the shallows it splashes; on sand it only thuds. */
	footstep(wet: boolean): void {
		const ac = this.ac
		if (!ac) return
		const t = ac.currentTime
		if (wet) {
			this.hiss(t, 0.16, 0.05, 1400 + Math.random() * 600, this.master, 'bandpass')
			this.hiss(t + 0.05, 0.22, 0.025, 3200, this.master, 'bandpass')
		} else {
			this.hiss(t, 0.07, 0.07, 300, this.master, 'lowpass')
		}
	}

	/** Mirror slap and shutter curtain. */
	shutter(): void {
		const ac = this.ac
		if (!ac) return
		this.hiss(ac.currentTime, 0.025, 0.5, 2500, this.master, 'highpass')
		this.hiss(ac.currentTime + 0.06, 0.04, 0.35, 1400, this.master, 'highpass')
	}

	/** Something small and solid: a latch, a switch, a part clicking home. */
	click(pitch = 1): void {
		const ac = this.ac
		if (!ac) return
		const t = ac.currentTime
		this.hiss(t, 0.03, 0.25, 1800 * pitch, this.master, 'bandpass')
		const osc = ac.createOscillator()
		const gain = ac.createGain()
		osc.frequency.setValueAtTime(220 * pitch, t)
		osc.frequency.exponentialRampToValueAtTime(90 * pitch, t + 0.08)
		gain.gain.setValueAtTime(0.25, t)
		gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
		osc.connect(gain).connect(this.master)
		osc.start(t)
		osc.stop(t + 0.14)
	}

	/** Two soft bell notes: you are holding something you needed. */
	found(): void {
		const ac = this.ac
		if (!ac) return
		;[74, 81].forEach((midi, i) => {
			const t = ac.currentTime + i * 0.16
			const osc = ac.createOscillator()
			const gain = ac.createGain()
			osc.frequency.value = hz(midi)
			gain.gain.setValueAtTime(0.0001, t)
			gain.gain.exponentialRampToValueAtTime(0.09, t + 0.02)
			gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
			osc.connect(gain)
			gain.connect(this.master)
			gain.connect(this.hall)
			osc.start(t)
			osc.stop(t + 1.7)
		})
	}

	/** Wind over open water and a chord that never quite resolves, both very quiet. */
	private ambience(ac: AudioContext): void {
		const wind = ac.createBufferSource()
		wind.buffer = this.noise
		wind.loop = true
		const band = ac.createBiquadFilter()
		band.type = 'bandpass'
		band.frequency.value = 420
		band.Q.value = 0.4
		const level = ac.createGain()
		level.gain.value = 0.022
		wind.connect(band).connect(level).connect(this.master)
		wind.start()
		const gust = ac.createOscillator()
		const depth = ac.createGain()
		gust.frequency.value = 0.06
		depth.gain.value = 0.012
		gust.connect(depth).connect(level.gain)
		gust.start()

		const pad = ac.createGain()
		pad.gain.value = 0
		pad.gain.setTargetAtTime(0.03, ac.currentTime, 4)
		const soften = ac.createBiquadFilter()
		soften.type = 'lowpass'
		soften.frequency.value = 900
		soften.connect(pad)
		pad.connect(this.master)
		pad.connect(this.hall)
		// D, A, E, F sharp: an open major ninth.
		;[38, 45, 52, 54, 62].forEach((midi, i) => {
			const osc = ac.createOscillator()
			const gain = ac.createGain()
			const swell = ac.createOscillator()
			const amount = ac.createGain()
			osc.type = i > 2 ? 'sine' : 'triangle'
			osc.frequency.value = hz(midi)
			osc.detune.value = (i - 2) * 3
			gain.gain.value = 0.3
			swell.frequency.value = 0.03 + i * 0.011
			amount.gain.value = 0.25
			swell.connect(amount).connect(gain.gain)
			osc.connect(gain).connect(soften)
			osc.start()
			swell.start()
		})
	}

	private schedule = (): void => {
		const ac = this.ac
		if (!ac || !this.playing) return
		const sixteenth = 60 / this.bpm / 4
		// After a stalled tab, pick up from now instead of replaying the gap.
		if (this.nextStep < ac.currentTime - 0.2) this.nextStep = ac.currentTime + 0.02
		while (this.nextStep < ac.currentTime + LOOKAHEAD) {
			this.playStep(this.step, this.nextStep)
			this.nextStep += sixteenth
			this.step = (this.step + 1) % 64
		}
	}

	private playStep(step: number, t: number): void {
		const ac = this.ac!
		const beat = step & 15
		const root = ROOTS[step >> 4]
		this.channels.forEach((channel, deck) => {
			if (!channel.playing) return
			const out = channel.bus
			if (beat % 4 === 0) {
				this.kicks.push({ at: t, deck })
				const osc = ac.createOscillator()
				const gain = ac.createGain()
				osc.frequency.setValueAtTime(deck ? 230 : 260, t)
				osc.frequency.exponentialRampToValueAtTime(deck ? 52 : 47, t + 0.085)
				gain.gain.setValueAtTime(0.9, t)
				gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
				osc.connect(gain).connect(out)
				osc.start(t)
				osc.stop(t + 0.32)
				this.hiss(t, 0.012, 0.25, 3000, out)
			}
			if (deck === 0) {
				// Left deck: kick, off-beat bass and hats.
				if (beat % 4 === 2) {
					this.hiss(t, 0.09, 0.16, 7000, out)
					this.saw(hz(root - 12), t, 0.11, 0.45, 500, out)
				}
				this.hiss(t, 0.025, beat % 2 ? 0.035 : 0.07, 9500, out)
			} else {
				// Right deck: kick, a ride, and the stab.
				if (beat % 2 === 0) this.hiss(t, 0.06, 0.05, 6000, out)
				if (STAB.has(beat)) {
					for (const [interval, cents] of [
						[24, -14],
						[24, 14],
						[27, 0],
						[31, 9],
					]) {
						this.saw(hz(root + interval), t, 0.16, 0.1, 2600, out, cents)
					}
				}
			}
		})
	}

	/** A filtered sawtooth that snaps shut. */
	private saw(f: number, t: number, length: number, level: number, cutoff: number, to: AudioNode, cents = 0): void {
		const ac = this.ac!
		const osc = ac.createOscillator()
		const filter = ac.createBiquadFilter()
		const gain = ac.createGain()
		osc.type = 'sawtooth'
		osc.frequency.value = f
		osc.detune.value = cents
		filter.type = 'lowpass'
		filter.Q.value = 6
		filter.frequency.setValueAtTime(cutoff, t)
		filter.frequency.exponentialRampToValueAtTime(cutoff / 5, t + length)
		gain.gain.setValueAtTime(level, t)
		gain.gain.exponentialRampToValueAtTime(0.001, t + length)
		osc.connect(filter).connect(gain).connect(to)
		osc.start(t)
		osc.stop(t + length + 0.02)
	}

	private hiss(t: number, length: number, level: number, frequency: number, to: AudioNode, type: BiquadFilterType = 'highpass'): void {
		const ac = this.ac!
		const source = ac.createBufferSource()
		const filter = ac.createBiquadFilter()
		const gain = ac.createGain()
		source.buffer = this.noise
		filter.type = type
		filter.frequency.value = frequency
		gain.gain.setValueAtTime(level, t)
		gain.gain.exponentialRampToValueAtTime(0.001, t + length)
		source.connect(filter).connect(gain).connect(to)
		source.start(t, Math.random())
		source.stop(t + length + 0.02)
	}
}
