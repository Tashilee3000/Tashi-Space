const scene = document.querySelector("#scrollScene");
const video = document.querySelector("#sourceVideo");
const canvas = document.querySelector("#videoCanvas");
const progressBar = document.querySelector("#progressBar");
const ctx = canvas.getContext("2d");

let videoReady = false;
let targetProgress = 0;
let displayProgress = 0;
let rafId = 0;
let lastDrawnTime = -1;

const maxCanvasWidth = 1600;
const easing = 0.09;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function resizeCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  const naturalWidth = Math.floor(window.innerWidth * ratio);
  const scale = Math.min(1, maxCanvasWidth / naturalWidth);
  canvas.width = Math.floor(naturalWidth * scale);
  canvas.height = Math.floor(window.innerHeight * ratio * scale);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  drawFrame();
}

function drawFrame() {
  if (!videoReady) return;

  const canvasRatio = canvas.width / canvas.height;
  const videoRatio = video.videoWidth / video.videoHeight;
  let sx = 0;
  let sy = 0;
  let sw = video.videoWidth;
  let sh = video.videoHeight;

  if (videoRatio > canvasRatio) {
    sw = video.videoHeight * canvasRatio;
    sx = (video.videoWidth - sw) / 2;
  } else {
    sh = video.videoWidth / canvasRatio;
    sy = (video.videoHeight - sh) / 2;
  }

  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
}

function getSceneProgress() {
  const rect = scene.getBoundingClientRect();
  const scrollable = scene.offsetHeight - window.innerHeight;
  return clamp(-rect.top / scrollable, 0, 1);
}

function updateFromScroll() {
  if (!videoReady) return;

  const progress = getSceneProgress();
  targetProgress = progress;
  progressBar.style.width = `${progress * 100}%`;

  if (!rafId) {
    rafId = requestAnimationFrame(tick);
  }
}

function tick() {
  if (!videoReady) return;

  displayProgress += (targetProgress - displayProgress) * easing;
  if (Math.abs(targetProgress - displayProgress) < 0.001) {
    displayProgress = targetProgress;
  }

  const nextTime = displayProgress * Math.max(video.duration - 0.05, 0);
  if (Math.abs(video.currentTime - nextTime) > 0.018) {
    video.currentTime = nextTime;
  }

  if (Math.abs(lastDrawnTime - video.currentTime) > 0.012) {
    drawFrame();
    lastDrawnTime = video.currentTime;
  }

  if (Math.abs(targetProgress - displayProgress) > 0.001) {
    rafId = requestAnimationFrame(tick);
  } else {
    rafId = 0;
  }
}

video.addEventListener("loadedmetadata", () => {
  videoReady = true;
  resizeCanvas();
  updateFromScroll();
});

video.addEventListener("seeked", drawFrame);
video.addEventListener("loadeddata", drawFrame);
window.addEventListener("resize", resizeCanvas);
window.addEventListener("scroll", updateFromScroll, { passive: true });

video.load();
