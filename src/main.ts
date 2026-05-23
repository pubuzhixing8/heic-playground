import "./style.css";

type HeifImage = {
  get_width(): number;
  get_height(): number;
  display(
    imageData: ImageData,
    cb: (displayData?: ImageData | null) => void
  ): void;
};

type LibHeif = {
  HeifDecoder: new () => { decode(data: Uint8Array): HeifImage[] };
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {}
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

async function loadLibHeif(): Promise<LibHeif> {
  const mod: any = await import("libheif-js/wasm-bundle");
  return (mod?.default ?? mod) as LibHeif;
}

async function decodeToCanvas(image: HeifImage, canvas: HTMLCanvasElement) {
  const width = image.get_width();
  const height = image.get_height();

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context not available");

  const imageData = ctx.createImageData(width, height);
  await new Promise<void>((resolve, reject) => {
    image.display(imageData, (displayData) => {
      if (!displayData) return reject(new Error("HEIF processing error"));
      resolve();
    });
  });
  ctx.putImageData(imageData, 0, 0);
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (!b) return reject(new Error("Failed to export image"));
        resolve(b);
      },
      type,
      quality
    );
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function main() {
  const app = document.querySelector<HTMLDivElement>("#app");
  if (!app) throw new Error("#app not found");

  const title = el("h1");
  title.textContent = "HEIC 浏览器渲染 demo (libheif-js)";

  const fileInput = el("input", { type: "file", accept: ".heic,.heif,image/heic,image/heif" });

  const indexSelect = el("select");
  indexSelect.disabled = true;

  const info = el("div", { class: "muted" });
  info.textContent = "选择一个 .heic/.heif 文件";

  const decodeBtn = el("button");
  decodeBtn.textContent = "解码并渲染";
  decodeBtn.disabled = true;

  const exportPngBtn = el("button");
  exportPngBtn.textContent = "导出 PNG";
  exportPngBtn.disabled = true;

  const exportJpegBtn = el("button");
  exportJpegBtn.textContent = "导出 JPEG";
  exportJpegBtn.disabled = true;

  const canvas = el("canvas");

  const panel = el("div", { class: "panel" });
  const row1 = el("div", { class: "row" });
  row1.append(fileInput, indexSelect, decodeBtn);
  const row2 = el("div", { class: "row" });
  row2.append(exportPngBtn, exportJpegBtn);
  panel.append(row1, row2, info);

  const root = el("div", { class: "app" });
  root.append(title, panel, canvas);
  app.append(root);

  const libheif = await loadLibHeif();
  const decoder = new libheif.HeifDecoder();

  let images: HeifImage[] = [];

  async function refresh() {
    const file = fileInput.files?.[0];
    decodeBtn.disabled = !file;
    if (!file) {
      indexSelect.disabled = true;
      exportPngBtn.disabled = true;
      exportJpegBtn.disabled = true;
      images = [];
      info.textContent = "选择一个 .heic/.heif 文件";
      return;
    }

    const ab = await file.arrayBuffer();
    images = decoder.decode(new Uint8Array(ab));
    indexSelect.replaceChildren();
    for (let i = 0; i < images.length; i++) {
      const opt = el("option");
      opt.value = String(i);
      opt.textContent = `image[${i}]`;
      indexSelect.append(opt);
    }
    indexSelect.disabled = images.length <= 1;
    info.textContent = `${file.name} | images=${images.length}`;
    exportPngBtn.disabled = true;
    exportJpegBtn.disabled = true;
  }

  fileInput.addEventListener("change", () => void refresh());

  decodeBtn.addEventListener("click", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    decodeBtn.disabled = true;
    try {
      const idx = Number(indexSelect.value || 0);
      const image = images[idx];
      if (!image) throw new Error("No image found");
      await decodeToCanvas(image, canvas);
      info.textContent = `${file.name} | images=${images.length} | rendered=${idx} | ${canvas.width}x${canvas.height}`;
      exportPngBtn.disabled = false;
      exportJpegBtn.disabled = false;
    } catch (e: any) {
      info.textContent = String(e?.message ?? e);
      exportPngBtn.disabled = true;
      exportJpegBtn.disabled = true;
    } finally {
      decodeBtn.disabled = false;
    }
  });

  exportPngBtn.addEventListener("click", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const blob = await canvasToBlob(canvas, "image/png");
    downloadBlob(blob, file.name.replace(/\.(heic|heif)$/i, "") + ".png");
  });

  exportJpegBtn.addEventListener("click", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
    downloadBlob(blob, file.name.replace(/\.(heic|heif)$/i, "") + ".jpg");
  });
}

main();
