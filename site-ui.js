(() => {
  const initHeaderLogo = () => {
    const header = document.querySelector(".site-header");
    const brand = document.querySelector(".site-header .brand");
    if (!brand) return;

    const color = getComputedStyle(header || brand).color.match(/\d+(\.\d+)?/g)?.map(Number) || [255, 255, 255];
    const luminance = (color[0] * 0.2126) + (color[1] * 0.7152) + (color[2] * 0.0722);
    const useDarkLogo = luminance < 150;
    const scriptUrl = new URL(document.currentScript?.src || "site-ui.js", window.location.href);
    const logoUrl = new URL(`./site-assets/header-logo-static/logo-${useDarkLogo ? "black" : "white"}@2x.png`, scriptUrl);
    const logo = document.createElement("img");
    logo.className = `header-motion-logo header-motion-logo-${useDarkLogo ? "dark" : "light"}`;
    logo.alt = "";
    logo.setAttribute("aria-hidden", "true");
    logo.decoding = "async";
    logo.src = logoUrl.href;
    brand.prepend(logo);
  };

  initHeaderLogo();

  const initMobileNavigation = () => {
    const header = document.querySelector(".site-header");
    const nav = document.querySelector(".site-nav");
    if (!header || !nav) return;

    const menuButton = document.createElement("button");
    menuButton.className = "mobile-menu-toggle";
    menuButton.type = "button";
    menuButton.setAttribute("aria-label", "Open menu");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.innerHTML = "<span></span><span></span><span></span>";
    header.insertBefore(menuButton, nav);

    const closeMenu = () => {
      document.body.classList.remove("mobile-nav-open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open menu");
    };

    const openMenu = () => {
      document.body.classList.add("mobile-nav-open");
      menuButton.setAttribute("aria-expanded", "true");
      menuButton.setAttribute("aria-label", "Close menu");
    };

    menuButton.addEventListener("click", () => {
      if (document.body.classList.contains("mobile-nav-open")) {
        closeMenu();
      } else {
        openMenu();
      }
    });

    nav.addEventListener("touchend", (event) => {
      const link = event.target.closest("a[href]");
      if (!link) return;
      event.stopPropagation();
    }, { capture: true });

    nav.addEventListener("click", (event) => {
      if (event.target.closest("a")) closeMenu();
    });

    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 760) closeMenu();
    }, { passive: true });
  };

  initMobileNavigation();

  const initMobileTapGuard = () => {
    const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
    if (!coarsePointer) return;

    let tapIntent = null;

    const readIntent = (event) => {
      const elements = document.elementsFromPoint(event.clientX, event.clientY);
      const anchor = elements.map((element) => element.closest?.("a[href]")).find(Boolean);
      const workItem = elements.map((element) => element.closest?.(".work-item")).find(Boolean);
      const card = elements.map((element) => element.closest?.(".case-card")).find(Boolean);
      const navLink = elements.map((element) => element.closest?.(".site-nav a[href]")).find(Boolean);
      const stableAnchor = workItem?.querySelector(".cover-link[href], .work-copy a[href]")
        || card
        || navLink
        || anchor;

      tapIntent = stableAnchor?.href ? {
        href: stableAnchor.href,
        startedAt: performance.now(),
        x: event.clientX,
        y: event.clientY
      } : null;
    };

    const useIntent = (event) => {
      if (!tapIntent) return;
      const age = performance.now() - tapIntent.startedAt;
      const dx = Math.abs(event.clientX - tapIntent.x);
      const dy = Math.abs(event.clientY - tapIntent.y);
      if (age > 900 || dx > 18 || dy > 18) {
        tapIntent = null;
        return;
      }

      const clickedAnchor = event.target.closest?.("a[href]");
      if (!clickedAnchor) return;

      const intendedHref = tapIntent.href;
      tapIntent = null;
      if (clickedAnchor.href === intendedHref) return;

      event.preventDefault();
      event.stopPropagation();
      window.location.href = intendedHref;
    };

    document.addEventListener("pointerdown", readIntent, { capture: true, passive: true });
    document.addEventListener("click", useIntent, { capture: true });
  };

  initMobileTapGuard();

  const cursorField = document.querySelector(".cursor-field span");
  if (cursorField) {
    let x = window.innerWidth * 0.5;
    let y = window.innerHeight * 0.5;
    let tx = x;
    let ty = y;

    window.addEventListener("pointermove", (event) => {
      tx = event.clientX;
      ty = event.clientY;
    }, { passive: true });

    const follow = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      cursorField.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      requestAnimationFrame(follow);
    };
    follow();
  }

  const workCopies = [...document.querySelectorAll(".work-copy")];
  if (workCopies.length && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let lastScrollY = window.scrollY;
    let targetLag = 0;
    let currentLag = 0;

    window.addEventListener("scroll", () => {
      const delta = window.scrollY - lastScrollY;
      lastScrollY = window.scrollY;
      targetLag = Math.max(-28, Math.min(28, -delta * 0.2));
    }, { passive: true });

    const settleWorkCards = () => {
      currentLag += (targetLag - currentLag) * 0.14;
      targetLag *= 0.84;
      const value = `${currentLag.toFixed(2)}px`;
      workCopies.forEach((copy) => copy.style.setProperty("--work-card-y", value));
      requestAnimationFrame(settleWorkCards);
    };
    settleWorkCards();
  }

  document.querySelectorAll(".nav-dropdown").forEach((dropdown) => {
    dropdown.addEventListener("pointermove", (event) => {
      const rect = dropdown.getBoundingClientRect();
      dropdown.style.setProperty("--nav-radar-x", `${event.clientX - rect.left}px`);
      dropdown.style.setProperty("--nav-radar-y", `${event.clientY - rect.top}px`);
    }, { passive: true });
  });

  const initMotionShaderHero = () => {
    const canvas = document.querySelector("#motionShaderHero");
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      antialias: true,
      alpha: false,
      premultipliedAlpha: false
    });

    if (!gl) return;

    const vertexShaderSource = `
attribute vec2 a_position;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

    const fragmentShaderSource = `
#define TWO_PI 6.2831853072
#define PI 3.14159265359

precision highp float;

uniform vec2 resolution;
uniform float time;

void main(void) {
  vec2 uv = (gl_FragCoord.xy * 2.0 - resolution.xy) / min(resolution.x, resolution.y);
  float t = time * 0.05;
  float lineWidth = 0.002;

  vec3 color = vec3(0.0);
  for (int j = 0; j < 3; j++) {
    for (int i = 0; i < 5; i++) {
      color[j] += lineWidth * float(i * i) / abs(
        fract(t - 0.01 * float(j) + float(i) * 0.01) * 5.0
        - length(uv)
        + mod(uv.x + uv.y, 0.2)
      );
    }
  }

  color = pow(color * 0.92, vec3(1.12));
  color = min(color, vec3(0.78, 0.84, 0.9));
  color += vec3(0.002, 0.004, 0.008);

  gl_FragColor = vec4(color[0], color[1], color[2], 1.0);
}
`;

    const createShader = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);

      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }

      return shader;
    };

    const vertexShader = createShader(gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vertexShader || !fragmentShader) return;

    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    const positionLocation = gl.getAttribLocation(program, "a_position");
    const resolutionLocation = gl.getUniformLocation(program, "resolution");
    const timeLocation = gl.getUniformLocation(program, "time");
    const positionBuffer = gl.createBuffer();

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -1, -1,
        1, -1,
        -1, 1,
        -1, 1,
        1, -1,
        1, 1
      ]),
      gl.STATIC_DRAW
    );

    let shaderTime = 1;

    const resize = () => {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(canvas.clientWidth * pixelRatio));
      const height = Math.max(1, Math.floor(canvas.clientHeight * pixelRatio));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      gl.viewport(0, 0, width, height);
    };

    const render = () => {
      resize();
      shaderTime += 0.05;

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
      gl.uniform1f(timeLocation, shaderTime);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      requestAnimationFrame(render);
    };

    window.addEventListener("resize", resize, { passive: true });
    render();
  };

  initMotionShaderHero();

  const initLocalCopyEditor = async () => {
    const storageKey = `tashi-copy-editor:${location.pathname}`;
    const currentScript = document.currentScript || [...document.scripts]
      .find((script) => script.src && script.src.includes("site-ui.js"));
    const scriptUrl = new URL(currentScript?.src || "site-ui.js", window.location.href);
    const siteBaseUrl = new URL("./", scriptUrl);
    const copyConfigUrl = new URL("copy.json", siteBaseUrl);
    const saveEndpointUrl = new URL("__copy-editor/save", siteBaseUrl);
    const pageKey = (() => {
      const path = window.location.pathname.replace(/^\/+/, "");
      if (!path || path === "index.html") return "index";
      return path.replace(/\/index\.html$/, "").replace(/\.html$/, "");
    })();
    const copySelector = [
      "h1",
      "h2",
      "h3",
      "p",
      ".brand span",
      ".site-nav > a",
      ".nav-group > a",
      ".nav-group > .nav-label",
      ".nav-dropdown a",
      ".case-section-title-en",
      ".work-label",
      ".work-link",
      ".cta",
      ".lab-stack a",
      ".case-card h2"
    ].join(",");

    const readSaved = () => {
      try {
        return JSON.parse(localStorage.getItem(storageKey) || "{}");
      } catch {
        return {};
      }
    };

    const readProjectCopy = async () => {
      try {
        const response = await fetch(`${copyConfigUrl.href}?v=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) return {};
        const config = await response.json();
        return config?.pages?.[pageKey] || {};
      } catch {
        return {};
      }
    };

    const normalizeEditableText = (value = "") => (
      String(value).replace(/<\/?br\s*\/?>/gi, "\n")
    );

    const makeElementTarget = (element, index, label) => {
      const key = element.dataset.copyKey || `copy-${index}`;
      element.dataset.copyKey = key;
      element.classList.add("copy-editor-text");
      return {
        element,
        key,
        label,
        original: element.textContent.trim(),
        getText: () => element.textContent.trim(),
        setText: (value) => {
          element.textContent = normalizeEditableText(value);
        }
      };
    };

    const plainTargets = [...document.querySelectorAll(copySelector)]
      .filter((element) => {
        if (element.closest(".copy-editor, .lightbox, script, style")) return false;
        if (element.children.length) return false;
        return element.textContent.trim().length > 0;
      })
      .map((element, index) => makeElementTarget(element, index, element.tagName.toLowerCase()));

    const sectionTitleTargets = [...document.querySelectorAll(".case-section-head h2")]
      .filter((element) => {
        if (element.closest(".copy-editor, .lightbox, script, style")) return false;
        return element.children.length > 0;
      })
      .map((element, index) => {
        const textNode = [...element.childNodes].find((node) => (
          node.nodeType === Node.TEXT_NODE && node.nodeValue.trim().length > 0
        ));
        if (!textNode) return null;
        const key = element.dataset.copyTitleKey || `section-title-${index}`;
        element.dataset.copyTitleKey = key;
        element.classList.add("copy-editor-text");
        return {
          element,
          key,
          label: "二级标题",
          original: textNode.nodeValue.trim(),
          getText: () => textNode.nodeValue.trim(),
          setText: (value) => {
            textNode.nodeValue = normalizeEditableText(value);
          }
        };
      })
      .filter(Boolean);

    const textTargets = [...plainTargets, ...sectionTitleTargets]
      .sort((a, b) => {
        const position = a.element.compareDocumentPosition(b.element);
        if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
        if (position & Node.DOCUMENT_POSITION_PRECEDING) return 1;
        return 0;
      });

    if (!textTargets.length) return;

    const projectSaved = await readProjectCopy();
    const saved = { ...projectSaved, ...readSaved() };
    textTargets.forEach(({ key, setText }) => {
      if (typeof saved[key] === "string") setText(saved[key]);
    });

    const editor = document.createElement("aside");
    editor.className = "copy-editor";
    editor.innerHTML = `
      <button class="copy-editor-toggle" type="button" aria-label="打开本地文案编辑器">文案</button>
      <div class="copy-editor-panel" aria-label="本地文案编辑器">
        <div class="copy-editor-head">
          <strong>本地文案编辑器</strong>
          <button class="copy-editor-close" type="button" aria-label="关闭">×</button>
        </div>
        <p class="copy-editor-note">用本地预览地址打开时，点击保存会直接写入项目文案文件；如果是 file:// 打开，则只会临时保存在当前浏览器。</p>
        <div class="copy-editor-list"></div>
        <div class="copy-editor-actions">
          <button class="copy-editor-save" type="button">保存到项目</button>
          <button class="copy-editor-export" type="button">导出 JSON</button>
          <label class="copy-editor-import">导入 JSON<input type="file" accept="application/json" /></label>
          <button class="copy-editor-reset" type="button">恢复本页默认</button>
        </div>
      </div>
    `;
    document.body.appendChild(editor);

    const panel = editor.querySelector(".copy-editor-panel");
    const list = editor.querySelector(".copy-editor-list");
    const toggle = editor.querySelector(".copy-editor-toggle");
    const close = editor.querySelector(".copy-editor-close");
    const saveButton = editor.querySelector(".copy-editor-save");
    const exportButton = editor.querySelector(".copy-editor-export");
    const importInput = editor.querySelector("input[type='file']");
    const resetButton = editor.querySelector(".copy-editor-reset");
    const note = editor.querySelector(".copy-editor-note");

    const renderList = () => {
      const current = { ...saved, ...readSaved() };
      list.innerHTML = "";
      textTargets.forEach(({ element, key, label, original, getText }, index) => {
        const item = document.createElement("label");
        item.className = "copy-editor-item";
        item.innerHTML = `
          <span>${String(index + 1).padStart(2, "0")} · ${label}</span>
          <textarea data-copy-field="${key}" rows="2"></textarea>
        `;
        const textarea = item.querySelector("textarea");
        textarea.value = normalizeEditableText(
          typeof current[key] === "string" ? current[key] : getText() || original
        );
        textarea.addEventListener("focus", () => {
          textTargets.forEach(({ element: target }) => target.classList.remove("copy-editor-target"));
          element.classList.add("copy-editor-target");
          element.scrollIntoView({ block: "center", behavior: "smooth" });
        });
        list.appendChild(item);
      });
    };

    const saveToProject = async (values) => {
      const payload = {
        pageKey,
        values,
        sourcePath: window.location.pathname
      };
      const response = await fetch(saveEndpointUrl.href, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || "save failed");
      }
      return response.json().catch(() => ({}));
    };

    const setOpen = (open) => {
      editor.classList.toggle("is-open", open);
      if (open) renderList();
    };

    const collectValues = () => {
      const values = {};
      list.querySelectorAll("textarea").forEach((field) => {
        const value = normalizeEditableText(field.value);
        field.value = value;
        values[field.dataset.copyField] = value;
      });
      return values;
    };

    const applyValues = (values) => {
      textTargets.forEach(({ key, setText }) => {
        if (typeof values[key] === "string") setText(values[key]);
      });
    };

    toggle.addEventListener("click", () => setOpen(!editor.classList.contains("is-open")));
    close.addEventListener("click", () => setOpen(false));

    saveButton.addEventListener("click", async () => {
      const values = collectValues();
      localStorage.setItem(storageKey, JSON.stringify(values, null, 2));
      applyValues(values);
      saveButton.disabled = true;
      saveButton.textContent = "保存中";
      try {
        await saveToProject(values);
        Object.assign(saved, values);
        localStorage.removeItem(storageKey);
        saveButton.textContent = "已写入项目";
        note.textContent = "已保存到项目文案文件。其他浏览器用同一个本地预览地址打开，也会看到这次修改。";
      } catch {
        saveButton.textContent = "已临时保存";
        note.textContent = "当前打开方式不能写入项目文件，所以先保存在这个浏览器里。请用本地预览地址打开后再保存到项目。";
      }
      window.setTimeout(() => {
        saveButton.disabled = false;
        saveButton.textContent = "保存到项目";
      }, 1200);
    });

    exportButton.addEventListener("click", () => {
      const values = collectValues();
      const blob = new Blob([JSON.stringify(values, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `copy-${document.title || "page"}.json`.replace(/[\\/:*?"<>|]+/g, "-");
      link.click();
      URL.revokeObjectURL(link.href);
    });

    importInput.addEventListener("change", async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const values = JSON.parse(await file.text());
        localStorage.setItem(storageKey, JSON.stringify(values, null, 2));
        applyValues(values);
        renderList();
      } catch {
        window.alert("JSON 文件无法读取，请确认文件格式。");
      } finally {
        importInput.value = "";
      }
    });

    resetButton.addEventListener("click", () => {
      localStorage.removeItem(storageKey);
      textTargets.forEach(({ element, original, setText }) => {
        setText(original);
        element.classList.remove("copy-editor-target");
      });
      renderList();
    });
  };

  // Local copy editing was removed because copy changes are now committed directly in source files.

  document.querySelectorAll("button.case-thumb").forEach((button) => {
    const thumb = document.createElement("div");
    [...button.attributes].forEach((attribute) => {
      if (attribute.name === "type") return;
      thumb.setAttribute(attribute.name, attribute.value);
    });
    thumb.setAttribute("role", "button");
    thumb.setAttribute("tabindex", "0");
    thumb.innerHTML = button.innerHTML;
    button.replaceWith(thumb);
  });

  const thumbs = [...document.querySelectorAll(".case-thumb")];
  if (!thumbs.length) return;

  let activeIndex = 0;
  let dragStartY = 0;
  let dragStartScroll = 0;
  let isDragging = false;
  let thumbTouch = null;
  let blockLinkUntil = 0;
  let ignoreBackdropClickUntil = 0;
  let touchStartedOnThumb = null;

  const lightbox = document.createElement("div");
  lightbox.className = "lightbox";
  if (document.body.classList.contains("motion-design-page")) {
    lightbox.classList.add("is-motion");
  }
  if (document.body.classList.contains("c4d-page")) {
    lightbox.classList.add("is-c4d");
  }
  lightbox.innerHTML = `
    <button class="lightbox-close" type="button" aria-label="关闭大图">Close</button>
    <button class="lightbox-prev" type="button" aria-label="上一张">‹</button>
    <img alt="" />
    <button class="lightbox-next" type="button" aria-label="下一张">›</button>
    <div class="lightbox-count" aria-live="polite"></div>
  `;
  document.body.appendChild(lightbox);

  const image = lightbox.querySelector("img");
  const counter = lightbox.querySelector(".lightbox-count");
  const closeButton = lightbox.querySelector(".lightbox-close");
  const prevButton = lightbox.querySelector(".lightbox-prev");
  const nextButton = lightbox.querySelector(".lightbox-next");

  const close = () => {
    lightbox.classList.remove("is-open", "is-dragging");
    isDragging = false;
  };

  const show = (index) => {
    activeIndex = (index + thumbs.length) % thumbs.length;
    const thumb = thumbs[activeIndex];
    const thumbImage = thumb.querySelector("img");
    lightbox.classList.remove("is-portrait", "is-landscape", "is-panorama", "is-graphic-bento", "is-graphic-moneybazzar");
    lightbox.classList.toggle("is-graphic-bento", Boolean(thumb.closest(".graphic-bento-gallery")));
    lightbox.classList.toggle("is-graphic-moneybazzar", Boolean(thumb.closest(".graphic-moneybazzar-gallery")));
    image.src = thumb.dataset.full || thumbImage?.src || "";
    image.alt = thumbImage?.alt || "";
    counter.textContent = `${activeIndex + 1} / ${thumbs.length}`;
    lightbox.scrollTop = 0;
    lightbox.classList.add("is-open");
    ignoreBackdropClickUntil = performance.now() + 650;
  };

  const blockCompetingLinks = (event) => {
    if (performance.now() > blockLinkUntil) return;
    if (!event.target.closest?.("a[href]")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  document.addEventListener("click", blockCompetingLinks, { capture: true });

  const openThumb = (event, index) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    event.currentTarget?.blur?.();
    blockLinkUntil = performance.now() + 900;
    show(index);
  };

  const openTouchThumb = (event, index) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    event.currentTarget?.blur?.();
    blockLinkUntil = performance.now() + 1200;
    show(index);
  };

  document.addEventListener("touchend", (event) => {
    const touch = event.changedTouches?.[0];
    if (!touch || lightbox.classList.contains("is-open")) return;
    if (document.body.classList.contains("mobile-nav-open")) return;
    if (event.target.closest?.(".site-nav, .mobile-menu-toggle, .site-header")) return;
    const touchedThumb = document.elementsFromPoint(touch.clientX, touch.clientY)
      .map((element) => element.closest?.(".case-thumb"))
      .find(Boolean);
    if (!touchedThumb) return;
    const index = thumbs.indexOf(touchedThumb);
    if (index < 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    blockLinkUntil = performance.now() + 1400;
    show(index);
  }, { capture: true, passive: false });

  image.addEventListener("load", () => {
    if (!lightbox.classList.contains("is-c4d")) return;
    const ratio = image.naturalWidth / Math.max(1, image.naturalHeight);
    lightbox.classList.toggle("is-portrait", ratio < 0.86);
    lightbox.classList.toggle("is-landscape", ratio >= 0.86 && ratio < 2.1);
    lightbox.classList.toggle("is-panorama", ratio >= 2.1);
  });

  const step = (direction) => show(activeIndex + direction);

  closeButton.addEventListener("click", close);
  prevButton.addEventListener("click", (event) => {
    event.stopPropagation();
    step(-1);
  });
  nextButton.addEventListener("click", (event) => {
    event.stopPropagation();
    step(1);
  });

  lightbox.addEventListener("click", (event) => {
    if (performance.now() < ignoreBackdropClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.target === lightbox) close();
  });

  lightbox.addEventListener("pointerdown", (event) => {
    if (!lightbox.classList.contains("is-open") || event.target.tagName === "BUTTON") return;
    isDragging = true;
    dragStartY = event.clientY;
    dragStartScroll = lightbox.scrollTop;
    lightbox.classList.add("is-dragging");
    lightbox.setPointerCapture(event.pointerId);
  });

  lightbox.addEventListener("pointermove", (event) => {
    if (!isDragging) return;
    lightbox.scrollTop = dragStartScroll - (event.clientY - dragStartY);
  });

  const stopDrag = () => {
    isDragging = false;
    lightbox.classList.remove("is-dragging");
  };
  lightbox.addEventListener("pointerup", stopDrag);
  lightbox.addEventListener("pointercancel", stopDrag);

  window.addEventListener("keydown", (event) => {
    if (!lightbox.classList.contains("is-open")) return;
    if (event.key === "Escape") close();
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  });

  thumbs.forEach((thumb, index) => {
    thumb.addEventListener("touchstart", (event) => {
      const touch = event.changedTouches?.[0];
      if (!touch) return;
      touchStartedOnThumb = {
        index,
        x: touch.clientX,
        y: touch.clientY,
        startedAt: performance.now()
      };
    }, { capture: true, passive: true });

    thumb.addEventListener("touchend", (event) => {
      const touch = event.changedTouches?.[0];
      if (!touchStartedOnThumb || touchStartedOnThumb.index !== index || !touch) return;
      const dx = Math.abs(touch.clientX - touchStartedOnThumb.x);
      const dy = Math.abs(touch.clientY - touchStartedOnThumb.y);
      const age = performance.now() - touchStartedOnThumb.startedAt;
      touchStartedOnThumb = null;
      if (dx > 18 || dy > 18 || age > 900) return;
      openTouchThumb(event, index);
    }, { capture: true, passive: false });

    thumb.addEventListener("touchcancel", () => {
      touchStartedOnThumb = null;
    }, { capture: true });

    thumb.addEventListener("pointerdown", (event) => {
      thumbTouch = {
        index,
        x: event.clientX,
        y: event.clientY,
        startedAt: performance.now()
      };
    }, { capture: true });

    thumb.addEventListener("pointerup", (event) => {
      if (!thumbTouch || thumbTouch.index !== index) return;
      const dx = Math.abs(event.clientX - thumbTouch.x);
      const dy = Math.abs(event.clientY - thumbTouch.y);
      const age = performance.now() - thumbTouch.startedAt;
      thumbTouch = null;
      if (dx > 18 || dy > 18 || age > 900) return;
      openThumb(event, index);
    }, { capture: true });

    thumb.addEventListener("click", (event) => {
      openThumb(event, index);
    }, { capture: true });

    thumb.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      openThumb(event, index);
    });
  });
})();
