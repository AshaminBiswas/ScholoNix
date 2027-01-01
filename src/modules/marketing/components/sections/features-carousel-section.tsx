"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  SINGLE_STOP_FEATURES,
  type FeatureDetailItem,
} from "../../data/feature-details-data";

const VISIBLE_DESKTOP_CARDS = 3;
const CARD_GAP_PX = 24; // matches gap-6
const AUTO_SLIDE_INTERVAL_MS = 3200;
const SLIDE_DURATION_MS = 620;
const SLIDE_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
const DRAG_THRESHOLD_PX = 6;
const SWIPE_COMMIT_PX = 52;
const WHEEL_COOLDOWN_MS = 480;

function isReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Zero-duplicate, GPU-composited infinite 1-by-1 feature carousel:
 * - Strictly 17 unique cards in the DOM (ZERO clone copies!).
 * - Shows 3 equal-width cards on desktop (gap-6) and 1 full-width card on mobile.
 * - Slides smoothly 1 card at a time via pure GPU translate3d() with zero scroll-snap fighting.
 * - Supports auto-slide (pauses on hover/focus/drag/reduced-motion), click-and-drag,
 *   touch swipe, horizontal trackpad wheel, keyboard arrows, and dot navigation.
 */
export function FeaturesCarouselSection() {
  const count = SINGLE_STOP_FEATURES.length;

  // Render order holds strictly the 17 unique items; rotating head/tail creates a seamless infinite loop
  const [order, setOrder] = useState<FeatureDetailItem[]>(() => [
    ...SINGLE_STOP_FEATURES,
  ]);
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  // Progressive image warming:
  // - "idle": stays lazy until user nears carousel (zero Hero LCP contention)
  // - "nearby": eagerly loads & decodes visible + adjacent forward/tail cards
  // - "all": eagerly warms remaining slides in idle time so swiping is instant on mobile
  const [warmMode, setWarmMode] = useState<"idle" | "nearby" | "all">("idle");

  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const orderRef = useRef<FeatureDetailItem[]>(order);
  orderRef.current = order;
  const idleWarmHandleRef = useRef<number | null>(null);
  const idleWarmKindRef = useRef<"ric" | "timeout" | null>(null);

  const isAnimatingRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const lastManualAtRef = useRef(0);
  const lastWheelAtRef = useRef(0);
  const suppressClickRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    deltaX: number;
    lockedHorizontal: boolean;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    deltaX: 0,
    lockedHorizontal: false,
    moved: false,
  });

  const activeFeature = order[0] ?? SINGLE_STOP_FEATURES[0];
  const activeIndex = SINGLE_STOP_FEATURES.findIndex(
    (f) => f.slug === activeFeature?.slug,
  );
  const safeActiveIndex = activeIndex >= 0 ? activeIndex : 0;

  const getStepPx = useCallback((): number => {
    const track = trackRef.current;
    const first = track?.querySelector("article") as HTMLElement | null;
    if (!first) return 0;
    const width = first.getBoundingClientRect().width;
    return width > 0 ? width + CARD_GAP_PX : 0;
  }, []);

  const setTrackTransform = useCallback((px: number, animate: boolean) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition =
      animate && !isReducedMotion()
        ? `transform ${SLIDE_DURATION_MS}ms ${SLIDE_EASING}`
        : "none";
    track.style.transform = `translate3d(${px}px, 0, 0)`;
  }, []);

  const clearPendingFinish = useCallback(() => {
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  }, []);

  const stepNext = useCallback(
    (manual = false) => {
      if (count <= 1 || isAnimatingRef.current) return;
      if (manual) lastManualAtRef.current = Date.now();

      const stepPx = getStepPx();
      if (stepPx <= 0 || isReducedMotion()) {
        setOrder((prev) =>
          prev.length > 1 ? [...prev.slice(1), prev[0] as FeatureDetailItem] : prev,
        );
        return;
      }

      isAnimatingRef.current = true;
      setTrackTransform(-stepPx, true);

      clearPendingFinish();
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        // Disable transition, rotate card 0 -> end, reset transform to 0 in one clean jump
        setTrackTransform(0, false);
        setOrder((prev) =>
          prev.length > 1 ? [...prev.slice(1), prev[0] as FeatureDetailItem] : prev,
        );
        // Release animation lock on next frame after DOM settles
        window.requestAnimationFrame(() => {
          isAnimatingRef.current = false;
        });
      }, SLIDE_DURATION_MS + 20);
    },
    [clearPendingFinish, count, getStepPx, setTrackTransform],
  );

  const stepPrev = useCallback(
    (manual = false) => {
      if (count <= 1 || isAnimatingRef.current) return;
      if (manual) lastManualAtRef.current = Date.now();

      const stepPx = getStepPx();
      if (stepPx <= 0 || isReducedMotion()) {
        setOrder((prev) =>
          prev.length > 1
            ? [prev[prev.length - 1] as FeatureDetailItem, ...prev.slice(0, -1)]
            : prev,
        );
        return;
      }

      isAnimatingRef.current = true;
      // Place tail card on left off-screen immediately, then glide smoothly back to 0
      setTrackTransform(-stepPx, false);
      setOrder((prev) =>
        prev.length > 1
          ? [prev[prev.length - 1] as FeatureDetailItem, ...prev.slice(0, -1)]
          : prev,
      );

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setTrackTransform(0, true);
        });
      });

      clearPendingFinish();
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        setTrackTransform(0, false);
        isAnimatingRef.current = false;
      }, SLIDE_DURATION_MS + 35);
    },
    [clearPendingFinish, count, getStepPx, setTrackTransform],
  );

  const jumpToFeature = useCallback(
    (targetIndex: number) => {
      if (count <= 1) return;
      lastManualAtRef.current = Date.now();
      clearPendingFinish();
      isAnimatingRef.current = false;
      setTrackTransform(0, false);

      const normalized = ((targetIndex % count) + count) % count;
      setOrder([
        ...SINGLE_STOP_FEATURES.slice(normalized),
        ...SINGLE_STOP_FEATURES.slice(0, normalized),
      ]);
    },
    [clearPendingFinish, count, setTrackTransform],
  );

  const promoteWarmAll = useCallback(() => {
    setWarmMode((prev) => (prev === "all" ? prev : "all"));
  }, []);

  // Mark already-cached images loaded immediately + progressively warm slides when near viewport
  useEffect(() => {
    const track = trackRef.current;
    if (track) {
      const imgs = track.querySelectorAll<HTMLImageElement>("img");
      imgs.forEach((img) => {
        if (img.complete && img.naturalWidth > 0) {
          img.parentElement?.setAttribute("data-loaded", "true");
        }
      });
    }

    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === "undefined") return;

    const scheduleAllWarm = () => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (idleWarmHandleRef.current !== null) return;
      if (typeof win.requestIdleCallback === "function") {
        idleWarmKindRef.current = "ric";
        idleWarmHandleRef.current = win.requestIdleCallback(
          () => {
            idleWarmHandleRef.current = null;
            setWarmMode("all");
          },
          { timeout: 900 },
        );
      } else {
        idleWarmKindRef.current = "timeout";
        idleWarmHandleRef.current = window.setTimeout(() => {
          idleWarmHandleRef.current = null;
          setWarmMode("all");
        }, 350);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setWarmMode((prev) => (prev === "idle" ? "nearby" : prev));
          scheduleAllWarm();
          observer.disconnect();
        }
      },
      { rootMargin: "1000px 0px" },
    );

    observer.observe(section);
    return () => {
      observer.disconnect();
      const win = window as Window & {
        cancelIdleCallback?: (id: number) => void;
      };
      if (idleWarmHandleRef.current !== null) {
        if (idleWarmKindRef.current === "ric" && typeof win.cancelIdleCallback === "function") {
          win.cancelIdleCallback(idleWarmHandleRef.current);
        } else {
          window.clearTimeout(idleWarmHandleRef.current);
        }
        idleWarmHandleRef.current = null;
        idleWarmKindRef.current = null;
      }
    };
  }, []);

  // Pre-decode warmed carousel bitmaps in RAM so mobile swipes never flash a blank card
  useEffect(() => {
    if (warmMode === "idle") return;
    const track = trackRef.current;
    if (!track) return;

    const imgs = Array.from(track.querySelectorAll<HTMLImageElement>("img"));
    const targets =
      warmMode === "all"
        ? imgs
        : imgs.filter((_, idx) => idx <= 4 || idx >= imgs.length - 2);

    targets.forEach((img) => {
      if (img.complete && img.naturalWidth > 0) {
        img.parentElement?.setAttribute("data-loaded", "true");
      }
      if (typeof img.decode === "function") {
        img
          .decode()
          .then(() => {
            img.parentElement?.setAttribute("data-loaded", "true");
          })
          .catch(() => {
            // Safe to ignore decode rejections on hidden/cancelled images
          });
      }
    });
  }, [warmMode]);

  // Clean up any pending animation timer on unmount
  useEffect(() => {
    return () => {
      clearPendingFinish();
    };
  }, [clearPendingFinish]);

  // Auto-slide smoothly 1 card at a time (pauses on hover, drag, focus, hidden tab, or reduced motion)
  useEffect(() => {
    if (isPaused || isDragging || count <= 1 || isReducedMotion()) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastManualAtRef.current < AUTO_SLIDE_INTERVAL_MS) return;
      stepNext(false);
    }, AUTO_SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [count, isDragging, isPaused, stepNext]);

  // Mouse click-and-drag + touch swipe handlers
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    promoteWarmAll();
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (isAnimatingRef.current) return;

    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      deltaX: 0,
      lockedHorizontal: event.pointerType === "mouse",
      moved: false,
    };
    suppressClickRef.current = false;
    lastManualAtRef.current = Date.now();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    // On touch devices, only hijack once user clearly swipes horizontally
    if (!drag.lockedHorizontal) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        drag.active = false;
        return;
      }
      if (Math.abs(dx) > 8) {
        drag.lockedHorizontal = true;
      } else {
        return;
      }
    }

    drag.deltaX = dx;
    if (!drag.moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
      drag.moved = true;
      setIsDragging(true);
    }

    if (drag.moved) {
      // Gentle resistance when dragging right (before wrapping tail card)
      const visualOffset = dx > 0 ? Math.min(dx * 0.45, 90) : dx;
      setTrackTransform(visualOffset, false);
    }
  };

  const finishDrag = useCallback(() => {
    const drag = dragRef.current;
    if (!drag.active) return;

    const { moved, deltaX } = drag;
    drag.active = false;
    suppressClickRef.current = moved;
    setIsDragging(false);

    if (!moved) return;

    if (deltaX <= -SWIPE_COMMIT_PX) {
      stepNext(true);
    } else if (deltaX >= SWIPE_COMMIT_PX) {
      stepPrev(true);
    } else {
      setTrackTransform(0, true);
    }
  }, [setTrackTransform, stepNext, stepPrev]);

  const handleClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  // Horizontal trackpad / mouse-wheel swipe support (vertical scroll passes through untouched)
  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || Math.abs(event.deltaX) < 18) {
      return;
    }
    const now = Date.now();
    if (now - lastWheelAtRef.current < WHEEL_COOLDOWN_MS) return;
    lastWheelAtRef.current = now;
    if (event.deltaX > 0) {
      stepNext(true);
    } else {
      stepPrev(true);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      stepNext(true);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepPrev(true);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="features-carousel"
      aria-labelledby="carousel-heading"
      data-warm-mode={warmMode}
      onKeyDown={handleKeyDown}
      className="bg-[#2f1c6a] py-16 text-white dark:border-y dark:border-[#3D2C7A] sm:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        {/* Centered Header */}
        <div
          className="snx-stagger-cinema mx-auto max-w-2xl text-center"
          style={{ "--snx-stagger-step": "90ms" } as React.CSSProperties}
        >
          <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-[#EEE8FF]">
            Single Stop Solution
          </span>
          <h2
            id="carousel-heading"
            className="mt-4 text-[clamp(1.9rem,3.5vw,3rem)] font-bold leading-[1.1] tracking-[-0.025em] text-white"
          >
            Comprehensive Features for Modern Schools
          </h2>
          <p className="mt-3 text-base text-[#D4CDF0]">
            Click any card below to open its full walkthrough, daily workflow, and
            answers.
          </p>
        </div>

        {/* Viewport clips off-screen cards cleanly; track holds ONLY the 17 unique cards (ZERO duplicates!) */}
        <div
          role="region"
          aria-roledescription="carousel"
          aria-label="ScholoNix feature cards"
          data-active-index={safeActiveIndex}
          className={`mt-10 overflow-hidden touch-pan-y ${
            isDragging ? "cursor-grabbing select-none" : "cursor-grab"
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onClickCapture={handleClickCapture}
          onWheel={handleWheel}
          onMouseEnter={() => {
            promoteWarmAll();
            setIsPaused(true);
          }}
          onMouseLeave={() => {
            finishDrag();
            setIsPaused(false);
          }}
          onFocusCapture={() => {
            promoteWarmAll();
            setIsPaused(true);
          }}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setIsPaused(false);
            }
          }}
        >
          <div
            ref={trackRef}
            className="flex gap-6 will-change-transform"
            style={{ transform: "translate3d(0px, 0, 0)" }}
          >
            {order.map((feat, posIndex) => {
              const isVisible = posIndex < VISIBLE_DESKTOP_CARDS;
              const isPriorityWindow = posIndex <= 4 || posIndex >= count - 2;
              const shouldEagerLoad =
                warmMode === "all" || (warmMode === "nearby" && isPriorityWindow);
              return (
                <article
                  key={feat.slug}
                  className="w-full shrink-0 md:w-[calc((100%-48px)/3)]"
                >
                  <Link
                    href={`/features/${feat.slug}` as Route}
                    draggable={false}
                    tabIndex={isVisible ? undefined : -1}
                    className="group block rounded-[22px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD] focus-visible:ring-offset-4 focus-visible:ring-offset-[#2f1c6a]"
                  >
                    {/* Optimized AVIF/WebP Illustration Header with progressive warming & shimmer */}
                    <div className="snx-img-skeleton relative aspect-[960/834] w-full overflow-hidden rounded-[22px] bg-[#4C2BB8] shadow-[0_16px_38px_rgba(9,6,24,0.34)] ring-1 ring-white/15 transition-colors duration-200 group-hover:ring-white/35">
                      <Image
                        src={feat.image}
                        alt={feat.imageAlt}
                        width={960}
                        height={834}
                        quality={72}
                        loading={shouldEagerLoad ? "eager" : "lazy"}
                        decoding={warmMode !== "idle" && isPriorityWindow ? "sync" : "async"}
                        fetchPriority={
                          warmMode === "all" && !isPriorityWindow ? "low" : undefined
                        }
                        draggable={false}
                        sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 767px) 540px, (max-width: 1023px) 32vw, 395px"
                        onLoad={(e) => {
                          e.currentTarget.parentElement?.setAttribute("data-loaded", "true");
                        }}
                        onError={(e) => {
                          e.currentTarget.parentElement?.setAttribute("data-loaded", "true");
                        }}
                        className="relative z-[1] h-full w-full object-cover"
                      />
                      {/* Hover-reveal round white arrow button */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-3.5 right-3.5 z-[2] flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#2f1c6a] opacity-0 shadow-[0_10px_26px_rgba(9,6,24,0.38)] ring-1 ring-white/80 transition-opacity duration-200 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none dark:bg-[#F8FAFF] dark:text-[#2f1c6a]"
                      >
                        <ArrowRight
                          className="h-5 w-5"
                          strokeWidth={2.25}
                          aria-hidden="true"
                        />
                      </span>
                    </div>

                    {/* Title + 2-Line Human Summary */}
                    <h3 className="mt-4 text-lg font-bold leading-snug text-white transition-colors group-hover:text-[#C4B5FD]">
                      {feat.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#CFC8EC]">
                      {feat.shortDesc}
                    </p>
                  </Link>
                </article>
              );
            })}
          </div>
        </div>

        {/* Minimal per-card progress indicator dots */}
        <div
          className="mt-8 flex flex-wrap items-center justify-center gap-1.5"
          aria-label="Feature cards"
        >
          {SINGLE_STOP_FEATURES.map((feat, idx) => {
            const isCurrent = idx === safeActiveIndex;
            return (
              <button
                key={feat.slug}
                type="button"
                onClick={() => jumpToFeature(idx)}
                aria-label={`Show ${feat.title} (${idx + 1} of ${count})`}
                aria-current={isCurrent ? "true" : undefined}
                className={`snx-tap h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD] ${
                  isCurrent
                    ? "w-6 bg-white"
                    : "w-1.5 bg-white/35 hover:bg-white/60"
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
