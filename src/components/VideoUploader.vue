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
          <p v-if="videoFile">文件大小: {{ formatFileSize(videoFile.size) }}</p>
          <p v-if="videoFile">
            处理模式:
            <span :class="useWorker ? 'worker-mode' : 'main-mode'">
              {{ useWorker ? "Web Worker" : "主线程" }}
            </span>
          </p>
        </div>

        <!-- 处理进度 -->
        <div v-if="isLoading" class="progress-section">
          <div class="progress-info">
            <span>处理中...</span>
            <span>{{ processingProgress }}%</span>
          </div>
          <div class="progress-bar">
            <div
              class="progress-fill"
              :style="{ width: processingProgress + '%' }"
            ></div>
          </div>
        </div>

        <!-- 处理日志 -->
        <div v-if="processingLogs.length > 0" class="logs-section">
          <h4>处理日志</h4>
          <div class="logs-container">
            <div
              v-for="(log, index) in processingLogs.slice(-10)"
              :key="index"
              class="log-entry"
            >
              {{ log }}
            </div>
          </div>
        </div>

        <button
          v-if="ffmpegStatus === 'not-loaded'"
          @click="initFFmpeg"
          :disabled="isLoading"
          class="btn btn-primary"
        >
          {{
            isLoading
              ? useWorker
                ? "初始化 Worker 中..."
                : "初始化 FFmpeg 中..."
              : "初始化 FFmpeg"
          }}
        </button>

        <!-- 操作按钮 -->
        <div v-if="ffmpegStatus === 'ready'" class="operations">
          <h4>常用操作</h4>
          <div class="operation-buttons">
            <button @click="getVideoInfo" class="btn btn-secondary">
              获取视频信息
            </button>
            <button
              @click="convertToGif"
              :disabled="!videoFile || ffmpegStatus !== 'ready' || isLoading"
              class="btn btn-success"
            >
              {{ isLoading ? "处理中..." : "转换为GIF" }}
            </button>
            <button
              @click="extractAudio"
              :disabled="!videoFile || ffmpegStatus !== 'ready' || isLoading"
              class="btn btn-warning"
            >
              {{ isLoading ? "处理中..." : "提取音频" }}
            </button>
            <button
              @click="resizeVideo"
              :disabled="!videoFile || ffmpegStatus !== 'ready' || isLoading"
              class="btn btn-secondary"
            >
              {{ isLoading ? "处理中..." : "调整分辨率" }}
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
            <button
              @click="executeCustomCommand"
              :disabled="
                !videoFile ||
                ffmpegStatus !== 'ready' ||
                !customCommand.trim() ||
                isLoading
              "
              class="btn btn-primary"
            >
              {{ isLoading ? "处理中..." : "执行命令" }}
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
import { FFmpegWorkerManager } from "../utils/FFmpegWorkerManager.js";

// 响应式数据
const videoFile = ref(null);
const videoUrl = ref("");
const ffmpeg = ref(null);
const ffmpegStatus = ref("not-loaded");
const isLoading = ref(false);
const result = ref(null);
const videoPlayer = ref(null);

// Worker 相关状态
const workerManager = ref(null);
const useWorker = ref(false);
const processingProgress = ref(0);
const processingLogs = ref([]);

// 自定义命令输入
const customCommand = ref("");

// 文件大小阈值 (10MB)
const WORKER_THRESHOLD = 10 * 1024 * 1024;

// 检查是否应该使用 Worker
const shouldUseWorkerForFile = (file) => {
  return (
    file && file.size > WORKER_THRESHOLD && FFmpegWorkerManager.isSupported()
  );
};

// 初始化 Worker 管理器
const initWorkerManager = async () => {
  if (!workerManager.value) {
    workerManager.value = new FFmpegWorkerManager();

    // 设置进度回调
    workerManager.value.setProgressCallback(({ progress, time }) => {
      processingProgress.value = Math.round(progress * 100);
      console.log(`处理进度: ${processingProgress.value}%, 时间: ${time}`);
    });

    // 设置日志回调
    workerManager.value.setLogCallback((message) => {
      processingLogs.value.push(`[Worker] ${message}`);
      if (processingLogs.value.length > 100) {
        processingLogs.value = processingLogs.value.slice(-50);
      }
    });
  }

  await workerManager.value.init();
};

// DOM 引用
const fileInput = ref(null);

// 触发文件选择
const triggerFileInput = () => {
  fileInput.value?.click();
};

// 处理文件选择
const handleFileSelect = async (event) => {
  const file = event.target.files[0];
  if (file) {
    videoFile.value = file;
    videoUrl.value = URL.createObjectURL(file);

    // 检查是否应该使用 Worker
    useWorker.value = shouldUseWorkerForFile(file);

    console.log(`文件大小: ${formatFileSize(file.size)}`);
    console.log(`建议使用 ${useWorker.value ? "Worker" : "主线程"} 处理`);

    // 重置状态
    ffmpegStatus.value = "not-loaded";
    result.value = null;
    processingProgress.value = 0;
    processingLogs.value = [];
  }
};

// 处理拖拽上传
const handleDrop = async (event) => {
  event.preventDefault();
  const files = event.dataTransfer.files;
  if (files.length > 0) {
    const file = files[0];
    videoFile.value = file;
    videoUrl.value = URL.createObjectURL(file);

    // 检查是否应该使用 Worker
    useWorker.value = shouldUseWorkerForFile(file);

    console.log(`文件大小: ${formatFileSize(file.size)}`);
    console.log(`建议使用 ${useWorker.value ? "Worker" : "主线程"} 处理`);

    // 重置状态
    ffmpegStatus.value = "not-loaded";
    result.value = null;
    processingProgress.value = 0;
    processingLogs.value = [];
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

// 智能初始化 FFmpeg（主线程或 Worker）
const initFFmpeg = async () => {
  isLoading.value = true;
  ffmpegStatus.value = "loading";
  processingProgress.value = 0;
  processingLogs.value = [];

  try {
    console.log("=== FFmpeg 初始化开始 ===");
    console.log(`使用模式: ${useWorker.value ? "Web Worker" : "主线程"}`);

    if (useWorker.value) {
      // 使用 Worker 模式
      console.log("初始化 Worker 模式...");
      await initWorkerManager();
      console.log("✅ FFmpeg Worker 初始化成功");
    } else {
      // 使用主线程模式
      console.log("初始化主线程模式...");
      await initMainThreadFFmpeg();
      console.log("✅ FFmpeg 主线程初始化成功");
    }

    ffmpegStatus.value = "ready";
    isLoading.value = false;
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

// 主线程 FFmpeg 初始化（原有逻辑）
const initMainThreadFFmpeg = async () => {
  console.log("FFmpeg 版本:", FFmpeg.version || "未知");
  console.log("浏览器环境:", {
    userAgent: navigator.userAgent,
    crossOriginIsolated: window.crossOriginIsolated,
    isSecureContext: window.isSecureContext,
    protocol: location.protocol,
    hostname: location.hostname,
    port: location.port,
  });

  // 创建新的 FFmpeg 实例
  ffmpeg.value = new FFmpeg();
  console.log("FFmpeg 实例创建成功");

  // 添加日志监听器（安全方式）
  try {
    if (typeof ffmpeg.value.on === "function") {
      ffmpeg.value.on("log", ({ message }) => {
        console.log("[FFmpeg Log]:", message);
        processingLogs.value.push(`[Main] ${message}`);
        if (processingLogs.value.length > 100) {
          processingLogs.value = processingLogs.value.slice(-50);
        }
      });
      console.log("日志监听器添加成功");
    }
  } catch (logError) {
    console.log("日志监听器添加失败，继续初始化...", logError.message);
  }

  // 尝试多种初始化方法
  const initMethods = [
    // 方法1: 默认方法
    async () => {
      console.log("尝试默认初始化...");
      await ffmpeg.value.load();
      console.log("✅ FFmpeg 初始化成功（默认方法）");
    },

    // 方法2: toBlobURL + CDN
    async () => {
      const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";
      const coreURL = await toBlobURL(
        `${baseURL}/ffmpeg-core.js`,
        "text/javascript"
      );
      const wasmURL = await toBlobURL(
        `${baseURL}/ffmpeg-core.wasm`,
        "application/wasm"
      );

      console.log("尝试 toBlobURL + CDN 初始化...");
      await ffmpeg.value.load({ coreURL, wasmURL });
      console.log("✅ FFmpeg 初始化成功（toBlobURL + CDN）");
    },

    // 方法3: 本地文件
    async () => {
      const baseURL = window.location.origin;
      const coreURL = `${baseURL}/ffmpeg/ffmpeg-core.js`;
      const wasmURL = `${baseURL}/ffmpeg/ffmpeg-core.wasm`;

      console.log("尝试本地文件初始化...");
      const coreResponse = await fetch(coreURL);
      const wasmResponse = await fetch(wasmURL);

      if (coreResponse.ok && wasmResponse.ok) {
        await ffmpeg.value.load({ coreURL, wasmURL });
        console.log("✅ FFmpeg 初始化成功（本地文件）");
      } else {
        throw new Error(
          `本地文件不可访问: Core(${coreResponse.status}), WASM(${wasmResponse.status})`
        );
      }
    },
  ];

  for (const [index, method] of initMethods.entries()) {
    try {
      await method();
      return;
    } catch (error) {
      console.log(`❌ 初始化方法 ${index + 1} 失败:`, error.message);
      if (index === initMethods.length - 1) {
        throw new Error(`所有初始化方法都失败了。最后错误: ${error.message}`);
      }
    }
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

// 统一的 FFmpeg 命令执行接口
const executeFFmpegCommand = async (
  command,
  operation,
  outputFileName = null
) => {
  if (!videoFile.value) {
    result.value = {
      operation,
      success: false,
      error: "视频文件不存在",
    };
    return;
  }

  // 检查 FFmpeg 是否已初始化
  if (ffmpegStatus.value !== "ready") {
    await initFFmpeg();
    if (ffmpegStatus.value !== "ready") {
      result.value = {
        operation,
        success: false,
        error: "FFmpeg 初始化失败",
      };
      return;
    }
  }

  isLoading.value = true;
  processingProgress.value = 0;

  try {
    let outputData;

    if (useWorker.value && workerManager.value) {
      // 使用 Worker 模式
      console.log(`[Worker] 执行操作: ${operation}`);
      console.log(`[Worker] 命令:`, command);
      console.log(`[Worker] 输入文件:`, {
        name: videoFile.value.name,
        size: videoFile.value.size,
        type: videoFile.value.type,
      });
      console.log(`[Worker] 输出文件名:`, outputFileName);

      outputData = await workerManager.value.execute(command, videoFile.value, {
        outputFileName,
        inputFileName: "input",
      });

      console.log(
        `[Worker] 执行完成，输出数据大小:`,
        outputData ? outputData.length : "null"
      );
    } else {
      // 使用主线程模式
      console.log(`[Main] 执行操作: ${operation}`);
      const arrayBuffer = await videoFile.value.arrayBuffer();
      await ffmpeg.value.writeFile("input", new Uint8Array(arrayBuffer));
      await ffmpeg.value.exec(command);

      if (outputFileName) {
        outputData = await ffmpeg.value.readFile(outputFileName);
      }
    }

    if (outputData && outputFileName) {
      // 创建下载链接
      const mimeType = getMimeType(outputFileName);
      const blob = new Blob([outputData], { type: mimeType });
      const downloadUrl = URL.createObjectURL(blob);

      result.value = {
        operation,
        success: true,
        downloadUrl,
        fileName: outputFileName,
      };
    } else {
      result.value = {
        operation,
        success: true,
      };
    }
  } catch (error) {
    console.error(`${operation}失败:`, error);
    console.error(`错误详情:`, {
      message: error.message,
      stack: error.stack,
      name: error.name,
      cause: error.cause,
    });

    result.value = {
      operation,
      success: false,
      error: error.message || "未知错误",
      details: error.stack || "无堆栈信息",
      errorType: error.name || "未知类型",
    };
  } finally {
    isLoading.value = false;
  }
};

// 获取文件的 MIME 类型
const getMimeType = (fileName) => {
  const ext = fileName.split(".").pop().toLowerCase();
  const mimeTypes = {
    mp4: "video/mp4",
    avi: "video/avi",
    mov: "video/quicktime",
    gif: "image/gif",
    mp3: "audio/mp3",
    wav: "audio/wav",
    webm: "video/webm",
  };
  return mimeTypes[ext] || "application/octet-stream";
};

// 获取视频信息
const getVideoInfo = async () => {
  await executeFFmpegCommand(
    ["-i", "input", "-f", "null", "-"],
    "获取视频信息"
  );
};

// 转换为GIF
const convertToGif = async () => {
  await executeFFmpegCommand(
    ["-i", "input", "-vf", "fps=10,scale=320:-1", "output.gif"],
    "转换为GIF",
    "output.gif"
  );
};

// 提取音频
const extractAudio = async () => {
  await executeFFmpegCommand(
    ["-i", "input", "-vn", "-acodec", "mp3", "output.mp3"],
    "提取音频",
    "output.mp3"
  );
};

// 调整分辨率
const resizeVideo = async () => {
  await executeFFmpegCommand(
    ["-i", "input", "-vf", "scale=640:480", "-c:v", "libx264", "output.mp4"],
    "调整分辨率",
    "output.mp4"
  );
};

// 执行自定义命令
const executeCustomCommand = async () => {
  if (!customCommand.value.trim()) {
    result.value = {
      operation: "自定义命令",
      success: false,
      error: "命令不能为空",
    };
    return;
  }

  const command = customCommand.value.trim().split(" ");
  // 假设输出文件名为 "output"，用户可以在命令中指定
  const outputFileName = command.includes("output.mp4")
    ? "output.mp4"
    : command.includes("output.gif")
    ? "output.gif"
    : command.includes("output.mp3")
    ? "output.mp3"
    : "output";

  await executeFFmpegCommand(command, "自定义命令", outputFileName);
};

// 组件销毁时清理资源
onBeforeUnmount(() => {
  if (videoUrl.value) {
    URL.revokeObjectURL(videoUrl.value);
  }

  // 清理 Worker 资源
  if (workerManager.value) {
    workerManager.value.destroy();
    workerManager.value = null;
  }

  // 清理结果下载链接
  if (result.value && result.value.downloadUrl) {
    URL.revokeObjectURL(result.value.downloadUrl);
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

.worker-mode {
  color: #007bff;
  font-weight: bold;
}

.main-mode {
  color: #6c757d;
  font-weight: bold;
}

/* 进度条样式 */
.progress-section {
  margin-bottom: 20px;
  padding: 15px;
  background-color: white;
  border-radius: 6px;
}

.progress-info {
  display: flex;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 14px;
  color: #666;
}

.progress-bar {
  width: 100%;
  height: 8px;
  background-color: #e9ecef;
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #007bff, #0056b3);
  border-radius: 4px;
  transition: width 0.3s ease;
}

/* 日志样式 */
.logs-section {
  margin-bottom: 20px;
  padding: 15px;
  background-color: white;
  border-radius: 6px;
}

.logs-section h4 {
  color: #333;
  margin-bottom: 10px;
  font-size: 16px;
}

.logs-container {
  max-height: 200px;
  overflow-y: auto;
  background-color: #f8f9fa;
  border: 1px solid #dee2e6;
  border-radius: 4px;
  padding: 10px;
}

.log-entry {
  font-family: "Courier New", monospace;
  font-size: 12px;
  color: #495057;
  margin-bottom: 4px;
  line-height: 1.4;
}

.log-entry:last-child {
  margin-bottom: 0;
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

/* 响应式设计 */
@media (max-width: 768px) {
  .operation-buttons {
    grid-template-columns: 1fr;
  }

  .command-input {
    flex-direction: column;
  }

  .command-field {
    margin-bottom: 10px;
  }

  .logs-container {
    max-height: 150px;
  }
}

.result-content p {
  margin: 5px 0;
  color: #666;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn.btn-success {
  background-color: #28a745;
  border-color: #28a745;
  color: white;
}

.btn.btn-success:hover:not(:disabled) {
  background-color: #218838;
  border-color: #1e7e34;
}

.btn.btn-warning {
  background-color: #ffc107;
  border-color: #ffc107;
  color: #212529;
}

.btn.btn-warning:hover:not(:disabled) {
  background-color: #e0a800;
  border-color: #d39e00;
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
