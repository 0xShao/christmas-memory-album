# 记录一年的回忆 · 圣诞树相册版

把这一年想留住的照片，藏进一棵由金色粒子、螺旋光带和悬浮照片组成的 3D 圣诞树。开场时，星星旋转聚拢。用鼠标拖动或手指滑动，可以从不同角度看树。点击照片可以放大，照片下方的「点亮下一颗」可以直接翻到下一张。

## 本地预览

准备 Node.js 22 或 24，解压后在终端进入技能包目录，运行：

```bash
cd assets/frontend-template
npm ci
npm run dev
```

打开终端显示的地址。右上角可以重播开场。点「开启手势」并允许摄像头后，张开手掌会让照片散成星空，握拳会让照片重新聚成圣诞树。也可以直接点「展开星空」或「聚成圣诞树」。手势在浏览器内处理，页面仅在主动开启时访问摄像头。发布为网页后，请用 HTTPS 访问来使用摄像头。

3D 场景使用 WebGL 2，根据运行状态调整粒子数量和渲染分辨率。设备无法使用 WebGL 2 时会自动切换到 2D 相册，仍可展开、浏览和替换照片。开启系统的「减少动态效果」后，会停用自动运镜和随音乐的舞动。

## 圣诞音乐

底部菜单有三首本地器乐《铃儿响叮当》《平安夜》《祝你圣诞快乐》，以及两首原唱：

- [《Christmas List》— Anson Seabra](https://www.youtube.com/watch?v=6mxfDARV9yw)
- [《All I Want for Christmas Is You》— Mariah Carey](https://www.youtube.com/watch?v=yXQViqx6GMY)

默认曲目是 Mariah Carey 的《All I Want for Christmas Is You》。仓库未附带原唱音频，点击播放会打开联网的官方播放器。

要让相册直接播放这首歌，在模板中创建 `src/assets/music/` 目录，放入 `all-i-want-for-christmas-is-you.mp3`，也可以用同名的 M4A、WAV 或 AAC 文件。重新构建后，点底部播放按钮即可循环播放。内置的文件会随网页一起发布，请只使用可分发的音频。

内置原曲从约 00:56.7 的快段起唱，暂停后从当前位置继续，曲终循环回到快段。官方播放器从 56 秒附近起播，不同版本的前奏长度可能不同。其他歌曲和临时选择的文件仍从头播放。

圣诞老人沿着镶金边的红色轨道滑雪、骑摩托车，跃到空中时撑开降落伞。照片按乐段换队形，有时依次自转，有时保持正立，整排滑过。两道抛物线、错落的星群和心形之间会穿插回到树上的段落。原曲编舞以快段约每分钟 150 拍为基准，内置音频和本地选取的歌曲还会根据低音和旋律的强弱改变速度与幅度。官方播放器只提供播放进度。

拖动可以接管镜头，快速滑动后会顺势旋转一小段。点「展开星空」或张开手掌可以让照片停留在相册中，方便逐张查看。点「聚成圣诞树」或握拳后会先收拢照片，稍后跟随音乐继续。暂停音乐时，树会恢复缓慢旋转。

如果原唱播放器不可用，点击面板下方的「选本地音频」，从设备中选择歌曲。页面会在浏览器内分析低音和旋律频段，让照片跟随实际声音舞动。音频仅供当前页面使用，刷新后需重新选择。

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
