---
name: scholonix-design-system
description: Canonical ScholoNix SaaS & Mobile color palette, typography, spacing, gradients, and component tokens. Always use these exact tokens for ScholoNix Web and Mobile UI work unless explicitly instructed otherwise.
---

# ScholoNix Canonical Design System

## Colors

- **Primary Palette:** `#8B5CF6` (Primary), `#6D28D9` (Primary Dark), `#A78BFA` (Primary Light)
- **Accent & Semantic Colours:** `#10B981` (Success), `#0EA5E9` (Info), `#F59E08` (Warning), `#EF4444` (Danger)
- **Dark Mode Surfaces:** `#0B0F24` (Background canvas), `#111827` (Surface / sidebar & topbar), `#1E1B4B` (Card / Panel), `#2E2A69` (Border)
- **Dark Mode Text:** `#F8FAFC` (Primary Text), `#CBD5E1` (Secondary), `#94A3B8` (Muted), `#FFFFFF` (On Primary Dark)
- **Light Mode Surfaces (WCAG AA parity):** `#F8FAFC` (Background), `#FFFFFF` (Card / Panel), `#F1F5F9` (Sub-surface), `#E2E8F0` (Border), `#0F172A` (Primary Text), `#475569` (Secondary Text)
- **Gradients:**
  - Primary Gradient: `#7C3AED` → `#3B82F6`
  - Hero Gradient: `#4C1D95` → `#0EA5E9`

## Typography & Layout

- **Fonts:** Mulish (headings & KPI numerals), Instrument Sans (body & labels), Source Code Pro (codes & shortcuts) — or `Archivo` in `apps/campus-app`
- **Spacing:** 4px/8px grid (`4, 8, 12, 16, 20, 24`)
- **Radius:** `6px` (sm), `8px` (default), `10px` (md), `12px` (lg), `16px` (xl), `9999px` (full)
- **Motion:** `150ms ease-out` (state changes), `250ms cubic-bezier(0.2, 0, 0, 1)` (surface enter), respecting `prefers-reduced-motion`.
