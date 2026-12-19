# UI Framework Integration Examples

[Back to README](../README.md) · [简体中文](./integrations_zh.md)

Import `img-text-selection/style.css` once in your app entry or root layout. The examples assume you have installed the relevant components and loaded their styles.

| What renders the image?                                                               | Recommended approach                                                                               |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Your own `<img>` or a component forwarding a ref to it                                | Bind one image. Use a native image directive or template ref in Vue, or the hook’s `ref` in React. |
| A component creates the image internally, mounts it later, or renders multiple images | Delegate to a stable HTML wrapper. Only the image that receives the click gets a binding.          |
| Clicking opens a preview                                                              | Disable the preview or keep it and activate OCR from a separate button.                            |
| CSS background only                                                                   | Configure the component to render an `<img>` first.                                                |

The default selector is `img`. Use `selector` to include only the intended images when a wrapper also contains icons or placeholders. A click on a mask, button or SVG does not search for an image underneath.

## Choosing a binding

**Verification scope.** The library tests its Vue and React adapters, including server rendering. The third-party snippets below have not all been exercised in full applications. Check the rendered DOM, click target and image URL with the version you use.

- For a native image, use `runtime.attach(image)`. In Vue, use `v-img-text-selection` or the `imageRef` template ref from `useImgTextSelection()`. In React, pass the hook’s callback ref directly to `<img ref={ref} />`. See the [native image examples](../README.md#framework-integration).
- For internal or dynamically inserted images, bind a stable HTML wrapper with `runtime.delegate(container)`, Vue’s `.delegate` modifier or either adapter’s `useImgTextSelectionDelegate()`. Delegation responds to direct image clicks even when the runtime uses manual activation.

## Next.js

[`next/image`](https://nextjs.org/docs/app/api-reference/components/image) supports `ref` from 13.0.6 onward. In the App Router, put the hook in a client component. A server parent can pass a serializable `src`. This example assumes a 3:4 image.

```tsx
'use client';

import Image from 'next/image';
import { useImgTextSelection } from 'img-text-selection/react';

export function Invoice({ src }: { src: string }) {
    const { ref, state } = useImgTextSelection();
    return (
        <figure>
            <Image ref={ref} src={src} width={960} height={1280} alt='Invoice' />
            <figcaption>{state.status}</figcaption>
        </figure>
    );
}
```

Try `src="/invoices/42.png"`. Allow remote sources through Next.js `images.remotePatterns`. For responsive layouts, set `sizes` to reflect the displayed width so the browser can choose a sufficiently detailed image. With the default lazy loading, let the image enter the viewport and finish loading first.

## Nuxt

With `@nuxt/image` enabled, [`<NuxtImg>`](https://image.nuxt.com/usage/nuxt-img) renders a native image by default. A Vue component ref can point to a component instance, so put `containerRef` on the `figure`. This example requires neither the directive plugin nor a `ClientOnly` wrapper.

```vue
<script setup lang="ts">
import { useImgTextSelectionDelegate } from 'img-text-selection/vue';

defineProps<{ src: string }>();
const { containerRef, state } = useImgTextSelectionDelegate();
</script>

<template>
    <figure ref="containerRef">
        <NuxtImg :src="src" width="960" height="1280" loading="lazy" alt="Invoice" />
        <figcaption>{{ state.status }}</figcaption>
    </figure>
</template>
```

If you enable `placeholder`, wait for the final image before extracting text. A `custom` slot should render a clickable `img` inside the wrapper.

### SSR, optimized URLs and source changes

- Both examples render `idle` on the server and bind after client mount. Avoid creating a shared runtime at server module scope.
- By default, OCR fetches `img.currentSrc || img.src`. This can be a `/_next/image?…`, `/_ipx/…` or CDN URL. Check the actual response and its resolution in the browser network panel. Cross-origin responses must allow reads via CORS. You can also use [`readImage`](../README.md#readimage) with a same-origin endpoint. Make sure the returned image matches the crop shown on the page.
- When the parent changes `src` and the new image loads with a different URL or intrinsic size, the old layer closes. Click again to recognize the new image. If the bytes change at the same URL and dimensions, version the URL to avoid a stale cache hit.

## Vue

The directive examples assume the UI components are registered. Install the plugin on your existing Vue `app` before mounting. Ant Design Vue and Arco Design Vue both use `a-image`. Each example uses its own library’s component.

```ts
import { createImgTextSelectionPlugin } from 'img-text-selection/vue';

app.use(createImgTextSelectionPlugin());
```

### Vuetify

Delegate outside [`v-img`](https://vuetifyjs.com/en/components/images/) so a later image mount needs no rebinding. Reserve space for the image and keep interactive overlays away from the click target.

```vue
<template>
    <div v-img-text-selection.delegate>
        <v-img src="/invoice.png" :aspect-ratio="3 / 4" alt="Invoice" />
    </div>
</template>
```

### Element Plus

An offscreen [`el-image`](https://element-plus.org/en-US/component/image.html) with `lazy` may have no `img` yet. Omit `preview-src-list` for OCR on click. With previews enabled, `preview-teleported` moves the viewer outside the wrapper, but clicking the thumbnail can still trigger both actions.

```vue
<template>
    <div v-img-text-selection.delegate>
        <el-image
            v-bind="{ src: '/receipt.png', alt: 'Receipt' }"
            lazy
            style="width: 320px; height: 480px"
        />
    </div>
</template>
```

### Naive UI

Disable previews on [`n-image`](https://github.com/tusen-ai/naive-ui/blob/main/src/image/demos/enUS/index.demo-entry.md) with `preview-disabled`. Use `img-props` to mark the inner image with your own class so the selector can exclude other images in the wrapper.

```vue
<template>
    <div v-img-text-selection.delegate="{ selector: 'img.ocr-enabled' }">
        <n-image
            src="/receipt.png"
            preview-disabled
            :img-props="{ class: 'ocr-enabled', alt: 'Receipt' }"
        />
    </div>
</template>
```

### Ant Design Vue

Wrap [`a-image`](https://www.antdv.com/components/image) in a native element. In 4.2.6 the preview mask received the click. The event bubbled with the mask as its target. Making the mask transparent to pointer events triggered both the parent preview and OCR. Disable previews or use the manual example below.

```vue
<template>
    <section v-img-text-selection.delegate>
        <a-image v-bind="{ src: '/invoice.png', alt: 'Invoice' }" :preview="false" />
    </section>
</template>
```

In this version `loading="lazy"` did not reach the inner image. For deferred loading, keep the wrapper mounted and use `v-if` to mount the component when it enters the viewport.

### Arco Design Vue

[`a-image`](https://arco.design/vue/component/image) can pass `loading="lazy"` to the native image. Disable its built-in preview to avoid opening the viewer and the text layer together.

```vue
<template>
    <div v-img-text-selection.delegate>
        <a-image src="/receipt.png" :preview="false" loading="lazy" alt="Receipt" />
    </div>
</template>
```

### Reka UI

[`AspectRatio`](https://reka-ui.com/docs/components/aspect-ratio) handles layout. Bind your own image directly. With [`AvatarImage`](https://reka-ui.com/docs/components/avatar), delegate on a wrapper so the text fallback is ignored until the image appears.

```vue
<script setup lang="ts">
import { AspectRatio, AvatarRoot, AvatarImage, AvatarFallback } from 'reka-ui';
</script>

<template>
    <AspectRatio :ratio="4 / 3">
        <img v-img-text-selection src="/card.png" alt="Card" />
    </AspectRatio>
    <div v-img-text-selection.delegate>
        <AvatarRoot>
            <AvatarImage v-bind="{ src: '/badge.png', alt: 'Badge' }" />
            <AvatarFallback>AB</AvatarFallback>
        </AvatarRoot>
    </div>
</template>
```

### shadcn-vue

Adjust the imports for your local [`AspectRatio`](https://www.shadcn-vue.com/docs/components/aspect-ratio) and [`AvatarImage`](https://www.shadcn-vue.com/docs/components/avatar) components. If you add decorative images to the avatar, narrow the delegation selector.

```vue
<script setup lang="ts">
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
</script>

<template>
    <AspectRatio :ratio="16 / 9">
        <img v-img-text-selection src="/slide.png" alt="Slide" />
    </AspectRatio>
    <div v-img-text-selection.delegate>
        <Avatar>
            <AvatarImage v-bind="{ src: '/badge.png', alt: 'Badge' }" />
            <AvatarFallback>AB</AvatarFallback>
        </Avatar>
    </div>
</template>
```

## React

In the Next.js App Router, add `'use client'` at the top of files that use these hooks.

### Material UI

[`CardMedia`](https://mui.com/material-ui/api/card-media/) can display a CSS background by default, leaving no image element to bind. Set `component="img"` to render an `HTMLImageElement` at the root. The component forwards its ref to that root, so you can pass the single-image hook’s `ref` directly.

```tsx
import CardMedia from '@mui/material/CardMedia';
import { useImgTextSelection } from 'img-text-selection/react';

export function DocumentCard() {
    const { ref, state } = useImgTextSelection();
    return (
        <CardMedia
            component='img'
            ref={ref}
            image='/invoice.png'
            alt='Invoice'
            aria-busy={state.status === 'recognizing'}
        />
    );
}
```

### Ant Design

Wrap the [`Image`](https://ant.design/components/image/) list in a delegated container and set `preview={false}`. If URLs can repeat, use a stable item ID for each `key`.

```tsx
import { Image } from 'antd';
import { useImgTextSelectionDelegate } from 'img-text-selection/react';

export function Gallery({ urls }: { urls: string[] }) {
    const { ref } = useImgTextSelectionDelegate();
    return (
        <section ref={ref}>
            {urls.map((url) => (
                <Image key={url} src={url} alt='Document' preview={false} />
            ))}
        </section>
    );
}
```

### shadcn/ui

Pass the single-image ref to the native image inside [`AspectRatio`](https://ui.shadcn.com/docs/components/aspect-ratio). Put a delegation ref on a stable wrapper around [`AvatarImage`](https://ui.shadcn.com/docs/components/avatar) so this works even if your local wrapper does not forward refs.

```tsx
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useImgTextSelection, useImgTextSelectionDelegate } from 'img-text-selection/react';

export function Cards() {
    const slide = useImgTextSelection();
    const badge = useImgTextSelectionDelegate();
    return (
        <>
            <AspectRatio ratio={16 / 9}>
                <img ref={slide.ref} src='/slide.png' alt='Slide' />
            </AspectRatio>
            <div ref={badge.ref}>
                <Avatar>
                    <AvatarImage src='/badge.png' alt='Badge' />
                    <AvatarFallback>AB</AvatarFallback>
                </Avatar>
            </div>
        </>
    );
}
```

## Keep click-to-preview and extract text with a button

Manual mode controls the individual binding. Keep the image outside delegated areas or exclude it with the delegation’s `selector`. If the component exposes an image ref, pass `{ trigger: 'manual' }` to the single-image hook or composable and call `activate()` and `deactivate()` from buttons.

For Ant Design Vue, pass an existing shared runtime from the client parent. Each wrapper has one target with the alt text `Invoice`. The button selects that image explicitly to avoid icons and placeholders. Wait for the image to load before extracting text. While selecting text the layer handles pointer input. Close the layer to preview the image again.

```vue
<script setup lang="ts">
import { onUnmounted, shallowRef } from 'vue';
import type { ImgTextSelectionBinding, ImgTextSelectionRuntime } from 'img-text-selection';

const props = defineProps<{ runtime: ImgTextSelectionRuntime; src: string }>();
const container = shallowRef<HTMLElement | null>(null);
let binding: ImgTextSelectionBinding | undefined;

async function extract() {
    const image = container.value?.querySelector('img[alt="Invoice"]');
    if (!(image instanceof HTMLImageElement) || !image.complete || !image.naturalWidth) return;
    if (binding?.image !== image || binding.state.status === 'disposed') {
        binding?.dispose();
        binding = props.runtime.attach(image, { trigger: 'manual' });
    }
    if (binding.state.status === 'idle' || binding.state.status === 'error') {
        await binding.activate();
    }
}

onUnmounted(() => binding?.dispose());
</script>

<template>
    <div ref="container">
        <a-image v-bind="{ src, alt: 'Invoice' }" />
    </div>
    <button type="button" @click="extract">Extract text</button>
    <button type="button" @click="binding?.deactivate()">Close OCR</button>
</template>
```

A viewer rendered outside the wrapper through Teleport or a portal falls outside the delegation. If the viewer remains inside the wrapper, narrow the selector to exclude its full-size image.