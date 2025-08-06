import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL, fetchFile } from "@ffmpeg/util";

let ffmpeg = null;
let isInitialized = false;

// 初始化 FFmpeg
async function initFFmpeg() {
  if (ffmpeg && isInitialized) return ffmpeg;

  ffmpeg = new FFmpeg();

  // 添加日志监听器（安全方式）
  try {
    if (typeof ffmpeg.on === 'function') {
      ffmpeg.on('log', ({ message }) => {
        console.log('[FFmpeg Worker Log]:', message);
        self.postMessage({
          type: 'log',
          message: message
        });
      });
      
      ffmpeg.on('progress', ({ progress, time }) => {
        self.postMessage({
          type: 'progress',
          progress: progress,
          time: time
        });
      });
    }
  } catch (logError) {
    console.log("日志监听器添加失败，继续初始化...", logError.message);
  }

  // 尝试多种初始化方法
  const initMethods = [
    // 方法1: 本地文件
    async () => {
      const baseURL = self.location.origin;
      const coreURL = `${baseURL}/ffmpeg/ffmpeg-core.js`;
      const wasmURL = `${baseURL}/ffmpeg/ffmpeg-core.wasm`;
      
      console.log("尝试本地文件初始化...");
      await ffmpeg.load({ coreURL, wasmURL });
      console.log("✅ FFmpeg Worker 初始化成功（本地文件）");
    },
    
    // 方法2: toBlobURL + unpkg
    async () => {
      const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";
      const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
      const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');
      
      console.log("尝试 toBlobURL + unpkg 初始化...");
      await ffmpeg.load({ coreURL, wasmURL });
      console.log("✅ FFmpeg Worker 初始化成功（toBlobURL + unpkg）");
    },
    
    // 方法3: toBlobURL + jsdelivr
    async () => {
      const baseURL = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd";
      const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
      const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');
      
      console.log("尝试 toBlobURL + jsdelivr 初始化...");
      await ffmpeg.load({ coreURL, wasmURL });
      console.log("✅ FFmpeg Worker 初始化成功（toBlobURL + jsdelivr）");
    },
    
    // 方法4: 默认方法
    async () => {
      console.log("尝试默认初始化...");
      await ffmpeg.load();
      console.log("✅ FFmpeg Worker 初始化成功（默认方法）");
    }
  ];

  for (const [index, method] of initMethods.entries()) {
    try {
      await method();
      isInitialized = true;
      return ffmpeg;
    } catch (error) {
      console.log(`❌ 初始化方法 ${index + 1} 失败:`, error.message);
      if (index === initMethods.length - 1) {
        throw new Error(`所有初始化方法都失败了。最后错误: ${error.message}`);
      }
    }
  }
}

// 处理主线程消息
self.onmessage = async function (e) {
  const { type, data, id } = e.data;

  try {
    switch (type) {
      case "init":
        console.log("Worker: 开始初始化 FFmpeg...");
        await initFFmpeg();
        self.postMessage({ 
          type: "init", 
          success: true, 
          id: id,
          message: "FFmpeg Worker 初始化成功"
        });
        break;

      case "execute":
        console.log("Worker: 收到执行命令请求");
        
        if (!ffmpeg || !isInitialized) {
          console.log("Worker: FFmpeg 未初始化，开始初始化...");
          await initFFmpeg();
        }

        const { command, inputFile, outputFileName, inputFileName } = data;
        const actualInputName = inputFileName || "input";
        const actualOutputName = outputFileName || "output";

        console.log("Worker: 执行参数:", {
          command,
          inputFileName: actualInputName,
          outputFileName: actualOutputName,
          inputFileSize: inputFile ? inputFile.length : 0
        });

        // 写入输入文件
        if (inputFile) {
          console.log(`Worker: 写入输入文件 ${actualInputName}...`);
          console.log(`Worker: 输入文件类型:`, typeof inputFile);
          console.log(`Worker: 输入文件是否为 File:`, inputFile instanceof File);
          console.log(`Worker: 输入文件大小:`, inputFile.size || inputFile.length || 'unknown');
          
          // 如果是 File 对象，需要转换为 Uint8Array
          let fileData;
          if (inputFile instanceof File) {
            console.log(`Worker: 转换 File 对象为 ArrayBuffer...`);
            const arrayBuffer = await inputFile.arrayBuffer();
            fileData = new Uint8Array(arrayBuffer);
            console.log(`Worker: 转换完成，数据大小:`, fileData.length);
          } else {
            fileData = inputFile;
          }
          
          await ffmpeg.writeFile(actualInputName, fileData);
          console.log("Worker: 输入文件写入成功");
        } else {
          console.error("Worker: 输入文件为空或未定义!");
          throw new Error("输入文件为空");
        }

        // 执行命令
        console.log("Worker: 开始执行 FFmpeg 命令:", command);
        await ffmpeg.exec(command);
        console.log("Worker: FFmpeg 命令执行完成");

        // 读取输出文件
        console.log(`Worker: 读取输出文件 ${actualOutputName}...`);
        const outputData = await ffmpeg.readFile(actualOutputName);
        console.log("Worker: 输出文件读取成功，大小:", outputData.length);

        // 清理文件
        try {
          if (inputFile) await ffmpeg.deleteFile(actualInputName);
          await ffmpeg.deleteFile(actualOutputName);
          console.log("Worker: 临时文件清理完成");
        } catch (cleanupError) {
          console.log("Worker: 文件清理失败（忽略）:", cleanupError.message);
        }

        self.postMessage({
          type: "execute",
          success: true,
          data: outputData,
          id: id,
          message: "命令执行成功"
        });
        break;

      case "getInfo":
        if (!ffmpeg || !isInitialized) {
          await initFFmpeg();
        }

        const { infoInputFile, infoInputFileName } = data;
        const infoFileName = infoInputFileName || "info_input";

        if (infoInputFile) {
          await ffmpeg.writeFile(infoFileName, infoInputFile);
        }

        // 获取视频信息
        await ffmpeg.exec(['-i', infoFileName, '-f', 'null', '-']);
        
        // 清理文件
        try {
          if (infoInputFile) await ffmpeg.deleteFile(infoFileName);
        } catch (cleanupError) {
          console.log("Worker: 信息查询文件清理失败（忽略）:", cleanupError.message);
        }

        self.postMessage({
          type: "getInfo",
          success: true,
          id: id,
          message: "视频信息获取完成（请查看日志）"
        });
        break;

      default:
        self.postMessage({ 
          type: "error", 
          error: `未知命令类型: ${type}`,
          id: id
        });
    }
  } catch (error) {
    console.error("Worker 错误:", error);
    self.postMessage({
      type: "error",
      error: error.message || "未知错误",
      details: error.stack,
      id: id
    });
  }
};
