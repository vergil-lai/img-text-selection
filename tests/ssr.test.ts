// @vitest-environment node

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createSSRApp, h } from 'vue';
import { renderToString as renderVue } from 'vue/server-renderer';
import { expect, test } from 'vitest';
import * as react from '../src/react';
import * as vue from '../src/vue';

function Image() {
    const image = react.useImgTextSelection();
    const gallery = react.useImgTextSelectionDelegate();
    expect(image.binding).toBeNull();
    expect(gallery.activeImage).toBeNull();
    return createElement('span', null, image.state.status + gallery.state.status);
}

test('SSR renders idle React hooks without initializing the provider', () => {
    // Resolving a relative model path would require document.baseURI.
    const tree = createElement(
        react.ImgTextSelectionProvider,
        { options: { model: './models/' } },
        createElement(Image),
    );
    expect(renderToString(tree)).toBe('<span>idleidle</span>');
    expect(renderToString(createElement(Image))).toBe('<span>idleidle</span>');
});

test('SSR renders idle Vue composables with or without the plugin', async () => {
    const component = {
        setup() {
            const image = vue.useImgTextSelection();
            const gallery = vue.useImgTextSelectionDelegate();
            expect(image.binding.value).toBeNull();
            expect(gallery.activeImage.value).toBeNull();
            return () => h('span', image.state.value.status + gallery.state.value.status);
        },
    };
    for (const app of [createSSRApp(component), createSSRApp(component).use(vue.default)]) {
        expect(await renderVue(app)).toBe('<span>idleidle</span>');
    }
});