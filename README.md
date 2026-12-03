# 记录一年的回忆 · 圣诞树相册版

把这一年想留住的照片，藏进一棵由星光汇成的圣诞树。开场时，星星旋转聚拢。点击一颗亮星，烟花散开，照片就像礼物一样打开。照片下方的「点亮下一颗」可以直接翻到下一张。

## 本地预览

准备 Node.js 22 或 24，解压后在终端进入技能包目录，运行：

```bash
cd assets/frontend-template
npm ci
npm run dev
```

打开终端显示的地址。右上角可以重播开场。点「开启手势」并允许摄像头后，张开手掌会让照片散成星空，握拳会让照片重新聚成圣诞树。也可以直接点「展开星空」或「聚成圣诞树」。手势在浏览器内处理，页面仅在主动开启时访问摄像头。发布为网页后，请用 HTTPS 访问来使用摄像头。

## 圣诞音乐

底部菜单有三首本地器乐《铃儿响叮当》《平安夜》《祝你圣诞快乐》，以及两首原唱：

- [《Christmas List》— Anson Seabra](https://www.youtube.com/watch?v=6mxfDARV9yw)
- [《All I Want for Christmas Is You》— Mariah Carey](https://www.youtube.com/watch?v=yXQViqx6GMY)

选中原唱后，在弹出的官方播放器里点播放。原唱需要联网，播放器也提供 Apple Music 入口。

## 换成你的回忆

- **在页面里换一张**：点击右下角灰色的「替换照片」，选星星、选图片、保存。刷新后，这张图片仍会在同一个浏览器显示。
- **给所有访问者换图**：替换模板里的 `public/photos/default.jpg` 可更改全站默认图。在 `src/assets/photos/` 中放入按星星编号命名的图片，例如 `01.jpg` 或 `02.webp`。01 是树顶星，支持到 32，留空的编号使用默认图。修改后运行 `npm run build`，可将 `dist/` 作为静态站点部署。

此版本的默认图来自提供的附件。默认图会随源码一起发布，准备建公开仓库时，请先确认愿意公开这张照片。

## 作为 Codex 技能使用

保留本目录结构，将整个 `christmas-memory-album` 文件夹放到 Codex 的技能目录（通常是 `~/.codex/skills/`），然后用 `$christmas-memory-album` 创建或修改一份自己的星光相册。

## 上传到 GitHub

解压后，把 `christmas-memory-album` 文件夹里的 `README.md`、`SKILL.md` 和 `assets/` 上传到仓库根目录。建议保留私有可见性，以保护包内的默认照片。

## 来源

项目从 [moleculemmeng020425/christmas-tree](https://github.com/moleculemmeng020425/christmas-tree) 起步。原仓库 README 声明采用 MIT 许可。手势模型来自 [MediaPipe Gesture Recognizer](https://huggingface.co/litert-community/MediaPipe-GestureRecognizer)，采用 [Apache 2.0](assets/frontend-template/public/models/LICENSE-APACHE-2.0.txt)。
