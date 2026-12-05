"use client";

import { CSSProperties, PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";

export const PHOTO_CENTER = "50% 50%";
const MAX_ZOOM = 3;

/**
 * How a saved crop is drawn anywhere the photo shows: `position` is the point kept in view
 * (CSS object-position), `zoom` scales around that point. Below 1 the whole photo can show, with a
 * soft background around it.
 */
export function photoStyle(position?: string, zoom?: number): CSSProperties {
  const point = position || PHOTO_CENTER;
  const scale = zoom && zoom > 0 ? zoom : 1;
  return scale !== 1 ? { objectPosition: point, transform: `scale(${scale})`, transformOrigin: point } : { objectPosition: point };
}

const ZoomOut = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2M8.5 11h5" /></svg>;
const ZoomIn = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2M8.5 11h5M11 8.5v5" /></svg>;

/** Edit a photo's crop: drag to move, slider / scroll / pinch to zoom, plus Reset, Change and Remove. */
export function PhotoEditor({ src, position, zoom, onChange, onChangePhoto, onRemove, shape = "square", onDrop }: {
  src: string;
  position: string;
  zoom: number;
  onChange: (position: string, zoom: number) => void;
  onChangePhoto: () => void;
  onRemove: () => void;
  shape?: "square" | "wide";
  onDrop?: (event: React.DragEvent) => void;
}) {
  const dragRef = useRef<{ x: number; y: number; px: number; py: number; w: number; h: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  // How far out you can zoom: until the whole photo fits in the frame.
  const [minZoom, setMinZoom] = useState(1);
  const clampZoom = (value: number) => Math.round(Math.max(minZoom, Math.min(MAX_ZOOM, value)) * 100) / 100;
  const parsed = position.split(" ").map((value) => parseFloat(value));
  const px = Number.isFinite(parsed[0]) ? parsed[0] : 50;
  const py = Number.isFinite(parsed[1]) ? parsed[1] : 50;
  const changed = position !== PHOTO_CENTER || zoom !== 1;

  // Scroll (or trackpad pinch) zooms. Added by hand so it can stop the page from scrolling.
  const frameRef = useRef<HTMLDivElement>(null);
  const latest = useRef({ position, zoom, onChange, minZoom });
  latest.current = { position, zoom, onChange, minZoom };
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { position: current, zoom: currentZoom, onChange: change, minZoom: lowest } = latest.current;
      change(current, Math.round(Math.max(lowest, Math.min(MAX_ZOOM, currentZoom - event.deltaY * 0.004)) * 100) / 100);
    };
    frame.addEventListener("wheel", onWheel, { passive: false });
    return () => frame.removeEventListener("wheel", onWheel);
  }, []);

  function start(event: ReactPointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchRef.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom };
      dragRef.current = null;
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = { x: event.clientX, y: event.clientY, px, py, w: rect.width, h: rect.height };
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchRef.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      onChange(position, clampZoom(pinchRef.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinchRef.current.distance)));
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
    // Dragging the picture down shows more of its top, so the point moves the other way; zoomed in, it moves less.
    const x = clamp(drag.px - ((event.clientX - drag.x) / drag.w) * 100 / zoom);
    const y = clamp(drag.py - ((event.clientY - drag.y) / drag.h) * 100 / zoom);
    onChange(`${x}% ${y}%`, zoom);
  }
  function end(event: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchRef.current = null;
    if (pointers.current.size === 0) dragRef.current = null;
  }

  return <div className="photo-editor">
    <div
      ref={frameRef}
      className={`photo-editor-frame ${shape}`}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onDragOver={(event) => event.preventDefault()} onDrop={onDrop}
      role="img" aria-label="Photo. Drag to move it, scroll or pinch to zoom."
    >
      <img src={src} alt="" draggable={false} style={photoStyle(position, zoom)} onLoad={(event) => {
        const image = event.currentTarget;
        if (!image.naturalWidth || !image.naturalHeight) return;
        const photoRatio = image.naturalWidth / image.naturalHeight;
        const frameRatio = shape === "wide" ? 16 / 9 : 1;
        setMinZoom(Math.floor(Math.min(photoRatio / frameRatio, frameRatio / photoRatio) * 100) / 100);
      }} />
      <span className="photo-editor-hint" aria-hidden="true">Drag to move</span>
    </div>
    <div className="photo-editor-zoom">
      <button type="button" aria-label="Zoom out" onClick={() => onChange(position, clampZoom(zoom - 0.25))} disabled={zoom <= minZoom}><ZoomOut /></button>
      <input type="range" min={minZoom} max={MAX_ZOOM} step={0.05} value={zoom} onChange={(event) => onChange(position, clampZoom(Number(event.target.value)))} aria-label="Zoom" />
      <button type="button" aria-label="Zoom in" onClick={() => onChange(position, clampZoom(zoom + 0.25))} disabled={zoom >= MAX_ZOOM}><ZoomIn /></button>
    </div>
    <div className="photo-editor-actions">
      <button type="button" onClick={() => onChange(PHOTO_CENTER, 1)} disabled={!changed}>Reset</button>
      <span aria-hidden="true">·</span>
      <button type="button" onClick={onChangePhoto}>Change photo</button>
      <span aria-hidden="true">·</span>
      <button type="button" className="danger" onClick={onRemove}>Remove</button>
    </div>
  </div>;
}
