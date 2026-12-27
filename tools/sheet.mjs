// Renders the frames tools/visuals.py asks for, three at a time, with one bundle and one browser.
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";
const jobs = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
const puppeteerInstance = await openBrowser("chrome");
const todo = [];
for (const job of jobs) {
  const inputProps = JSON.parse(fs.readFileSync(job.props, "utf8"));
  const composition = await selectComposition({ serveUrl, id: "Short", inputProps, puppeteerInstance });
  for (const f of job.frames) todo.push({ composition, inputProps, ...f });
}
await Promise.all([0, 1, 2].map(async () => {
  for (let j; (j = todo.shift()); )
    await renderStill({ composition: j.composition, serveUrl, output: j.out, inputProps: j.inputProps, frame: j.frame, imageFormat: "jpeg", jpegQuality: 80, scale: 0.35, puppeteerInstance });
}));
await puppeteerInstance.close({ silent: true });
process.exit(0);
