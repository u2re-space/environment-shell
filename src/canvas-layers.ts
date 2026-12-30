/*
 * Filename: canvas-layers.ts
 * FullPath: modules/shells/environment-shell/src/canvas-layers.ts
 * FIND:dom-canvas-layers
 * TAG:dom-canvas-layers,html-in-canvas
 * WHY: New DOM/Canvas layer descriptors for the environment shell:
 *      canvas wallpaper (image.ts), HTML-in-Canvas items/widgets, window view
 *      containers, and the DOM top layer.
 * INVARIANT: HTML-in-Canvas/layer canvas sizing mirrors image.ts principles
 *            (DPR grid, capped dimensions, visibility/ResizeObserver) and syncs
 *            orientation attributes without rotating layer content.
 */
import { createHtmlInCanvasLayer, type HtmlInCanvasLayer } from "@fest-lib/lure";

export const DOM_CANVAS_LAYERS = {
    wallpaper: "wallpaper",
    items: "items",
    windows: "windows",
    top: "top",
} as const;

export type DomCanvasLayerName = (typeof DOM_CANVAS_LAYERS)[keyof typeof DOM_CANVAS_LAYERS];

/** Mark the image.ts wallpaper canvas as the wallpaper layer (keeps its full orientation handling). */
export const markWallpaperCanvasLayer = (root: HTMLElement): void => {
    root.dataset.domCanvasLayer = DOM_CANVAS_LAYERS.wallpaper;
    root.dataset.domCanvasMode = "canvas";
    const canvas = root.querySelector<HTMLElement>("canvas");
    if (canvas) {
        canvas.dataset.domCanvasLayer = DOM_CANVAS_LAYERS.wallpaper;
        canvas.dataset.domCanvasMode = "canvas";
    }
};

/** Mark the overlay host as the explicit DOM top layer above windows. */
export const markTopLayer = (el: HTMLElement): void => {
    el.dataset.domCanvasLayer = DOM_CANVAS_LAYERS.top;
    el.dataset.domCanvasMode = "dom";
};

const WALLPAPER_CANVAS_SELECTOR =
    ".env-shell-wallpaper canvas, [data-app-layer='canvas'] canvas, [data-app-layer='canvas'] canvas.ui-canvas";

const findWallpaperCanvas = (doc: Document): HTMLCanvasElement | null => {
    for (const el of doc.querySelectorAll<HTMLElement>(WALLPAPER_CANVAS_SELECTOR)) {
        if (el instanceof HTMLCanvasElement && el.width > 0 && el.height > 0) return el;
    }
    return null;
};

const parseLengthPx = (value: string, fontSize: number): number => {
    const raw = String(value || "").trim().toLowerCase();
    const num = Number.parseFloat(raw);
    if (!Number.isFinite(num) || num <= 0) return 16;
    if (raw.endsWith("rem")) {
        const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        return num * rootSize;
    }
    if (raw.endsWith("em")) return num * fontSize;
    if (raw.endsWith("pt")) return (num * 96) / 72;
    return num;
};

const roundedRectPath = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number
): void => {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    ctx.beginPath();
    if (r <= 0.01) {
        ctx.rect(x, y, w, h);
        return;
    }
    if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, w, h, r);
        return;
    }
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
};

/**
 * WHY: HTML-in-Canvas drawElementImage renders drawable DOM in isolation, so
 * `backdrop-filter` cannot sample the wallpaper canvas underneath. Paint the
 * clipped blurred wallpaper patch manually before drawElementImage: the DOM
 * search input stays a normal DOM element (CSS shapes/icons keep working) and
 * its translucent background composites over the canvas blur.
 */
const paintSearchWidgetBackdrops = (ctx: CanvasRenderingContext2D, contentEl: HTMLElement): void => {
    const doc = contentEl.ownerDocument;
    if (!doc) return;
    const inputs = contentEl.querySelectorAll<HTMLInputElement>(".sd-widget__search");
    if (!inputs.length) return;
    const wallpaper = findWallpaperCanvas(doc);
    if (!wallpaper) return;
    const contentRect = contentEl.getBoundingClientRect();
    const wallpaperRect = wallpaper.getBoundingClientRect();
    if (!(contentRect.width > 0 && contentRect.height > 0 && wallpaperRect.width > 0 && wallpaperRect.height > 0)) {
        return;
    }
    const sourceScaleX = wallpaper.width / wallpaperRect.width;
    const sourceScaleY = wallpaper.height / wallpaperRect.height;
    for (const input of inputs) {
        const rect = input.getBoundingClientRect();
        if (!(rect.width > 1 && rect.height > 1)) continue;
        /* WHY: dragged widget source stays in DOM with opacity:0 — skip its underlay so no blur trail remains in canvas. */
        if (input.closest("[data-sd-drag-hidden], .sd-drag-layer, .sd-drag-clone")) continue;
        let cs: CSSStyleDeclaration;
        try {
            cs = getComputedStyle(input);
        } catch {
            continue;
        }
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        let hiddenByAncestor = false;
        for (let cur: HTMLElement | null = input; cur && cur !== contentEl; cur = cur.parentElement) {
            try {
                const st = getComputedStyle(cur);
                if (
                    st.display === "none" ||
                    st.visibility === "hidden" ||
                    Number.parseFloat(st.opacity || "1") <= 0.01
                ) {
                    hiddenByAncestor = true;
                    break;
                }
            } catch {
                /* ignore */
            }
        }
        if (hiddenByAncestor) continue;
        const fontSize = Number.parseFloat(cs.fontSize) || 16;
        const blurPx = parseLengthPx(
            cs.getPropertyValue("--sd-search-backdrop-blur") || "1rem",
            fontSize
        ) * (globalThis?.devicePixelRatio || 1);
        const radius = parseLengthPx(cs.borderTopLeftRadius || "9999px", fontSize);
        const dx = rect.left - contentRect.left;
        const dy = rect.top - contentRect.top;
        const dw = rect.width;
        const dh = rect.height;
        const margin = Math.max(8, blurPx * 2);
        const sx = (rect.left - wallpaperRect.left) * sourceScaleX;
        const sy = (rect.top - wallpaperRect.top) * sourceScaleY;
        const sw = rect.width * sourceScaleX;
        const sh = rect.height * sourceScaleY;
        const srcX = sx - margin * sourceScaleX;
        const srcY = sy - margin * sourceScaleY;
        const srcW = sw + margin * 2 * sourceScaleX;
        const srcH = sh + margin * 2 * sourceScaleY;
        try {
            ctx.save();
            roundedRectPath(ctx, dx, dy, dw, dh, radius);
            ctx.clip();
            ctx.filter = `blur(${blurPx}px)`;
            ctx.drawImage(
                wallpaper,
                srcX,
                srcY,
                srcW,
                srcH,
                dx - margin,
                dy - margin,
                dw + margin * 2,
                dh + margin * 2
            );
            ctx.restore();
        } catch {
            try {
                ctx.restore();
            } catch {
                /* ignore */
            }
        }
    }
};

/**
 * Items/icons/widgets layer. The returned host is used directly as the mount
 * container so `.env-shell-home-mount > .view-home` selectors stay intact;
 * views mounted with `replaceChildren` become the drawable child.
 */
export const createItemsCanvasLayer = (): HtmlInCanvasLayer => {
    const layer = createHtmlInCanvasLayer({
        layer: DOM_CANVAS_LAYERS.items,
        className: "env-shell-items-canvas-layer",
        orientation: "attrs",
        paintUnderlay: paintSearchWidgetBackdrops,
    });
    const refreshSearchBackdrop = (): void => {
        try {
            if (document.querySelector(".sd-widget__search")) layer.redraw();
        } catch {
            /* ignore */
        }
    };
    try {
        window.addEventListener("resize", refreshSearchBackdrop, { passive: true });
        window.addEventListener("load", refreshSearchBackdrop);
        document.addEventListener("u2-theme-change", refreshSearchBackdrop);
        document.addEventListener("visibilitychange", refreshSearchBackdrop);
        document.addEventListener("m-dragstart", refreshSearchBackdrop);
        document.addEventListener("m-dragsettled", refreshSearchBackdrop);
    } catch {
        /* ignore */
    }
    const timers = [
        window.setTimeout(refreshSearchBackdrop, 250),
        window.setTimeout(refreshSearchBackdrop, 1000),
        window.setTimeout(refreshSearchBackdrop, 2500),
    ];
    const disposeLayer = layer.dispose;
    layer.dispose = () => {
        for (const timer of timers) window.clearTimeout(timer);
        try {
            window.removeEventListener("resize", refreshSearchBackdrop);
            window.removeEventListener("load", refreshSearchBackdrop);
            document.removeEventListener("u2-theme-change", refreshSearchBackdrop);
            document.removeEventListener("visibilitychange", refreshSearchBackdrop);
            document.removeEventListener("m-dragstart", refreshSearchBackdrop);
            document.removeEventListener("m-dragsettled", refreshSearchBackdrop);
        } catch {
            /* ignore */
        }
        disposeLayer();
    };
    return layer;
};

/**
 * Window view container layer (`ui-window` body). Keeps `.wf-view-host >
 * .wf-mounted-view` direct-child selectors intact while rendering the active
 * view through HTML-in-Canvas when supported, with plain-DOM fallback.
 */
export const createWindowViewCanvasLayer = (): HtmlInCanvasLayer =>
    createHtmlInCanvasLayer({
        layer: DOM_CANVAS_LAYERS.windows,
        className: "env-ui-window__view-canvas-layer",
        orientation: "attrs",
    });
