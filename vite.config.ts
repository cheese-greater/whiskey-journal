import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [react()],
	// "npm run dev" also starts the Worker on port 8787.
	server: { proxy: { '/api': { changeOrigin: false, target: 'http://localhost:8787' } } }
});
