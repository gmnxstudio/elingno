"use client";

import React, { useRef, useEffect } from "react";
import {
  motion,
  AnimatePresence,
  useDragControls,
  useMotionValue,
  animate,
} from "framer-motion";

interface SwipeableBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  header: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  bodyClassName?: string;
  roundedClassName?: string;
}

/**
 * Native-feeling swipe-down-to-dismiss bottom sheet for mobile PWA.
 * Supports:
 * 1. Dragging down anywhere on the grab handle or header bar.
 * 2. Pulling down inside the scrollable body when scrolled to the top (`scrollTop <= 0`).
 * 3. Tapping the backdrop.
 */
export function SwipeableBottomSheet({
  isOpen,
  onClose,
  header,
  children,
  footer,
  bodyClassName = "p-5 safe-pb-sheet",
  roundedClassName = "rounded-t-[34px]",
}: SwipeableBottomSheetProps) {
  const dragControls = useDragControls();
  const y = useMotionValue(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const touchState = useRef<{
    active: boolean;
    draggingSheet: boolean;
    startY: number;
    startX: number;
    startTime: number;
  }>({
    active: false,
    draggingSheet: false,
    startY: 0,
    startX: 0,
    startTime: 0,
  });

  useEffect(() => {
    if (isOpen) {
      y.set(0);
    }
  }, [isOpen, y]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Allow interactive buttons inside header to receive normal taps
    if (target.closest("button, a, input, select, textarea")) {
      return;
    }
    dragControls.start(e);
  };

  const handleBodyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = bodyRef.current;
    if (!el || e.touches.length !== 1) return;

    const target = e.target as HTMLElement;
    if (target.closest('input[type="range"], textarea')) {
      touchState.current.active = false;
      return;
    }

    // Engage pull-to-close candidate only when body is already at the top
    if (el.scrollTop <= 1) {
      touchState.current = {
        active: true,
        draggingSheet: false,
        startY: e.touches[0].clientY,
        startX: e.touches[0].clientX,
        startTime: Date.now(),
      };
    } else {
      touchState.current.active = false;
    }
  };

  const handleBodyTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = touchState.current;
    const el = bodyRef.current;
    if (!state.active || !el || e.touches.length !== 1) return;

    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const deltaY = currentY - state.startY;
    const deltaX = currentX - state.startX;

    if (!state.draggingSheet) {
      // If user scrolls down into content (finger moves up) or swipes horizontally, release candidate
      if (deltaY < -4 || Math.abs(deltaX) > Math.abs(deltaY) + 6 || el.scrollTop > 1) {
        state.active = false;
        return;
      }
      if (deltaY > 8) {
        state.draggingSheet = true;
      }
    }

    if (state.draggingSheet) {
      const offset = Math.max(0, deltaY - 8);
      y.set(offset);
    }
  };

  const handleBodyTouchEnd = () => {
    const state = touchState.current;
    if (!state.active || !state.draggingSheet) {
      touchState.current.active = false;
      return;
    }

    const currentOffset = y.get();
    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocityPxPerSec = (currentOffset / elapsed) * 1000;

    touchState.current.active = false;
    touchState.current.draggingSheet = false;

    if (currentOffset > 95 || velocityPxPerSec > 520) {
      onClose();
    } else {
      animate(y, 0, { type: "spring", stiffness: 380, damping: 32 });
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-charcoal/60 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Draggable Sheet */}
          <motion.div
            style={{ y }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 310 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.85 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 85 || info.velocity.y > 420) {
                onClose();
              }
            }}
            className={`relative w-full max-w-lg bg-[#FAF9F5] ${roundedClassName} shadow-tactileElevated overflow-hidden safe-sheet-max-h flex flex-col z-10`}
          >
            {/* Drag Handle + Header Zone */}
            <div
              onPointerDown={handleHeaderPointerDown}
              style={{ touchAction: "none" }}
              className="cursor-grab active:cursor-grabbing select-none flex-shrink-0"
            >
              <div className="w-full flex items-center justify-center pt-3 pb-2">
                <div className="w-12 h-1.5 rounded-full bg-charcoal/20" />
              </div>
              {header}
            </div>

            {/* Scrollable Body */}
            <div
              ref={bodyRef}
              onTouchStart={handleBodyTouchStart}
              onTouchMove={handleBodyTouchMove}
              onTouchEnd={handleBodyTouchEnd}
              onTouchCancel={handleBodyTouchEnd}
              className={`overflow-y-auto overflow-x-hidden flex-1 ${bodyClassName}`}
            >
              {children}
            </div>

            {/* Optional Sticky Footer */}
            {footer}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
