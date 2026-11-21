export default function (api) {
  const esm = api.caller((caller) => caller?.supportsStaticESM === true);
  return {
    presets: [['module:@react-native/babel-preset', {disableImportExportTransform: esm}]],
    overrides: [
      {
        test: /[/\\]cordis[/\\]lib[/\\]index\.js$/,
        plugins: ['@babel/plugin-transform-class-static-block'],
      },
    ],
  };
}
