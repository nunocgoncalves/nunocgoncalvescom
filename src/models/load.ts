import * as THREE from 'three'
import type { Model } from './api'
import { screen } from './kit'

const modules = import.meta.glob<Record<string, unknown>>(['./*.ts', '!./api.ts', '!./kit.ts', '!./load.ts'])

/**
 * A plain box that answers to any model's interface: methods do nothing and every anchor is an
 * empty object. It keeps the game running while a model is missing or broken.
 */
function standIn<T extends Model>(size: [number, number, number]): T {
	const group = new THREE.Group()
	const box = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color: 0x9a958c, roughness: 0.8 }))
	box.position.y = size[1] / 2
	box.userData.part = 'stand-in'
	group.add(box)
	const made: Record<string, unknown> = { group, wheelbase: 2.5, wheelRadius: 0.34 }
	return new Proxy(made, {
		get(target, name: string) {
			if (name in target || typeof name !== 'string' || name === 'then') return target[name]
			if (/^(set|spin|update|move)/.test(name)) return (target[name] = () => {})
			if (name === 'screens') return (target[name] = [screen(64, 64), screen(64, 64)])
			if (name === 'console') return (target[name] = screen(64, 64))
			// Anything else is an anchor or a part: an empty object in front of the box at head height.
			const object = new THREE.Object3D()
			object.position.set(0, 1.5, size[2] / 2 + 0.8)
			group.add(object)
			return (target[name] = object)
		},
	}) as unknown as T
}

let textureLimit = Infinity

/** Hand the graphics card no printed texture longer than this many pixels on a side. For small machines. */
export function limitTextures(pixels: number): void {
	textureLimit = pixels
}

/**
 * Replace a model's oversized printed textures with smaller copies. The screens the game draws on
 * get half the pixels each way instead: they are sent to the graphics card again every time they change.
 */
function shrink(model: Model): void {
	const live = new Set<unknown>()
	for (const value of Object.values(model)) {
		for (const item of Array.isArray(value) ? value : [value]) {
			if (!item?.canvas || !item?.texture) continue
			live.add(item.canvas)
			item.canvas.width = Math.round(item.canvas.width / 2)
			item.canvas.height = Math.round(item.canvas.height / 2)
		}
	}
	const seen = new Set<THREE.Texture>()
	model.group.traverse((object) => {
		const mesh = object as THREE.Mesh
		if (!mesh.isMesh) return
		for (const material of [mesh.material].flat()) {
			for (const value of Object.values(material)) {
				const texture = value as THREE.Texture | null
				if (!texture?.isTexture || seen.has(texture)) continue
				seen.add(texture)
				const image = texture.image as unknown
				if (!(image instanceof HTMLCanvasElement) || live.has(image)) continue
				const scale = textureLimit / Math.max(image.width, image.height)
				if (scale >= 1) continue
				const small = document.createElement('canvas')
				small.width = Math.round(image.width * scale)
				small.height = Math.round(image.height * scale)
				const pen = small.getContext('2d')!
				pen.imageSmoothingQuality = 'high'
				pen.drawImage(image, 0, 0, small.width, small.height)
				texture.image = small
				texture.needsUpdate = true
			}
		}
	})
}

/** Build a model by name. size is the box to stand in for it if it cannot be built. */
export async function loadModel<T extends Model>(name: string, size: [number, number, number]): Promise<T> {
	try {
		const module = await modules[`./${name}.ts`]?.()
		const build = module && Object.entries(module).find(([key, value]) => key.startsWith('build') && typeof value === 'function')
		if (build) {
			const model = (build[1] as () => T)()
			if (textureLimit < Infinity) shrink(model)
			return model
		}
		console.warn(`model "${name}" is missing; using a stand-in`)
	} catch (error) {
		console.error(`model "${name}" failed to build; using a stand-in`, error)
	}
	return standIn<T>(size)
}
