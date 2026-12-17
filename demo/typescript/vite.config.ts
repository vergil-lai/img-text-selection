import { defineConfig } from 'vite'

export default defineConfig({
    server: { fs: { allow: ['.', '../../runtime-assets/tiny'] } },
    resolve: {
        conditions: ['onnxruntime-web-use-extern-wasm'],
    },
    worker: {
        format: 'es',
    },
})
