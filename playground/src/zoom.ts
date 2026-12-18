export function setupZoom(image: HTMLImageElement) {
    const toolbar = document.querySelector<HTMLElement>('#zoom')!;
    const expand = document.querySelector<HTMLButtonElement>('#expand')!;
    const smaller = document.querySelector<HTMLButtonElement>('#zoom-out')!;
    const larger = document.querySelector<HTMLButtonElement>('#zoom-in')!;
    const fit = document.querySelector<HTMLButtonElement>('#fit')!;
    const close = document.querySelector<HTMLButtonElement>('#close')!;
    let scale = 1;
    let originalY = 0;

    function resize(next: number) {
        const rect = image.getBoundingClientRect();
        const centerX = innerWidth / 2;
        const centerY = (innerHeight + 56) / 2;
        const x = (centerX - rect.left) / rect.width;
        const y = (centerY - rect.top) / rect.height;
        scale = next;
        // 改变图片的实际尺寸，让运行时跟随布局重新定位文字层。
        image.style.width = `calc(min(100vw - 32px, (100dvh - 88px) * ${image.naturalWidth / image.naturalHeight}) * ${scale})`;
        fit.textContent = `${scale * 100}%`;
        smaller.disabled = scale <= 0.5;
        larger.disabled = scale >= 5;
        const resized = image.getBoundingClientRect();
        window.scrollBy(
            resized.left + resized.width * x - centerX,
            resized.top + resized.height * y - centerY,
        );
    }

    function open() {
        if (!toolbar.hidden || !image.naturalWidth) return;
        originalY = window.scrollY;
        document.body.classList.add('viewing');
        toolbar.hidden = false;
        resize(1);
        close.focus({ preventScroll: true });
    }

    function exit() {
        if (toolbar.hidden) return;
        toolbar.hidden = true;
        image.style.removeProperty('width');
        document.body.classList.remove('viewing');
        window.scrollTo(0, originalY);
        expand.focus({ preventScroll: true });
    }

    // 文字层独立挂在 body 上，运行时会阻止拖选后的 click 冒泡。
    document.addEventListener('click', (event) => {
        const target = event.target;
        if (
            target === image ||
            (target instanceof Element && target.closest('.img-text-selection-text-layer'))
        )
            open();
    });
    expand.addEventListener('click', open);
    smaller.addEventListener('click', () => resize(scale - 0.25));
    larger.addEventListener('click', () => resize(scale + 0.25));
    fit.addEventListener('click', () => resize(1));
    close.addEventListener('click', exit);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') exit();
    });
    return exit;
}