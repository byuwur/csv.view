"use strict";
/*
 * File: csv.js
 * Desc: Standalone CSV.view. No runtime dependencies.
 * Deps: None.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 *
 * https://github.com/byuwur/csv.view
 * MIT License (see LICENSE).
 */
(function (global) {
  // ===== INITIALIZATION =====
  if (global.byCSVviewer?.initialized) return;

  // ===== METADATA =====
  byCSVviewer.VERSION = "2.10"; // 2026-12-22
  // Mirrored helpers are checked by code.view/.github/scripts/check-family.mjs.
  const COMPONENT_NAME = "CSV.view";
  const THEME_FILE = "csv";
  const DOCUMENT_CLASS = "byCSVdocument";
  const CONTENT_SELECTOR = ":scope > .byVIEWcontent";

  // ===== STATE =====
  const instances = new WeakMap();
  // ===== HELPERS =====
  /** Create a detached element with optional classes and plain text. */
  const node = (tag, className = "", text) => {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  };
  const button = (parent, text, label, action) => {
    const control = node("button", "", text);
    control.type = "button";
    control.title = label;
    control.setAttribute("aria-label", label);
    control.addEventListener("click", action);
    parent.appendChild(control);
    return control;
  };
  // Keep cell values in place so clipboard feedback cannot resize the table.
  const copyCell = (parent, getText, label, text) => {
    const control = button(parent, text, label, async () => {
      control.disabled = true;
      try {
        await navigator.clipboard.writeText(getText());
        control.title = `Copied! ${label}`;
        control.setAttribute("aria-label", control.title);
        control.dataset.state = "success";
      } catch {
        control.dataset.state = "error";
        control.title = "Copy failed. Check clipboard access.";
        control.setAttribute("aria-label", `${control.title} ${label}`);
      } finally {
        control.disabled = false;
      }
    });
    control.className = "byCSVcell";
    const reset = () => {
      if (control.dataset.state === "error") return;
      delete control.dataset.state;
      control.title = label;
      control.setAttribute("aria-label", label);
    };
    control.addEventListener("mouseleave", reset);
    control.addEventListener("focusout", reset);
    return control;
  };
  // Yield at a chunk boundary so input events and replacement renders can run.
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  const positive = (value, fallback, maximum) => (Number.isInteger(value) && value > 0 ? Math.min(value, maximum) : fallback);
  // ===== APPEARANCE =====
  const EXTRA_PALETTES = new Set([
    "dracula",
    "darcula",
    "nord",
    "catppuccin",
    "catppuccin-frappe",
    "catppuccin-macchiato",
    "rose-pine",
    "rose-pine-moon",
    "gruvbox",
    "gruvbox-material",
    "tokyo-night",
    "tokyo-storm",
    "tokyo-moon",
    "one",
    "material",
    "material-ocean",
    "night-owl",
    "synthwave",
    "ayu",
    "everforest",
    "kanagawa",
    "selenized",
    "vscode",
    "monokai-dimmed",
    "discord",
    "slack",
    "bonyur",
    "sakura",
    "bubblegum",
    "candy",
    "rose-gold",
    "lavender",
    "cyberpunk",
    "sunset",
    "volcano",
    "amber",
    "terminal",
    "paper",
    "ink",
    "ocean",
    "forest",
    "mint",
    "ice",
    "sepia"
  ]);
  const warnedPalettes = new Set();
  /** Warn once per optional palette missing its stylesheet in the target document. */
  const warnMissingThemes = (element, palette = element.dataset.theme) => {
    if (!EXTRA_PALETTES.has(palette) || warnedPalettes.has(palette)) return;
    const document = element.ownerDocument;
    if (document.defaultView.getComputedStyle(document.documentElement).getPropertyValue(`--by-${THEME_FILE}-themes-loaded`).trim() === "1") return;
    warnedPalettes.add(palette);
    console.warn(`${COMPONENT_NAME}: Palette "${palette}" requires ${THEME_FILE}.themes.css. Import it after ${THEME_FILE}.css. https://${THEME_FILE}.byuwur.co/`);
  };

  /** Read the explicit mode first. A palette without a mode defaults to light. */
  const getLocalTheme = (target) => {
    if (["light", "dark"].includes(target.dataset.theme)) return target.dataset.theme;
    if (target.classList.contains("dark")) return "dark";
    if (target.classList.contains("light")) return "light";
    return target.dataset.theme ? "light" : null;
  };

  /** Switch the instance mode without replacing its named palette unless one is supplied. */
  const setLocalTheme = (element, mode, palette) => {
    element.removeAttribute("data-by-view-capture");
    element.classList.toggle("light", mode === "light");
    element.classList.toggle("dark", mode === "dark");
    if (palette != null) element.dataset.theme = palette;
    else if (["light", "dark"].includes(element.dataset.theme)) element.dataset.theme = mode;
  };

  /**
   * Validate appearance before changing the container's theme or palette.
   * Return a font size limited to 0.5rem to 3rem, or an empty string to keep the current size.
   * @throws {RangeError} If a supplied theme, palette or font size is invalid.
   */
  const applyAppearance = (element, options) => {
    const { theme, palette, fontSize } = options;
    if (theme != null && !["light", "dark"].includes(theme)) throw new RangeError("Theme must be light or dark.");
    if (palette != null && (typeof palette !== "string" || !/^[a-z][\w-]*$/i.test(palette) || ["light", "dark"].includes(palette))) throw new RangeError("Palette must be a CSS theme name; use theme for light or dark.");
    warnMissingThemes(element, palette ?? element.dataset.theme);
    let size = "";
    if (Number.isFinite(fontSize)) size = `${Math.max(0.5, Math.min(3, fontSize))}rem`;
    if (typeof fontSize === "string") {
      const cssSize = `clamp(0.5rem, ${fontSize}, 3rem)`;
      if (CSS.supports("font-size", cssSize)) size = cssSize;
    }
    if (fontSize != null && !size) throw new RangeError("Font size must be a finite multiplier or a CSS size.");
    // Keep palette identity in data-theme while light/dark classes select its mode.
    if (theme != null || palette != null) setLocalTheme(element, theme ?? getLocalTheme(element) ?? "light", palette);
    return size;
  };

  /** Carry the current text size and its reset value across renders unless fontSize overrides both. */
  const applyContentAppearance = (element, options, content) => {
    const size = applyAppearance(element, options);
    const previous = element.querySelector(CONTENT_SELECTOR);
    content.style.fontSize = size || previous?.style.fontSize || "";
    content.dataset.byViewDefaultFontSize = size || previous?.dataset.byViewDefaultFontSize || "";
  };

  /** Update motion classes and return whether this render should animate its entrance. */
  const syncMotion = (element, { animations = true, appearAnimation = false }) => {
    const appear = animations && appearAnimation;
    element.classList.toggle("byVIEWmotion", animations);
    element.classList.toggle("byVIEWappear", appear);
    return appear;
  };

  // ===== CONTROLS =====
  // Mirrored across the family so each viewer can run without a shared runtime.
  /** Fade one snapshot of this instance while its controls stay live. */
  const fadeTheme = (element, button, apply) => {
    // Two clicks before capture cancel each other.
    if (element.hasAttribute("data-by-view-capture")) {
      element.removeAttribute("data-by-view-capture");
      return;
    }
    let scope = element;
    if (!scope.startViewTransition) scope = element.ownerDocument;
    if (!scope.startViewTransition || scope.activeViewTransition || !CSS.supports("selector(:active-view-transition-type(by-view-theme))")) return apply();
    if (!parseFloat(getComputedStyle(element).getPropertyValue("--by-view-switch-duration"))) return apply();

    element.setAttribute("data-by-view-capture", "");
    const transition = scope.startViewTransition({
      types: ["by-view-theme"],
      update() {
        if (!element.hasAttribute("data-by-view-capture")) return;
        element.removeAttribute("data-by-view-capture");
        if (element.contains(button)) apply();
      }
    });
    transition.ready.catch(() => {
      // A skipped capture still runs the update.
    });
  };

  /** Build the theme button. Its owner binds events and synchronizes the current mode. */
  const createThemeButton = () => {
    const button = node("button", "byVIEWthemeToggle");
    button.type = "button";
    button.innerHTML = /* HTML */ `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M21 12.8A9 9 0 0 1 11.2 3 9 9 0 1 0 21 12.8Z" />
      </svg>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" />
      </svg>
    `;
    return button;
  };

  /**
   * Create the theme toggle, retaining legacy stylesheet links as a fallback.
   * @param {HTMLElement} element Viewer container and theme owner.
   * @returns {{button: HTMLButtonElement, sync: Function}} Theme control and label update.
   */
  const createThemeToggle = (element) => {
    // Capture the legacy stylesheet directory, light/dark mode and query or fragment separately so toggling replaces only the mode.
    const THEME_PATTERN = new RegExp(`^([^?#]*/)?${THEME_FILE}\\.(light|dark)\\.css([?#].*)?$`, "i");
    const stylesheet = [document.getElementById("byVIEWtheme"), ...document.querySelectorAll('link[rel~="stylesheet"]')].find((link) => link && THEME_PATTERN.test(link.getAttribute("href") || ""));
    const legacyTheme = () => (stylesheet?.isConnected ? (stylesheet.getAttribute("href") || "").match(THEME_PATTERN) : null);
    const getTheme = () => getLocalTheme(element) || legacyTheme()?.[2].toLowerCase() || "light";
    const button = createThemeButton();
    const sync = () => {
      const next = getTheme() === "dark" ? "light" : "dark";
      const toggles = !getLocalTheme(element) && legacyTheme() ? [button, ...document.querySelectorAll(`.${DOCUMENT_CLASS} > .byVIEWtoolbar > .byVIEWcontrols > .byVIEWthemeToggle`)] : [button];
      for (const toggle of toggles) {
        // A legacy link must not change the controls of independently themed viewers.
        if (toggle !== button && getLocalTheme(toggle.closest(`.${DOCUMENT_CLASS}`))) continue;
        toggle.title = `Switch to ${next} theme`;
        toggle.setAttribute("aria-label", toggle.title);
      }
    };
    button.addEventListener("click", () => {
      const next = getTheme() === "dark" ? "light" : "dark";
      if (!getLocalTheme(element) && legacyTheme()) {
        const href = stylesheet.getAttribute("href");
        stylesheet.setAttribute(
          "href",
          href.replace(THEME_PATTERN, (_, path = "", theme, suffix = "") => `${path}${THEME_FILE}.${next}.css${suffix}`)
        );
        sync();
        return;
      }
      fadeTheme(element, button, () => {
        // Preserve attribute-only themes and keep existing mode classes in sync.
        const palette = element.dataset.theme;
        if (!element.matches(".light, .dark") && (!palette || ["light", "dark"].includes(palette))) element.dataset.theme = next;
        else setLocalTheme(element, next, palette === "" ? next : undefined);
        sync();
      });
    });
    button.addEventListener("focus", sync);
    button.addEventListener("pointerenter", sync);
    sync();
    return { button, sync };
  };

  /**
   * Create text size controls for a renderer.
   * @param {HTMLElement} element - Renderer whose font size is changed.
   * @return {{group: HTMLElement, sync: Function}} Size controls and button state update.
   */
  const createFontSizeControls = (element) => {
    const sizes = document.createElement("div");
    sizes.className = "byVIEWfontSizes";
    const getSize = () => (parseFloat(getComputedStyle(element).fontSize) || 16) / (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    const decrease = document.createElement("button");
    const increase = document.createElement("button");
    const reset = document.createElement("button");
    reset.textContent = "A";
    decrease.textContent = "A-";
    increase.textContent = "A+";
    for (const [button, title] of [
      [decrease, "Decrease text size"],
      [reset, "Reset text size"],
      [increase, "Increase text size"]
    ]) {
      button.type = "button";
      button.className = "byVIEWfontSize";
      button.title = title;
      button.setAttribute("aria-label", title);
      sizes.appendChild(button);
    }
    const sync = () => {
      const size = getSize();
      decrease.disabled = size <= 0.5;
      increase.disabled = size >= 3;
    };
    for (const [button, step] of [
      [decrease, -0.125],
      [increase, 0.125]
    ]) {
      button.addEventListener("click", () => {
        const size = Math.max(0.5, Math.min(3, getSize() + step));
        element.style.fontSize = `${size}rem`;
        sync();
      });
    }
    reset.addEventListener("click", () => {
      element.style.fontSize = element.dataset.byViewDefaultFontSize;
      sync();
    });
    sync();
    return { group: sizes, sync };
  };

  /**
   * Create a copy action for the complete source, including content outside the visible rendered chunk.
   * @param {Function} getText Callback that returns the text to copy.
   * @param {string} label Human-readable label.
   * @param {Function} canCopy Whether the source is available.
   * @returns {HTMLButtonElement}
   */
  const createCopyButton = (getText, label, canCopy) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "byVIEWcopy";
    button.disabled = !canCopy();
    button.innerHTML = /* HTML */ `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" aria-hidden="true" focusable="false">
        <!--!Font Awesome Free 7.3.1 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc.-->
        <path
          d="M288 64C252.7 64 224 92.7 224 128L224 384C224 419.3 252.7 448 288 448L480 448C515.3 448 544 419.3 544 384L544 183.4C544 166 536.9 149.3 524.3 137.2L466.6 81.8C454.7 70.4 438.8 64 422.3 64L288 64zM160 192C124.7 192 96 220.7 96 256L96 512C96 547.3 124.7 576 160 576L352 576C387.3 576 416 547.3 416 512L416 496L352 496L352 512L160 512L160 256L176 256L176 192L160 192z" />
      </svg>
    `;
    const caption = document.createElement("span");
    caption.setAttribute("aria-live", "polite");
    button.appendChild(caption);
    const reset = () => {
      if (button.dataset.state === "error") return;
      delete button.dataset.state;
      caption.textContent = "Copy";
      button.title = label;
      button.setAttribute("aria-label", label);
    };
    reset();
    button.addEventListener("mouseleave", reset);
    button.addEventListener("focusout", reset);
    button.addEventListener("click", async (event) => {
      if (button.disabled) return;
      button.disabled = true;
      let message = "Copied!";
      try {
        await navigator.clipboard.writeText(getText(event));
        caption.textContent = message;
        button.dataset.state = "success";
      } catch {
        caption.textContent = "Failed";
        button.dataset.state = "error";
        message = "Copy failed. Check clipboard access.";
      } finally {
        button.disabled = !canCopy();
        button.title = `${message} ${label}`;
        button.setAttribute("aria-label", button.title);
      }
    });
    return button;
  };

  // Keep the toolbar mounted while the current renderer applies option changes.
  const mountControls = (element, content, initialOptions, getText, version, copyLabel = "Copy source") => {
    const toolbar = node("div", "byVIEWtoolbar");
    const controls = node("div", "byVIEWcontrols");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Viewer controls");
    const info = node("small", "byVIEWinfo");
    for (const [text, href] of [
      [COMPONENT_NAME, `https://github.com/byuwur/${THEME_FILE}.view`],
      ["@byUwUr", "https://byuwur.co"]
    ]) {
      const link = node("a", "", text);
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      if (info.childNodes.length) info.append(` · v${version} · `);
      info.appendChild(link);
    }
    let theme, sizes, copy;
    let copyReady = false;
    const update = (options, changes = {}) => {
      const rebuild = ["toolbar", "credits", "themeToggle", "fontSizeControls", "copyButton"].some((key) => key in changes && changes[key] !== options[key]);
      if ("fontSize" in changes || "theme" in changes || "palette" in changes) {
        applyContentAppearance(element, changes, content);
        theme?.sync();
        sizes?.sync();
      }
      Object.assign(options, changes);
      const { toolbar: showToolbar = true, credits = true, themeToggle = true, fontSizeControls = true, copyButton = true, controlsCompact = true, controlsPosition, controlsSize } = options;
      if ("animations" in changes || "appearAnimation" in changes) syncMotion(element, options);
      element.classList.toggle("byVIEWcompact", controlsCompact);
      const bottom = controlsPosition === "bottom";
      toolbar.dataset.size = ["xs", "small", "regular", "large", "xl"].includes(controlsSize) ? controlsSize : "regular";
      if (showToolbar && (!toolbar.childElementCount || rebuild)) {
        controls.replaceChildren();
        if (themeToggle) {
          theme ??= createThemeToggle(element);
          controls.appendChild(theme.button);
        }
        if (fontSizeControls) {
          sizes ??= createFontSizeControls(content);
          controls.appendChild(sizes.group);
        }
        if (copyButton) {
          copy ??= createCopyButton(getText, copyLabel, () => copyReady);
          const slot = node("div", "byVIEWcopySlot");
          slot.appendChild(copy);
          controls.appendChild(slot);
        }
        toolbar.replaceChildren();
        if (credits) toolbar.appendChild(info);
        if (controls.childElementCount) toolbar.appendChild(controls);
      }
      const visible = showToolbar && toolbar.childElementCount > 0;
      element.classList.toggle("byVIEWbottom", visible && bottom);
      if (!visible) toolbar.remove();
      else if (bottom && toolbar !== element.lastElementChild) element.appendChild(toolbar);
      else if (!bottom && toolbar !== element.firstElementChild) element.prepend(toolbar);
    };
    update.setCopyReady = (ready) => {
      if (copyReady === ready) return;
      copyReady = ready;
      if (copy) copy.disabled = !ready;
    };
    update(initialOptions);
    return update;
  };

  // ===== PARSING =====
  const csvOptions = (options) => {
    const { headers = true, skipEmptyLines = true } = options ?? {};
    const result = { delimiter: ",", pageSize: 50, ...options, headers, skipEmptyLines };
    // Quotes and line breaks belong to CSV syntax, and a leading BOM is stripped before parsing. None can serve as a delimiter.
    if (typeof result.delimiter !== "string" || result.delimiter.length !== 1 || /["\r\n\uFEFF]/.test(result.delimiter)) throw new TypeError("delimiter must be one character other than a quote or line break.");
    result.pageSize = positive(result.pageSize, 50, 1000);
    return result;
  };
  const cellText = (value) => (value === null || value === undefined ? "" : String(value));
  const scalar = (value) => value === null || value === undefined || ["string", "number", "boolean", "bigint"].includes(typeof value);

  // One parser serves synchronous parsing and cooperative browser rendering.
  // Yield cooperative parsing checkpoints and return columns/rows when done; quoted fields may span lines.
  function* readCSV(input, options) {
    let columns = [],
      rows = [];
    const pushRow = (row) => {
      if (!columns.length) {
        columns = options.headers ? row.map(cellText) : row.map((_, index) => `Column ${index + 1}`);
        if (columns.length > 500) throw new RangeError("CSV exceeds 500 columns.");
        if (options.headers) return;
      }
      if (row.length !== columns.length) throw new SyntaxError(`Row ${rows.length + (options.headers ? 2 : 1)} has ${row.length} fields; expected ${columns.length}.`);
      if (rows.length >= 100000) throw new RangeError("CSV exceeds 100,000 rows.");
      rows.push(row);
    };
    if (Array.isArray(input)) {
      const header = options.headers && Array.isArray(input[0]);
      if (input.length > (header ? 100001 : 100000)) throw new RangeError("CSV exceeds 100,000 rows.");
      if (!input.length) return { columns, rows };
      if (Array.isArray(input[0])) {
        for (let i = 0; i < input.length; i++) {
          if (!Array.isArray(input[i]) || !input[i].every(scalar)) throw new TypeError("Expected arrays of scalar values.");
          pushRow(Array.from(input[i]));
          if (i % 1000 === 0) yield;
        }
      } else {
        // Union record keys before reading values so later records can introduce columns without shifting earlier rows.
        const keys = new Set();
        for (let i = 0; i < input.length; i++) {
          const record = input[i];
          if (!record || typeof record !== "object" || Array.isArray(record)) throw new TypeError("Expected an array of records.");
          Object.keys(record).forEach((key) => keys.add(key));
          if (keys.size > 500) throw new RangeError("CSV exceeds 500 columns.");
          if (i % 1000 === 0) yield;
        }
        columns = [...keys];
        for (let i = 0; i < input.length; i++) {
          // Read only own properties; missing fields stay empty instead of inheriting prototype values.
          const row = columns.map((key) => (Object.hasOwn(input[i], key) ? input[i][key] : undefined));
          if (!row.every(scalar)) throw new TypeError("Record values must be scalar (string, number, boolean, bigint, null, or undefined).");
          rows.push(row);
          if (i % 1000 === 0) yield;
        }
      }
      return { columns, rows };
    }
    if (typeof input !== "string") throw new TypeError("CSV input must be text or an array.");
    if (input.length > 10000000) throw new RangeError("CSV exceeds 10 million characters.");
    const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
    let row = [],
      field = "",
      quoted = false,
      closed = false,
      touched = false,
      nextYield = 0;
    const finishRow = () => {
      row.push(field);
      if (!options.skipEmptyLines || touched || row.length > 1 || field !== "") pushRow(row);
      row = [];
      field = "";
      closed = false;
      touched = false;
    };
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        // A doubled quote is data inside a quoted field; delimiters and line breaks remain data here too.
        if (char === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            quoted = false;
            closed = true;
          }
        } else field += char;
      } else if (char === options.delimiter) {
        row.push(field);
        field = "";
        closed = false;
        touched = true;
        if (row.length >= 500) throw new RangeError("CSV exceeds 500 columns.");
      } else if (char === "\n" || char === "\r") {
        finishRow();
        if (char === "\r" && text[i + 1] === "\n") i++;
      } else if (char === '"' && !field && !closed) {
        quoted = true;
        touched = true;
      } else {
        // A closed quoted field accepts only separators; trailing whitespace is still invalid CSV.
        if (closed || char === '"') throw new SyntaxError(`Unexpected character after field at offset ${i}.`);
        field += char;
        touched = true;
      }
      // Character checkpoints also keep a single very long quoted field from monopolizing the event loop.
      if (i >= nextYield) {
        nextYield = i + 32768;
        yield;
      }
    }
    if (quoted) throw new SyntaxError("Unclosed quoted field.");
    if (touched || row.length || field || closed) finishRow();
    return { columns, rows };
  }

  // ===== LIFECYCLE =====
  // Replace the previous owner and return its cancellable state. Only the current owner may clear the host.
  const mount = (element, options, getText, previous) => {
    const { displayContainer = true } = options;
    if (!(element instanceof HTMLElement)) throw new TypeError("byCSVviewer: element must be an HTMLElement.");
    // Validate appearance before disposing the current instance, so invalid options leave it usable.
    const content = node("div", "byVIEWcontent");
    if (!previous) applyContentAppearance(element, options, content);
    const painted = element.classList.contains("byVIEWready");
    if (previous) {
      previous.active = false;
      cancelAnimationFrame(previous.motionFrame);
    } else instances.get(element)?.destroy();
    const state = { active: true, getText, content, mountedContent: previous?.mountedContent ?? content, api: previous?.api ?? {} };
    state.destroy = () => {
      if (!state.active) return;
      state.active = false;
      state.request?.abort();
      cancelAnimationFrame(state.motionFrame);
      // An old controller must not clear a replacement mounted on the same element.
      if (instances.get(element) === state) {
        instances.delete(element);
        element.replaceChildren();
        element.classList.remove(DOCUMENT_CLASS, "byVIEWplain", "byVIEWcompact", "byVIEWbottom", "byVIEWmotion", "byVIEWappear", "byVIEWready");
        element.removeAttribute("aria-busy");
      }
    };
    instances.set(element, state);
    state.error = (error) => {
      if (!state.active) return;
      state.updateControls.setCopyReady(false);
      element.setAttribute("aria-busy", "false");
      const message = node("p", "byVIEWerror", error.message);
      message.setAttribute("role", "alert");
      state.content.replaceChildren(message);
    };
    if (previous) {
      element.classList.add("byVIEWready");
      state.updateControls = previous.updateControls;
      state.updateControls.setCopyReady(false);
      return state;
    }
    element.replaceChildren();
    element.classList.add(DOCUMENT_CLASS);
    element.classList.toggle("byVIEWplain", !displayContainer);
    const appear = syncMotion(element, options);
    if (painted && !appear) element.classList.add("byVIEWready");
    else {
      // Paint opacity 0 before starting each requested fade.
      element.classList.remove("byVIEWready");
      state.motionFrame = requestAnimationFrame(() => {
        state.motionFrame = requestAnimationFrame(() => {
          if (state.active) element.classList.add("byVIEWready");
        });
      });
    }
    element.appendChild(content);
    state.updateControls = mountControls(element, content, options, (event) => instances.get(element).getText(event), byCSVviewer.VERSION);
    return state;
  };

  const sourceURL = (input, options) => {
    if (options?.sourceType === "text") return;
    // Recognize whitespace-free HTTP(S) URLs and explicit paths. Excluding // and /* from the root-path case keeps source comments from triggering a fetch.
    if (typeof input === "string") return /^(?:https?:\/\/|\.{1,2}\/|\/(?![/*]))[^\s]+$/i.test(input) ? input : undefined;
    if (input && Object.hasOwn(input, "url") && typeof input.url === "string" && Object.keys(input).length === 1) return input.url.trim() || undefined;
  };
  /**
   * Decode a response as UTF-8 and enforce limitMiB on the bytes read.
   * Compressed or missing headers cannot establish the decoded body size.
   */
  const readSource = async (response, limitMiB) => {
    if (!response.ok) {
      response.body?.cancel().catch(() => {});
      throw new Error(`Unable to load source: HTTP ${response.status}.`);
    }
    if (!response.body) return "";
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        bytes += value.byteLength;
        if (bytes > limitMiB * 1024 * 1024) {
          reader.cancel().catch(() => {});
          throw new RangeError(`Source exceeds ${limitMiB} MiB.`);
        }
        text += decoder.decode(value, { stream: true });
      }
    } finally {
      reader.releaseLock();
    }
  };
  const fetchSource = async (url, signal) => {
    const response = await fetch(url, { signal });
    return readSource(response, 30);
  };

  // ===== PUBLIC API =====
  // Render CSV/TSV text or scalar records. ready resolves false on a displayed data error or cancellation.
  function byCSVviewer(element, input, options = {}) {
    return renderViewer(element, input, options, undefined, sourceURL(input, options));
  }

  function renderViewer(element, input, options, previous, url) {
    options = csvOptions(options);
    const { search: showSearch = false, columnsButton = false, pagination = true, sorting = true, columnFilters = false, copyCells = false } = options;
    if (input === undefined) input = element?.textContent ?? "";
    let data = { columns: [], rows: [] };
    const serialize = () => {
      const escape = (value) => {
        const text = cellText(value);
        // Quote fields containing the delimiter, a quote or a line break, and double any embedded quotes for CSV readers.
        return text.includes(options.delimiter) || /["\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
      };
      return [data.columns, ...data.rows].map((row) => row.map(escape).join(options.delimiter)).join("\r\n");
    };
    const state = mount(element, options, () => (typeof input === "string" ? input : serialize()), previous);
    if (url) {
      state.request = previous?.request ?? new AbortController();
      state.sourceText = previous?.sourceText ?? fetchSource(url, state.request.signal);
    }
    element.setAttribute("aria-busy", "true");
    const status = node("p", "byVIEWstatus", "Loading...");
    status.setAttribute("role", "status");
    state.content.appendChild(status);
    state.ready = (async () => {
      try {
        if (state.sourceText) input = await state.sourceText;
        if (!state.active) return false;
        const parser = readCSV(input, options);
        let step;
        do {
          if (!state.active) return false;
          step = parser.next();
          if (!step.done) await pause();
        } while (!step.done);
        data = step.value;
        if (!state.active) return false;
        const actions = node("div", "byVIEWactions");
        const search = node("input");
        search.type = "search";
        search.placeholder = "Search all columns";
        search.setAttribute("aria-label", "Search all columns");
        if (showSearch) actions.appendChild(search);
        const chooser = node("details", "byCSVcolumns");
        chooser.appendChild(node("summary", "", "Columns"));
        const visible = data.columns.map((name, index) => !Array.isArray(options.visibleColumns) || options.visibleColumns.includes(index) || options.visibleColumns.includes(name));
        const filters = data.columns.map(() => "");
        data.columns.forEach((name, index) => {
          const label = node("label");
          const checkbox = node("input");
          checkbox.type = "checkbox";
          checkbox.checked = visible[index];
          checkbox.addEventListener("change", () => {
            visible[index] = checkbox.checked;
            renderPage();
          });
          label.append(checkbox, ` ${name || `Column ${index + 1}`}`);
          chooser.appendChild(label);
        });
        if (columnsButton) actions.appendChild(chooser);
        const clearHidden =
          columnsButton &&
          columnFilters &&
          button(actions, "Clear hidden filters", "Clear hidden column filters", () => {
            filters.forEach((filter, index) => {
              if (!visible[index]) filters[index] = "";
            });
            update();
          });
        const scroll = node("div", "byCSVscroll");
        scroll.tabIndex = 0;
        scroll.setAttribute("role", "region");
        scroll.setAttribute("aria-label", "CSV data table");
        const table = node("table", "byCSVtable");
        scroll.appendChild(table);
        const pager = node("div", "byVIEWactions");
        let page = 0,
          sortColumn = -1,
          direction = 1,
          indices = data.rows.map((_, i) => i),
          generation = 0;
        const previous = button(pager, "Previous", "Previous page", () => {
          page--;
          renderPage(false);
        });
        const pageLabel = node("span", "byVIEWstatus");
        pageLabel.setAttribute("role", "status");
        pager.appendChild(pageLabel);
        const next = button(pager, "Next", "Next page", () => {
          page++;
          renderPage(false);
        });
        const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
        // ===== RENDERING =====
        /** Build headers for visible columns and restore the active filters and sort direction. */
        const createHeader = () => {
          const head = node("thead"),
            header = node("tr");
          head.appendChild(header);
          const filterRow = node("tr");
          data.columns.forEach((name, index) => {
            if (!visible[index]) return;
            const th = node("th");
            th.scope = "col";
            if (sorting) {
              let order = "none";
              if (sortColumn === index) order = direction === 1 ? "ascending" : "descending";
              th.setAttribute("aria-sort", order);
              button(th, name || `Column ${index + 1}`, `Sort by ${name || `column ${index + 1}`}`, () => {
                if (sortColumn !== index) {
                  sortColumn = index;
                  direction = 1;
                } else if (direction === 1) {
                  direction = -1;
                } else {
                  sortColumn = -1;
                  direction = 1;
                }
                update();
              }).dataset.column = String(index);
            } else th.textContent = name || `Column ${index + 1}`;
            header.appendChild(th);
            if (columnFilters) {
              const cell = node("th");
              const filter = node("input");
              filter.type = "search";
              filter.size = 1;
              filter.value = filters[index];
              filter.setAttribute("aria-label", `Filter ${name || `column ${index + 1}`}`);
              filter.addEventListener("input", () => {
                filters[index] = filter.value.toLowerCase();
                update(false);
              });
              cell.appendChild(filter);
              filterRow.appendChild(cell);
            }
          });
          if (columnFilters) head.appendChild(filterRow);
          return head;
        };
        /** Replace the current page, preserving the focused sort control when the header changes. */
        const renderPage = (rebuildHeader = true) => {
          if (!state.active) return;
          const count = !pagination ? 1 : Math.max(1, Math.ceil(indices.length / options.pageSize));
          page = Math.max(0, Math.min(page, count - 1));
          const body = node("tbody");
          for (const index of !pagination ? indices : indices.slice(page * options.pageSize, (page + 1) * options.pageSize)) {
            const row = node("tr");
            data.rows[index].forEach((value, column) => {
              if (!visible[column]) return;
              const cell = node("td");
              if (copyCells) copyCell(cell, () => cellText(value), `Copy ${data.columns[column]} value`, cellText(value));
              else cell.textContent = cellText(value);
              row.appendChild(cell);
            });
            body.appendChild(row);
          }
          if (rebuildHeader) {
            const focusedColumn = table.contains(document.activeElement) ? document.activeElement.dataset.column : undefined;
            table.replaceChildren(createHeader(), body);
            if (focusedColumn !== undefined) table.querySelector(`button[data-column="${focusedColumn}"]`)?.focus({ preventScroll: true });
          } else table.tBodies[0].replaceWith(body);
          if (clearHidden) clearHidden.hidden = !filters.some((filter, index) => filter && !visible[index]);
          pager.hidden = !pagination || count <= 1;
          state.syncStatus = () => {
            const { statusBar = true } = options;
            status.hidden = !statusBar && indices.length > 0 && visible.some(Boolean);
          };
          state.syncStatus();
          let message = "No matching rows.";
          if (!visible.some(Boolean)) message = "All columns are hidden.";
          else if (indices.length) message = `${indices.length.toLocaleString()} of ${data.rows.length.toLocaleString()} rows`;
          status.textContent = message;
          pageLabel.textContent = `Page ${page + 1} of ${count}`;
          previous.disabled = page === 0;
          next.disabled = page + 1 >= count;
          element.setAttribute("aria-busy", "false");
        };
        /** Filter and sort row indices without mutating the source. Only the latest query can publish its results. */
        const update = async (rebuildHeader = true) => {
          const version = ++generation;
          element.setAttribute("aria-busy", "true");
          const query = search.value.toLowerCase();
          const found = [];
          for (let i = 0; i < data.rows.length; i++) {
            const row = data.rows[i];
            if ((!query || row.some((value) => cellText(value).toLowerCase().includes(query))) && filters.every((filter, col) => !filter || cellText(row[col]).toLowerCase().includes(filter))) found.push(i);
            if (i % 2000 === 0) {
              await pause();
              if (!state.active || version !== generation) return;
            }
          }
          // Use source position as the tie-breaker so equal cells retain their original order.
          if (sortColumn >= 0) found.sort((a, b) => direction * collator.compare(cellText(data.rows[a][sortColumn]), cellText(data.rows[b][sortColumn])) || a - b);
          if (!state.active || version !== generation) return;
          indices = found;
          page = 0;
          renderPage(rebuildHeader);
        };
        search.addEventListener("input", () => update());
        const panel = node("div", "byVIEWpanel");
        panel.append(status, scroll);
        state.content.replaceChildren(actions, panel, pager);
        renderPage();
        state.updateControls.setCopyReady(true);
        return true;
      } catch (error) {
        state.error(error);
        return false;
      }
    })();
    if (previous) {
      // Publish the replacement together so the current document stays visible while rendering.
      state.ready = state.ready.then((result) => {
        if (!state.active) return false;
        const current = state.mountedContent.querySelector(".byCSVscroll");
        const left = current?.scrollLeft ?? 0;
        const top = current?.scrollTop ?? 0;
        state.mountedContent.replaceChildren(...state.content.childNodes);
        state.content = state.mountedContent;
        state.content.querySelector(".byCSVscroll")?.scrollTo(left, top);
        return result;
      });
    }
    Object.assign(state.api, {
      ready: state.ready,
      destroy: state.destroy,
      setOptions(changes) {
        if (!state.active) return;
        const redraw = ["delimiter", "headers", "skipEmptyLines", "pageSize", "search", "columnFilters", "visibleColumns", "copyCells", "columnsButton", "sorting", "pagination"].some(
          (key) => key in changes && changes[key] !== options[key]
        );
        state.updateControls(options, changes);
        if ("displayContainer" in changes) {
          const { displayContainer = true } = changes;
          element.classList.toggle("byVIEWplain", !displayContainer);
        }
        if (Object.hasOwn(changes, "statusBar")) state.syncStatus?.();
        if (redraw) {
          return renderViewer(element, input, options, state, url).ready;
        }
      }
    });
    return state.api;
  }

  byCSVviewer.parse = (input, options = {}) => {
    const parser = readCSV(input, csvOptions(options));
    let step;
    do {
      step = parser.next();
    } while (!step.done);
    return step.value;
  };
  // ===== EXPORT =====
  global.byCSVviewer = byCSVviewer;
  byCSVviewer.initialized = true;
})(typeof window !== "undefined" ? window : this);
