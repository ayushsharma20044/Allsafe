const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config');

// Base config
const baseConfig = getDefaultConfig(__dirname);

// Your custom config (if any)
const customConfig = {
  // custom options here if needed
};

// Merge and wrap
const mergedConfig = mergeConfig(baseConfig, customConfig);

module.exports = wrapWithReanimatedMetroConfig(mergedConfig);