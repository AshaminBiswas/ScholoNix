import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

/**
 * Loads KEY=VALUE pairs from a local env file into process.env when unset.
 * Never logs raw credential values.
 */
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function redactDatabaseUrl(rawUrl) {
  if (!rawUrl) return "<unset>";
  try {
    const u = new URL(rawUrl);
    return `${u.protocol}//${u.hostname}${u.port ? `:${u.port}` : ""}${u.pathname}`;
  } catch {
    return "<invalid-url>";
  }
}

/**
 * Splits a multi-statement PostgreSQL script at top-level semicolons while preserving
 * single-quoted strings, double-quoted identifiers, comments, and $tag$...$tag$ blocks.
 * Executing top-level statements individually avoids Postgres implicit-transaction limits
 * on statements such as `ALTER TYPE ... ADD VALUE`.
 */
function splitSqlStatements(sql) {
  const statements = [];
  let current = "";
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;
  let dollarTag = null;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1] ?? "";

    if (inLineComment) {
      current += ch;
      if (ch === "\n") inLineComment = false;
      continue;
    }

    if (inBlockComment) {
      current += ch;
      if (ch === "*" && next === "/") {
        current += "/";
        i += 1;
        inBlockComment = false;
      }
      continue;
    }

    if (dollarTag !== null) {
      if (sql.startsWith(dollarTag, i)) {
        current += dollarTag;
        i += dollarTag.length - 1;
        dollarTag = null;
        continue;
      }
      current += ch;
      continue;
    }

    if (inSingleQuote) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += "'";
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (inDoubleQuote) {
      current += ch;
      if (ch === '"' && next === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (ch === "-" && next === "-") {
      inLineComment = true;
      current += "--";
      i += 1;
      continue;
    }

    if (ch === "/" && next === "*") {
      inBlockComment = true;
      current += "/*";
      i += 1;
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      continue;
    }

    if (ch === '"') {
      inDoubleQuote = true;
      current += ch;
      continue;
    }

    if (ch === "$") {
      const match = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i));
      if (match) {
        dollarTag = match[0];
        current += dollarTag;
        i += dollarTag.length - 1;
        continue;
      }
    }

    if (ch === ";") {
      const trimmed = current.trim();
      if (trimmed) {
        statements.push(trimmed);
      }
      current = "";
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) {
    statements.push(tail);
  }
  return statements;
}

function getMigrationDirs() {
  const migrationsRoot = path.resolve(process.cwd(), "prisma", "migrations");
  if (!fs.existsSync(migrationsRoot)) return [];
  return fs
    .readdirSync(migrationsRoot)
    .filter((entry) => {
      const full = path.join(migrationsRoot, entry);
      return (
        fs.statSync(full).isDirectory() &&
        fs.existsSync(path.join(full, "migration.sql"))
      );
    })
    .sort();
}

function runPrismaCli(args) {
  const prismaEntry = path.resolve(
    process.cwd(),
    "node_modules",
    "prisma",
    "build",
    "index.js"
  );
  if (!fs.existsSync(prismaEntry)) {
    throw new Error(
      "Prisma CLI entrypoint not found at node_modules/prisma/build/index.js. Run npm install first."
    );
  }
  execFileSync(process.execPath, [prismaEntry, ...args], {
    stdio: "inherit",
    env: process.env,
  });
}

function printUsage() {
  console.log(
    [
      "Usage:",
      "  npm run db:bootstrap",
      "  node scripts/bootstrap-postgres.mjs [--dry-run]",
      "",
      "Purpose:",
      "  Non-destructively provisions a fresh PostgreSQL / Neon DB database:",
      "  1. Enables uuid-ossp and pgcrypto extensions",
      "  2. Pushes base Prisma schema when tables do not exist yet",
      "  3. Applies all idempotent SQL migrations (67 RLS policies, BRIN indexes, archive partitions)",
      "  4. Marks migrations in _prisma_migrations so `prisma migrate deploy` stays clean",
    ].join("\n")
  );
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    printUsage();
    return;
  }
  const dryRun = argv.includes("--dry-run");

  loadEnvFile(path.resolve(process.cwd(), ".env.local"));
  loadEnvFile(path.resolve(process.cwd(), ".env"));

  const databaseUrl = process.env.DATABASE_URL?.trim();
  const directUrl = process.env.DIRECT_URL?.trim() || databaseUrl;

  if (!databaseUrl) {
    console.error(
      "DATABASE_URL is not set. Configure Neon/PostgreSQL DATABASE_URL and DIRECT_URL in .env.local or .env first."
    );
    process.exitCode = 1;
    return;
  }

  if (!process.env.DIRECT_URL?.trim()) {
    process.env.DIRECT_URL = databaseUrl;
    console.warn(
      "Warning: DIRECT_URL is not set; falling back to DATABASE_URL. For Neon DB, set DIRECT_URL to your unpooled endpoint for DDL/migrations."
    );
  }

  const migrationDirs = getMigrationDirs();
  console.log(`Target DATABASE_URL: ${redactDatabaseUrl(databaseUrl)}`);
  console.log(`Target DIRECT_URL:   ${redactDatabaseUrl(directUrl)}`);
  console.log(`Discovered Prisma SQL migrations: ${migrationDirs.length}`);

  const client = new Client({ connectionString: directUrl });
  await client.connect();

  try {
    const {
      rows: [state],
    } = await client.query(`
      SELECT
        to_regclass('public.schools') IS NOT NULL AS has_schools,
        to_regclass('public.attendance_entries_archive') IS NOT NULL AS has_archive_partitions,
        to_regclass('public._prisma_migrations') IS NOT NULL AS has_prisma_migrations
    `);

    const appliedSet = new Set();
    if (state.has_prisma_migrations) {
      const { rows } = await client.query(
        `SELECT migration_name FROM "public"."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
      );
      for (const row of rows) {
        appliedSet.add(row.migration_name);
      }
    }

    const pendingDirs = migrationDirs.filter((dir) => !appliedSet.has(dir));

    if (dryRun) {
      console.log(
        JSON.stringify(
          {
            dryRun: true,
            hasSchoolsTable: state.has_schools,
            hasArchivePartitions: state.has_archive_partitions,
            hasPrismaMigrationsTable: state.has_prisma_migrations,
            alreadyRecordedMigrations: appliedSet.size,
            pendingSqlMigrations: pendingDirs.length,
          },
          null,
          2
        )
      );
      return;
    }

    console.log("1/4 Ensuring required PostgreSQL extensions (uuid-ossp, pgcrypto)...");
    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
    await client.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto";`);

    if (!state.has_schools) {
      console.log("2/4 Fresh database detected — pushing base schema with `prisma db push --skip-generate`...");
      runPrismaCli(["db", "push", "--skip-generate"]);
    } else {
      console.log("2/4 Base tables already present — skipping `prisma db push` to preserve partition/RLS objects.");
    }

    console.log(
      `3/4 Applying ${migrationDirs.length} idempotent SQL migrations (RLS policies, BRIN indexes, archive partitions)...`
    );
    for (const dir of migrationDirs) {
      if (appliedSet.has(dir)) continue;
      const sqlPath = path.resolve(
        process.cwd(),
        "prisma",
        "migrations",
        dir,
        "migration.sql"
      );
      const sql = fs.readFileSync(sqlPath, "utf8");
      const statements = splitSqlStatements(sql);
      for (let idx = 0; idx < statements.length; idx += 1) {
        try {
          await client.query(statements[idx]);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          throw new Error(
            `Migration ${dir} failed at statement ${idx + 1}/${statements.length}: ${msg}`
          );
        }
      }
    }

    console.log(
      `4/4 Recording ${pendingDirs.length} migration(s) in _prisma_migrations...`
    );
    for (const dir of pendingDirs) {
      runPrismaCli(["migrate", "resolve", "--applied", dir]);
    }

    const {
      rows: [summary],
    } = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM pg_tables WHERE schemaname = 'public') AS tables_count,
        (SELECT COUNT(*)::int FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e') AS enums_count,
        (SELECT COUNT(*)::int FROM pg_policies WHERE schemaname = 'public') AS policies_count
    `);

    console.log("Database bootstrap complete:", summary);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  const message =
    error instanceof Error ? error.message : "Unexpected database bootstrap error.";
  console.error(`Database bootstrap failed: ${message}`);
  process.exitCode = 1;
});
