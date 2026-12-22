const path = require("path");
const webpack = require("webpack");
const fs = require("fs");

const PACKAGE_JSON = path.resolve(__dirname, "package.json");

const isProduction = process.env.SOURCEMAP === "false";

class SourceMapScriptPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap("SourceMapScriptPlugin", (compilation) => {
      const stage = webpack.Compilation.PROCESS_ASSETS_STAGE_DEV_TOOLING + 1;
      compilation.hooks.processAssets.tap({ name: "SourceMapScriptPlugin", stage }, (assets) => {
        const map = this.getSourceMap(assets);
        if (!map) return;

        if (assets["index.js.map"]) compilation.deleteAsset("index.js.map");

        const { sources, mappings } = JSON.parse(map);
        const script = `window.__sourceMap = ${JSON.stringify({ hash: compilation.hash, sources, mappings })};`;
        compilation.emitAsset("index.map.js", new webpack.sources.RawSource(script));
      });
    });
  }

  getSourceMap(assets) {
    if (assets["index.js.map"]) return assets["index.js.map"].source().toString();

    const code = assets["index.js"]?.source().toString() ?? "";
    const prefix = "sourceMappingURL=data:application/json;charset=utf-8;base64,";
    const index = code.lastIndexOf(prefix);
    return index === -1 ? undefined : Buffer.from(code.slice(index + prefix.length), "base64").toString();
  }
}

module.exports = {
  mode: isProduction ? "production" : "development",
  devtool: isProduction ? "hidden-source-map" : "inline-source-map",
  entry: {
    main: "./src/ts/index.ts",
  },
  output: {
    path: path.resolve(__dirname, "./build"),
    filename: "index.js",
  },
  resolve: {
    extensions: [".ts", ".tsx", ".js"],
    modules: [
      path.join(__dirname, "./src/ts"),
      path.join(__dirname, "./node_modules"),
    ],
  },
  plugins: [
    new SourceMapScriptPlugin(),
    new webpack.DefinePlugin({
      __VERSION__: webpack.DefinePlugin.runtimeValue(
        () => JSON.stringify(JSON.parse(fs.readFileSync(PACKAGE_JSON, "utf8")).version),
        { fileDependencies: [PACKAGE_JSON] },
      ),
    }),
  ],
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        loader: "ts-loader",
        options: {
          experimentalWatchApi: true,
        },
      },
    ],
  },
};
