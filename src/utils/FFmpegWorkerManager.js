/**
 * FFmpeg Worker 管理类
 * 负责管理 Web Worker 的创建、通信和生命周期
 */
export class FFmpegWorkerManager {
  constructor() {
    this.worker = null;
    this.isInitialized = false;
    this.messageId = 0;
    this.pendingMessages = new Map();
    this.onProgress = null;
    this.onLog = null;
  }

  /**
   * 初始化 Worker
   */
  async init() {
    if (this.worker && this.isInitialized) {
      return;
    }

    return new Promise((resolve, reject) => {
      try {
        // 创建 Worker
        this.worker = new Worker('/src/workers/ffmpeg.worker.js', { 
          type: 'module' 
        });

        // 设置消息处理器
        this.worker.onmessage = (event) => {
          this.handleWorkerMessage(event);
        };

        this.worker.onerror = (error) => {
          console.error('Worker 错误:', error);
          reject(new Error(`Worker 创建失败: ${error.message}`));
        };

        // 发送初始化消息
        const initId = this.sendMessage('init', {});
        
        this.pendingMessages.set(initId, {
          resolve: () => {
            this.isInitialized = true;
            resolve();
          },
          reject: reject,
          type: 'init'
        });

      } catch (error) {
        reject(new Error(`Worker 初始化失败: ${error.message}`));
      }
    });
  }

  /**
   * 处理 Worker 消息
   */
  handleWorkerMessage(event) {
    const { type, id, success, error, data, message, progress, time } = event.data;

    switch (type) {
      case 'progress':
        if (this.onProgress) {
          this.onProgress({ progress, time });
        }
        break;

      case 'log':
        if (this.onLog) {
          this.onLog(message);
        }
        console.log('[Worker Log]:', message);
        break;

      case 'init':
      case 'execute':
      case 'getInfo':
        const pendingMessage = this.pendingMessages.get(id);
        if (pendingMessage) {
          this.pendingMessages.delete(id);
          if (success) {
            pendingMessage.resolve(data);
          } else {
            console.error(`Worker ${type} 操作失败:`, { error, id, type });
            const errorObj = new Error(error || '操作失败');
            errorObj.workerType = type;
            errorObj.workerId = id;
            pendingMessage.reject(errorObj);
          }
        } else {
          console.warn(`收到未知 ID 的 Worker 响应:`, { id, type, success, error });
        }
        break;

      case 'error':
        console.error('Worker 发送错误消息:', event.data);
        const errorMessage = this.pendingMessages.get(id);
        if (errorMessage) {
          this.pendingMessages.delete(id);
          const errorObj = new Error(error || '未知错误');
          errorObj.workerError = true;
          errorObj.details = event.data.details;
          errorMessage.reject(errorObj);
        } else {
          console.error('收到未知 ID 的 Worker 错误:', error);
        }
        break;

      default:
        console.warn('未知的 Worker 消息类型:', type);
    }
  }

  /**
   * 发送消息到 Worker
   */
  sendMessage(type, data) {
    const id = ++this.messageId;
    this.worker.postMessage({ type, data, id });
    return id;
  }

  /**
   * 执行 FFmpeg 命令
   */
  async execute(command, inputFile, options = {}) {
    if (!this.worker || !this.isInitialized) {
      await this.init();
    }

    return new Promise((resolve, reject) => {
      const messageId = this.sendMessage('execute', {
        command,
        inputFile,
        outputFileName: options.outputFileName,
        inputFileName: options.inputFileName
      });

      this.pendingMessages.set(messageId, {
        resolve,
        reject,
        type: 'execute'
      });
    });
  }

  /**
   * 获取视频信息
   */
  async getVideoInfo(inputFile, inputFileName = 'input') {
    if (!this.worker || !this.isInitialized) {
      await this.init();
    }

    return new Promise((resolve, reject) => {
      const messageId = this.sendMessage('getInfo', {
        infoInputFile: inputFile,
        infoInputFileName: inputFileName
      });

      this.pendingMessages.set(messageId, {
        resolve,
        reject,
        type: 'getInfo'
      });
    });
  }

  /**
   * 设置进度回调
   */
  setProgressCallback(callback) {
    this.onProgress = callback;
  }

  /**
   * 设置日志回调
   */
  setLogCallback(callback) {
    this.onLog = callback;
  }

  /**
   * 销毁 Worker
   */
  destroy() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.isInitialized = false;
      this.pendingMessages.clear();
    }
  }

  /**
   * 检查是否支持 Worker
   */
  static isSupported() {
    return typeof Worker !== 'undefined';
  }

  /**
   * 检查文件大小是否适合使用 Worker
   * 大于 10MB 的文件建议使用 Worker
   */
  static shouldUseWorker(fileSize) {
    const WORKER_THRESHOLD = 10 * 1024 * 1024; // 10MB
    return fileSize > WORKER_THRESHOLD;
  }
}
