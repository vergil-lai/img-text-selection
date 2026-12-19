import { Window } from 'happy-dom';
import { defineConfig } from 'vite';
import pkg from '../package.json' with { type: 'json' };
import { localize } from './src/language.ts';

const ortBase = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${pkg.devDependencies['onnxruntime-web']}/dist/`;

function renderPage(html: string, zh: boolean, image: string) {
    const window = new Window({
        settings: {
            disableJavaScriptEvaluation: true,
            disableCSSFileLoading: true,
            disableJavaScriptFileLoading: true,
        },
    });
    const doc = new window.DOMParser().parseFromString(html, 'text/html');
    doc.querySelector('meta[property="og:image"]')!.setAttribute(
        'content',
        new URL(image, pkg.homepage).href,
    );
    localize(doc as unknown as Document, zh);
    const page = '<!doctype html>\n' + doc.documentElement.outerHTML;
    void window.happyDOM.close();
    return page;
}

export default defineConfig({
    plugins: [
        {
            name: 'playground-pages',
            enforce: 'post',
            transformIndexHtml(html, ctx) {
                if (ctx.server) {
                    return renderPage(
                        html,
                        ctx.originalUrl?.startsWith('/zh/') ?? false,
                        '/src/sales-slip.png',
                    );
                }
            },
            generateBundle: {
                order: 'post',
                handler(_, bundle) {
                    const page = bundle['index.html'];
                    const image = Object.keys(bundle).find((file) =>
                        file.startsWith('assets/sales-slip-'),
                    );
                    if (page?.type !== 'asset' || !image)
                        throw new Error('Missing playground page or sales slip');
                    const html = String(page.source);
                    page.source = renderPage(html, false, image);
                    this.emitFile({
                        type: 'asset',
                        fileName: 'zh/index.html',
                        source: renderPage(html, true, image),
                    });
                },
            },
        },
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