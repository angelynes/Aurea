"use client";

import { PointerEvent as ReactPointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cropLayout, formatPoint, minZoom, parsePoint } from "@/lib/aurea/photo-crop";

export const PHOTO_CENTER = "50% 50%";
const MAX_ZOOM = 4;

/** Track an element's size. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/** A photo drawn with its saved crop. Fills its parent, which should be sized and position: relative. */
export function CroppedPhoto({ src, position, zoom, alt = "" }: { src: string; position?: string; zoom?: number; alt?: string }) {
  const [ref, frame] = useSize<HTMLSpanElement>();
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const layout = natural && frame.width && frame.height ? cropLayout(frame.width, frame.height, natural.width, natural.height, parsePoint(position), zoom ?? 1) : null;
  return <span ref={ref} className="cropped-photo">
    <img src={src} alt={alt} draggable={false} onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
      style={layout ? { left: layout.left, top: layout.top, width: layout.width, height: layout.height } : { inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
  </span>;
}

const ZoomOut = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2M8.5 11h5" /></svg>;
const ZoomIn = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2M8.5 11h5M11 8.5v5" /></svg>;

/**
 * Edit a photo's crop. Drag (one finger or the mouse) moves the photo; pinch, scroll or the
 * slider zooms, from "whole photo fits" up to 4×.
 */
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
  const [frameRef, frame] = useSize<HTMLDivElement>();
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const ready = Boolean(natural && frame.width && frame.height);
  const lowest = ready ? Math.floor(minZoom(frame.width, frame.height, natural!.width, natural!.height) * 100) / 100 : 1;
  const layout = ready ? cropLayout(frame.width, frame.height, natural!.width, natural!.height, parsePoint(position), zoom) : null;
  const clampZoom = (value: number) => Math.round(Math.max(lowest, Math.min(MAX_ZOOM, value)) * 100) / 100;
  const changed = position !== PHOTO_CENTER || zoom !== 1;

  // Always save the point that's actually showing, so a later drag starts from what you see.
  const commit = (point: { x: number; y: number }, nextZoom: number) => {
    if (!natural || !frame.width) { onChange(formatPoint(point), nextZoom); return; }
    const settled = cropLayout(frame.width, frame.height, natural.width, natural.height, point, nextZoom);
    onChange(formatPoint(settled.point), Math.round(settled.zoom * 100) / 100);
  };

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: "move"; x: number; y: number; point: { x: number; y: number } } | { kind: "pinch"; distance: number; zoom: number; point: { x: number; y: number } } | null>(null);
  const shown = () => layout?.point ?? parsePoint(position);

  function begin() {
    const list = [...pointers.current.values()];
    if (list.length >= 2) gesture.current = { kind: "pinch", distance: Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) || 1, zoom: layout?.zoom ?? zoom, point: shown() };
    else if (list.length === 1) gesture.current = { kind: "move", x: list[0].x, y: list[0].y, point: shown() };
    else gesture.current = null;
  }
  function down(event: ReactPointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    begin();
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId) || !gesture.current || !layout) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;
    if (g.kind === "pinch") {
      const list = [...pointers.current.values()];
      if (list.length < 2) return;
      commit(g.point, clampZoom(g.zoom * (Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) / g.distance)));
    } else {
      // The photo follows your finger: moving right shows more of its left side.
      commit({ x: g.point.x - (event.clientX - g.x) / layout.width, y: g.point.y - (event.clientY - g.y) / layout.height }, layout.zoom);
    }
  }
  function up(event: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
    begin(); // lifting one finger of a pinch carries on as a move from where you are
  }

  // Scroll or trackpad pinch zooms. Added by hand so it can stop the page from scrolling.
  const latest = useRef({ zoom, commit, shown, clampZoom });
  latest.current = { zoom: layout?.zoom ?? zoom, commit, shown, clampZoom };
  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = latest.current;
      current.commit(current.shown(), current.clampZoom(current.zoom * Math.exp(-event.deltaY * 0.0025)));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [frameRef]);

  const shownZoom = layout?.zoom ?? zoom;
  return <div className="photo-editor">
    <div ref={frameRef} className={`photo-editor-frame ${shape}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onDragOver={(event) => event.preventDefault()} onDrop={onDrop} role="img" aria-label="Photo. Drag to move it, pinch or scroll to zoom.">
      <img src={src} alt="" draggable={false} onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
        style={layout ? { left: layout.left, top: layout.top, width: layout.width, height: layout.height } : { inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
      <span className="photo-editor-hint" aria-hidden="true">Drag to move · pinch to zoom</span>
    </div>
    <div className="photo-editor-zoom">
      <button type="button" aria-label="Zoom out" onClick={() => commit(shown(), clampZoom(shownZoom / 1.25))} disabled={shownZoom <= lowest}><ZoomOut /></button>
      <input type="range" min={lowest} max={MAX_ZOOM} step={0.01} value={shownZoom} onChange={(event) => commit(shown(), clampZoom(Number(event.target.value)))} aria-label="Zoom" />
      <button type="button" aria-label="Zoom in" onClick={() => commit(shown(), clampZoom(shownZoom * 1.25))} disabled={shownZoom >= MAX_ZOOM}><ZoomIn /></button>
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
