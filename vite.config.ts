import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// base './' damit der Build unter jedem GitHub-Pages-Unterpfad läuft
export default defineConfig({ base: './', plugins: [svelte()] });
