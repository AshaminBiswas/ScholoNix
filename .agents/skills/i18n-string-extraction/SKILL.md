---
name: i18n-string-extraction
description: Audit UI components and validation/notification messages to extract hardcoded strings into typed i18n translation namespaces with RTL-safe formatting.
---

# i18n String Extraction

Use this skill when internationalizing existing or newly created web and mobile components.

## Procedure
1. **Identify Raw User-Facing Strings**
   - Scan headings, labels, placeholders, empty states, status badges, toast/error messages, and email/SMS templates.
   - Keep code identifiers, API enum codes, and ARIA/test technical attributes decoupled from display text.
2. **Extract to Typed Namespaces**
   - Group keys by domain namespace (`common`, `academics`, `schoolEvents`, `fees`, `transport`, `auth`).
   - Use ICU pluralization/interpolation (`{count, plural, one {# student} other {# students}}`) instead of string concatenation.
   - Update `en`, `hi`, and `ar` locale dictionaries simultaneously.
3. **Ensure Locale & RTL Formatting**
   - Format dates, times, and numbers with the tenant's `timezone` and `locale`, and format money via minor-unit helpers + `currencyCode`.
   - Replace physical directional classes (`ml-*`, `mr-*`, `pl-*`, `pr-*`) with logical equivalents (`ms-*`, `me-*`, `ps-*`, `pe-*`).
