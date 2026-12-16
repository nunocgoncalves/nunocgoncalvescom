import { defineConfig } from 'vite'

export default defineConfig({
	// Amp serves the site to people through portal hostnames, in development and when previewing a build.
	server: { allowedHosts: ['.onamp.dev'] },
	preview: { allowedHosts: ['.onamp.dev'] },
})
