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

module.exports = config;
