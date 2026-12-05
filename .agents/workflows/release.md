---
description: Pre-release quality, security, typecheck, test, and secret-scan gate
---

# /release Workflow

1. **Secret & Hygiene Scan**
   ```powershell
   node scripts/scan-secrets.js
   ```
   Confirm `0` findings and zero tracked `.data/`, `.env`, or `*.tmp.*` files in `git status`.
2. **Lint & Typecheck**
   ```powershell
   npx eslint .
   npx tsc --noEmit
   ```
3. **Automated Test Suite**
   ```powershell
   npx vitest run tests/api tests/unit
   ```
4. **Prisma & Build Check (when releasing)**
   ```powershell
   npx prisma validate
   npm run build
   ```
5. Report exact command outputs (passing counts, skipped steps, and any failures) before deploying.
