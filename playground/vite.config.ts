import { defineConfig } from 'vite';
import pkg from '../package.json' with { type: 'json' };

const ortBase = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${pkg.devDependencies['onnxruntime-web']}/dist/`;

export default defineConfig({
    plugins: [
        {
            name: 'playground-ort-cdn',
            enforce: 'pre',
            transform(code, id) {
                // Pages 单文件上限为 25 MiB。在 Vite 收集资源前，将主包内的 WASM 和配套模块一起指向 CDN。
                if (!id.includes('/img-text-selection/dist/') || !code.includes('./assets/ort/'))
                    return;
                return code.replace(
                    /new URL\((["'])\.\/assets\/ort\//g,
                    `new URL(/* @vite-ignore */ $1${ortBase}`,
                );
            },
        },
    ],
    // 本地 file:.. 依赖重新构建后版本号可能不变，避免复用旧模型路径。
    optimizeDeps: { exclude: ['img-text-selection'] },
    resolve: { conditions: ['onnxruntime-web-use-extern-wasm'] },
    worker: { format: 'es' },
});