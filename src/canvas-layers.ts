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

/**
 * Items/icons/widgets layer. The returned host is used directly as the mount
 * container so `.env-shell-home-mount > .view-home` selectors stay intact;
 * views mounted with `replaceChildren` become the drawable child.
 */
export const createItemsCanvasLayer = (): HtmlInCanvasLayer =>
    createHtmlInCanvasLayer({
        layer: DOM_CANVAS_LAYERS.items,
        className: "env-shell-items-canvas-layer",
        orientation: "attrs",
    });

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
