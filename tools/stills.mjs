// Renders still pictures of chosen frames for several shorts with one bundle and one browser.
// Usage: node tools/stills.mjs jobs.json
// jobs.json: [{"props": "build/x.stills.json", "frames": [{"frame": 45, "out": "content/.../visuals/l1.png"}]}]
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";

const jobs = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
for (const job of jobs) {
  const inputProps = JSON.parse(fs.readFileSync(job.props, "utf8"));
  const composition = await selectComposition({ serveUrl, id: "Short", inputProps });
  for (const f of job.frames) {
    fs.mkdirSync(path.dirname(f.out), { recursive: true });
    await renderStill({ composition, serveUrl, output: f.out, inputProps, frame: f.frame, imageFormat: "png" });
    console.log("still", f.out);
  }
}
