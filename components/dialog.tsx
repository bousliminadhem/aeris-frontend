"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const FOCUSABLE = 'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog and side drawer with the behaviour assistive tech expects:
 * Escape closes, Tab stays inside, focus moves in on open and returns to the
 * trigger on close, and the page behind stops scrolling.
 */
export function Dialog({ label, onClose, children, className = "", variant = "modal" }: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  variant?: "modal" | "drawer";
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    const root = panel.current;
    const first = root?.querySelector<HTMLElement>("[data-autofocus]") ?? root?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? root)?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { event.stopPropagation(); close.current(); return; }
      if (event.key !== "Tab" || !root) return;
      const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null);
      if (!items.length) { event.preventDefault(); return; }
      const [head, tail] = [items[0], items[items.length - 1]];
      if (event.shiftKey && document.activeElement === head) { event.preventDefault(); tail.focus(); }
      else if (!event.shiftKey && document.activeElement === tail) { event.preventDefault(); head.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      trigger?.focus?.();
    };
  }, []);

  return createPortal(
    <div className={variant === "drawer" ? "drawer-backdrop" : "modal-backdrop"} onMouseDown={onClose}>
      <div ref={panel} className={`${className} dialog-enter dialog-${variant}`} role="dialog" aria-modal="true" aria-label={label}
        tabIndex={-1} onMouseDown={event => event.stopPropagation()}>
        {variant === "modal" && <button type="button" className="modal-close" onClick={onClose} aria-label="Close"><X size={15}/></button>}
        {children}
      </div>
    </div>,
    document.body,
  );
}
