/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_GRADLE_VERSION = "9.4.1";

/**
 * Expo Config Plugin that pins the generated Android Gradle Wrapper
 * (`android/gradle/wrapper/gradle-wrapper.properties`) to the Kotlin-2.2-compatible
 * Gradle release matching `@react-native/gradle-plugin` (`agp 9.2.1`, `kotlin 2.2.0`).
 * (Gradle 9.9.4 bundles Kotlin 2.4.21 / metadata 2.4.0, which breaks RN's settings-plugin
 * Kotlin 2.2.0 compiler with "expected version is 2.2.0".)
 *
 * @param {import("@expo/config-plugins").ExpoConfig} config
 * @param {{ version?: string }} [props]
 */
function withGradleWrapperVersion(config, props = {}) {
  const { withDangerousMod } = require(
    require.resolve("expo/config-plugins", {
      paths: [process.cwd(), __dirname],
    }),
  );

  const rawVersion = typeof props.version === "string" ? props.version.trim() : "";
  const gradleVersion = rawVersion || DEFAULT_GRADLE_VERSION;
  const distributionUrl = `https\\://services.gradle.org/distributions/gradle-${gradleVersion}-bin.zip`;

  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const wrapperPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        "gradle",
        "wrapper",
        "gradle-wrapper.properties",
      );

      if (!fs.existsSync(wrapperPath)) {
        return modConfig;
      }

      let content = fs.readFileSync(wrapperPath, "utf8");
      const nextUrlLine = `distributionUrl=${distributionUrl}`;

      if (/^distributionUrl=.*$/m.test(content)) {
        const previousLine = content.match(/^distributionUrl=.*$/m)?.[0];
        content = content.replace(/^distributionUrl=.*$/m, nextUrlLine);
        if (previousLine && previousLine !== nextUrlLine) {
          // Remove stale checksum if wrapper URL changed so Gradle doesn't reject the new archive.
          content = content.replace(/^distributionSha256Sum=.*\r?\n?/m, "");
        }
      } else {
        const suffix = content.endsWith("\n") ? "" : "\n";
        content = `${content}${suffix}${nextUrlLine}\n`;
      }

      fs.writeFileSync(wrapperPath, content, "utf8");
      return modConfig;
    },
  ]);
}

module.exports = withGradleWrapperVersion;
