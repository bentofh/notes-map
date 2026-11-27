import esbuild from "esbuild";
import process from "process";
import { builtinModules as builtins } from "node:module";

const prod = process.argv[2] === "production";

const common = {
  bundle: true,
  target: "es2022",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  logLevel: "info",
  external: ["obsidian", "electron", ...builtins],
  format: "cjs",
  entryPoints: ["src/main.ts"],
  outfile: "main.js",
};

const ctx = await esbuild.context(common);

if (prod) {
  await ctx.rebuild();
  process.exit(0);
} else {
  await ctx.watch();
}
