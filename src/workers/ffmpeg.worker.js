import { FFmpeg } from "@ffmpeg/ffmpeg";
import { toBlobURL, fetchFile } from "@ffmpeg/util";

let ffmpeg = null;

// 初始化 FFmpeg
async function initFFmpeg() {
  if (ffmpeg) return ffmpeg;

  ffmpeg = new FFmpeg();

  try {
    console.log("开始加载 FFmpeg 核心文件...");

    // 使用 fetch 方式加载
    const coreResponse = await fetch(
      "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.js"
    );
    const wasmResponse = await fetch(
      "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.wasm"
    );

    const coreBlob = await coreResponse.blob();
    const wasmBlob = await wasmResponse.blob();

    const coreURL = URL.createObjectURL(coreBlob);
    const wasmURL = URL.createObjectURL(wasmBlob);

    await ffmpeg.load({
      coreURL: coreURL,
      wasmURL: wasmURL,
    });

    console.log("FFmpeg 初始化成功");
    return ffmpeg;
  } catch (error) {
    console.error("FFmpeg 初始化失败:", error);

    // 尝试备用地址
    try {
      console.log("尝试备用地址...");

      const coreResponse = await fetch(
        "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.js"
      );
      const wasmResponse = await fetch(
        "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd/ffmpeg-core.wasm"
      );

      const coreBlob = await coreResponse.blob();
      const wasmBlob = await wasmResponse.blob();

      const coreURL = URL.createObjectURL(coreBlob);
      const wasmURL = URL.createObjectURL(wasmBlob);

      await ffmpeg.load({
        coreURL: coreURL,
        wasmURL: wasmURL,
      });

      console.log("FFmpeg 初始化成功（备用地址）");
      return ffmpeg;
    } catch (fallbackError) {
      console.error("备用地址也失败:", fallbackError);
      throw error;
    }
  }
}

// 处理主线程消息
self.onmessage = async function (e) {
  const { type, data } = e.data;

  try {
    switch (type) {
      case "init":
        await initFFmpeg();
        self.postMessage({ type: "init", success: true });
        break;

      case "execute":
        if (!ffmpeg) {
          await initFFmpeg();
        }

        const { command, inputFile, outputFileName } = data;

        console.log("执行命令:", command);
        console.log("输入文件:", inputFile ? "已提供" : "未提供");
        console.log("输出文件名:", outputFileName);

        // 写入输入文件
        if (inputFile) {
          console.log("写入输入文件...");
          await ffmpeg.writeFile("input", inputFile);
          console.log("输入文件写入成功");
        }

        // 执行命令
        console.log("开始执行 FFmpeg 命令...");
        await ffmpeg.exec(command);
        console.log("FFmpeg 命令执行完成");

        // 读取输出文件
        const outputData = await ffmpeg.readFile(outputFileName || "output");
        console.log("输出文件读取成功，大小:", outputData.length);

        self.postMessage({
          type: "execute",
          success: true,
          data: outputData,
        });
        break;

      default:
        self.postMessage({ type: "error", error: "Unknown command type" });
    }
  } catch (error) {
    console.error("Worker 错误:", error);
    self.postMessage({
      type: "error",
      error: error.message || "未知错误",
      details: error.stack,
    });
  }
};
