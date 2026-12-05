---
description: Internationalization (i18n), RTL layout, and Light/Dark WCAG 2.2 AA theming rules
---

# i18n, RTL & Light/Dark Theme Rules

1. **Internationalization & Localization**
   - Extract all user-facing UI strings, validation messages, and notification templates into typed translation namespaces (`en`, `hi`, `ar`); avoid hardcoded English copy in new components.
   - Format dates, times, numbers, and currencies using the tenant/user locale, IANA `timezone`, and `currencyCode`.
   - Use Tailwind CSS logical properties (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `text-end`) instead of physical `ml-`/`mr-`/`pl-`/`pr-` so RTL (`dir="rtl"`) renders cleanly.

2. **Light & Dark Mode Parity**
   - Every page, modal, table, chart, skeleton, and error state MUST support both Light and Dark mode using semantic tokens and `dark:` Tailwind variants.
   - Verify WCAG 2.2 AA contrast in both themes before marking UI work complete.
