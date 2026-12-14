"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCircle2, Megaphone, Sparkles } from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";

interface PreviewNotice {
  id: string;
  title: string;
  category: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  publishDate: string;
  isPinned?: boolean;
}

interface SchoolShellNotificationsPopoverProps {
  schoolSlug: string;
  initialNoticeCount: number;
}

const PRIORITY_PILL: Record<PreviewNotice["priority"], string> = {
  URGENT: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
  IMPORTANT:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
  NORMAL:
    "bg-[#F6F2FF] text-[#4666E5] border-[#E4D8FD] dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:border-[#3A2F6E]",
};

export function SchoolShellNotificationsPopover({
  schoolSlug,
  initialNoticeCount,
}: SchoolShellNotificationsPopoverProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [notices, setNotices] = useState<PreviewNotice[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(initialNoticeCount);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setUnreadCount(initialNoticeCount);
  }, [initialNoticeCount]);

  useEffect(() => {
    if (!open) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  const handleToggle = async () => {
    const nextOpen = !open;
    setOpen(nextOpen);

    if (nextOpen && !loadedOnce && typeof fetch === "function") {
      setLoading(true);
      try {
        const res = await fetch("/api/school/communications", { cache: "no-store" });
        if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
          const json = (await res.json()) as {
            workspace?: {
              notices?: PreviewNotice[];
              summary?: { unreadNotifications?: number };
            };
          };
          const list = Array.isArray(json?.workspace?.notices)
            ? json.workspace!.notices.slice(0, 4)
            : [];
          setNotices(list);
          if (typeof json?.workspace?.summary?.unreadNotifications === "number") {
            setUnreadCount(json.workspace.summary.unreadNotifications);
          }
        }
      } catch {
        // Offline or unit-test fallback: keep badge count without interrupting UX
      } finally {
        setLoadedOnce(true);
        setLoading(false);
      }
    }
  };

  const communicationsHref = buildSchoolRoute(schoolSlug, "communications");

  return (
    <div ref={wrapRef} className="relative">
      <button
        id="notifications-dropdown-btn"
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-controls="notifications-popover"
        aria-label="View notifications"
        className={`relative flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] ${
          open
            ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#1FA2FF] dark:bg-[#1D1538] dark:text-[#DDD4FF]"
            : "border-[#E2E8F0]/90 bg-white/85 text-[#475569] hover:bg-[#F6F2FF] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#161A36]/85 dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF] dark:hover:bg-[#231D4B] dark:hover:text-[#D9CEFF]"
        }`}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-white dark:ring-[#0E1026]">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="notifications-popover"
          role="dialog"
          aria-modal="true"
          aria-label="School notifications"
          className="absolute right-0 mt-2.5 w-80 sm:w-96 rounded-[18px] border border-[#E2E8F0]/95 surface-glass-chrome p-3 shadow-[0_20px_48px_rgba(15,23,42,0.18)] z-50 dark:border-[#334155] dark:shadow-[0_22px_50px_rgba(2,6,23,0.65)]"
        >
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5 px-1 dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Notifications &amp; Circulars
              </span>
            </div>
            <span className="rounded-full bg-[#F3F5FC] px-2 py-0.5 text-[10px] font-bold text-[#475569] dark:bg-[#162036] dark:text-[#B5BCEA]">
              {unreadCount > 0 ? `${unreadCount} active` : "All caught up"}
            </span>
          </div>

          <div className="py-2 space-y-1.5 max-h-72 overflow-y-auto school-menu-scrollbar">
            {loading ? (
              <div className="space-y-2 py-2 px-1">
                <div className="h-11 rounded-xl bg-[#F3F5FC] animate-pulse dark:bg-[#1A1F3F]" />
                <div className="h-11 rounded-xl bg-[#F3F5FC] animate-pulse dark:bg-[#1A1F3F]" />
              </div>
            ) : notices.length > 0 ? (
              notices.map((notice) => (
                <Link
                  key={notice.id}
                  href={communicationsHref}
                  onClick={() => setOpen(false)}
                  className="block rounded-[12px] border border-[#E6EAF8] bg-white/80 p-2.5 transition hover:border-[#7A38E5] hover:bg-[#F6F2FF] dark:border-[#1E293B] dark:bg-[#121633]/85 dark:hover:border-[#1FA2FF] dark:hover:bg-[#1B1F44]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9px] font-extrabold ${
                        PRIORITY_PILL[notice.priority] ?? PRIORITY_PILL.NORMAL
                      }`}
                    >
                      {notice.priority}
                    </span>
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {notice.publishDate}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-[#0F172A] line-clamp-1 dark:text-[#F8FAFC]">
                    {notice.title}
                  </p>
                </Link>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F6F2FF]/80 py-4 px-3 text-center dark:border-[#334155] dark:bg-[#0B1222]/80">
                <CheckCircle2 className="h-5 w-5 text-emerald-500 dark:text-emerald-400" aria-hidden="true" />
                <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {unreadCount > 0
                    ? `${unreadCount} unread school announcement${unreadCount === 1 ? "" : "s"}`
                    : "No new notifications"}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Visit Notices &amp; Circulars to publish or review updates.
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-[#E2E8F0] pt-2 dark:border-[#1E293B]">
            <Link
              href={communicationsHref}
              onClick={() => setOpen(false)}
              className="flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#F4EEFE] to-[#EFFAFF] px-3 py-2 text-[11px] font-extrabold text-[#4666E5] transition hover:brightness-95 dark:from-[#1D1538] dark:to-[#0A2236] dark:text-[#D9CEFF]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Notice Board &amp; History</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
