module.exports = function (api) {
  api.cache(true);
  return {
    // babel-preset-expo automatically adds react-native-worklets/plugin
    // (Reanimated 4) when react-native-worklets is installed — do NOT add it
    // manually here or it will be applied twice.
    presets: ["babel-preset-expo"],
  };
};
