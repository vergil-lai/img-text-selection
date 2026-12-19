# UI Framework Integration Examples（UI 框架接入示例）

[返回 README](../README_zh.md) · [English](./integrations.md)

先在应用入口或根布局导入一次 `img-text-selection/style.css`。下列示例假定已安装所用组件库并加载其样式。

| 图片怎样渲染                                               | 推荐接法                                                               |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| 自己编写的 `<img>`，或能把 ref 转发给它的组件              | 单图绑定。Vue 用原生图片指令或模板引用，React 传入 Hook 返回的 `ref`。 |
| 组件内部创建图片，加载后才生成节点，或同一容器中有多张图片 | 用稳定的原生 HTML 容器做事件委托。点击时才绑定实际命中的图片。         |
| 点击已有预览功能                                           | 关闭预览，或保留预览并用独立按钮手动激活 OCR。                         |
| 只有 CSS 背景图                                            | 先切换成能渲染 `<img>` 的组件配置。                                    |

委托默认匹配 `img`。装饰图、图标和占位图也可能是 `img`，可用 `selector` 只匹配业务指定的图片。遮罩、按钮或 SVG 收到点击时不会自动寻找下方的图片。

## 如何选择绑定方式

**验证范围** 本库的 Vue 和 React 适配器有单元测试及服务端渲染测试。以下第三方组件示例供接入时参考，未逐一在完整应用中验证。请在所用版本中检查最终 DOM、点击目标和图片地址。

- 对原生图片使用 `runtime.attach(image)`。Vue 可以使用 `v-img-text-selection`，或将 `useImgTextSelection()` 的 `imageRef` 作为模板引用。React 将同名 Hook 返回的回调 ref 直接传给 `<img ref={ref} />`。参见[原生图片示例](../README_zh.md#框架接入)。
- 对组件内的图片或后续插入的图片，在稳定的 HTML 外层使用 `runtime.delegate(container)`、Vue 的 `.delegate` 修饰符或两端的 `useImgTextSelectionDelegate()`。委托只响应直接点到图片的事件，即使实例设置了手动模式也是如此。

## Next.js

[`next/image`](https://nextjs.org/docs/app/api-reference/components/image) 从 13.0.6 起支持 `ref`。在 App Router 中把 Hook 放在客户端组件里，服务端父组件只需传入可序列化的 `src`。示例假定原图比例为 3:4。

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

例如传入 `src="/invoices/42.png"`。远程源应满足 Next.js 的 `images.remotePatterns`。响应式布局下请按实际展示宽度设置 `sizes`，避免浏览器选到分辨率过低的版本。使用默认懒加载时，先让图片进入视口并加载完成。

## Nuxt

启用 `@nuxt/image` 后，[`<NuxtImg>`](https://image.nuxt.com/usage/nuxt-img) 默认输出原生图片。Vue 组件上的模板引用可能指向组件实例，因此这里把 `containerRef` 放在 `figure` 上。无需注册指令插件，也无需用 `ClientOnly` 包住整张图。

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

如果开启 `placeholder`，请等最终图片加载完成后再提取文字。使用 `custom` 插槽时，确保最终渲染的是容器内可点击的 `img`。

### SSR、优化地址和换图

- 两个示例在服务端均为 `idle`，客户端挂载后才绑定。不要在服务端模块顶层创建共享 Runtime。
- OCR 默认通过 `fetch` 读取 `img.currentSrc || img.src`，实际地址可能是 `/_next/image?…`、`/_ipx/…` 或图片服务的 CDN 地址。先在浏览器网络面板确认返回的是清晰的图片。跨域地址还要允许页面通过 CORS 读取。也可以用 [`readImage`](../README_zh.md#readimage) 从同源接口读取，确保返回的图片与页面上显示的图片裁剪范围一致。
- 父组件更新 `src` 后，新图加载且地址或原始尺寸变化时，旧图层会关闭。再点击即可识别新图。相同 URL 和尺寸下替换文件内容时，使用带版本的地址避免命中旧缓存。

## Vue

以下指令示例假设组件已注册，且在应用入口、挂载前执行以下代码。`app` 是现有 Vue 应用。Ant Design Vue 与 Arco Design Vue 都使用 `a-image`，两段示例分别使用各自的组件。

```ts
import { createImgTextSelectionPlugin } from 'img-text-selection/vue';

app.use(createImgTextSelectionPlugin());
```

### Vuetify

在 [`v-img`](https://vuetifyjs.com/en/components/images/) 外层委托，内部图片延迟挂载时无需重新绑定。给容器留出空间，避免加入会拦截点击的覆盖内容。

```vue
<template>
    <div v-img-text-selection.delegate>
        <v-img src="/invoice.png" :aspect-ratio="3 / 4" alt="Invoice" />
    </div>
</template>
```

### Element Plus

[`el-image`](https://element-plus.org/en-US/component/image.html) 开启 `lazy` 后，离屏时内部可能没有 `img`。省略 `preview-src-list` 可让点击只激活 OCR。若配置预览列表，`preview-teleported` 可将大图移出容器，但缩略图点击仍可能同时触发预览和 OCR。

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

使用 [`n-image`](https://github.com/tusen-ai/naive-ui/blob/main/src/image/demos/enUS/index.demo-entry.md) 的 `preview-disabled` 关闭预览。通过 `img-props` 给内部图片添加自己的类名，就能在同一个容器里排除其他图片。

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

把指令放在 [`a-image`](https://www.antdv.com/components/image) 外的原生容器上。4.2.6 实测中，预览遮罩截获点击，事件仍向外冒泡，但目标是遮罩。让遮罩穿透后，父容器的预览和 OCR 会一起触发。建议关闭预览或采用文末的手动模式。

```vue
<template>
    <section v-img-text-selection.delegate>
        <a-image v-bind="{ src: '/invoice.png', alt: 'Invoice' }" :preview="false" />
    </section>
</template>
```

该版本中 `loading="lazy"` 未传给内部图片。如需延迟加载，可在图片进入视口时用 `v-if` 挂载组件，保留外层委托容器。

### Arco Design Vue

[`a-image`](https://arco.design/vue/component/image) 可以把 `loading="lazy"` 传给原生图片。关闭内置预览，避免一次点击同时打开预览和文字层。

```vue
<template>
    <div v-img-text-selection.delegate>
        <a-image src="/receipt.png" :preview="false" loading="lazy" alt="Receipt" />
    </div>
</template>
```

### Reka UI

[`AspectRatio`](https://reka-ui.com/docs/components/aspect-ratio) 只负责布局，直接给自己写的图片加指令。[`AvatarImage`](https://reka-ui.com/docs/components/avatar) 加载后才显示图片，用外层委托即可跳过纯文字回退内容。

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

按项目实际路径导入 [`AspectRatio`](https://www.shadcn-vue.com/docs/components/aspect-ratio) 和 [`AvatarImage`](https://www.shadcn-vue.com/docs/components/avatar)。若定制头像时加入了装饰图片，请把委托选择器限定到目标图片。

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

在 Next.js App Router 中使用下列 Hook 时，请在组件文件顶部添加 `'use client'`。

### Material UI

[`CardMedia`](https://mui.com/material-ui/api/card-media/) 默认可用 CSS 背景显示图片，这时没有原生图片可绑定。指定 `component="img"` 后，根节点就是 `HTMLImageElement`。组件将 ref 转发给根节点，可以直接传入单图 Hook 的 `ref`。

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

对 [`Image`](https://ant.design/components/image/) 列表使用容器委托，并设置 `preview={false}`。如果列表会出现重复 URL，请用每项稳定的业务 ID 作为 `key`。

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

给 [`AspectRatio`](https://ui.shadcn.com/docs/components/aspect-ratio) 中的原生图片传入单图 ref。给 [`AvatarImage`](https://ui.shadcn.com/docs/components/avatar) 的稳定外层容器传入委托 ref，这样也适用于未转发 ref 的本地封装。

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

## 保留点击预览，用按钮提取文字

手动模式只控制单图绑定。将目标图片放在委托区域之外，或用委托的 `selector` 排除它。对于能直接拿到图片 ref 的组件，给单图 Hook 或 Composable 传入 `{ trigger: 'manual' }`，按钮调用 `activate()` 和 `deactivate()`。

下面以 Ant Design Vue 为例。父组件在客户端传入已有的共享 runtime。每个容器中只有一张标为 `Invoice` 的目标图，按钮按此标记查找，避免误选图标或占位图。图片加载完成后再提取。选字期间文字层接收鼠标操作，退出选字后即可再次点击预览。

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

通过 Teleport 或 Portal 渲染到容器外的预览图不属于原委托范围。若预览层仍在容器里，应缩小选择器范围，防止大图也被委托。