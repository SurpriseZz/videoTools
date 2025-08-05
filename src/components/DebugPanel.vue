<template>
  <div class="debug-panel">
    <h3>调试面板</h3>
    <div class="debug-content">
      <button @click="testFFmpegInit" class="btn btn-primary">
        测试 FFmpeg 初始化
      </button>
      <button @click="testSimpleCommand" class="btn btn-secondary">
        测试简单命令
      </button>
      <div class="debug-info">
        <p><strong>状态:</strong> {{ debugStatus }}</p>
        <p><strong>日志:</strong></p>
        <div class="log-container">
          <pre>{{ debugLogs.join("\n") }}</pre>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { FFmpeg } from "@ffmpeg/ffmpeg";

const debugStatus = ref("未开始");
const debugLogs = ref([]);

const addLog = (message) => {
  debugLogs.value.push(`[${new Date().toLocaleTimeString()}] ${message}`);
  console.log(message);
};

const testFFmpegInit = async () => {
  debugStatus.value = "初始化中...";
  addLog("开始测试 FFmpeg 初始化");

  // 检查浏览器兼容性
  addLog("检查浏览器兼容性...");
  if (typeof WebAssembly === "undefined") {
    addLog("错误: 浏览器不支持 WebAssembly");
    debugStatus.value = "初始化失败";
    return;
  }
  addLog("WebAssembly 支持正常");

  // 检查 SharedArrayBuffer 支持
  if (typeof SharedArrayBuffer === "undefined") {
    addLog("警告: 浏览器不支持 SharedArrayBuffer，可能影响性能");
  } else {
    addLog("SharedArrayBuffer 支持正常");
  }

  // 方法1: 尝试默认配置
  try {
    const ffmpeg = new FFmpeg();
    addLog("创建 FFmpeg 实例成功");
    addLog("尝试使用默认配置加载...");
    await ffmpeg.load();
    debugStatus.value = "初始化成功";
    addLog("FFmpeg 初始化成功（默认配置）");
    return;
  } catch (defaultError) {
    addLog(`默认配置失败: ${defaultError.message}`);
  }

  // 方法2: 尝试直接 URL
  try {
    addLog("尝试使用直接 URL...");
    const ffmpeg = new FFmpeg();

    await ffmpeg.load({
      coreURL: "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.js",
      wasmURL:
        "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.wasm",
    });

    debugStatus.value = "初始化成功";
    addLog("FFmpeg 初始化成功");
    return;
  } catch (directError) {
    addLog(`直接 URL 失败: ${directError.message}`);
  }

  // 方法3: 尝试备用地址
  try {
    addLog("尝试备用地址...");
    const ffmpeg = new FFmpeg();

    await ffmpeg.load({
      coreURL:
        "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.js",
      wasmURL:
        "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.wasm",
    });

    debugStatus.value = "初始化成功（备用地址）";
    addLog("FFmpeg 初始化成功（备用地址）");
    return;
  } catch (fallbackError) {
    addLog(`备用地址也失败: ${fallbackError.message}`);
  }

  // 所有方法都失败了
  debugStatus.value = "初始化失败";
  addLog("所有初始化方法都失败了");
};

const testSimpleCommand = async () => {
  debugStatus.value = "测试命令中...";
  addLog("开始测试简单命令");

  try {
    const ffmpeg = new FFmpeg();
    addLog("创建 FFmpeg 实例成功");

    // 使用 fetch 方式加载
    addLog("开始下载核心文件...");
    const coreResponse = await fetch(
      "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.js"
    );
    const wasmResponse = await fetch(
      "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.wasm"
    );

    addLog("核心文件下载完成");

    const coreBlob = await coreResponse.blob();
    const wasmBlob = await wasmResponse.blob();

    const coreURL = URL.createObjectURL(coreBlob);
    const wasmURL = URL.createObjectURL(wasmBlob);

    addLog("开始加载 FFmpeg...");
    await ffmpeg.load({
      coreURL: coreURL,
      wasmURL: wasmURL,
    });

    addLog("FFmpeg 加载完成，开始执行命令...");
    await ffmpeg.exec(["-version"]);

    debugStatus.value = "命令执行成功";
    addLog("命令执行成功");
  } catch (error) {
    debugStatus.value = "命令执行失败";
    addLog(`命令执行失败: ${error.message}`);
    addLog(`错误详情: ${error.stack}`);
  }
};
</script>

<style scoped>
.debug-panel {
  background-color: #f8f9fa;
  padding: 20px;
  border-radius: 8px;
  margin: 20px 0;
}

.debug-panel h3 {
  color: #333;
  margin-bottom: 15px;
}

.debug-content {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.debug-info {
  background-color: white;
  padding: 15px;
  border-radius: 6px;
}

.log-container {
  background-color: #f1f3f4;
  padding: 10px;
  border-radius: 4px;
  max-height: 200px;
  overflow-y: auto;
  font-family: monospace;
  font-size: 12px;
}

.log-container pre {
  margin: 0;
  white-space: pre-wrap;
  word-wrap: break-word;
}

.btn {
  padding: 10px 20px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.3s ease;
}

.btn-primary {
  background-color: #007bff;
  color: white;
}

.btn-primary:hover {
  background-color: #0056b3;
}

.btn-secondary {
  background-color: #6c757d;
  color: white;
}

.btn-secondary:hover {
  background-color: #545b62;
}
</style>
