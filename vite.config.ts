import { execSync } from 'node:child_process';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const git = (command: string) => execSync(`git ${command}`, { encoding: 'utf8' }).trim();

// Shown in the footer, so anyone can tell which copy of the site they have.
const build = {
	commit: git('rev-parse --short HEAD'),
	date: new Date().toLocaleDateString('en-US', { dateStyle: 'medium' }),
	hasUncommittedChanges: git('status --porcelain') !== ''
};

export default defineConfig({
	define: { __BUILD__: JSON.stringify(build) },
	plugins: [react()],
	// "npm run dev" also starts the Worker on port 8787.
	server: { proxy: { '/api': { changeOrigin: false, target: 'http://localhost:8787' } } }
});
