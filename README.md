<div align="center">
  <img src="public/icon/logo.svg" width="96" height="96" alt="BiliLume Logo" />
  <h1>BiliLume</h1>
  <p><strong>浮光毛玻璃 · 三段式常驻搜索顶部胶囊 · OKLCH 自定义主题色 Bilibili 界面美化浏览器扩展</strong></p>
  <p>
    <a href="https://github.com/Zerozt116/BiliLume/releases"><img src="https://img.shields.io/github/v/release/Zerozt116/BiliLume?style=flat-square&color=fb7299" alt="Release" /></a>
    <a href="https://github.com/Zerozt116/BiliLume/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Zerozt116/BiliLume/ci.yml?branch=main&style=flat-square&label=CI" alt="CI Status" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/Zerozt116/BiliLume?style=flat-square&color=7c6cf6" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/WXT-React%2019%20%2B%20Tailwind%20v4-38bdf8?style=flat-square" alt="WXT + React 19 + Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Manifest-MV3%20%2F%20Firefox%20MV2-10b981?style=flat-square" alt="Manifest MV3 / Firefox MV2" />
  </p>
</div>

## 简介

**BiliLume** 是一款面向 Bilibili 网页端的现代极简毛玻璃界面扩展，基于 **WXT + React 19 + Tailwind CSS v4 + Motion + TypeScript** 构建。通过 **Shadow DOM 视图层与原生页面重排协同的双引擎架构**，将首页、视频播放页、个人主页、动态页、搜索页以及个人收藏夹、观看历史与稍后再看统一在通透轻盈的「浮光毛玻璃（Airy Frosted Glass）」视觉语言之下，在焕新全站浏览质感的同时完整保留原生播放与弹幕体验。

---

## 核心特性

- **浮光毛玻璃与 Cult UI 质感交互**：统一的半透明磨砂层级、双层高光折边（Texture Card / Button）与细腻景深，结合方向感知分段指示（Direction-Aware Tabs）、物理弹簧动效（Motion）、多档模糊强度调节与自定义背景壁纸，在高刷屏幕上保持轻盈顺滑。
- **三段式灵动搜索顶部胶囊**：以清爽的悬浮三段胶囊顶栏释放完整横向视野，将空间留给宽屏视频与卡片网格；集成核心页面直达导航、灵动展开式常驻搜索框（Dynamic Island Search）、外观调色抽屉与浮动面板交互。
- **OKLCH 感知均匀主题色引擎**：
  - 支持 **浅色 / 深色 / 跟随系统** 三种外观模式。
  - 内置 6 款精选主题预设：**樱粉雾光** (`#FB7299`)、**晴空极光** (`#38BDF8`)、**松石薄荷** (`#10B981`)、**暮光紫罗兰** (`#8B5CF6`)、**琥珀暖阳** (`#F59E0B`)、**极简纯灰** (`#64748B`)。
  - 支持 **自由取色盘与任意 HEX 自定义主题色**，基于 OKLCH 色彩空间自动推算明暗色阶、高可读性前景色与环境弥散雾光，品牌徽标与全局矢量图标色彩实时联动。
- **首帧直达的连贯加载**：在文档渲染前同步完成主题快照注入，从打开页面的第一帧起即呈现目标明暗模式与自定义配色，跨页跳转自然连贯。
- **六大高频场景与按页掌控**：完整覆盖 **首页、视频播放页、个人主页、动态页、搜索页、收藏夹 / 观看历史 / 稍后再看媒体库**；支持 4/5/6 列宽屏流式自适应，扩展弹窗与外观抽屉均支持按页面独立开关，或一键切换对比原生视图。
- **纯本地存储与跨标签页同步**：所有主题配置、过滤偏好与自定义壁纸均在浏览器本地持久化保存，多标签页修改实时同步生效。

---

## 安装使用

### 方式一：下载预构建安装包（推荐）

前往 [GitHub Releases](https://github.com/Zerozt116/BiliLume/releases) 下载最新版本的预构建压缩包：

- **Chrome / Edge / Arc / Brave（Chromium 内核）**：
  1. 下载并解压 `bililume-<version>-chrome.zip`。
  2. 打开浏览器扩展管理页（`chrome://extensions` 或 `edge://extensions`），开启右上角 **「开发者模式」**。
  3. 点击 **「加载已解压的扩展程序」**，选择解压出的文件夹。
- **Firefox**：
  1. 下载 `bililume-<version>-firefox.zip`。
  2. 在地址栏打开 `about:debugging#/runtime/this-firefox`。
  3. 点击 **「临时载入附加组件」**，选择下载的 `.zip` 文件。

### 方式二：从源码构建

环境要求：**Node.js >= 20**

```bash
git clone https://github.com/Zerozt116/BiliLume.git
cd BiliLume
npm install

# 构建 Chromium 扩展（输出至 dist/chrome-mv3）
npm run build

# 构建 Firefox 扩展（输出至 dist/firefox-mv2）
npm run build:firefox
```

构建完成后，在浏览器扩展管理页加载 `dist/chrome-mv3` 目录即可。

---

## 本地开发与测试命令

```bash
# 启动带 HMR 的本地开发模式
npm run dev              # Chrome / Chromium
npm run dev:firefox      # Firefox

# 类型检查与单元测试（Vitest + Testing Library + Happy DOM）
npm run compile          # tsc --noEmit
npm test                 # vitest run

# 打包发布用 zip 归档至 dist/
npm run zip              # Chrome zip
npm run zip:firefox      # Firefox zip
```

---

## 工程架构与目录结构

```text
BiliLume/
├── wxt.config.ts                     # WXT 构建配置、Manifest 声明与图标配置
├── package.json
├── public/icon/                      # 品牌矢量 logo.svg 与多尺寸高清扩展图标
├── scripts/generate-icons.py         # 扩展图标超采样生成脚本
├── entrypoints/
│   ├── background.ts                 # Service Worker：跨子域请求代理与缓存调度
│   ├── early-theme.content.ts        # 首帧主题快照同步注入
│   ├── shell.content/                # Shadow DOM 全局外壳（三段式顶部胶囊、OKLCH 调色抽屉）
│   ├── home.content/                 # 首页 4/5/6 列流式毛玻璃网格、过滤面板与悬停预览
│   ├── space.content/                # 个人主页紧凑通栏换肤与布局重排
│   ├── video.content/                # 视频播放页影院宽屏换肤与界面精简
│   ├── moments.content/              # 动态页居中流式布局与胶囊分类栏
│   ├── search.content/               # 搜索页胶囊筛选栏与 4/5/6 列网格卡片
│   ├── library.content/              # 收藏夹、观看历史与稍后再看聚合媒体库视图
│   └── popup/                        # 扩展弹窗（全局开关、快捷调色、按页独立开关）
├── src/
│   ├── brand.ts                      # 品牌标识常量
│   ├── adapters/                     # 路由注册表（registry.ts）与六大页面适配器
│   ├── components/                   # 线性矢量图标（BuiIcon）、动态徽标（BuiLogo）与 Cult UI 质感原语（cult/）
│   ├── stores/                       # 配置 Schema 与跨标签页响应式存储
│   ├── styles/                       # Tailwind CSS v4 Shadow DOM 样式基座与主题令牌桥接
│   ├── theme/                        # OKLCH 色彩空间计算、内置预设、跨子域首帧快照与页面级样式前置注入
│   └── utils/                        # WBI 签名、Shadow DOM 挂载与评论区穿透、后台通信与预览缓存
└── tests/                            # 单元测试套件（Vitest + React Testing Library + Happy DOM）
```

---

## 致谢

感谢 [BewlyBewly](https://github.com/BewlyBewly/BewlyBewly) 在 Bilibili 现代毛玻璃界面设计上的启发，以及 [WXT](https://wxt.dev/)、[React](https://react.dev/)、[Tailwind CSS](https://tailwindcss.com/) 与 [Cult UI](https://www.cult-ui.com/) 开源生态的支持。

## 开源许可

本项目基于 [MIT License](LICENSE) 开源。BiliLume 为独立开源社区项目，与哔哩哔哩（Bilibili）官方无关。
