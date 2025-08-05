<script setup>
import VideoUploader from "./components/VideoUploader.vue";
import DebugPanel from "./components/DebugPanel.vue";
</script>

<template>
  <div id="app">
    <header class="app-header">
      <h1>视频处理工具</h1>
      <p>基于 FFmpeg.wasm 的在线视频处理应用</p>
    </header>
    <main>
      <DebugPanel />
      <VideoUploader />
    </main>
  </div>
</template>

<style scoped>
#app {
  min-height: 100vh;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.app-header {
  text-align: center;
  padding: 40px 20px;
  color: white;
}

.app-header h1 {
  font-size: 2.5rem;
  margin-bottom: 10px;
  font-weight: 300;
}

.app-header p {
  font-size: 1.1rem;
  opacity: 0.9;
  margin: 0;
}

main {
  padding: 20px;
}
</style>
