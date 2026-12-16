import * as THREE from 'three'
import { mat } from '../kit'
import type { Cells } from './parts'
import { buildAtlas, carbonWeave, leather, speckle } from './textures'

export interface Mats {
	/** The body's speckled black paint. Parts without texture coordinates come out smooth. */
	body: THREE.Material
	/** Rubber. Parts with texture coordinates get the grip's leather grain. */
	rubber: THREE.Material
	/** Smooth satin black plastic: buttons, dials, the lens hood. */
	satin: THREE.Material
	metal: THREE.Material
	orange: THREE.Material
	/** Every printed legend, from the atlas. */
	decal: THREE.Material
	/** Black glass: the monitor's cover, the viewfinder eyepiece. */
	glass: THREE.Material
	/** A coated lens element deep in the barrel. */
	coated: THREE.Material
	/** The see-through front element. */
	front: THREE.Material
	lcd: THREE.MeshStandardMaterial
	/** What the monitor shows when it is switched off. */
	blank: THREE.Texture
	carbon: THREE.Material
	/** Black anodised aluminium. */
	dark: THREE.Material
}

export function createMaterials(): { m: Mats; cells: Cells } {
	const { texture, cells } = buildAtlas()
	const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
	blank.needsUpdate = true
	const grain = new THREE.Vector2(0.4, 0.4)
	const m: Mats = {
		body: new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.56, normalMap: speckle(), normalScale: grain }),
		rubber: new THREE.MeshStandardMaterial({ color: 0x2c2c2e, roughness: 0.8, normalMap: leather(), normalScale: new THREE.Vector2(1, 1) }),
		satin: new THREE.MeshStandardMaterial({ color: 0x262628, roughness: 0.4 }),
		metal: mat.metal(0xc9cbd0, 0.28),
		orange: new THREE.MeshStandardMaterial({ color: 0xe4571b, roughness: 0.36, metalness: 0.7 }),
		decal: new THREE.MeshStandardMaterial({
			map: texture,
			transparent: true,
			alphaTest: 0.012,
			roughness: 0.55,
			depthWrite: false,
			polygonOffset: true,
			polygonOffsetFactor: -2,
			polygonOffsetUnits: -2,
		}),
		glass: new THREE.MeshPhysicalMaterial({ color: 0x040405, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.03 }),
		coated: new THREE.MeshPhysicalMaterial({
			color: 0x06080b,
			roughness: 0.05,
			ior: 1.8,
			iridescence: 1,
			iridescenceIOR: 1.9,
			iridescenceThicknessRange: [260, 430],
		}),
		front: new THREE.MeshPhysicalMaterial({
			color: 0x0f171d,
			roughness: 0.02,
			ior: 1.7,
			transparent: true,
			opacity: 0.34,
			depthWrite: false,
			iridescence: 1,
			iridescenceIOR: 1.7,
			iridescenceThicknessRange: [300, 520],
			envMapIntensity: 1.6,
		}),
		lcd: new THREE.MeshStandardMaterial({ color: 0x06070a, roughness: 0.16, emissive: 0xffffff, emissiveMap: blank, emissiveIntensity: 0 }),
		blank,
		carbon: new THREE.MeshPhysicalMaterial({ map: carbonWeave(), roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
		dark: new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.42, metalness: 0.8 }),
	}
	return { m, cells }
}
