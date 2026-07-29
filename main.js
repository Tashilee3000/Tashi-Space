const THREE = window.THREE;
const canvas = document.querySelector("#stage");
const progressBar = document.querySelector(".progress span");
const scenePanels = [...document.querySelectorAll("[data-scene]")];
const workItems = [...document.querySelectorAll(".work-item")];
const sideRailNumber = document.querySelector(".side-rail span:first-child");
const sideRailLabel = document.querySelector(".side-rail span:last-child");

if (!THREE || !window.SPHERE_FRACTURED_GLB_BASE64) {
  const message = document.createElement("div");
  message.className = "load-error";
  message.textContent = "Three.js or embedded model data failed to load.";
  document.body.appendChild(message);
  throw new Error("Missing Three.js or embedded model data.");
}

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000000, 0.045);

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 7.6);

const rig = new THREE.Group();
scene.add(rig);

scene.add(new THREE.AmbientLight(0xffffff, 0.12));

const topLight = new THREE.DirectionalLight(0xffffff, 3.3);
topLight.position.set(-2.5, 4.2, 3.8);
scene.add(topLight);

const rimLight = new THREE.PointLight(0x9ba2aa, 14, 18);
rimLight.position.set(3.8, 1.3, -2.7);
scene.add(rimLight);

const lowLight = new THREE.PointLight(0x272a2d, 8, 14);
lowLight.position.set(-3.2, -3.6, 2.4);
scene.add(lowLight);

const shardMaterial = new THREE.MeshStandardMaterial({
  color: 0x070809,
  metalness: 0.62,
  roughness: 0.34,
  side: THREE.DoubleSide,
});

const highlightMaterial = new THREE.MeshStandardMaterial({
  color: 0x111316,
  metalness: 0.52,
  roughness: 0.29,
  side: THREE.DoubleSide,
});

const edgeMaterial = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.055,
  wireframe: true,
});

const fragments = [];
let modelReady = false;
let loadProgress = document.createElement("div");
loadProgress.className = "load-error";
loadProgress.textContent = "Loading fractured sphere...";
document.body.appendChild(loadProgress);

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeInOut(value) {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function getScrollProgress() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const value = max > 0 ? clamp01(window.scrollY / max) : 0;
  if (progressBar) progressBar.style.width = `${value * 100}%`;
  return value;
}

function randomUnitVector(index) {
  const a = index * 2.399963229728653;
  const z = 1 - ((index % 84) / 83) * 2;
  const r = Math.sqrt(Math.max(0, 1 - z * z));
  return new THREE.Vector3(Math.cos(a) * r, z, Math.sin(a) * r).normalize();
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function parseGlb(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("Invalid GLB magic.");
  const length = view.getUint32(8, true);
  let offset = 12;
  let json = null;
  let bin = null;

  while (offset < length) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    offset += 8;
    if (chunkType === 0x4e4f534a) {
      const text = new TextDecoder().decode(new Uint8Array(buffer, offset, chunkLength));
      json = JSON.parse(text.trim());
    } else if (chunkType === 0x004e4942) {
      bin = buffer.slice(offset, offset + chunkLength);
    }
    offset += chunkLength;
  }

  if (!json || !bin) throw new Error("Missing GLB JSON or BIN chunk.");
  return { json, bin };
}

function componentArray(componentType) {
  return {
    5120: Int8Array,
    5121: Uint8Array,
    5122: Int16Array,
    5123: Uint16Array,
    5125: Uint32Array,
    5126: Float32Array,
  }[componentType];
}

function componentBytes(componentType) {
  return {
    5120: 1,
    5121: 1,
    5122: 2,
    5123: 2,
    5125: 4,
    5126: 4,
  }[componentType];
}

function itemSize(type) {
  return { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
}

function readAccessor(gltf, bin, accessorIndex) {
  const accessor = gltf.accessors[accessorIndex];
  const bufferView = gltf.bufferViews[accessor.bufferView];
  const ArrayType = componentArray(accessor.componentType);
  const size = itemSize(accessor.type);
  const byteOffset = (bufferView.byteOffset || 0) + (accessor.byteOffset || 0);
  const count = accessor.count * size;
  const componentSize = componentBytes(accessor.componentType);
  const compactStride = size * componentSize;
  const stride = bufferView.byteStride || compactStride;

  if (stride === compactStride) return new ArrayType(bin, byteOffset, count);

  const output = new ArrayType(count);
  for (let i = 0; i < accessor.count; i += 1) {
    const source = new ArrayType(bin, byteOffset + i * stride, size);
    output.set(source, i * size);
  }
  return output;
}

function nodeTransform(node) {
  const position = new THREE.Vector3(...(node.translation || [0, 0, 0]));
  const quaternion = new THREE.Quaternion(...(node.rotation || [0, 0, 0, 1]));
  const scale = new THREE.Vector3(...(node.scale || [1, 1, 1]));
  return { position, quaternion, scale };
}

function buildModelFromEmbeddedGlb() {
  try {
    const { json, bin } = parseGlb(base64ToArrayBuffer(window.SPHERE_FRACTURED_GLB_BASE64));
    const meshNodes = (json.nodes || [])
      .map((node, nodeIndex) => ({ node, nodeIndex }))
      .filter(({ node }) => node.mesh !== undefined);

    const rawEntries = meshNodes.map(({ node }, index) => {
      const primitive = json.meshes[node.mesh].primitives[0];
      const positions = readAccessor(json, bin, primitive.attributes.POSITION);
      const normals = primitive.attributes.NORMAL !== undefined
        ? readAccessor(json, bin, primitive.attributes.NORMAL)
        : null;
      const indices = primitive.indices !== undefined ? readAccessor(json, bin, primitive.indices) : null;
      const transform = nodeTransform(node);
      return { index, positions, normals, indices, transform };
    });

    const allPoints = [];
    rawEntries.forEach((entry) => {
      for (let i = 0; i < entry.positions.length; i += 3) {
        const point = new THREE.Vector3(entry.positions[i], entry.positions[i + 1], entry.positions[i + 2])
          .multiply(entry.transform.scale)
          .applyQuaternion(entry.transform.quaternion)
          .add(entry.transform.position);
        allPoints.push(point);
      }
    });

    const box = new THREE.Box3().setFromPoints(allPoints);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const modelScale = 3.35 / Math.max(size.x, size.y, size.z);

    rawEntries.forEach((entry, index) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(entry.positions), 3));
      if (entry.normals) geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(entry.normals), 3));
      if (entry.indices) geometry.setIndex(new THREE.BufferAttribute(new entry.indices.constructor(entry.indices), 1));
      if (!entry.normals) geometry.computeVertexNormals();

      const mesh = new THREE.Mesh(geometry, index % 7 === 0 ? highlightMaterial : shardMaterial);
      const wire = new THREE.Mesh(geometry, edgeMaterial);
      wire.scale.setScalar(1.006);
      mesh.add(wire);

      const finalPosition = entry.transform.position.clone().sub(center).multiplyScalar(modelScale);
      const finalQuaternion = entry.transform.quaternion.clone();
      const finalScale = entry.transform.scale.clone().multiplyScalar(modelScale);

      const normal = finalPosition.length() > 0.01 ? finalPosition.clone().normalize() : randomUnitVector(index);
      const tangentA = new THREE.Vector3(-normal.z, 0, normal.x).normalize();
      if (tangentA.length() < 0.01) tangentA.set(1, 0, 0);
      const tangentB = new THREE.Vector3().crossVectors(normal, tangentA).normalize();
      const sideOffset = tangentA.multiplyScalar(Math.sin(index * 1.73) * 1.15)
        .add(tangentB.multiplyScalar(Math.cos(index * 2.11) * 0.9));
      const burst = finalPosition.clone()
        .add(normal.clone().multiplyScalar(4.6 + Math.random() * 2.6))
        .add(sideOffset.clone().multiplyScalar(1.8));
      const orbit = finalPosition.clone()
        .add(normal.clone().multiplyScalar(2.15 + (index % 5) * 0.16))
        .add(sideOffset.clone().multiplyScalar(0.55));
      const staging = finalPosition.clone()
        .add(normal.clone().multiplyScalar(1.18 + (index % 4) * 0.08))
        .add(sideOffset.clone().multiplyScalar(0.16));
      const delay = 0.03 + ((normal.y + 1) * 0.5) * 0.18 + ((index % 9) / 9) * 0.1;

      const startQuaternion = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI)
      );
      const orbitQuaternion = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(Math.sin(index) * 1.1, Math.cos(index * 0.7) * 0.9, Math.sin(index * 0.31) * 0.8)
      );

      mesh.position.copy(burst);
      mesh.quaternion.copy(startQuaternion);
      mesh.scale.copy(finalScale);
      rig.add(mesh);

      fragments.push({
        mesh,
        finalPosition,
        finalQuaternion,
        finalScale,
        burst,
        orbit,
        staging,
        normal,
        delay,
        startQuaternion,
        orbitQuaternion,
        phase: Math.random() * Math.PI * 2,
      });
    });

    loadProgress.remove();
    modelReady = true;
  } catch (error) {
    loadProgress.textContent = "Failed to parse embedded fractured sphere.";
    console.error(error);
  }
}

buildModelFromEmbeddedGlb();

let pointerX = 0;
let pointerY = 0;
let px = 0;
let py = 0;
let scroll = getScrollProgress();
let smooth = scroll;
let activeScene = "orbital";

function updateActiveContent() {
  const anchor = window.innerHeight * 0.52;
  let currentPanel = scenePanels[0];
  let closest = Infinity;

  scenePanels.forEach((panel) => {
    const rect = panel.getBoundingClientRect();
    const distance = Math.abs(rect.top + rect.height * 0.5 - anchor);
    if (distance < closest) {
      closest = distance;
      currentPanel = panel;
    }
  });

  activeScene = currentPanel?.dataset.scene || "orbital";

  let currentWork = null;
  workItems.forEach((item) => {
    const rect = item.getBoundingClientRect();
    const isActive = rect.top < window.innerHeight * 0.62 && rect.bottom > window.innerHeight * 0.38;
    item.classList.toggle("is-active", isActive);
    if (isActive) currentWork = item;
  });

  if (sideRailNumber && sideRailLabel) {
    const labels = {
      orbital: ["01", "Brand Mother System"],
      index: ["02", "Work Index"],
      work: [currentWork?.querySelector(".work-count")?.textContent?.slice(0, 2) || "03", "Selected Work"],
      lab: ["04", "Motion Lab"],
      closing: ["05", "About / Contact"],
    };
    const [number, label] = labels[activeScene] || labels.orbital;
    sideRailNumber.textContent = number;
    sideRailLabel.textContent = label;
  }
}

window.addEventListener("scroll", () => {
  scroll = getScrollProgress();
  updateActiveContent();
}, { passive: true });

window.addEventListener("pointermove", (event) => {
  pointerX = (event.clientX / window.innerWidth - 0.5) * 2;
  pointerY = (event.clientY / window.innerHeight - 0.5) * 2;
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
  scroll = getScrollProgress();
  updateActiveContent();
});

updateActiveContent();

const clock = new THREE.Clock();
const tempQuaternion = new THREE.Quaternion();

function animate() {
  const time = clock.getElapsedTime();
  smooth += (scroll - smooth) * 0.075;
  px += (pointerX - px) * 0.06;
  py += (pointerY - py) * 0.06;

  const workPhase = easeInOut(clamp01((smooth - 0.18) / 0.48));
  const labPhase = easeInOut(clamp01((smooth - 0.78) / 0.16));

  const toOrbit = easeInOut(clamp01((smooth - 0.02) / 0.38));

  if (modelReady) {
    fragments.forEach((item, index) => {
      const toStaging = easeInOut(clamp01((smooth - 0.24 - item.delay * 0.55) / 0.34));
      const toSphere = easeInOut(clamp01((smooth - 0.6 - item.delay * 0.18) / 0.16));
      const loose = 1 - toSphere;
      const mid = item.burst.clone().lerp(item.orbit, toOrbit);
      const staged = mid.lerp(item.staging, toStaging);
      const safeFinal = item.finalPosition.clone().add(item.normal.clone().multiplyScalar(0.3 * loose * loose));
      const end = staged.lerp(safeFinal, toSphere);
      const drift = Math.sin(time * 0.72 + item.phase) * 0.08 * loose * (1 - toStaging * 0.75);

      item.mesh.position.set(
        end.x + px * 0.16 * loose,
        end.y - py * 0.13 * loose + drift,
        end.z + Math.cos(time * 0.62 + index) * 0.05 * loose
      );

      tempQuaternion.copy(item.startQuaternion).slerp(item.orbitQuaternion, toOrbit);
      tempQuaternion.slerp(item.finalQuaternion, Math.max(toStaging * 0.78, toSphere));
      item.mesh.quaternion.copy(tempQuaternion);
      item.mesh.scale.copy(item.finalScale);
    });
  }

  rig.rotation.y = -0.46 + smooth * Math.PI * 1.18 + time * 0.035 + px * 0.17;
  rig.rotation.x = -0.05 - smooth * 0.22 - py * 0.1;
  rig.position.x = 0.98 - workPhase * 1.72 + labPhase * 0.5;
  rig.position.y = -0.08 + workPhase * 0.34 - labPhase * 0.12;
  rig.scale.setScalar(1 - workPhase * 0.2 + labPhase * 0.28);

  camera.position.x = px * 0.14;
  camera.position.y = -py * 0.1;
  camera.position.z = 7.8 - smooth * 0.58 - labPhase * 0.24;
  camera.lookAt(0, 0, 0);

  topLight.intensity = 2.1 + smooth * 1.4;
  rimLight.position.x = 3.8 + px * 1.8;
  rimLight.position.y = 1.3 - py * 1.2;

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

animate();
