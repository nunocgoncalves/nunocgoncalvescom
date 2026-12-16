import * as THREE from 'three'
import { mat, printed } from '../kit'

/** Spruce: pale gold with fine straight grain. `u` runs across the grain. */
function spruceTexture(): THREE.CanvasTexture {
	const texture = printed(512, 512, (pen) => {
		pen.fillStyle = '#d9a95c'
		pen.fillRect(0, 0, 512, 512)
		let seed = 7
		const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
		for (let x = 0; x < 512; x += 1) {
			const shade = random()
			pen.fillStyle = shade > 0.5 ? `rgba(120,70,20,${0.05 + random() * 0.12})` : `rgba(255,225,160,${0.05 + random() * 0.1})`
			pen.fillRect(x, 0, 1 + Math.floor(random() * 2), 512)
		}
		for (let x = 0; x < 512; x += 6 + Math.floor(random() * 9)) {
			pen.fillStyle = `rgba(110,62,18,${0.1 + random() * 0.16})`
			pen.fillRect(x, 0, 1, 512)
		}
	})
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	return texture
}

export function materials() {
	const spruce = spruceTexture()
	// The soundboard's planks run diagonally across the case.
	spruce.repeat.set(4.2, 4.2)
	spruce.rotation = 0.62
	return {
		/** Polished ebony: black polyester under a mirror clear coat. */
		ebony: mat.paint(0x060607, { rough: 0.28 }),
		/** The same black, rubbed to a satin, for parts inside the case. */
		satin: mat.plastic(0x0b0b0c, 0.42),
		brass: mat.metal(0xd8ad55, 0.24),
		/** The plate: cast iron under bronze-gold lacquer. */
		plate: new THREE.MeshStandardMaterial({ color: 0xc09447, roughness: 0.4, metalness: 0.72 }),
		steel: mat.metal(0xd3d6da, 0.3),
		nickel: mat.metal(0xb9bcc2, 0.22),
		copper: mat.metal(0xb4693a, 0.45),
		soundboard: new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: spruce, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.2 }),
		maple: mat.plastic(0xcfa873, 0.55),
		graphite: mat.plastic(0x1b1b1d, 0.5),
		veneer: mat.paint(0x2a1208, { rough: 0.45, coat: 0.6 }),
		redFelt: mat.plastic(0xb3211d, 0.95),
		whiteFelt: mat.plastic(0xe9e6dc, 0.97),
		dark: mat.plastic(0x050505, 0.9),
		leather: new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.5, metalness: 0 }),
		whiteKey: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.22, clearcoat: 0.4, clearcoatRoughness: 0.15 }),
		blackKey: mat.plastic(0x161617, 0.36),
	}
}

export type Materials = ReturnType<typeof materials>
