# heic-playground

两个 demo：

1) Browser：上传 HEIC/HEIF → libheif-js 解码 → Canvas 渲染 → 导出 PNG/JPEG

2) Node.js：解析 HEIC/HEIF → 导出多帧 PNG（burst / multi-image）→ 可选用 ffmpeg 合成 MP4

## 安装

```bash
npm install
```

## Demo 1：浏览器渲染 HEIC

```bash
npm run dev
```

然后打开终端输出的本地地址，选择 `.heic/.heif` 文件进行渲染与导出。

## Demo 2：Node.js 解析 HEIC 输出图片/视频

导出 PNG 帧到 `./output/frames`：

```bash
npm run demo:node -- ./path/to/input.heic --out ./output
```

限制最多导出 N 帧（用于 burst 很大时）：

```bash
npm run demo:node -- ./path/to/input.heic --out ./output --limit 30
```

合成 MP4（需要本机已安装 `ffmpeg`）：

```bash
npm run demo:node -- ./path/to/input.heic --out ./output --video ./output/out.mp4 --fps 12
```

Live Photo 说明：iPhone 的 Live Photo 通常是 “一张 HEIC + 一个同名 MOV” 两个文件配对；HEIC 本身大多只有 1 张图，所以 `frames: 1` 是正常的。拿到同名 MOV 后，可以用 `--mov` 让脚本转码 MOV 生成真正的动态视频：

```bash
npm run demo:node -- ./path/to/IMG_8481.HEIC --out ./output --video ./output/live.mp4 --mov ./path/to/IMG_8481.MOV
```

如果 MOV 和 HEIC 在同目录且同名（只扩展名不同），也可以不传 `--mov`，脚本会自动尝试查找 `xxx.MOV/xxx.mov`。

如果输入 HEIC 只有 1 张图（`frames: 1`），默认合成出来的视频也只有 1 帧。可以用 `--still-seconds` 让单帧视频有一个可观看的持续时间：

```bash
npm run demo:node -- ./path/to/input.heic --out ./output --video ./output/out.mp4 --fps 12 --still-seconds 3
```

如果提示 `spawnSync ffmpeg ENOENT` / `ffmpeg not found`，说明系统找不到 `ffmpeg`。

### 方案 A：系统安装 ffmpeg

macOS（Homebrew）：

```bash
brew install ffmpeg
```

如果你的 Homebrew 因为 macOS 版本识别失败而无法运行，可以用下面的“方案 B”。

### 方案 B：使用项目自带 ffmpeg-static（不依赖 Homebrew）

本项目依赖里带了 `ffmpeg-static`，脚本会自动优先使用它（如果系统没装 ffmpeg，一般也能直接合成 MP4）。

也可以显式指定 ffmpeg 路径：

```bash
FFMPEG_PATH=/absolute/path/to/ffmpeg npm run demo:node -- ./path/to/input.heic --out ./output --video ./output/out.mp4
```
