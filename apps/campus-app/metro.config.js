const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");
const mobileSharedPath = path.resolve(workspaceRoot, "packages/mobile-shared");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [mobileSharedPath];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];
config.resolver.extraNodeModules = {
  "@scholonix/mobile-shared": mobileSharedPath,
};

config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: false,
      inlineRequires: true,
    },
  }),
  minifierConfig: {
    ...config.transformer?.minifierConfig,
    compress: {
      drop_console: process.env.NODE_ENV === "production",
    },
  },
};

module.exports = config;
