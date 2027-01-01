# VHS Studio

**简体中文** | [English](README.en.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

73 款运行在浏览器中的复古模拟视频与照片滤镜及实时调色工作台：磨损 VHS 录像带、显像管、模拟视频合成器、黑柔与胶片红光晕、基础电影调色、3D LUT（支持 `.cube` 导入）、电影遮幅与手持微抖、磁带与故障转场。每一款滤镜都基于真实设备的物理与信号建模（信号、显像管、录放机、镜头），而非简单贴图叠加。

**在线体验：[observer-l.github.io/vhs-studio](https://observer-l.github.io/vhs-studio/)**。支持上传本地视频与静态照片（JPG/PNG/WebP）、原片/效果实时分屏对比、10 套内置精选预设与自定义预设管理、一键保存高清静帧 PNG/JPG 以及本地 MP4 导出。全流程纯本地浏览器渲染，素材不会上传到任何服务器。

- **作者**：[@Observer-L](https://github.com/Observer-L)
- **项目来源与灵感致谢**：本项目基于 [@dmitrykurash](https://x.com/dmitrykurash) 的开源项目 [vhs-productions](https://github.com/dmitrykurash/vhs-productions) 进行深度改造与优化，并借鉴了 [Iris (iris.crisalida.pictures)](https://iris.crisalida.pictures/) 的交互工作流与胶片调色灵感。

![编辑器界面：左侧为已应用的滤镜图层栈、精选与自定义预设面板与全部 73 款滤镜库，中间为实时预览画面，右侧为示例素材与当前滤镜参数控制](docs/images/editor.jpg)

## 本分支新增与优化

在完整保留上游 69 款滤镜与 WebGL 2 / Remotion 渲染引擎的基础上，本仓库扩展至 **73 款滤镜** 并新增了以下创作与体验升级：

- **4 款全新电影级光学与调色 WebGL 2 滤镜**：
  - **C12 黑柔与胶片红光晕（Black Pro-Mist & Halation）**：基于线性 HDR 光空间的黑柔扩散光晕、35mm 片基暖红橙红光晕（Halation）、暗部雾感抬升与轻度全画幅光学柔焦。
  - **B18 基础电影调色（Color Grade）**：显像管后级一级调色，提供曝光（EV）、对比度、高光/阴影分区恢复、色温、色调、饱和度与哑光黑位褪色。
  - **B19 3D LUT 调色表（支持 `.cube` 文件）**：基于 WebGL 2 `TEXTURE_3D` 硬件插值加速，内置 **Kodak 2383 / Fuji 3513DI / Bleach Bypass / Teal & Orange / 1970s Warm Print** 5 款胶片 LUT，并支持导入本地标准 3D `.cube` 文件实时调色。
  - **C13 电影遮幅与手持微抖（Cinema Frame & Handheld）**：无损电影画幅遮幅（`4:3`、`1.66`、`1.85`、`2.00`、`2.39 Scope`）叠加有机手持呼吸感漂移、微滚转及自动微缩放防露边。
- **剪辑与调色顺手体验全面升级**：
  - **实时原片/效果对比（Wipe 分屏 + `B` 键速切）**：WebGL 原生零延迟分屏拉帘（`BEFORE / AFTER`）与 `B` 键一键切原片，兼容所有 73 款着色器及浏览器叠层滤镜。
  - **非破坏式工作流（单层眼睛隐藏 + 撤销/重做 + 单参数重置）**：图层列表支持单层临时隐藏/显示（保留参数与顺序）；顶栏及 `⌘Z / Ctrl+Z`、`⌘⇧Z / Ctrl+Y` 支持 50 步撤销/重做（滑块拖动自动合并）；已修改参数显示圆点与一键重置按钮。
  - **照片上传 + 一键高清静帧截图**：支持上传/拖放 `JPG / PNG / WebP` 照片作为静态素材实时加滤镜（亦可导出 5 秒动态 VHS MP4），画面右上角与导出面板均支持一键保存高清无水印 PNG / JPG 静帧。
  - **极简进度条与逐帧微调**：底部悬浮极细进度条支持点击/拖拽定位，支持 `‹ / ›` 按钮与 `[ / ]` 快捷键逐帧步进抓拍完美单帧。
- **预览声音开关、5 种复古磁带环境音与本地配乐混流**：
  - **一键静音 / 开启预览原声（`M` 键）**：默认静音防止浏览器拦截自动播放，点击喇叭按钮或按 `M` 即可同步听取上传视频原声（支持独立音量调节，覆盖 WebGL / Remotion / 原片三种模式）。
  - **5 种纯前端 Web Audio 合成复古环境音**：内置 **📼 VHS 磁带底噪**、**📺 CRT 显像管嗡鸣**、**🎞️ Super 8 放映机**、**🌧️ 黑胶 · 深夜雨**、**📹 DV 便携机** 五种无缝循环立体声环境音，零外部音频资源加载。
  - **本地配乐导入与离线多轨混流导出**：支持导入本地 `MP3 / WAV / M4A / OGG / FLAC` 配乐同步预览；导出视频时通过 `OfflineAudioContext` + 软限幅器将原声、磁带环境音与本地配乐多轨混音自动封装进 MP4/WebM。
- **10 套内置精选预设 + 自定义预设管理**：
  - 预设面板提供 **「精选（10 套）」** 与 **「我的」** 双栏切换，一键套用 *1994 家用 VHS*、*柯达 2383 黑柔红晕*、*赛博霓虹 CRT*、*王家卫港风霓虹*、*岩井俊二逆光柔雾*、*千禧 DV 纪实手持* 等 10 套电影胶片/VHS 配方。
  - 自定义预设支持本地 `localStorage` 持久化（含图层隐藏状态）、原地覆盖、两步内联防误删及 **JSON 导入导出**。
- **多语言完整支持（中 / 英 / 日 / 韩）**：
  - 顶栏支持 **简体中文、English、日本語、한국어** 实时切换，完整覆盖全部 73 款滤镜、精选预设、参数与界面文案，支持多语言关键词搜索。
- **GitHub Pages 自动化部署与静态托管兼容优化**：
  - 新增 GitHub Actions 工作流（[`.github/workflows/pages.yml`](.github/workflows/pages.yml)），推送至 `main` 自动执行 `npm run typecheck`、构建并发布至 GitHub Pages，并通过缓存 `app/.media` 显著加速二次构建。
  - 将构建产物中的图标与静态资源改为相对路径并支持 `SITE_URL` 环境变量，原生适配项目子路径（`/vhs-studio/`）部署，不覆盖同账号其他 Pages 站点。
  - 优化 `app/media.mjs`，确保胶片颗粒贴图（`grain-1~4.png`）输出真实 PNG 编码，避免严格按扩展名返回 MIME 类型的静态托管出现解码问题，并自动生成 `.nojekyll`。
- **长时运行性能与显存深度优化**：
  - **WebGL 惰性显存与纹理复用**：按需延迟编译/分配 `pickup`、`focus`、`warp`、`room`、`bloom` 等重型 HDR 浮点缓冲；静态空白矢量层跳过重复上传，同尺寸视频/图片帧改用 `texSubImage2D` 复用且跳过重复帧；无景深/转场时跳过全尺寸浮点 Mipmap，辉光为 0 时跳过 13 级 Bloom 通道，并修复显存对象追踪表清理。
  - **主线程零空转与资源自动回收**：暂停播放或切换后台标签页时彻底停掉 `requestAnimationFrame` 与 Remotion `<Player>`；以单次 RAF 检查替代 2ms `setTimeout` Fence 轮询；收紧闲置素材缓存并增加 30 秒自动回收，卸载 Remotion 叠层即刻释放离屏 2D Canvas。
  - **减少 DOM/React 抖动**：将 Remotion `MutationObserver` 收窄至实际使用 `<feImage>` 的滤镜（消除对 `C08` 300+ 灰尘 SVG 节点的高频监听），并为侧栏面板接入 `React.memo` 隔离拖动滑块时的整页重渲染。

## 效果预览

以下为仓库内置示例素材的单帧渲染效果，点击任意图片即可在在线编辑器中直接打开对应滤镜组合：

| [![弯曲光栅线浮雕与辉光手部特写](docs/images/look-b12-hand.jpg)](https://observer-l.github.io/vhs-studio/#B12+C05?B12.copies=2&B12.haze=1&C05.bloom=1.3&C05.radius=40) | [![弯曲竖直光栅线勾勒的侧脸](docs/images/look-b12-profile.jpg)](https://observer-l.github.io/vhs-studio/#B12?footage=m-profile) | [![过载粉蓝剪影与扫描拖尾](docs/images/look-b14.jpg)](https://observer-l.github.io/vhs-studio/#B14?state=pinklit) |
|:---:|:---:|:---:|
| **B12** 模拟扫描处理器 + **C05** 高光辉光 | **B12** 模拟扫描处理器 | **B14** 过载演播室链路 |
| [![柔和泛光、色度滞后与磁迹噪点带的 VHS 画面](docs/images/look-vhs-tape.jpg)](https://observer-l.github.io/vhs-studio/#A01+A02+A13+C05?A01.soft=1.5&A13.tape=0.6&A13.track=0.25&C05.radius=32&footage=socket) | [![重度磨损磁带与大面积雪花失锁带](docs/images/look-worn-tape.jpg)](https://observer-l.github.io/vhs-studio/#A02+A13?A02.chroma=12&A13.tape=1&A13.track=1&footage=visor) | [![特丽珑孔栅显像管上的 VHS 翻录画面](docs/images/look-tape-on-a-grille.jpg)](https://observer-l.github.io/vhs-studio/#A13+E02+C05?A13.tape=0.5&A13.track=0.25&E02.closer=0.03&E02.scale=1.5&E02.depth=1.3&C05.bloom=1&C05.radius=30&footage=wait) |
| **A01** 带宽拖影 + **A02** 色度滞后 + **A13** VHS 录像带 + **C05** 高光辉光 | **A02** 色度滞后 + **A13** 重度磨损 VHS | **A13** VHS 录像带 + **E02** 特丽珑光栅管 + **C05** 高光辉光 |
| [![琥珀单色监视器上的显像管半调网点](docs/images/look-amber-halftone.jpg)](https://observer-l.github.io/vhs-studio/#B07+E05+C05?B07.cell=6&B07.gain=1.5&E05.colour=amber&E05.closer=0&E05.scale=1.5&C05.radius=30&footage=chin) | [![深邃扫描线上的热成像火焰画面](docs/images/look-thermal.jpg)](https://observer-l.github.io/vhs-studio/#B09+E04+C05?B09.gain=0.9&E04.closer=0&E04.scale=1.5&E04.depth=1.3&footage=burst) | [![绿屏单色监视器上即将相触的双手](docs/images/look-green-monitor.jpg)](https://observer-l.github.io/vhs-studio/#E05+C05?E05.closer=0&C05.bloom=1.2&C05.radius=36&footage=m-hands) |
| **B07** 显像管网点 + **E05** 单色监视器 + **C05** 高光辉光 | **B09** 热成像相机 + **E04** 深邃扫描线 + **C05** 高光辉光 | **E05** 单色监视器 + **C05** 高光辉光 |

## 包含哪些滤镜

| 分组 | 内容说明 | 数量 |
|---|---|---|
| **A** | 信号与磁带故障：带宽拖影、色度滞后、行同步抖动、行撕裂、场同步滚动、雪花噪点、重影、消磁抖动、VHS 录像带、开机显像、有序抖动、数字故障等 | 18 |
| **B** | 影像风格化与模拟仪器：半调网点、极硬黑白、蚀边颗粒、热成像、马赛克、模拟扫描处理器、模拟上色器、过载演播室链路、点彩噪粒、失锁色带，以及 **B18 基础电影调色** 与 **B19 3D LUT 调色表（`.cube`）** | 19 |
| **C** | 镜头、相机与胶片印制：RGB 缩放分色、多光谱色散、景深与散景、高光辉光（Bloom）、颗粒/灰尘与雾晕、粗印磨损、漏光烧灼，以及 **C12 黑柔与胶片红光晕** 与 **C13 电影遮幅与手持微抖** | 13 |
| **D** | 转场特效：穿透推进、甩镜、刮刀拖漆、故障块、滚屏、逐行扫描、开关机、折射光环波、雪花切台、磁带硬切 | 10 |
| **E** | 显像管与屏幕：槽孔荫罩管、特丽珑光栅管、便携小电视、深邃扫描线、单色监视器、高速快门扫束、实景屏幕墙、老电视磁带开机 | 8 |
| **F** | 特殊实验效果：热成像纵条、多平面景深机位、时间分色残影、长曝光残影回声、卷帘快门畸变 | 5 |

全部 73 款滤镜的详细说明、参数及取值范围见 **[docs/filters.md](docs/filters.md)**（结构化数据版：[docs/filters.json](docs/filters.json)）。

滤镜分为两种底层实现：

- **53 款着色器滤镜**：由同一套 WebGL 2 引擎（`engine/`）驱动，通过 GLSL 通道依次模拟信号、磁带、显像管、镜头、黑柔红光晕、基础调色、3D LUT 与相机成像。
- **20 款浏览器滤镜**：基于 SVG 与 CSS 滤镜实现的 React 组件（`app/src/reel/`），由 [Remotion](https://www.remotion.dev) 驱动播放。

## 本地运行编辑器

需要 Node.js 22 或更高版本。

```bash
git clone https://github.com/Observer-L/vhs-studio.git
cd vhs-studio
npm install
npm start
```

打开 http://127.0.0.1:5174。首次启动约需 1 分钟，会自动生成轻量示例素材与缩略图至 `app/.media`；之后启动仅需数秒。

执行 `npm run build` 会将完整静态站点输出至 `app/dist`，可部署到任意静态文件服务器或 GitHub Pages。

## 一行地址即是一套滤镜风格

滤镜组合与全部改动参数都会实时编码进 URL Hash 中，可直接保存书签、分享链接或交给 AI Agent：

```
#A13                                   默认参数 VHS 录像带
#A13?track=0.6                         调整单个参数
#A13+E03+C08?A13.track=0.6             VHS 磁带 + 便携小电视 + 实拍胶片颗粒
```

直接拼接到站点地址后打开即可：[observer-l.github.io/vhs-studio/#A13+E03+C08](https://observer-l.github.io/vhs-studio/#A13+E03+C08)。也可以在左侧 **预设** 面板中将常用组合保存为本地预设或导出 JSON 备份。滤镜栈语法与排序规则见 [docs/filters.md](docs/filters.md) 顶部。

## 配合 AI 编程助手使用

仓库专为 Claude Code、Codex、Cursor、Antigravity 等 AI 编程助手整理了说明文档，克隆后直接让助手阅读 `AGENTS.md` 即可：

> 阅读 AGENTS.md。我想把视频做成在便携小电视上播放的磨损 VHS 效果，启动编辑器并给我两三个地址链接试看。

> 阅读 AGENTS.md。我正在 `../my-film` 用 Remotion 剪辑视频，请给第 3 个场景加上磁迹误差 0.6 的 A13 滤镜。

> 阅读 AGENTS.md。新增一个隔场丢帧的信号故障滤镜，并提供频率调节滑块。

详见 [AGENTS.md](AGENTS.md)（完整代码地图、滤镜定义规范、自定义渲染与检查说明）以及精简索引 [llms.txt](llms.txt)。

## 目录结构

```
engine/             WebGL 2 核心引擎：GLSL 着色器与成像参数
  crt/                信号与显像管管线
  machina/            视频仪器、录放机、转场与实景屏幕
app/                在线编辑器
  src/engine/         53 款着色器滤镜注册与图层栈驱动
  src/reel/           20 款浏览器滤镜（Remotion）
  src/export/         浏览器端本地视频读取与 MP4 导出
  src/i18n/           简体中文 / English / 日本語 / 한국어 四语词典与运行时
  src/presets.ts      自定义预设持久化与 JSON 导入导出逻辑
  src/shell/          编辑器界面组件（含 presets.tsx 预设面板）
  tools/              自动化检查脚本
.github/workflows/  GitHub Pages 自动构建与发布工作流
public/             示例视频、帧序列与实拍贴图
docs/               自动生成的滤镜目录与文档配图
scripts/            辅助脚本工具
```

## 检查命令

```bash
npm run check          # 类型检查、目录一致性、图层栈规则与引擎参数校验（无需浏览器）
npm run check:page     # 在模拟 DOM 中端到端驱动编辑器
npm run check:reel     # 在模拟 DOM 中检查浏览器滤镜
npm run check:engine   # 在无头 Chrome 中检查引擎 WebGL 调用
```

## 使用须知

- **浏览器要求**：滤镜需要 WebGL 2；视频导出需要 WebCodecs（新版 Chrome / Edge，或 Safari 16.4+）。包含浏览器滤镜（Remotion）的组合目前暂不支持在 Safari 导出。
- **导出规格**：30 fps，长边最高 1920 px，单文件最长 120 秒。
- **Remotion 协议**：浏览器滤镜与播放器使用了 Remotion，其遵循独立协议（个人与小团队免费，大型企业需商业授权），详见 [CREDITS.md](CREDITS.md)。
- **字体差异**：本地/托管版使用 `npm install` 拉取的 DM Mono 与 DM Sans（CJK 界面自动回退本地无衬线/等宽字体），与上游商业站点字体略有不同。
- **独立部署**：`npm run build` 输出纯静态目录，可通过 `SITE_URL` 环境变量指定线上域名/子路径，也保留了 Vercel 构建脚本 `app/deploy.mjs`。

## 开源协议与致谢

- 作者：**[@Observer-L](https://github.com/Observer-L)** · 个人主页：[observer-l.github.io](https://observer-l.github.io)。
- 本项目基于 [@dmitrykurash](https://x.com/dmitrykurash) 的开源项目 [vhs-productions](https://github.com/dmitrykurash/vhs-productions) 改造优化，并借鉴了 [Iris](https://iris.crisalida.pictures/)（`https://iris.crisalida.pictures/`）的交互体验与胶片调色灵感。
- 协议：[MIT](LICENSE)（原代码版权归 Dmitry Kurash © 2026，第三方资源与组件授权说明见 [CREDITS.md](CREDITS.md)）。
