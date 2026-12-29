import commonjs from "@rollup/plugin-commonjs";
import resolve from "@rollup/plugin-node-resolve";
import typescript from "@rollup/plugin-typescript";

const isWatching = !!process.env.ROLLUP_WATCH;
const sdPlugin = "com.koszy.window-switcher.sdPlugin";

export default {
  input: "src/plugin.ts",
  output: {
    file: `${sdPlugin}/bin/plugin.js`,
    format: "es",
    sourcemap: isWatching,
    sourcemapPathTransform: (relativeSourcePath) =>
      relativeSourcePath.replace(/^\.\.\//, ""),
  },
  plugins: [
    resolve({
      browser: false,
      exportConditions: ["node"],
      preferBuiltins: true,
    }),
    typescript({
      mapRoot: isWatching ? "./" : undefined,
    }),
    commonjs(),
  ],
  external: (id) => id.startsWith("node:"),
};
