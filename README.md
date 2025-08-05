# 视频处理工具

基于 Vite + Vue 3 + FFmpeg.wasm 的在线视频处理应用。

## 功能特性

- 🎥 视频文件上传和预览
- 🔧 FFmpeg 视频处理功能
- 🎨 现代化用户界面
- ⚡ Web Worker 后台处理
- 📱 响应式设计

## 主要功能

### 视频处理操作

- 获取视频信息
- 转换为 GIF 动画
- 提取音频文件
- 调整视频分辨率
- 自定义 FFmpeg 命令

### 技术特性

- 使用 Web Worker 避免主线程阻塞
- 支持拖拽上传
- 实时视频预览
- 处理结果下载

## 安装和运行

### 环境要求

- Node.js 16+
- npm 或 yarn

### 安装依赖

```bash
npm install
```

### 启动开发服务器

```bash
npm run dev
```

### 构建生产版本

```bash
npm run build
```

## 项目结构

```
video-ffmpeg-app/
├── src/
│   ├── components/
│   │   └── VideoUploader.vue    # 视频上传组件
│   ├── workers/
│   │   └── ffmpeg.worker.js     # FFmpeg Web Worker
│   ├── App.vue                  # 主应用组件
│   ├── main.js                  # 应用入口
│   └── style.css                # 全局样式
├── public/                      # 静态资源
├── vite.config.js              # Vite 配置
└── package.json                # 项目配置
```

## 配置说明

### Vite 配置

项目配置了必要的 CORS 头部以支持 FFmpeg.wasm：

```javascript
server: {
  headers: {
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Opener-Policy': 'same-origin',
  },
}
```

### FFmpeg.wasm 配置

- 使用 Web Worker 模式加载
- 支持常用视频处理命令
- 自动下载 FFmpeg 核心文件

## 使用说明

1. **上传视频**: 点击上传区域或拖拽视频文件
2. **初始化 FFmpeg**: 点击"初始化 FFmpeg"按钮
3. **选择操作**: 使用预设按钮或输入自定义命令
4. **下载结果**: 处理完成后下载生成的文件

## 支持的视频格式

- MP4
- AVI
- MOV
- WebM
- 其他 FFmpeg 支持的格式

## 注意事项

- 首次使用需要下载 FFmpeg 核心文件（约 25MB）
- 大文件处理可能需要较长时间
- 建议使用现代浏览器以获得最佳体验

## 技术栈

- **前端框架**: Vue 3
- **构建工具**: Vite
- **视频处理**: FFmpeg.wasm
- **样式**: CSS3 + 响应式设计
- **并发处理**: Web Workers

## 许可证

MIT License
