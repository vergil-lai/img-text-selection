import { defineConfig } from 'vite';

export default defineConfig({
    // 本地链接的模型文件位于 Playground 根目录之外。
    server: { fs: { allow: ['.', '../runtime-assets/tiny', '../runtime-assets/small'] } },
    // 本地 file:.. 依赖重新构建后版本号可能不变，避免复用旧模型路径。
    optimizeDeps: { exclude: ['img-text-selection'] },
    resolve: { conditions: ['onnxruntime-web-use-extern-wasm'] },
    worker: { format: 'es' },
});