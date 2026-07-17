import { defineConfig } from 'vite';

// Vite configuration for COSMOS project
export default defineConfig({
  // Root is the project directory
  root: './',

  // Public base path
  base: '/',

  // Development server config
  server: {
    port: 3000,
    open: true,
    cors: true,
  },

  // Build config
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: true,
    minify: 'esbuild',
  },

  // Asset handling
  assetsInclude: ['**/*.glb', '**/*.gltf', '**/*.hdr', '**/*.exr'],
});
