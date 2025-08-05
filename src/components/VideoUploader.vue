<template>
  <div class="video-uploader">
    <div class="upload-section">
      <h2>视频上传与处理</h2>

      <!-- 文件上传区域 -->
      <div
        class="upload-area"
        @click="triggerFileInput"
        @drop="handleDrop"
        @dragover.prevent
      >
        <input
          ref="fileInput"
          type="file"
          accept="video/*"
          @change="handleFileSelect"
          style="display: none"
        />
        <div class="upload-content">
          <div class="upload-icon">📁</div>
          <p>点击选择视频文件或拖拽到此处</p>
          <p class="upload-hint">支持 MP4, AVI, MOV 等格式</p>
        </div>
      </div>

      <!-- 视频预览 -->
      <div v-if="videoFile" class="video-preview">
        <h3>视频预览</h3>
        <video ref="videoPlayer" controls class="video-player">
          <source :src="videoUrl" type="video/mp4" />
          您的浏览器不支持视频播放
        </video>
        <div class="video-info">
          <p><strong>文件名:</strong> {{ videoFile.name }}</p>
          <p><strong>文件大小:</strong> {{ formatFileSize(videoFile.size) }}</p>
          <p><strong>文件类型:</strong> {{ videoFile.type }}</p>
        </div>
      </div>

      <!-- FFmpeg 操作区域 -->
      <div v-if="videoFile" class="ffmpeg-section">
        <h3>FFmpeg 操作</h3>

        <!-- 初始化状态 -->
        <div class="status-section">
          <p>
            FFmpeg 状态:
            <span :class="ffmpegStatus">{{ getStatusText() }}</span>
          </p>
          <button
            v-if="ffmpegStatus === 'not-loaded'"
            @click="initFFmpeg"
            :disabled="isLoading"
            class="btn btn-primary"
          >
            {{ isLoading ? "初始化中..." : "初始化 FFmpeg" }}
          </button>
        </div>

        <!-- 操作按钮 -->
        <div v-if="ffmpegStatus === 'ready'" class="operations">
          <h4>常用操作</h4>
          <div class="operation-buttons">
            <button @click="getVideoInfo" class="btn btn-secondary">
              获取视频信息
            </button>
            <button @click="convertToGif" class="btn btn-secondary">
              转换为 GIF
            </button>
            <button @click="extractAudio" class="btn btn-secondary">
              提取音频
            </button>
            <button @click="resizeVideo" class="btn btn-secondary">
              调整分辨率
            </button>
          </div>
        </div>

        <!-- 自定义命令 -->
        <div v-if="ffmpegStatus === 'ready'" class="custom-command">
          <h4>自定义 FFmpeg 命令</h4>
          <div class="command-input">
            <input
              v-model="customCommand"
              placeholder="输入 FFmpeg 命令，例如: -i input -c:v libx264 -crf 23 output.mp4"
              class="command-field"
            />
            <button @click="executeCustomCommand" class="btn btn-primary">
              执行命令
            </button>
          </div>
        </div>

        <!-- 结果展示 -->
        <div v-if="result" class="result-section">
          <h4>处理结果</h4>
          <div class="result-content">
            <p><strong>操作:</strong> {{ result.operation }}</p>
            <p><strong>状态:</strong> {{ result.success ? "成功" : "失败" }}</p>
            <p v-if="result.error"><strong>错误:</strong> {{ result.error }}</p>
            <p v-if="result.details">
              <strong>详细信息:</strong> {{ result.details }}
            </p>
            <div v-if="result.downloadUrl" class="download-section">
              <a :href="result.downloadUrl" download class="btn btn-success">
                下载结果文件
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onBeforeUnmount } from "vue";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL, fetchFile } from "@ffmpeg/util";

// 响应式数据
const videoFile = ref(null);
const videoUrl = ref(null);
const ffmpeg = ref(null);
const ffmpegStatus = ref("not-loaded"); // not-loaded, loading, ready, error
const isLoading = ref(false);
const customCommand = ref("");
const result = ref(null);

// DOM 引用
const fileInput = ref(null);
const videoPlayer = ref(null);

// 触发文件选择
const triggerFileInput = () => {
  fileInput.value?.click();
};

// 处理文件选择
const handleFileSelect = (event) => {
  const file = event.target.files[0];
  if (file && file.type.startsWith("video/")) {
    videoFile.value = file;
    videoUrl.value = URL.createObjectURL(file);
    result.value = null;
  }
};

// 处理拖拽上传
const handleDrop = (event) => {
  event.preventDefault();
  const files = event.dataTransfer.files;
  if (files.length > 0 && files[0].type.startsWith("video/")) {
    videoFile.value = files[0];
    videoUrl.value = URL.createObjectURL(files[0]);
    result.value = null;
  }
};

// 格式化文件大小
const formatFileSize = (bytes) => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

// 获取状态文本
const getStatusText = () => {
  const statusMap = {
    "not-loaded": "未初始化",
    loading: "初始化中...",
    ready: "就绪",
    error: "初始化失败",
  };
  return statusMap[ffmpegStatus.value] || "未知状态";
};

// 初始化 FFmpeg
const initFFmpeg = async () => {
  isLoading.value = true;
  ffmpegStatus.value = "loading";

  try {
    console.log("=== FFmpeg 初始化开始 ===");
    console.log("FFmpeg 版本:", FFmpeg.version || "未知");
    console.log("浏览器环境:", {
      userAgent: navigator.userAgent,
      crossOriginIsolated: window.crossOriginIsolated,
      isSecureContext: window.isSecureContext,
      protocol: location.protocol,
      hostname: location.hostname,
      port: location.port
    });

    // 创建新的 FFmpeg 实例
    ffmpeg.value = new FFmpeg();
    console.log("FFmpeg 实例创建成功");

    // 尝试添加日志监听器（如果支持）
    try {
      if (typeof ffmpeg.value.on === 'function') {
        ffmpeg.value.on('log', ({ message }) => {
          console.log('[FFmpeg Log]:', message);
        });
        console.log("日志监听器添加成功");
      }
    } catch (logError) {
      console.log("日志监听器添加失败，继续初始化...", logError.message);
    }

    // 尝试最简单的初始化方法
    console.log("尝试最简单的初始化方法...");
    try {
      await ffmpeg.value.load();
      console.log("✅ FFmpeg 初始化成功（默认方法）");
      ffmpegStatus.value = "ready";
      isLoading.value = false;
      return;
    } catch (error) {
      console.log("❌ 默认方法失败:", error);
      console.log("错误详情:", {
        name: error.name,
        message: error.message,
        stack: error.stack
      });
    }

    // 尝试使用 toBlobURL 方法
    console.log("尝试使用 toBlobURL 方法...");
    try {
      const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";
      const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
      const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');
      
      console.log("Blob URLs 创建成功:", { coreURL: coreURL.substring(0, 50) + '...', wasmURL: wasmURL.substring(0, 50) + '...' });
      
      await ffmpeg.value.load({ coreURL, wasmURL });
      console.log("✅ FFmpeg 初始化成功（toBlobURL 方法）");
      ffmpegStatus.value = "ready";
      isLoading.value = false;
      return;
    } catch (error) {
      console.log("❌ toBlobURL 方法失败:", error);
      console.log("错误详情:", {
        name: error.name,
        message: error.message,
        stack: error.stack
      });
    }

    // 尝试使用本地文件
    console.log("尝试使用本地文件...");
    try {
      const baseURL = window.location.origin;
      const coreURL = `${baseURL}/ffmpeg/ffmpeg-core.js`;
      const wasmURL = `${baseURL}/ffmpeg/ffmpeg-core.wasm`;
      
      console.log("本地文件 URLs:", { coreURL, wasmURL });
      
      // 先测试文件是否可访问
      const coreResponse = await fetch(coreURL);
      const wasmResponse = await fetch(wasmURL);
      console.log("文件访问测试:", {
        core: { status: coreResponse.status, ok: coreResponse.ok },
        wasm: { status: wasmResponse.status, ok: wasmResponse.ok }
      });
      
      if (coreResponse.ok && wasmResponse.ok) {
        await ffmpeg.value.load({ coreURL, wasmURL });
        console.log("✅ FFmpeg 初始化成功（本地文件）");
        ffmpegStatus.value = "ready";
        isLoading.value = false;
        return;
      } else {
        throw new Error(`本地文件不可访问: Core(${coreResponse.status}), WASM(${wasmResponse.status})`);
      }
    } catch (error) {
      console.log("❌ 本地文件方法失败:", error);
      console.log("错误详情:", {
        name: error.name,
        message: error.message,
        stack: error.stack
      });
    }

    throw new Error("所有初始化方法都失败了");

  } catch (error) {
    console.error("=== FFmpeg 初始化失败 ===", error);
    ffmpegStatus.value = "error";
    isLoading.value = false;

    result.value = {
      operation: "FFmpeg 初始化",
      success: false,
      error: error.message || "未知错误",
      details: error.stack || "无堆栈信息",
    };
  }
};

// 处理执行结果
const handleExecuteResult = (data) => {
  console.log("处理执行结果:", data);

  if (data.success) {
    // 创建下载链接
    const blob = new Blob([data.data]);
    const downloadUrl = URL.createObjectURL(blob);

    result.value = {
      operation: "FFmpeg 操作",
      success: true,
      downloadUrl: downloadUrl,
    };
  } else {
    result.value = {
      operation: "FFmpeg 操作",
      success: false,
      error: data.error,
      details: data.details,
    };
  }
};

// 获取视频信息
const getVideoInfo = async () => {
  if (!videoFile.value || !ffmpeg.value) {
    console.log("FFmpeg 未初始化或视频文件不存在");
    result.value = {
      operation: "获取视频信息",
      success: false,
      error: "FFmpeg 未初始化或视频文件不存在",
    };
    return;
  }

  console.log("获取视频信息...");
  console.log("视频文件:", videoFile.value);
  console.log("FFmpeg 实例:", ffmpeg.value);

  try {
    console.log("开始读取文件数据...");
    const arrayBuffer = await videoFile.value.arrayBuffer();
    console.log("文件数据读取成功，大小:", arrayBuffer.byteLength);

    console.log("开始写入文件...");
    await ffmpeg.value.writeFile("input", new Uint8Array(arrayBuffer));
    console.log("文件写入成功");

    console.log("开始执行 FFmpeg 命令...");
    await ffmpeg.value.exec(["-i", "input", "-f", "null", "-"]);
    console.log("FFmpeg 命令执行成功");

    result.value = {
      operation: "获取视频信息",
      success: true,
    };
  } catch (error) {
    console.error("获取视频信息失败:", error);
    result.value = {
      operation: "获取视频信息",
      success: false,
      error: error.message,
    };
  }
};

// 转换为GIF
const convertToGif = async () => {
  if (!videoFile.value || !ffmpeg.value) {
    result.value = {
      operation: "转换为GIF",
      success: false,
      error: "FFmpeg 未初始化或视频文件不存在",
    };
    return;
  }

  try {
    const arrayBuffer = await videoFile.value.arrayBuffer();
    await ffmpeg.value.writeFile("input", new Uint8Array(arrayBuffer));
    await ffmpeg.value.exec([
      "-i",
      "input",
      "-vf",
      "fps=10,scale=320:-1",
      "output.gif",
    ]);

    const outputData = await ffmpeg.value.readFile("output.gif");
    const blob = new Blob([outputData], { type: "image/gif" });
    const url = URL.createObjectURL(blob);

    result.value = {
      operation: "转换为GIF",
      success: true,
      downloadUrl: url,
      fileName: "output.gif",
    };
  } catch (error) {
    result.value = {
      operation: "转换为GIF",
      success: false,
      error: error.message,
    };
  }
};

// 提取音频
const extractAudio = async () => {
  if (!videoFile.value || !ffmpeg.value) {
    result.value = {
      operation: "提取音频",
      success: false,
      error: "FFmpeg 未初始化或视频文件不存在",
    };
    return;
  }

  try {
    const arrayBuffer = await videoFile.value.arrayBuffer();
    await ffmpeg.value.writeFile("input", new Uint8Array(arrayBuffer));
    await ffmpeg.value.exec([
      "-i",
      "input",
      "-vn",
      "-acodec",
      "mp3",
      "output.mp3",
    ]);

    const outputData = await ffmpeg.value.readFile("output.mp3");
    const blob = new Blob([outputData], { type: "audio/mp3" });
    const url = URL.createObjectURL(blob);

    result.value = {
      operation: "提取音频",
      success: true,
      downloadUrl: url,
      fileName: "output.mp3",
    };
  } catch (error) {
    result.value = {
      operation: "提取音频",
      success: false,
      error: error.message,
    };
  }
};

// 调整分辨率
const resizeVideo = async () => {
  if (!videoFile.value || !ffmpeg.value) {
    result.value = {
      operation: "调整分辨率",
      success: false,
      error: "FFmpeg 未初始化或视频文件不存在",
    };
    return;
  }

  try {
    const arrayBuffer = await videoFile.value.arrayBuffer();
    await ffmpeg.value.writeFile("input", new Uint8Array(arrayBuffer));
    await ffmpeg.value.exec([
      "-i",
      "input",
      "-vf",
      "scale=640:480",
      "-c:v",
      "libx264",
      "output.mp4",
    ]);

    const outputData = await ffmpeg.value.readFile("output.mp4");
    const blob = new Blob([outputData], { type: "video/mp4" });
    const url = URL.createObjectURL(blob);

    result.value = {
      operation: "调整分辨率",
      success: true,
      downloadUrl: url,
      fileName: "output.mp4",
    };
  } catch (error) {
    result.value = {
      operation: "调整分辨率",
      success: false,
      error: error.message,
    };
  }
};

// 执行自定义命令
const executeCustomCommand = async () => {
  if (!videoFile.value || !ffmpeg.value || !customCommand.value.trim()) {
    result.value = {
      operation: "自定义命令",
      success: false,
      error: "FFmpeg 未初始化、视频文件不存在或命令为空",
    };
    return;
  }

  try {
    const command = customCommand.value.trim().split(" ");
    const arrayBuffer = await videoFile.value.arrayBuffer();
    await ffmpeg.value.writeFile("input", new Uint8Array(arrayBuffer));
    await ffmpeg.value.exec(command);

    const outputData = await ffmpeg.value.readFile("output");
    const blob = new Blob([outputData]);
    const url = URL.createObjectURL(blob);

    result.value = {
      operation: "自定义命令",
      success: true,
      downloadUrl: url,
      fileName: "output",
    };
  } catch (error) {
    result.value = {
      operation: "自定义命令",
      success: false,
      error: error.message,
    };
  }
};

// 组件销毁时清理资源
onBeforeUnmount(() => {
  if (videoUrl.value) {
    URL.revokeObjectURL(videoUrl.value);
  }
});
</script>

<style scoped>
.video-uploader {
  max-width: 800px;
  margin: 0 auto;
  padding: 20px;
}

.upload-section h2 {
  text-align: center;
  color: #333;
  margin-bottom: 30px;
}

.upload-area {
  border: 2px dashed #ddd;
  border-radius: 8px;
  padding: 40px;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s ease;
  margin-bottom: 30px;
}

.upload-area:hover {
  border-color: #007bff;
  background-color: #f8f9fa;
}

.upload-content {
  color: #666;
}

.upload-icon {
  font-size: 48px;
  margin-bottom: 10px;
}

.upload-hint {
  font-size: 14px;
  color: #999;
  margin-top: 10px;
}

.video-preview {
  margin-bottom: 30px;
}

.video-preview h3 {
  color: #333;
  margin-bottom: 15px;
}

.video-player {
  width: 100%;
  max-width: 600px;
  border-radius: 8px;
  margin-bottom: 15px;
}

.video-info {
  background-color: #f8f9fa;
  padding: 15px;
  border-radius: 8px;
}

.video-info p {
  margin: 5px 0;
  color: #666;
}

.ffmpeg-section {
  background-color: #f8f9fa;
  padding: 20px;
  border-radius: 8px;
}

.ffmpeg-section h3 {
  color: #333;
  margin-bottom: 20px;
}

.status-section {
  margin-bottom: 20px;
  padding: 15px;
  background-color: white;
  border-radius: 6px;
}

.status-section span {
  font-weight: bold;
}

.status-section span.not-loaded {
  color: #dc3545;
}

.status-section span.loading {
  color: #ffc107;
}

.status-section span.ready {
  color: #28a745;
}

.status-section span.error {
  color: #dc3545;
}

.operations {
  margin-bottom: 20px;
}

.operations h4 {
  color: #333;
  margin-bottom: 15px;
}

.operation-buttons {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.custom-command {
  margin-bottom: 20px;
}

.custom-command h4 {
  color: #333;
  margin-bottom: 15px;
}

.command-input {
  display: flex;
  gap: 10px;
  align-items: center;
}

.command-field {
  flex: 1;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-family: monospace;
}

.result-section {
  background-color: white;
  padding: 15px;
  border-radius: 6px;
  margin-top: 20px;
}

.result-section h4 {
  color: #333;
  margin-bottom: 15px;
}

.result-content p {
  margin: 5px 0;
  color: #666;
}

.download-section {
  margin-top: 15px;
}

.btn {
  padding: 10px 20px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.3s ease;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-primary {
  background-color: #007bff;
  color: white;
}

.btn-primary:hover:not(:disabled) {
  background-color: #0056b3;
}

.btn-secondary {
  background-color: #6c757d;
  color: white;
}

.btn-secondary:hover:not(:disabled) {
  background-color: #545b62;
}

.btn-success {
  background-color: #28a745;
  color: white;
  text-decoration: none;
  display: inline-block;
}

.btn-success:hover {
  background-color: #1e7e34;
}
</style>
