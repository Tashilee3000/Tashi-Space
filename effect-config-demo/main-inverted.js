const canvas = document.querySelector('#effect');
const gl = canvas.getContext('webgl', { antialias: true, alpha: false, premultipliedAlpha: false });

if (!gl) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.font = '24px system-ui';
  ctx.fillText('WebGL is not available in this browser.', 40, 60);
  throw new Error('WebGL unavailable');
}

const vertexShaderSource = `
attribute vec2 a_position;
varying vec2 vUv;
void main() {
  vUv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const fragmentShaderSource = `
precision highp float;


    varying vec2 vUv;
        uniform sampler2D u_base;
    uniform sampler2D u_normal;
    uniform sampler2D u_topper;
    uniform sampler2D u_mask;
    uniform sampler2D u_cloud;
    uniform sampler2D u_revealBrush;

    uniform vec2 u_cursorUV;
    uniform float uTime;
    uniform float uAspectScale; // kept for exported settings compatibility
    uniform int uMaterialMode; // 0:metal, 1:ink, 2:paper, 3:sculpture, 4:glass, 5:pearl
    uniform int uColorMode; // 0:silver, 1:gold, 2:colorful, 3:blue, 4:red, 5:custom
    uniform vec3 uAccentColor;

    // Smudge params
    uniform float uShrinkSpeed;
    uniform float uDissolveScale;
    uniform float uDissolveAmount;
    uniform float uSwirlStrength;
    uniform float uSwirlScale;
    uniform float uSwirlSpeed;
    uniform float uGrainAmount;
    uniform float uGrainScale;
    uniform float uBrushSize;
    uniform float uBrushSoftness;
    uniform float uDistortShape;
    uniform float uNoiseScale;
    uniform float uNoiseSpeed;

    // Light params
    uniform float uAmbient;
    uniform float uRevealAmbient;
    uniform float uDirection;
    uniform float uIntensity;
    uniform float uSpecular;
    uniform float uRadius;
    uniform float uMetallic;
    uniform vec3 uLightColor;
    uniform bool uFollowCursor;

    // Intro params
    uniform float uSweepAmount;
    uniform float uCloudScale;
    uniform float uEdgeSoftness;
    uniform float uIntroDuration;
    uniform float uIntroStartTime;
    uniform int uIntroDirection; // 0:left, 1:top, 2:right, 3:bottom
    uniform bool uIntroEnabled;

    // Topper params
    uniform float uTopperOpacity;
    uniform float uTopperContrast;

    // -- Simple hash & noise --
    float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
        );
    }
    float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        vec2 shift = vec2(100.0);
        for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.0 + shift;
            a *= 0.5;
        }
        return v;
    }

    void main() {
        vec2 uv = vUv;

        // -- Reveal mask sampling --
        float revealBrush = texture2D(u_revealBrush, uv).r;
        float revealUpload = texture2D(u_mask, uv).r;
        float cloudVal = texture2D(u_cloud, uv).r;

        // The uploaded reveal mask constrains where the mouse brush is allowed to show lighting.
        float revealBase = revealBrush * revealUpload;

        // -- Smudge effects on reveal --
        // Dissolve only erodes the soft edge so the newest cursor point stays clear.
        float dissolveNoise = fbm(uv * uDissolveScale + uTime * uNoiseSpeed * 0.3);
        float dissolveThreshold = 1.0 - uDissolveAmount;
        float dissolveFactor = smoothstep(dissolveThreshold - 0.15, dissolveThreshold + 0.15, dissolveNoise);
        float revealEdgeBand = smoothstep(0.04, 0.45, revealBase) * (1.0 - smoothstep(0.72, 1.0, revealBase));
        revealBase *= mix(1.0, dissolveFactor, uDissolveAmount * revealEdgeBand * 0.85);

        // Swirl distortion on reveal edge
        float swirlAngle = uSwirlStrength * sin(uv.x * uSwirlScale * 6.2831 + uTime * uSwirlSpeed) * 
                           cos(uv.y * uSwirlScale * 6.2831 - uTime * uSwirlSpeed * 0.7);
        vec2 swirlUV = uv + vec2(
            sin(swirlAngle) * (1.0 - revealBase) * uSwirlStrength * 0.3,
            cos(swirlAngle) * (1.0 - revealBase) * uSwirlStrength * 0.3
        );
        float revealSwirled = texture2D(u_revealBrush, swirlUV).r;
        revealSwirled *= revealUpload;
        revealBase = mix(revealBase, revealSwirled, uSwirlStrength);

        // Grain
        float grain = (hash(uv * uGrainScale + uTime * 0.1) - 0.5) * uGrainAmount;
        revealBase = clamp(revealBase + grain * (1.0 - abs(revealBase - 0.5) * 2.0), 0.0, 1.0);

        // Distort only the active reveal edge. This keeps the untouched base image clean.
        float activeReveal = smoothstep(0.001, 0.04, revealBase);
        float distortNoise = (fbm(uv * uNoiseScale + uTime * uNoiseSpeed) - 0.5) * 2.0 * uDistortShape;
        float distortEdge = smoothstep(0.02, 0.5, revealBase) * (1.0 - smoothstep(0.55, 1.0, revealBase));
        revealBase = clamp(revealBase + distortNoise * 0.12 * distortEdge * activeReveal, 0.0, 1.0);

        // Cloud modulation
        revealBase = mix(revealBase, revealBase * (0.6 + 0.4 * cloudVal), uCloudScale);

        float effectReveal = clamp(revealBase, 0.0, 1.0);
        float baseIntroMask = 1.0;
        if (uIntroEnabled) {
            float introProgress = clamp((uTime - uIntroStartTime) / max(uIntroDuration, 0.1), 0.0, 1.0);
            float edgeSoft = uEdgeSoftness * 0.5 + 0.01;
            float overscan = mix(0.02, 0.42, uSweepAmount);
            float sweep = mix(-overscan, 1.0 + overscan, introProgress);
            float coord = uv.y;
            if (uIntroDirection == 0) coord = uv.x;
            if (uIntroDirection == 1) coord = 1.0 - uv.y;
            if (uIntroDirection == 2) coord = 1.0 - uv.x;
            if (uIntroDirection == 3) coord = uv.y;
            float introCloud = mix(
                fbm(uv * mix(2.4, 10.0, uCloudScale) + vec2(uTime * 0.05, -uTime * 0.035)),
                cloudVal,
                0.45
            );
            coord += (introCloud - 0.5) * uCloudScale * 0.24;
            edgeSoft += uCloudScale * 0.035;
            baseIntroMask = 1.0 - smoothstep(sweep - edgeSoft, sweep + edgeSoft, coord);
            // The entry animation belongs only to the base image.
            effectReveal = 0.0;
        }

        // -- Sample textures --
        vec4 baseColor = texture2D(u_base, uv);
        vec3 normalRaw = texture2D(u_normal, uv).rgb;
        vec3 normal = normalize(normalRaw * 2.0 - 1.0);
        vec4 topperColor = texture2D(u_topper, uv);
        // Adjust topper contrast
        topperColor.rgb = mix(vec3(0.5), topperColor.rgb, uTopperContrast);

        float baseLuma = dot(baseColor.rgb, vec3(0.299, 0.587, 0.114));
        float washA = fbm(uv * 3.2 + vec2(uTime * 0.018, -uTime * 0.012));
        float washB = fbm(uv * 7.5 + vec2(-uTime * 0.015, uTime * 0.02));
        float washPaper = fbm(uv * 28.0);
        float fineFiber = fbm(uv * vec2(74.0, 18.0) + vec2(washA * 0.8, 0.0));
        vec3 inkBlue = vec3(0.16, 0.43, 0.92);
        vec3 inkRose = vec3(0.94, 0.28, 0.55);
        vec3 inkGold = vec3(0.98, 0.72, 0.24);
        vec3 inkGreen = vec3(0.12, 0.66, 0.52);
        vec3 watercolor = mix(inkBlue, inkRose, smoothstep(0.18, 0.82, washA));
        watercolor = mix(watercolor, inkGold, smoothstep(0.42, 0.86, washB) * 0.48);
        watercolor = mix(watercolor, inkGreen, smoothstep(0.24, 0.76, washA - washB + 0.5) * 0.32);
        vec3 silverColor = vec3(0.86, 0.88, 0.90);
        vec3 goldColor = vec3(1.0, 0.68, 0.20);
        vec3 blueColor = vec3(0.18, 0.46, 1.0);
        vec3 redColor = vec3(0.94, 0.16, 0.12);
        vec3 orangeColor = vec3(1.0, 0.45, 0.0);
        vec3 greenColor = vec3(0.29, 0.87, 0.50);
        vec3 tintColor = silverColor;
        if (uColorMode == 1) tintColor = goldColor;
        if (uColorMode == 2) tintColor = watercolor;
        if (uColorMode == 3) tintColor = blueColor;
        if (uColorMode == 4) tintColor = redColor;
        if (uColorMode == 5) tintColor = orangeColor;
        if (uColorMode == 6) tintColor = greenColor;
        if (uColorMode == 7) tintColor = uAccentColor;

        float colorStrength = uColorMode == 0 ? 0.12 : 0.78;
        if (uColorMode == 2) colorStrength = 0.86;
        vec3 coloredTone = tintColor * (0.44 + baseLuma * 0.86);
        vec3 materialBase = mix(baseColor.rgb, coloredTone, colorStrength);
        vec3 specTint = mix(uLightColor, tintColor, uColorMode == 0 ? 0.16 : 0.72);
        float presetMetallic = uMetallic;
        float presetSpecular = uSpecular;
        float diffuseBoost = 1.0;
        float specBoost = 1.0;
        float edgeBoost = 1.0;

        if (uMaterialMode == 0) {
            materialBase = mix(vec3(baseLuma), coloredTone, uColorMode == 0 ? 0.10 : 0.82);
            presetMetallic = max(uMetallic, 0.86);
            presetSpecular = max(uSpecular, 1.05);
            specBoost = 1.18;
        } else if (uMaterialMode == 1) {
            vec3 inkColor = uColorMode == 2 ? watercolor : mix(tintColor, watercolor, 0.22);
            materialBase = mix(baseColor.rgb, inkColor, 0.82);
            materialBase *= 0.82 + baseLuma * 0.24 + washPaper * 0.1;
            specTint = mix(vec3(1.0), inkColor, 0.35);
            presetMetallic = 0.04;
            presetSpecular = 0.20;
            diffuseBoost = 0.62;
            specBoost = 0.12;
            edgeBoost = 0.45;
        } else if (uMaterialMode == 2) {
            vec3 paperBase = vec3(0.94, 0.91, 0.82) * (0.72 + baseLuma * 0.42);
            materialBase = mix(paperBase, coloredTone, uColorMode == 0 ? 0.06 : 0.34);
            materialBase *= 0.94 + (fineFiber - 0.5) * 0.16 + (washPaper - 0.5) * 0.08;
            specTint = mix(vec3(1.0), tintColor, 0.18);
            presetMetallic = 0.0;
            presetSpecular = 0.08;
            diffuseBoost = 0.56;
            specBoost = 0.04;
            edgeBoost = 0.28;
        } else if (uMaterialMode == 3) {
            float vein = fbm(uv * vec2(18.0, 9.0) + vec2(washA * 1.8, washB * 0.8));
            vec3 stone = vec3(0.62 + baseLuma * 0.48);
            materialBase = mix(stone, coloredTone, uColorMode == 0 ? 0.04 : 0.26);
            materialBase += (vein - 0.5) * 0.08;
            specTint = mix(uLightColor, tintColor, 0.25);
            presetMetallic = 0.04;
            presetSpecular = 0.54;
            diffuseBoost = 1.18;
            specBoost = 0.34;
            edgeBoost = 0.62;
        } else if (uMaterialMode == 4) {
            materialBase = mix(baseColor.rgb * 0.62 + vec3(0.12), coloredTone, uColorMode == 0 ? 0.26 : 0.54);
            specTint = mix(vec3(1.0), tintColor, uColorMode == 0 ? 0.18 : 0.52);
            presetMetallic = 0.0;
            presetSpecular = max(uSpecular, 1.55);
            diffuseBoost = 0.34;
            specBoost = 1.85;
            edgeBoost = 1.28;
        } else if (uMaterialMode == 5) {
            vec3 pearlShift = mix(vec3(0.72, 0.88, 1.0), vec3(1.0, 0.72, 0.92), smoothstep(0.15, 0.9, washA));
            materialBase = mix(vec3(baseLuma), mix(tintColor, pearlShift, 0.46), uColorMode == 0 ? 0.36 : 0.64);
            specTint = mix(pearlShift, tintColor, 0.34);
            presetMetallic = 0.26;
            presetSpecular = max(uSpecular, 0.92);
            diffuseBoost = 0.82;
            specBoost = 1.12;
            edgeBoost = 0.86;
        }

        // -- Light direction --
        vec3 lightDir;
        if (uFollowCursor) {
            // Light follows cursor - treat cursor position as light source
            vec2 lightPos = u_cursorUV;
            vec2 delta = lightPos - uv;
            float dist = length(delta);
            lightDir = normalize(vec3(delta * uRadius, 1.0));
            // Attenuation
            float attenuation = exp(-dist * dist * uRadius * 2.0);
            lightDir = normalize(mix(vec3(0.0, 0.0, 1.0), lightDir, attenuation));
        } else {
            float angle = radians(uDirection);
            lightDir = normalize(vec3(cos(angle), sin(angle), 0.8));
        }

        vec3 viewDir = vec3(0.0, 0.0, 1.0);
        vec3 halfVec = normalize(lightDir + viewDir);

        // -- Lighting --
        float NdotL = max(dot(normal, lightDir), 0.0);
        float NdotH = max(dot(normal, halfVec), 0.0);
        float specular = pow(NdotH, max(presetSpecular, 0.01) * 64.0) * presetSpecular;
        // Metallic tweak
        float metallicSpec = specular * (0.5 + presetMetallic * 0.5) * specBoost;
        float diffuse = NdotL * uIntensity * diffuseBoost;

        float ambientLevel = max(uAmbient, uRevealAmbient);
        vec3 litColor = materialBase * (ambientLevel + diffuse) + specTint * metallicSpec * uIntensity;

        if (uMaterialMode == 1) {
            float inkShade = 0.78 + NdotL * 0.24 + washPaper * 0.08;
            litColor = materialBase * inkShade + specTint * metallicSpec * uIntensity * 0.08;
        }
        if (uMaterialMode == 2) {
            litColor = materialBase * (0.82 + NdotL * 0.2) + specTint * metallicSpec * uIntensity * 0.04;
        }
        if (uMaterialMode == 4) {
            float rim = pow(1.0 - clamp(normal.z * 0.5 + 0.5, 0.0, 1.0), 2.0);
            litColor += specTint * rim * 0.42;
        }
        if (uMaterialMode == 5) {
            litColor += specTint * (washA * 0.16 + metallicSpec * 0.22);
        }

        // -- Topper multiply blend --
        vec3 withTopper = litColor * mix(vec3(1.0), topperColor.rgb, uTopperOpacity);
        vec3 finalColor = mix(baseColor.rgb, withTopper, effectReveal);

        // -- Edge highlight in reveal zone --
        float revealEdge = abs(effectReveal - 0.5) * 2.0;
        revealEdge = 1.0 - revealEdge;
        revealEdge = smoothstep(0.0, 0.3, revealEdge) * 0.15;
        finalColor += revealEdge * specTint * effectReveal * 0.3 * edgeBoost;
        finalColor = 1.0 - clamp(finalColor, 0.0, 1.0);

        gl_FragColor = vec4(finalColor, baseColor.a * baseIntroMask);
    }

`;

const targetPointer = { x: 0.5, y: 0.52 };
const pointer = { x: 0.5, y: 0.52 };
const trailPointer = { x: 0.5, y: 0.52 };
const brushCanvas = document.createElement('canvas');
const brushSizePx = 512;
brushCanvas.width = brushSizePx;
brushCanvas.height = brushSizePx;
const brushCtx = brushCanvas.getContext('2d', { alpha: false });
const cloudCanvas = document.createElement('canvas');
cloudCanvas.width = brushSizePx;
cloudCanvas.height = brushSizePx;
const cloudCtx = cloudCanvas.getContext('2d', { alpha: false });
const revealTrail = [];
let lastTrailPoint = null;
let revealTexture;
let brushDirty = true;
let pointerActive = false;
let settings;
let program;
let startTime = performance.now();
let uniforms = {};
const defaultSettings = {
  aspectRatio: '16:9',
  materialPreset: 'metal',
  colorPreset: 'colorful',
  effectColor: '#ffffff',
  params: {
    shrinkSpeed: 1.39,
    dissolveScale: 4.71,
    dissolveAmount: 0.81,
    swirlStrength: 0.2,
    swirlScale: 1.5,
    swirlSpeed: 1.35,
    grainAmount: 0.3,
    grainScale: 13.5,
    brushSize: 0.264,
    brushSoftness: 0.5,
    distortShape: 1,
    noiseScale: 8,
    noiseSpeed: 0.5,
    ambient: 0.081,
    revealAmbient: 0.304,
    direction: 271.4,
    intensity: 0.4,
    specular: 1.1,
    radius: 3.9,
    metallic: 0.85,
    lightColor: '#ffffff',
    followCursor: true,
    sweepAmount: 0.8,
    cloudScale: 0.5,
    edgeSoftness: 0.25,
    introDuration: 1.2,
    topperOpacity: 0.47,
    topperContrast: 0.95,
  },
  introDirection: 'left',
};

function compileShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function createProgram() {
  const vertex = compileShader(gl.VERTEX_SHADER, vertexShaderSource);
  const fragment = compileShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
  const nextProgram = gl.createProgram();
  gl.attachShader(nextProgram, vertex);
  gl.attachShader(nextProgram, fragment);
  gl.linkProgram(nextProgram);
  if (!gl.getProgramParameter(nextProgram, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(nextProgram));
  }
  return nextProgram;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function createTexture(image, unit, flipY = true) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipY);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  return texture;
}

function materialMode(value) {
  return { metal: 0, ink: 1, paper: 2, sculpture: 3, glass: 4, pearl: 5 }[value] ?? 0;
}

function colorMode(value) {
  return { silver: 0, gold: 1, colorful: 2, blue: 3, red: 4, orange: 5, green: 6, custom: 7 }[value] ?? 2;
}

function makeCloudMask() {
  cloudCtx.fillStyle = '#000';
  cloudCtx.fillRect(0, 0, brushSizePx, brushSizePx);
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * brushSizePx;
    const y = Math.random() * brushSizePx;
    const r = Math.random() * 42 + 8;
    const a = Math.random() * 0.45 + 0.12;
    const g = cloudCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,' + a + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    cloudCtx.fillStyle = g;
    cloudCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function trailLifetime() {
  const speed = Math.max(0, settings?.params?.shrinkSpeed ?? 1);
  return Math.max(0.24, 1.45 / (0.55 + speed * 1.35));
}

function clearBrush() {
  brushCtx.globalCompositeOperation = 'source-over';
  brushCtx.fillStyle = '#000';
  brushCtx.fillRect(0, 0, brushSizePx, brushSizePx);
}

function drawBrushPoint(u, v, age, lifetime, size, softness, strength = 1, pinned = false) {
  const x = u * brushSizePx;
  const y = (1 - v) * brushSizePx;
  const progress = Math.max(0, Math.min(1, age / lifetime));
  const fade = (pinned ? 1 : Math.pow(1 - progress, 0.85)) * strength;
  if (fade <= 0.002) return;
  const radius = Math.max(2, size * brushSizePx * 0.256);
  const outer = Math.max(radius + 4, radius * (pinned ? 1.55 + softness * 1.15 : 1.55 + softness * 1.55 + progress * 1.05));
  const innerStop = Math.max(0.06, Math.min(0.68, radius / outer));
  const midStop = Math.max(innerStop + 0.12, Math.min(0.9, innerStop + (pinned ? 0.38 : 0.18 + 0.82 * Math.pow(progress, 0.25)) * 0.52));
  const gradient = brushCtx.createRadialGradient(x, y, 0, x, y, outer);
  gradient.addColorStop(0, 'rgba(255,255,255,' + 0.96 * fade + ')');
  gradient.addColorStop(innerStop, 'rgba(255,255,255,' + (pinned ? 0.74 : 0.62) * fade + ')');
  gradient.addColorStop(midStop, 'rgba(255,255,255,' + (pinned ? 0.16 : 0.1) * fade + ')');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  brushCtx.globalCompositeOperation = 'lighter';
  brushCtx.fillStyle = gradient;
  brushCtx.fillRect(x - outer, y - outer, outer * 2, outer * 2);
}

function pushTrail(u, v, size, softness) {
  const now = performance.now() / 1000;
  const last = lastTrailPoint;
  const aspect = canvas.width / Math.max(1, canvas.height);
  const minStep = Math.max(0.006, size * 0.14);
  const distance = last ? Math.hypot((u - last.u) * aspect, v - last.v) : 0;
  const steps = last ? Math.min(24, Math.max(1, Math.ceil(distance / minStep))) : 1;
  for (let i = 1; i <= steps; i++) {
    const t = steps === 1 ? 1 : i / steps;
    revealTrail.push({
      u: last ? last.u + (u - last.u) * t : u,
      v: last ? last.v + (v - last.v) * t : v,
      t: now - (steps - i) * 0.012,
      size, softness, strength: 0.52 + 0.48 * t,
    });
  }
  if (revealTrail.length > 180) revealTrail.splice(0, revealTrail.length - 180);
  lastTrailPoint = { u, v, t: now };
  brushDirty = true;
}

function updateBrushTexture(now) {
  const lifetime = trailLifetime();
  clearBrush();
  for (let i = revealTrail.length - 1; i >= 0; i--) {
    if (now - revealTrail[i].t > lifetime) revealTrail.splice(i, 1);
  }
  for (const point of revealTrail) {
    drawBrushPoint(point.u, point.v, now - point.t, lifetime, point.size, point.softness, point.strength);
  }
  if (pointerActive && settings) {
    drawBrushPoint(pointer.x, 1 - pointer.y, 0, lifetime, settings.params.brushSize, settings.params.brushSoftness, 1, true);
    brushDirty = true;
  }
  if (revealTrail.length) brushDirty = true;
  if (brushDirty) {
    gl.activeTexture(gl.TEXTURE0 + 4);
    gl.bindTexture(gl.TEXTURE_2D, revealTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, brushCanvas);
    brushDirty = false;
  }
}

function hexToRgb(hex) {
  const value = parseInt(hex.replace('#', ''), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  gl.viewport(0, 0, canvas.width, canvas.height);
}

async function init() {
  const embeddedAssets = window.EFFECT_DEMO_ASSETS || {};
  settings = embeddedAssets.settings
    || (location.protocol === 'file:'
      ? defaultSettings
      : await fetch('./assets/settings.json').then((res) => res.json()).catch(() => defaultSettings));
  const images = await Promise.all([
    loadImage(embeddedAssets.base || './assets/base.png'),
    loadImage(embeddedAssets.normal || './assets/normal.png'),
    loadImage(embeddedAssets.topper || './assets/topper.png'),
    loadImage(embeddedAssets.revealMask || './assets/reveal-mask.png'),
  ]);

  program = createProgram();
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  ['u_base', 'u_normal', 'u_topper', 'u_mask'].forEach((name, unit) => {
    uniforms[name] = gl.getUniformLocation(program, name);
    createTexture(images[unit], unit, true);
    gl.uniform1i(uniforms[name], unit);
  });

  clearBrush();
  makeCloudMask();
  uniforms.u_revealBrush = gl.getUniformLocation(program, 'u_revealBrush');
  uniforms.u_cloud = gl.getUniformLocation(program, 'u_cloud');
  revealTexture = createTexture(brushCanvas, 4, true);
  createTexture(cloudCanvas, 5, true);
  gl.uniform1i(uniforms.u_revealBrush, 4);
  gl.uniform1i(uniforms.u_cloud, 5);

  [
    'u_cursorUV', 'uTime', 'uIntroDuration', 'uIntroStartTime', 'uIntroDirection', 'uIntroEnabled',
    'uMaterialMode', 'uColorMode', 'uAccentColor', 'uLightColor', 'uFollowCursor',
    'uAspectScale', 'uShrinkSpeed', 'uDissolveScale', 'uDissolveAmount', 'uSwirlStrength',
    'uSwirlScale', 'uSwirlSpeed', 'uGrainAmount', 'uGrainScale', 'uBrushSize', 'uBrushSoftness',
    'uDistortShape', 'uNoiseScale', 'uNoiseSpeed', 'uAmbient', 'uRevealAmbient', 'uDirection',
    'uIntensity', 'uSpecular', 'uRadius', 'uMetallic', 'uSweepAmount', 'uCloudScale',
    'uEdgeSoftness', 'uTopperOpacity', 'uTopperContrast'
  ].forEach((name) => {
    uniforms[name] = gl.getUniformLocation(program, name);
  });

  resize();
  requestAnimationFrame(render);
}

function render(now) {
  const p = settings.params;
  const elapsed = (now - startTime) / 1000;
  const intro = Math.min(1, elapsed / p.introDuration);
  const effect = hexToRgb(settings.effectColor);
  const light = hexToRgb(p.lightColor || '#ffffff');
  pointer.x += (targetPointer.x - pointer.x) * 0.42;
  pointer.y += (targetPointer.y - pointer.y) * 0.42;
  trailPointer.x += (pointer.x - trailPointer.x) * 0.09;
  trailPointer.y += (pointer.y - trailPointer.y) * 0.09;
  updateBrushTexture(elapsed);

  gl.useProgram(program);
  gl.uniform2f(uniforms.u_cursorUV, pointer.x, 1 - pointer.y);
  gl.uniform1f(uniforms.uTime, elapsed);
  gl.uniform1f(uniforms.uIntroDuration, p.introDuration);
  gl.uniform1f(uniforms.uIntroStartTime, 0);
  gl.uniform1i(uniforms.uIntroDirection, { left: 0, top: 1, right: 2, bottom: 3 }[settings.introDirection] ?? 0);
  gl.uniform1i(uniforms.uIntroEnabled, intro < 1 ? 1 : 0);
  gl.uniform1i(uniforms.uMaterialMode, materialMode(settings.materialPreset));
  gl.uniform1i(uniforms.uColorMode, colorMode(settings.colorPreset));
  gl.uniform3f(uniforms.uAccentColor, effect[0], effect[1], effect[2]);
  gl.uniform3f(uniforms.uLightColor, light[0], light[1], light[2]);
  gl.uniform1i(uniforms.uFollowCursor, p.followCursor ? 1 : 0);
  gl.uniform1f(uniforms.uAspectScale, 1);
  gl.uniform1f(uniforms.uShrinkSpeed, p.shrinkSpeed);
  gl.uniform1f(uniforms.uDissolveScale, p.dissolveScale);
  gl.uniform1f(uniforms.uDissolveAmount, p.dissolveAmount);
  gl.uniform1f(uniforms.uSwirlStrength, p.swirlStrength);
  gl.uniform1f(uniforms.uSwirlScale, p.swirlScale);
  gl.uniform1f(uniforms.uSwirlSpeed, p.swirlSpeed);
  gl.uniform1f(uniforms.uGrainAmount, p.grainAmount);
  gl.uniform1f(uniforms.uGrainScale, p.grainScale);
  gl.uniform1f(uniforms.uBrushSize, p.brushSize);
  gl.uniform1f(uniforms.uBrushSoftness, p.brushSoftness);
  gl.uniform1f(uniforms.uDistortShape, p.distortShape);
  gl.uniform1f(uniforms.uNoiseScale, p.noiseScale);
  gl.uniform1f(uniforms.uNoiseSpeed, p.noiseSpeed);
  gl.uniform1f(uniforms.uAmbient, p.ambient);
  gl.uniform1f(uniforms.uRevealAmbient, p.revealAmbient);
  gl.uniform1f(uniforms.uDirection, p.direction);
  gl.uniform1f(uniforms.uIntensity, p.intensity);
  gl.uniform1f(uniforms.uSpecular, p.specular);
  gl.uniform1f(uniforms.uRadius, p.radius);
  gl.uniform1f(uniforms.uMetallic, p.metallic);
  gl.uniform1f(uniforms.uSweepAmount, p.sweepAmount);
  gl.uniform1f(uniforms.uCloudScale, p.cloudScale);
  gl.uniform1f(uniforms.uEdgeSoftness, p.edgeSoftness);
  gl.uniform1f(uniforms.uTopperOpacity, 0);
  gl.uniform1f(uniforms.uTopperContrast, p.topperContrast);

  gl.drawArrays(gl.TRIANGLES, 0, 6);
  requestAnimationFrame(render);
}

window.addEventListener('resize', resize);
canvas.addEventListener('pointermove', (event) => {
  const rect = canvas.getBoundingClientRect();
  pointerActive = true;
  targetPointer.x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  targetPointer.y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
  if (settings) {
    pushTrail(targetPointer.x, 1 - targetPointer.y, settings.params.brushSize, settings.params.brushSoftness);
  }
});

canvas.addEventListener('pointerleave', () => {
  pointerActive = false;
  lastTrailPoint = null;
});

init().catch((error) => {
  console.error(error);
  const fallback = document.createElement('div');
  fallback.className = 'load-error';
  fallback.textContent = 'Failed to initialize WebGL effect.';
  document.body.appendChild(fallback);
});
