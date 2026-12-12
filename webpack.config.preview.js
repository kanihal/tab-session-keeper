const path = require("path");
const development = require("./webpack.config.dev")[0];
const HtmlWebpackPlugin = require("html-webpack-plugin");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const { getMiniCssExtractPlugin, getBufferPlugin } = require("./webpack.utils");

module.exports = {
  ...development,
  devtool: false,
  output: { path: path.resolve(__dirname, "dev/preview"), filename: "[name]/[name].js" },
  plugins: [
    ...getMiniCssExtractPlugin(),
    ...getBufferPlugin(),
    new HtmlWebpackPlugin({ template: "src/popup/index.html", filename: "popup/index.html" }),
    new CopyWebpackPlugin({ patterns: [{ from: "src/icons", to: "icons" }] })
  ],
  entry: { popup: path.resolve(__dirname, "tests/preview/index.js") },
  resolve: {
    ...development.resolve,
    alias: {
      ...development.resolve.alias,
      "webextension-polyfill$": path.resolve(__dirname, "tests/fixtures/browser.js")
    }
  }
};
