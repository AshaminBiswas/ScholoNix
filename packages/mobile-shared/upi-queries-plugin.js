/* eslint-disable @typescript-eslint/no-require-imports */
const UPI_INTENT_SCHEMES = [
  "upi",
  "tez",
  "gpay",
  "phonepe",
  "paytmmp",
  "bhim",
  "credpay",
];

/**
 * Adds Android 11+ `<queries>` intent entries so React Native's Linking API
 * can discover and launch installed UPI apps (GPay, PhonePe, Paytm, BHIM).
 *
 * @param {import("@expo/config-plugins").ExpoConfig} config
 */
module.exports = function withUpiIntentQueries(config) {
  const { withAndroidManifest } = require(
    require.resolve("expo/config-plugins", {
      paths: [process.cwd(), __dirname],
    }),
  );

  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    if (!manifest.queries) {
      manifest.queries = [{}];
    } else if (!Array.isArray(manifest.queries)) {
      manifest.queries = [manifest.queries];
    }

    const queriesBlock = manifest.queries[0] || (manifest.queries[0] = {});
    if (!Array.isArray(queriesBlock.intent)) {
      queriesBlock.intent = [];
    }

    for (const scheme of UPI_INTENT_SCHEMES) {
      const alreadyExists = queriesBlock.intent.some((entry) => {
        const dataList = Array.isArray(entry?.data) ? entry.data : [];
        return dataList.some((d) => d?.$?.["android:scheme"] === scheme);
      });
      if (!alreadyExists) {
        queriesBlock.intent.push({
          action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
          data: [{ $: { "android:scheme": scheme } }],
        });
      }
    }

    return mod;
  });
};
