const fs = require("node:fs/promises");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { PNG } = require("pngjs");
const libheif = require("libheif-js/wasm-bundle");

let ffmpegStaticPath = "";
try {
  ffmpegStaticPath = require("ffmpeg-static");
} catch {}

function parseArgs(argv) {
  const out = {
    input: "",
    outDir: "output",
    fps: 10,
    video: "",
    mov: "",
    limit: 0,
    help: false,
    ffmpeg: "",
    stillSeconds: 3
  };

  const args = [...argv];
  while (args.length) {
    const a = args.shift();
    if (!a) break;

    if (a === "-h" || a === "--help") {
      out.help = true;
      continue;
    }

    if (a === "--out") {
      out.outDir = args.shift() || out.outDir;
      continue;
    }

    if (a === "--fps") {
      out.fps = Number(args.shift() || out.fps);
      continue;
    }

    if (a === "--video") {
      out.video = args.shift() || out.video;
      continue;
    }

    if (a === "--mov") {
      out.mov = args.shift() || out.mov;
      continue;
    }

    if (a === "--ffmpeg") {
      out.ffmpeg = args.shift() || out.ffmpeg;
      continue;
    }

    if (a === "--still-seconds") {
      out.stillSeconds = Number(args.shift() || out.stillSeconds);
      continue;
    }

    if (a === "--limit") {
      out.limit = Number(args.shift() || out.limit);
      continue;
    }

    if (!a.startsWith("-") && !out.input) {
      out.input = a;
      continue;
    }
  }

  return out;
}

function printHelp() {
  process.stdout.write(
    [
      "Usage:",
      "  node scripts/node-heic-demo.js <input.heic> [--out output] [--limit 0] [--fps 10] [--video out.mp4] [--mov live.mov] [--still-seconds 3] [--ffmpeg /path/to/ffmpeg]",
      "",
      "Examples:",
      "  node scripts/node-heic-demo.js ./demo.heic --out ./output",
      "  node scripts/node-heic-demo.js ./burst.heic --out ./output --video ./output/out.mp4 --fps 12",
      ""
    ].join("\n")
  );
}

async function decodeHeicToPngFrames(inputPath, framesDir, limit) {
  const file = await fs.readFile(inputPath);
  const decoder = new libheif.HeifDecoder();
  const images = decoder.decode(file);
  if (!images.length) throw new Error("No images found in HEIC");

  await fs.mkdir(framesDir, { recursive: true });

  const count = limit > 0 ? Math.min(limit, images.length) : images.length;
  for (let i = 0; i < count; i++) {
    const image = images[i];
    const width = image.get_width();
    const height = image.get_height();

    const imageData = await new Promise((resolve, reject) => {
      image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (displayData) => {
        if (!displayData) return reject(new Error("HEIF processing error"));
        resolve(displayData);
      });
    });

    const png = new PNG({ width: imageData.width, height: imageData.height });
    png.data = Buffer.from(imageData.data);
    const pngBuffer = PNG.sync.write(png);

    const filename = `frame-${String(i).padStart(4, "0")}.png`;
    await fs.writeFile(path.join(framesDir, filename), pngBuffer);
  }

  return { frames: count, width: images[0].get_width(), height: images[0].get_height() };
}

function tryMakeVideo({ framesDir, fps, outPath, ffmpegPath, frames, stillSeconds }) {
  const inputPattern = path.join(framesDir, "frame-%04d.png");
  const bin = ffmpegPath || process.env.FFMPEG_PATH || ffmpegStaticPath || "ffmpeg";
  const frame0 = path.join(framesDir, "frame-0000.png");
  const ffArgs =
    frames <= 1
      ? [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-loop",
          "1",
          "-framerate",
          String(fps),
          "-i",
          frame0,
          "-t",
          String(stillSeconds),
          "-c:v",
          "libx264",
          "-pix_fmt",
          "yuv420p",
          outPath
        ]
      : [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-start_number",
          "0",
          "-framerate",
          String(fps),
          "-i",
          inputPattern,
          "-c:v",
          "libx264",
          "-pix_fmt",
          "yuv420p",
          outPath
        ];

  const result = spawnSync(bin, ffArgs, { stdio: "inherit" });

  if (result.error) {
    if (result.error && result.error.code === "ENOENT") {
      throw new Error(
        [
          `ffmpeg not found: ${bin}`,
          "Provide it via one of the ways below:",
          "  1) Set env FFMPEG_PATH=/absolute/path/to/ffmpeg",
          "  2) Pass --ffmpeg /absolute/path/to/ffmpeg",
          "  3) Install system ffmpeg (Homebrew/MacPorts/Conda, etc.)",
          "Or omit --video to only export PNG frames."
        ].join("\n")
      );
    }
    throw result.error;
  }
  if (typeof result.status === "number" && result.status !== 0) {
    throw new Error(`ffmpeg failed with exit code ${result.status}`);
  }
}

async function findLiveMovForHeic(inputPath) {
  const parsed = path.parse(inputPath);
  const base = path.join(parsed.dir, parsed.name);
  const candidates = [`${base}.MOV`, `${base}.mov`];
  for (const c of candidates) {
    try {
      await fs.access(c);
      return c;
    } catch {}
  }
  return "";
}

function transcodeMovToMp4({ movPath, outPath, ffmpegPath }) {
  const bin = ffmpegPath || process.env.FFMPEG_PATH || ffmpegStaticPath || "ffmpeg";
  const result = spawnSync(
    bin,
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      movPath,
      "-c:v",
      "libx264",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outPath
    ],
    { stdio: "inherit" }
  );

  if (result.error) {
    if (result.error && result.error.code === "ENOENT") {
      throw new Error(
        [
          `ffmpeg not found: ${bin}`,
          "Provide it via one of the ways below:",
          "  1) Set env FFMPEG_PATH=/absolute/path/to/ffmpeg",
          "  2) Pass --ffmpeg /absolute/path/to/ffmpeg",
          "  3) Install system ffmpeg (Homebrew/MacPorts/Conda, etc.)"
        ].join("\n")
      );
    }
    throw result.error;
  }
  if (typeof result.status === "number" && result.status !== 0) {
    throw new Error(`ffmpeg failed with exit code ${result.status}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.input) {
    printHelp();
    process.exit(args.help ? 0 : 1);
  }

  const inputPath = path.resolve(process.cwd(), args.input);
  const outDir = path.resolve(process.cwd(), args.outDir);
  const framesDir = path.join(outDir, "frames");

  const meta = await decodeHeicToPngFrames(inputPath, framesDir, args.limit);

  process.stdout.write(
    [
      "",
      `input: ${inputPath}`,
      `frames: ${meta.frames}`,
      `size: ${meta.width}x${meta.height}`,
      `framesDir: ${framesDir}`,
      ""
    ].join("\n")
  );

  if (args.video) {
    const videoPath = path.resolve(process.cwd(), args.video);
    await fs.mkdir(path.dirname(videoPath), { recursive: true });
    const movPath = args.mov ? path.resolve(process.cwd(), args.mov) : await findLiveMovForHeic(inputPath);
    if (movPath) {
      transcodeMovToMp4({ movPath, outPath: videoPath, ffmpegPath: args.ffmpeg });
      process.stdout.write(`mov: ${movPath}\n`);
    } else {
      tryMakeVideo({
        framesDir,
        fps: args.fps,
        outPath: videoPath,
        ffmpegPath: args.ffmpeg,
        frames: meta.frames,
        stillSeconds: args.stillSeconds
      });
    }
    process.stdout.write(`video: ${videoPath}\n`);
  }
}

main().catch((e) => {
  process.stderr.write(String(e?.stack || e) + "\n");
  process.exit(1);
});
