export function translateText(element: HTMLElement, zh: boolean) {
    const meta = element.tagName === 'META';
    element.dataset.en ??= meta ? element.getAttribute('content')! : element.textContent;
    const text = zh ? element.dataset.zh! : element.dataset.en;
    if (meta) element.setAttribute('content', text);
    else element.textContent = text;
}

// 构建和浏览器共用同一份翻译，切换语言时保留图片、选区和模型会话。
export function localize(doc: Document, zh: boolean) {
    doc.documentElement.lang = zh ? 'zh-CN' : 'en';
    for (const element of doc.querySelectorAll<HTMLElement>('[data-zh]')) {
        translateText(element, zh);
    }
    for (const element of doc.querySelectorAll<HTMLElement>('[data-zh-label]')) {
        element.dataset.enLabel ??= element.title || element.getAttribute('aria-label')!;
        const label = zh ? element.dataset.zhLabel! : element.dataset.enLabel;
        if (element.hasAttribute('aria-label')) element.setAttribute('aria-label', label);
        if (element.title) element.title = label;
    }
    for (const link of doc.querySelectorAll<HTMLAnchorElement>('[data-zh-href]')) {
        link.dataset.enHref ??= link.href;
        link.href = zh ? link.dataset.zhHref! : link.dataset.enHref;
    }
    doc.querySelector('#language')!.setAttribute('href', zh ? '/' : '/zh/');

    const url = doc.querySelector<HTMLLinkElement>(
        `[hreflang="${doc.documentElement.lang}"]`,
    )!.href;
    doc.querySelector<HTMLLinkElement>('[rel="canonical"]')!.href = url;
    const meta = (key: string) =>
        doc.querySelector<HTMLMetaElement>(`meta[property="${key}"],meta[name="${key}"]`)!;
    const description = meta('description').content;
    meta('og:url').content = url;
    meta('og:locale').content = zh ? 'zh_CN' : 'en_US';
    meta('og:title').content = meta('twitter:title').content = doc.title;
    meta('og:description').content = meta('twitter:description').content = description;
    meta('twitter:image').content = meta('og:image').content;
    meta('twitter:image:alt').content = meta('og:image:alt').content;
    const schema = doc.querySelector('script[type="application/ld+json"]')!;
    schema.textContent = JSON.stringify({ ...JSON.parse(schema.textContent!), url, description });
}