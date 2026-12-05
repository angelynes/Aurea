"use client";

import { PointerEvent as ReactPointerEvent, useRef } from "react";

/** A cropped photo you can drag to choose which part shows. `position` is a CSS object-position like "50% 30%". */
export function PhotoFrame({ src, position, onPosition, className = "", onDrop }: { src: string; position: string; onPosition: (position: string) => void; className?: string; onDrop?: (event: React.DragEvent) => void }) {
  const dragRef = useRef<{ x: number; y: number; px: number; py: number; w: number; h: number } | null>(null);
  function start(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const [px, py] = position.split(" ").map((value) => parseFloat(value));
    dragRef.current = { x: event.clientX, y: event.clientY, px: Number.isFinite(px) ? px : 50, py: Number.isFinite(py) ? py : 50, w: rect.width, h: rect.height };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
    // Moving the picture down reveals more of its top, so the position goes the other way.
    onPosition(`${clamp(drag.px - ((event.clientX - drag.x) / drag.w) * 100)}% ${clamp(drag.py - ((event.clientY - drag.y) / drag.h) * 100)}%`);
  }
  const end = () => { dragRef.current = null; };
  return <div className={`recipe-photo-drop has-photo recipe-photo-frame ${className}`} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
    <img src={src} alt="" draggable={false} style={{ objectPosition: position }} />
    <span className="recipe-photo-hint" aria-hidden="true">Drag to reposition</span>
  </div>;
}
