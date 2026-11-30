import fs from "node:fs";
import path from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Loads KEY=VALUE pairs from a local env file into process.env when unset.
 * Matches the project's existing platform admin CLI convention without logging secrets.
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

/**
 * Parses CLI arguments (--email=..., --confirm, --help).
 */
function parseArgs(argv) {
  const args = {
    email: "",
    confirm: false,
    help: false,
  };

  for (const token of argv) {
    if (token === "--confirm") {
      args.confirm = true;
    } else if (token === "--help" || token === "-h") {
      args.help = true;
    } else if (token.startsWith("--email=")) {
      args.email = token.slice("--email=".length).trim();
    }
  }

  return args;
}

function printUsage() {
  console.log(
    [
      "Usage:",
      '  node scripts/reset-platform-admin-mfa.mjs --email="admin@example.com" --confirm',
      "",
      "Purpose:",
      "  Resets TOTP secret, backup recovery codes, passkeys, and active sessions",
      "  for a locked-out platform admin when AUTH_SECRET changed and backup codes",
      "  are unavailable. On the next login, the admin will sign in with their",
      "  password and re-enroll 2FA encrypted under the current AUTH_SECRET.",
    ].join("\n")
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printUsage();
    return;
  }

  const email = args.email.trim().toLowerCase();
  if (!email) {
    console.error("Missing required --email argument.");
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (!args.confirm) {
    console.error(
      "Refusing to reset MFA without explicit --confirm flag."
    );
    printUsage();
    process.exitCode = 1;
    return;
  }

  loadEnvFile(path.resolve(process.cwd(), ".env.local"));
  loadEnvFile(path.resolve(process.cwd(), ".env"));

  if (!process.env.DATABASE_URL) {
    console.error(
      "DATABASE_URL is not set. Configure .env.local, .env, or environment variables before running this script."
    );
    process.exitCode = 1;
    return;
  }

  const prisma = new PrismaClient();

  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;

      const admin = await tx.platformAdmin.findUnique({
        where: { email },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          twoFactorEnabled: true,
        },
      });

      if (!admin) {
        throw new Error(`No platform admin account found for ${email}.`);
      }

      const deletedPasskeys = await tx.platformAdminPasskey.deleteMany({
        where: { adminId: admin.id },
      });

      const revokedSessions = await tx.platformAdminSession.updateMany({
        where: { adminId: admin.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.platformAdmin.update({
        where: { id: admin.id },
        data: {
          twoFactorEnabled: false,
          totpSecretEnc: null,
          recoveryCodeHashes: Prisma.DbNull,
        },
      });

      return {
        admin,
        deletedPasskeys: deletedPasskeys.count,
        revokedSessions: revokedSessions.count,
      };
    });

    console.log(
      [
        `MFA reset complete for ${result.admin.email} (${result.admin.role}, status=${result.admin.status}).`,
        `- TOTP secret and backup recovery codes cleared`,
        `- Passkeys removed: ${result.deletedPasskeys}`,
        `- Active sessions revoked: ${result.revokedSessions}`,
        "Next step: Sign in to the platform admin panel with your password and complete fresh 2FA setup.",
      ].join("\n")
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  const message =
    error instanceof Error ? error.message : "Unexpected error resetting MFA.";
  console.error(`Failed to reset platform admin MFA: ${message}`);
  process.exitCode = 1;
});
