# 笔记应用 (Note App)

一个基于 Wails v3 构建的现代化跨平台桌面笔记应用，支持 Markdown 编辑、实时预览、分组管理、全文搜索、主题自定义等功能。

## 功能特性

- **Markdown 编辑器** — 支持实时预览、分屏模式、工具栏快捷插入（粗体、斜体、标题、列表、引用、代码块、链接等）
- **笔记管理** — 创建、编辑、删除笔记，按最后更新时间排序
- **分组功能** — 自定义分组管理笔记，默认"通用"分组
- **全文搜索** — 标题和内容的实时搜索
- **图片附件** — 支持在笔记中嵌入图片（以 base64 存储）
- **主题系统** — 深色/浅色/毛玻璃/跟随系统四种主题模式，14 种主题色 + 自定义颜色
- **界面个性化** — 背景图片（支持模糊、透明度、尺寸、位置调整）、字体大小、编辑器字体切换
- **击键音效** — 打字、保存、删除等操作音效，三种音色主题（清脆/机械/柔和）、音量可调
- **代码高亮** — highlight.js 语法高亮，支持深色/浅色/自适应主题
- **跨平台** — Windows、macOS、Linux 桌面端，以及 iOS、Android 移动端

## 技术栈

| 层 | 技术 |
|---|---|
| 框架 | [Wails v3](https://v3.wails.io) (Go + Web 前端) |
| 后端 | Go 1.25 |
| 数据库 | SQLite (纯 Go 实现，无需 CGO) |
| 前端 | 原生 JavaScript + Vite 8 |
| Markdown | marked + highlight.js |
| 构建 | Task (Taskfile) |

## 快速开始

### 环境要求

- Go 1.25+
- Node.js (npm / bun / pnpm / yarn)
- [Wails v3 CLI](https://v3.wails.io/getting-started/installation)
- [Task](https://taskfile.dev/installation/)

### 安装依赖

```bash
cd frontend && npm install
```

### 开发模式运行

```bash
task dev
```

应用将以热重载模式启动，修改 Go 或前端代码后自动重新编译。

### 构建

```bash
# 构建当前平台
task build

# 构建特定平台
task windows:build
task darwin:build
task linux:build
```

### 打包安装包

```bash
task package
```

## 键盘快捷键

| 快捷键 | 操作 |
|---|---|
| `Ctrl+S` / `Cmd+S` | 保存笔记 |
| `Ctrl+N` / `Cmd+N` | 新建笔记 |
| `Ctrl+B` / `Cmd+B` | 加粗 |
| `Ctrl+I` / `Cmd+I` | 斜体 |
| `Escape` | 退出分屏模式 |

## 项目结构

```
app/
├── main.go                 # 应用入口
├── notesservice.go          # 后端服务（CRUD + SQLite）
├── Taskfile.yml             # 构建任务
├── build/                   # 构建配置 & 各平台资源
│   ├── config.yml           # Wails 项目配置
│   ├── windows/             # Windows 打包 (NSIS/MSIX)
│   ├── darwin/              # macOS 打包
│   ├── linux/               # Linux 打包 (AppImage/deb/rpm)
│   ├── ios/                 # iOS 构建
│   └── android/             # Android 构建
├── frontend/                # 前端源码
│   ├── index.html           # SPA 入口
│   ├── vite.config.js       # Vite 配置
│   ├── src/
│   │   ├── main.js          # 主逻辑 (UI/状态/事件/音效)
│   │   └── api/noteApi.js   # API 封装层
│   └── public/
│       └── style.css        # 样式表
└── bin/                     # 构建输出 & 数据库
```

## Server 模式

构建为无 GUI 的 HTTP 服务端：

```bash
task build:server
task run:server
```

Docker 部署：

```bash
task build:docker
task run:docker
```

## 数据存储

笔记数据存储在 SQLite 数据库中 (`notes.db`)，启动时自动创建和迁移表结构，无需手动配置。

## 许可

MIT


## 页面展示
![](https://github.com/23jdd/Note/blob/master/display.png)