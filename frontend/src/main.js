// ==================== Note App ====================
import { marked } from "marked";
import { markedHighlight } from "marked-highlight";
import hljs from "highlight.js";
import "highlight.js/styles/atom-one-dark.css";
import * as Api from "./api/noteApi.js";

marked.setOptions({
  breaks: true,
  gfm: true,
});

marked.use(
  markedHighlight({
    langPrefix: "hljs language-",
    highlight(code, lang) {
      if (lang && hljs.getLanguage(lang)) {
        return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
      }
      return code;
    },
  })
);

// ==================== State ====================
let notes = [];
let groups = [];
let currentNoteId = null;
let currentGroup = "All";
let searchQuery = "";
let isPreviewMode = true;
let isSplitMode = false;
let noteImage = null;
let hasUnsavedChanges = false;
let _scrollSyncSource = null;
let _audioCtx = null;

let settings = {
    themeMode: "system",
    accentColor: "#3b82f6",
    fontSize: "medium",
    editorFont: "sans",
    codeTheme: "auto",
    soundEnabled: true,
    soundTheme: "crisp",
    soundVolume: 60,
    backgroundImage: "",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundOpacity: 30,
    backgroundClarity: 70,
};

const ACCENT_COLORS = [
    { name: "默认蓝", color: "#3b82f6", hover: "#2563eb" },
    { name: "罗兰紫", color: "#8b5cf6", hover: "#7c3aed" },
    { name: "翡翠绿", color: "#22c55e", hover: "#16a34a" },
    { name: "暖阳橙", color: "#f97316", hover: "#ea580c" },
    { name: "玫瑰红", color: "#ef4444", hover: "#dc2626" },
    { name: "樱花粉", color: "#ec4899", hover: "#db2777" },
    { name: "青碧蓝", color: "#14b8a6", hover: "#0d9488" },
    { name: "琥珀黄", color: "#eab308", hover: "#ca8a04" },
    { name: "靛青蓝", color: "#6366f1", hover: "#4f46e5" },
    { name: "青葱绿", color: "#84cc16", hover: "#65a30d" },
    { name: "天空蓝", color: "#0ea5e9", hover: "#0284c7" },
    { name: "深绯红", color: "#dc2626", hover: "#b91c1c" },
    { name: "紫罗兰", color: "#a855f7", hover: "#9333ea" },
    { name: "石墨灰", color: "#64748b", hover: "#475569" },
];

async function refreshData() {
  notes = await Api.listNotes();
  groups = await Api.listGroups();
}

function getFilteredNotes() {
  let list = [...notes];
  if (currentGroup !== "All") {
    list = list.filter((n) => n.group === currentGroup);
  }
  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    list = list.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        (n.content || "").toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => b.updatedAt - a.updatedAt);
  return list;


}

function getAllGroups() {
  const set = new Set(groups);
  notes.forEach((n) => {
    if (n.group) set.add(n.group);
  });
  return Array.from(set).sort();
}

function getGroupCounts() {
  const counts = {};
  notes.forEach((n) => {
    const g = n.group || "通用";
    counts[g] = (counts[g] || 0) + 1;
  });
  return counts;
}

function getNoteById(id) {
  return notes.find((n) => n.id === id) || null;
}

// ==================== Theme ====================
function loadSettings() {
    try {
        const raw = localStorage.getItem("noteAppSettings");
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed.themeMode) settings.themeMode = parsed.themeMode;
            if (parsed.accentColor) settings.accentColor = parsed.accentColor;
            if (parsed.fontSize) settings.fontSize = parsed.fontSize;
            if (parsed.editorFont) settings.editorFont = parsed.editorFont;
            if (parsed.codeTheme) settings.codeTheme = parsed.codeTheme;
            if (parsed.soundEnabled !== undefined) settings.soundEnabled = parsed.soundEnabled;
            if (parsed.soundTheme) settings.soundTheme = parsed.soundTheme;
            if (parsed.soundVolume !== undefined) settings.soundVolume = parsed.soundVolume;
            if (parsed.backgroundImage !== undefined) settings.backgroundImage = parsed.backgroundImage;
            if (parsed.backgroundSize) settings.backgroundSize = parsed.backgroundSize;
            if (parsed.backgroundPosition) settings.backgroundPosition = parsed.backgroundPosition;
            if (parsed.backgroundOpacity !== undefined) settings.backgroundOpacity = parsed.backgroundOpacity;
            if (parsed.backgroundClarity !== undefined) settings.backgroundClarity = parsed.backgroundClarity;
        }
    } catch (_) {}
}

function saveSettings() {
    localStorage.setItem("noteAppSettings", JSON.stringify(settings));
}

function applyTheme() {
    const root = document.documentElement;
    if (settings.themeMode === "glass") {
        root.setAttribute("data-theme", "glass");
    } else {
        const isDark =
            settings.themeMode === "system"
                ? window.matchMedia("(prefers-color-scheme: dark)").matches
                : settings.themeMode === "dark";
        root.setAttribute("data-theme", isDark ? "dark" : "light");
    }

    const c = settings.accentColor;
    root.style.setProperty("--accent", c);
    root.style.setProperty("--accent-hover", hexDarken(c, 20));
    const isDark = root.getAttribute("data-theme") !== "light";
    root.style.setProperty("--accent-light", hexToRgba(c, isDark ? 0.15 : 0.1));

    root.setAttribute("data-font-size", settings.fontSize);
    root.setAttribute("data-editor-font", settings.editorFont);

    applyCodeTheme();
    applyBackground();
}

function applyBackground() {
    const root = document.documentElement;
    if (settings.backgroundImage) {
        root.style.setProperty("--bg-image", `url(${settings.backgroundImage})`);
        root.style.setProperty("--bg-image-size", settings.backgroundSize || "cover");
        root.style.setProperty("--bg-image-position", settings.backgroundPosition || "center");
        root.style.setProperty("--bg-image-opacity", (settings.backgroundOpacity / 100).toString());
        const blurPx = Math.round((100 - settings.backgroundClarity) * 0.2);
        root.style.setProperty("--bg-blur", blurPx + "px");
        root.setAttribute("data-bg-image", "");
    } else {
        root.style.setProperty("--bg-image", "none");
        root.style.setProperty("--bg-image-opacity", "0");
        root.removeAttribute("data-bg-image");
    }
}

function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hexDarken(hex, amount) {
    const clamp = (v) => Math.max(0, v - amount).toString(16).padStart(2, "0");
    return `#${clamp(parseInt(hex.slice(1, 3), 16))}${clamp(parseInt(hex.slice(3, 5), 16))}${clamp(parseInt(hex.slice(5, 7), 16))}`;
}

let _systemThemeQuery = null;
function watchSystemTheme() {
    if (_systemThemeQuery) return;
    _systemThemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    _systemThemeQuery.addEventListener("change", () => {
        if (settings.themeMode === "system") applyTheme();
    });
}

let _codeThemeLink = null;
function applyCodeTheme() {
    const darkTheme = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/styles/atom-one-dark.min.css";
    const lightTheme = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.11.1/styles/atom-one-light.min.css";

    let desired = "dark";
    if (settings.codeTheme === "auto") {
        const isDark = document.documentElement.getAttribute("data-theme") !== "light";
        desired = isDark ? "dark" : "light";
    } else {
        desired = settings.codeTheme;
    }

    const href = desired === "dark" ? darkTheme : lightTheme;

    if (!_codeThemeLink) {
        _codeThemeLink = document.createElement("link");
        _codeThemeLink.rel = "stylesheet";
        _codeThemeLink.id = "code-theme-link";
        document.head.appendChild(_codeThemeLink);
    }

    if (_codeThemeLink.href !== href) {
        _codeThemeLink.href = href;
    }
}

function showSettingsDialog() {
    const modes = [
        { key: "dark", label: "暗色", icon: `<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>` },
        { key: "light", label: "亮色", icon: `<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>` },
        { key: "system", label: "跟随系统", icon: `<rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>` },
        { key: "glass", label: "毛玻璃", icon: `<rect x="2" y="4" width="20" height="16" rx="2" ry="2"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="18" y1="2" x2="18" y2="4"/>` },
    ];

    const fontSizes = [
        { key: "small", label: "小" },
        { key: "medium", label: "中" },
        { key: "large", label: "大" },
    ];

    const editorFonts = [
        { key: "sans", label: "无衬线" },
        { key: "serif", label: "衬线" },
        { key: "mono", label: "等宽" },
    ];

    const codeThemes = [
        { key: "auto", label: "跟随系统" },
        { key: "dark", label: "暗色" },
        { key: "light", label: "亮色" },
    ];

    const overlay = document.createElement("div");
    overlay.className = "dialog-overlay settings-overlay";
    overlay.innerHTML = `
    <div class="dialog-box settings-dialog">
      <h3>主题设置</h3>

      <div class="settings-section">
        <label class="settings-label">主题模式</label>
        <div class="theme-mode-group" id="themeModeGroup">
          ${modes.map(m => `
            <button class="btn btn-mode ${settings.themeMode === m.key ? 'active' : ''}" data-mode="${m.key}">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${m.icon}</svg>
              <span>${m.label}</span>
            </button>
          `).join("")}
        </div>
      </div>

      <div class="settings-section">
        <label class="settings-label">强调色</label>
        <div class="accent-picker" id="accentPicker">
          ${ACCENT_COLORS.map(ac => `
            <button class="accent-swatch ${settings.accentColor === ac.color ? 'selected' : ''}"
                data-color="${ac.color}" title="${ac.name}" style="background:${ac.color}">
            </button>
          `).join("")}
          <button class="accent-custom ${!ACCENT_COLORS.some(ac => ac.color === settings.accentColor) ? 'selected' : ''}" id="accentCustomBtn" title="自定义颜色" style="${!ACCENT_COLORS.some(ac => ac.color === settings.accentColor) ? 'background:' + settings.accentColor : ''}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>
          </button>
          <input type="color" class="accent-custom-input" id="accentCustomInput" value="${settings.accentColor}"/>
        </div>
      </div>

      <div class="settings-separator"></div>

      <div class="settings-section">
        <label class="settings-label">字体大小</label>
        <div class="toggle-group" id="fontSizeGroup">
          ${fontSizes.map(fs => `
            <button class="btn btn-toggle ${settings.fontSize === fs.key ? 'active' : ''}" data-size="${fs.key}">${fs.label}</button>
          `).join("")}
        </div>
      </div>

      <div class="settings-section">
        <label class="settings-label">编辑器字体</label>
        <div class="toggle-group" id="editorFontGroup">
          ${editorFonts.map(ef => `
            <button class="btn btn-toggle ${settings.editorFont === ef.key ? 'active' : ''}" data-font="${ef.key}">${ef.label}</button>
          `).join("")}
        </div>
      </div>

      <div class="settings-section">
        <label class="settings-label">代码高亮主题</label>
        <div class="toggle-group" id="codeThemeGroup">
          ${codeThemes.map(ct => `
            <button class="btn btn-toggle ${settings.codeTheme === ct.key ? 'active' : ''}" data-code="${ct.key}">${ct.label}</button>
          `).join("")}
        </div>
      </div>

      <div class="settings-separator"></div>

      <div class="settings-section">
        <label class="settings-label">键盘音效</label>
        <div class="toggle-group" id="soundGroup">
          <button class="btn btn-toggle ${settings.soundEnabled ? 'active' : ''}" data-sound="1">开启</button>
          <button class="btn btn-toggle ${!settings.soundEnabled ? 'active' : ''}" data-sound="0">关闭</button>
        </div>
      </div>

      <div class="settings-section">
        <label class="settings-label">音效风格</label>
        <div class="toggle-group" id="soundThemeGroup">
          <button class="btn btn-toggle ${settings.soundTheme === 'crisp' ? 'active' : ''}" data-theme="crisp">清翠</button>
          <button class="btn btn-toggle ${settings.soundTheme === 'mechanical' ? 'active' : ''}" data-theme="mechanical">机械</button>
          <button class="btn btn-toggle ${settings.soundTheme === 'soft' ? 'active' : ''}" data-theme="soft">柔和</button>
        </div>
      </div>

      <div class="settings-section">
        <label class="settings-label">音量 <span id="volumeLabel">${settings.soundVolume}%</span></label>
        <input type="range" class="volume-slider" id="soundVolumeSlider" min="0" max="100" value="${settings.soundVolume}" step="5"/>
      </div>

      <div class="settings-separator"></div>

      <div class="settings-section">
        <label class="settings-label">背景图片</label>
        <div class="bg-image-preview" id="bgImagePreview" style="${settings.backgroundImage ? 'display:block;' : 'display:none;'}">
          <img id="bgPreviewImg" src="${settings.backgroundImage || ''}" alt=""/>
          <button class="btn-remove-image" id="btnRemoveBg" title="移除背景">✕</button>
        </div>
        <div class="bg-image-actions">
          <button class="btn btn-primary" id="btnSelectBg" style="width:auto;padding:6px 14px;">选择图片</button>
          <span class="bg-image-name" id="bgImageName">${settings.backgroundImage ? '已设置' : '未选择'}</span>
        </div>
        <input type="file" id="bgImageInput" accept="image/*" style="display:none;"/>
      </div>

      <div class="settings-section">
        <label class="settings-label">背景尺寸</label>
        <div class="toggle-group" id="bgSizeGroup">
          <button class="btn btn-toggle ${settings.backgroundSize === 'cover' ? 'active' : ''}" data-size="cover">填充</button>
          <button class="btn btn-toggle ${settings.backgroundSize === 'contain' ? 'active' : ''}" data-size="contain">适应</button>
          <button class="btn btn-toggle ${settings.backgroundSize === '100% 100%' ? 'active' : ''}" data-size="100% 100%">拉伸</button>
          <button class="btn btn-toggle ${settings.backgroundSize === 'auto' ? 'active' : ''}" data-size="auto">原始</button>
        </div>
      </div>

      <div class="settings-section">
        <label class="settings-label">背景位置</label>
        <div class="toggle-group" id="bgPosGroup">
          <button class="btn btn-toggle ${settings.backgroundPosition === 'center' ? 'active' : ''}" data-pos="center">居中</button>
          <button class="btn btn-toggle ${settings.backgroundPosition === 'top' ? 'active' : ''}" data-pos="top">顶部</button>
          <button class="btn btn-toggle ${settings.backgroundPosition === 'bottom' ? 'active' : ''}" data-pos="bottom">底部</button>
          <button class="btn btn-toggle ${settings.backgroundPosition === 'left' ? 'active' : ''}" data-pos="left">居左</button>
          <button class="btn btn-toggle ${settings.backgroundPosition === 'right' ? 'active' : ''}" data-pos="right">居右</button>
        </div>
      </div>

      <div class="settings-section">
        <label class="settings-label">背景透明度 <span id="bgOpacityLabel">${settings.backgroundOpacity}%</span></label>
        <input type="range" class="volume-slider" id="bgOpacitySlider" min="10" max="100" value="${settings.backgroundOpacity}" step="5"/>
      </div>

      <div class="settings-section">
        <label class="settings-label">背景清晰度 <span id="bgClarityLabel">${settings.backgroundClarity}%</span></label>
        <input type="range" class="volume-slider" id="bgClaritySlider" min="0" max="100" value="${settings.backgroundClarity}" step="5"/>
      </div>

      <div class="dialog-actions">
        <button class="btn btn-cancel" id="dialogCancel">取消</button>
        <button class="btn btn-primary" id="dialogConfirm" style="width:auto;padding:8px 24px;">保存</button>
      </div>
    </div>`;
    document.body.appendChild(overlay);

    let pendingMode = settings.themeMode;
    let pendingColor = settings.accentColor;
    let pendingFontSize = settings.fontSize;
    let pendingEditorFont = settings.editorFont;
    let pendingCodeTheme = settings.codeTheme;
    let pendingSoundEnabled = settings.soundEnabled;
    let pendingSoundTheme = settings.soundTheme;
    let pendingSoundVolume = settings.soundVolume;
    let pendingBgImage = settings.backgroundImage;
    let pendingBgSize = settings.backgroundSize;
    let pendingBgPosition = settings.backgroundPosition;
    let pendingBgOpacity = settings.backgroundOpacity;
    let pendingBgClarity = settings.backgroundClarity;

    const preview = (mode, color) => {
        const orig = { themeMode: settings.themeMode, accentColor: settings.accentColor };
        settings.themeMode = mode;
        settings.accentColor = color;
        applyTheme();
        settings.themeMode = orig.themeMode;
        settings.accentColor = orig.accentColor;
    };

    const applyPreview = () => {
        const orig = { ...settings };
        settings.themeMode = pendingMode;
        settings.accentColor = pendingColor;
        settings.fontSize = pendingFontSize;
        settings.editorFont = pendingEditorFont;
        settings.codeTheme = pendingCodeTheme;
        applyTheme();
        Object.assign(settings, orig);
    };

    overlay.querySelector("#themeModeGroup").addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-mode");
        if (!btn) return;
        pendingMode = btn.dataset.mode;
        overlay.querySelectorAll(".btn-mode").forEach((b) => b.classList.toggle("active", b.dataset.mode === pendingMode));
        applyPreview();
    });

    overlay.querySelector("#accentPicker").addEventListener("click", (e) => {
        const btn = e.target.closest(".accent-swatch");
        if (!btn) return;
        pendingColor = btn.dataset.color;
        overlay.querySelectorAll(".accent-swatch, .accent-custom").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        applyPreview();
    });

    overlay.querySelector("#accentCustomBtn").addEventListener("click", () => {
        overlay.querySelector("#accentCustomInput").click();
    });

    overlay.querySelector("#accentCustomInput").addEventListener("input", (e) => {
        pendingColor = e.target.value;
        const btn = overlay.querySelector("#accentCustomBtn");
        btn.style.background = pendingColor;
        btn.querySelector("svg").style.display = "none";
        overlay.querySelectorAll(".accent-swatch, .accent-custom").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        applyPreview();
    });

    overlay.querySelector("#fontSizeGroup").addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle");
        if (!btn) return;
        pendingFontSize = btn.dataset.size;
        overlay.querySelectorAll("#fontSizeGroup .btn-toggle").forEach((b) => b.classList.toggle("active", b.dataset.size === pendingFontSize));
        applyPreview();
    });

    overlay.querySelector("#editorFontGroup").addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle");
        if (!btn) return;
        pendingEditorFont = btn.dataset.font;
        overlay.querySelectorAll("#editorFontGroup .btn-toggle").forEach((b) => b.classList.toggle("active", b.dataset.font === pendingEditorFont));
        applyPreview();
    });

    overlay.querySelector("#codeThemeGroup").addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle");
        if (!btn) return;
        pendingCodeTheme = btn.dataset.code;
        overlay.querySelectorAll("#codeThemeGroup .btn-toggle").forEach((b) => b.classList.toggle("active", b.dataset.code === pendingCodeTheme));
        applyPreview();
    });

    overlay.querySelector("#soundGroup").addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle");
        if (!btn) return;
        pendingSoundEnabled = btn.dataset.sound === "1";
        overlay.querySelectorAll("#soundGroup .btn-toggle").forEach((b) => b.classList.toggle("active", b.dataset.sound === btn.dataset.sound));
    });

    overlay.querySelector("#soundThemeGroup").addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle");
        if (!btn) return;
        pendingSoundTheme = btn.dataset.theme;
        overlay.querySelectorAll("#soundThemeGroup .btn-toggle").forEach((b) => b.classList.toggle("active", b.dataset.theme === pendingSoundTheme));
    });

    overlay.querySelector("#soundVolumeSlider").addEventListener("input", (e) => {
        pendingSoundVolume = parseInt(e.target.value);
        overlay.querySelector("#volumeLabel").textContent = pendingSoundVolume + "%";
    });

    overlay.querySelector("#btnSelectBg").addEventListener("click", () => {
        overlay.querySelector("#bgImageInput").click();
    });

    overlay.querySelector("#bgImageInput").addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            pendingBgImage = ev.target.result;
            const preview = overlay.querySelector("#bgImagePreview");
            const img = overlay.querySelector("#bgPreviewImg");
            const name = overlay.querySelector("#bgImageName");
            preview.style.display = "block";
            img.src = pendingBgImage;
            name.textContent = "已设置";
        };
        reader.readAsDataURL(file);
        e.target.value = "";
    });

    overlay.querySelector("#btnRemoveBg").addEventListener("click", () => {
        pendingBgImage = "";
        const preview = overlay.querySelector("#bgImagePreview");
        const name = overlay.querySelector("#bgImageName");
        preview.style.display = "none";
        name.textContent = "未选择";
    });

    overlay.querySelector("#bgOpacitySlider").addEventListener("input", (e) => {
        pendingBgOpacity = parseInt(e.target.value);
        overlay.querySelector("#bgOpacityLabel").textContent = pendingBgOpacity + "%";
    });

    overlay.querySelector("#bgClaritySlider").addEventListener("input", (e) => {
        pendingBgClarity = parseInt(e.target.value);
        overlay.querySelector("#bgClarityLabel").textContent = pendingBgClarity + "%";
    });

    overlay.querySelector("#bgSizeGroup").addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle");
        if (!btn) return;
        pendingBgSize = btn.dataset.size;
        overlay.querySelectorAll("#bgSizeGroup .btn-toggle").forEach((b) => b.classList.toggle("active", b.dataset.size === pendingBgSize));
    });

    overlay.querySelector("#bgPosGroup").addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-toggle");
        if (!btn) return;
        pendingBgPosition = btn.dataset.pos;
        overlay.querySelectorAll("#bgPosGroup .btn-toggle").forEach((b) => b.classList.toggle("active", b.dataset.pos === pendingBgPosition));
    });

    const closeDialog = (save) => {
        document.body.removeChild(overlay);
        if (save) {
            settings.themeMode = pendingMode;
            settings.accentColor = pendingColor;
            settings.fontSize = pendingFontSize;
            settings.editorFont = pendingEditorFont;
            settings.codeTheme = pendingCodeTheme;
            settings.soundEnabled = pendingSoundEnabled;
            settings.soundTheme = pendingSoundTheme;
            settings.soundVolume = pendingSoundVolume;
            settings.backgroundImage = pendingBgImage;
            settings.backgroundSize = pendingBgSize;
            settings.backgroundPosition = pendingBgPosition;
            settings.backgroundOpacity = pendingBgOpacity;
            settings.backgroundClarity = pendingBgClarity;
            saveSettings();
        }
        applyTheme();
    };

    overlay.querySelector("#dialogCancel").addEventListener("click", () => closeDialog(false));
    overlay.querySelector("#dialogConfirm").addEventListener("click", () => closeDialog(true));
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeDialog(false);
    });
}

// ==================== UI Helpers ====================
function formatDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return "刚刚";
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} 天前`;
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function stripMarkdown(text) {
  if (!text) return "";
  return text
    .replace(/#+\s/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/>\s/g, "")
    .replace(/^[\-\*]\s/gm, "")
    .replace(/^\d+\.\s/gm, "")
    .trim();
}

// ==================== DOM Refs ====================
const $ = (sel) => document.querySelector(sel);

const dom = {
  get sidebar() { return $("#sidebar"); },
  get mainContent() { return $("#mainContent"); },
  get groupList() { return $("#groupList"); },
  get searchInput() { return $("#searchInput"); },
  get btnSearchClear() { return $("#btnSearchClear"); },
  get btnNewNote() { return $("#btnNewNote"); },
  get emptyState() { return $("#emptyState"); },
  get noteList() { return $("#noteList"); },
  get noteEditor() { return $("#noteEditor"); },
  get editorTitle() { return $("#editorTitle"); },
  get editorContent() { return $("#editorContent"); },
  get editorGroup() { return $("#editorGroup"); },
  get editorDate() { return $("#editorDate"); },
  get editorPreview() { return $("#editorPreview"); },
  get editorImagePreview() { return $("#editorImagePreview"); },
  get editorImage() { return $("#editorImage"); },
  get imageInput() { return $("#imageInput"); },
  get btnBack() { return $("#btnBack"); },
  get btnSplit() { return $("#btnSplit"); },
  get btnPreview() { return $("#btnPreview"); },
  get btnSave() { return $("#btnSave"); },
  get btnDelete() { return $("#btnDelete"); },
  get btnImage() { return $("#btnImage"); },
  get btnRemoveImage() { return $("#btnRemoveImage"); },
  get btnAddGroup() { return $("#btnAddGroup"); },
  get formatToolbar() { return $("#formatToolbar"); },
  get btnBold() { return $("#btnBold"); },
  get btnItalic() { return $("#btnItalic"); },
  get btnStrike() { return $("#btnStrike"); },
  get btnHeading() { return $("#btnHeading"); },
  get btnListUl() { return $("#btnListUl"); },
  get btnListOl() { return $("#btnListOl"); },
  get btnQuote() { return $("#btnQuote"); },
  get btnCode() { return $("#btnCode"); },
  get btnLink() { return $("#btnLink"); },
  get btnHr() { return $("#btnHr"); },
  get btnFontColor() { return $("#btnFontColor"); },
  get fontColorInput() { return $("#fontColorInput"); },
  get btnFontSize() { return $("#btnFontSize"); },
};

// ==================== Formatting ====================
function insertFmt(before, after) {
    const ta = dom.editorContent;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const text = ta.value;
    const selected = text.substring(start, end);
    const hasAfter = typeof after === "string";
    ta.setRangeText(
        (hasAfter ? before : "") + selected + (hasAfter ? after : ""),
        start,
        end,
        "select"
    );
    const selStart = start + before.length;
    ta.setSelectionRange(selStart, selStart + selected.length);
    ta.focus();
    markDirty();
}

function insertBlock(linePrefix) {
    const ta = dom.editorContent;
    if (!ta) return;
    const start = ta.selectionStart;
    const text = ta.value;
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    ta.setRangeText(linePrefix, lineStart, lineStart, "end");
    ta.focus();
    markDirty();
}

const FONT_COLORS = [
    "#e2e8f0", "#f8fafc", "#94a3b8", "#475569", "#1e293b", "#0f172a",
    "#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#6366f1",
    "#a855f7", "#ec4899", "#14b8a6", "#84cc16", "#f43f5e", "#06b6d4",
];

function handleFontColor() {
    const dropdown = document.getElementById("colorDropdown");
    if (!dropdown) return;

    if (dropdown.classList.contains("hidden")) {
        const grid = dropdown.querySelector(".color-dropdown-grid");
        grid.innerHTML = FONT_COLORS.map(c => `<button class="color-dropdown-swatch" data-color="${c}" style="background:${c}" title="${c}"></button>`).join("");
        dropdown.classList.remove("hidden");
    } else {
        dropdown.classList.add("hidden");
    }
}

function applyFontColor(color) {
    if (!color) return;
    const ta = dom.editorContent;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const text = ta.value;
    const selected = text.substring(start, end);
    if (selected) {
        ta.setRangeText(`<span style="color:${color}">${selected}</span>`, start, end, "select");
        const selEnd = start + 23 + color.length + selected.length + 7;
        ta.setSelectionRange(selEnd, selEnd);
    } else {
        const placeholder = "文字";
        ta.setRangeText(`<span style="color:${color}">${placeholder}</span>`, start, end, "end");
        ta.setSelectionRange(start + 23 + color.length, start + 23 + color.length + placeholder.length);
    }
    ta.focus();
    markDirty();
    const dropdown = document.getElementById("colorDropdown");
    if (dropdown) dropdown.classList.add("hidden");
    if (isPreviewMode || isSplitMode) updatePreviewMode();
}

function handleFontSize() {
    const dropdown = document.getElementById("sizeDropdown");
    if (!dropdown) return;
    dropdown.classList.toggle("hidden");
}

function applyFontSize(size) {
    if (!size) return;
    const ta = dom.editorContent;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const text = ta.value;
    const selected = text.substring(start, end);
    if (selected) {
        ta.setRangeText(`<span style="font-size:${size}">${selected}</span>`, start, end, "select");
        const selEnd = start + 23 + size.length + selected.length + 7;
        ta.setSelectionRange(selEnd, selEnd);
    } else {
        const placeholder = "文字";
        ta.setRangeText(`<span style="font-size:${size}">${placeholder}</span>`, start, end, "end");
        ta.setSelectionRange(start + 23 + size.length, start + 23 + size.length + placeholder.length);
    }
    ta.focus();
    markDirty();
    const dropdown = document.getElementById("sizeDropdown");
    if (dropdown) dropdown.classList.add("hidden");
    if (isPreviewMode || isSplitMode) updatePreviewMode();
}

// ==================== Render ====================
function renderAll() {
  renderSidebar();
  renderMain();
}

function renderSidebar() {
  const allGroups = getAllGroups();
  const counts = getGroupCounts();
  let totalCount = notes.length;

  let html = `
    <div class="group-item ${currentGroup === "All" ? "active" : ""}" data-group="All">
      <span class="group-name">全部笔记</span>
      <span class="group-count">${totalCount}</span>
    </div>`;

  allGroups.forEach((g) => {
    html += `
    <div class="group-item ${currentGroup === g ? "active" : ""}" data-group="${escapeHtml(g)}">
      <span class="group-name">${escapeHtml(g)}</span>
      <span class="group-count">${counts[g] || 0}</span>
    </div>`;
  });

  dom.groupList.innerHTML = html;

  dom.groupList.querySelectorAll(".group-item").forEach((el) => {
    el.addEventListener("click", () => {
      currentGroup = el.dataset.group;
      currentNoteId = null;
      hasUnsavedChanges = false;
      renderAll();
    });
  });
}

function renderMain() {
  if (currentNoteId) {
    renderEditor();
    dom.emptyState.classList.add("hidden");
    dom.noteList.classList.add("hidden");
    dom.noteEditor.classList.remove("hidden");
  } else {
    const filtered = getFilteredNotes();
    dom.noteEditor.classList.add("hidden");
    if (filtered.length === 0) {
      dom.emptyState.classList.remove("hidden");
      dom.noteList.classList.add("hidden");
      dom.emptyState.querySelector("p:first-of-type").textContent =
        searchQuery ? "无匹配笔记" : "还没有笔记";
      dom.emptyState.querySelector(".empty-hint").textContent = searchQuery
        ? "尝试其他搜索词"
        : '点击"新建笔记"开始';
    } else {
      dom.emptyState.classList.add("hidden");
      dom.noteList.classList.remove("hidden");
      renderNoteList(filtered);
    }
  }
}

function renderNoteList(filtered) {
  let html = "";
  filtered.forEach((note) => {
    const preview = stripMarkdown(note.content).slice(0, 80);
    const thumbHtml = note.image
      ? `<img class="card-thumb" src="${escapeHtml(note.image)}" alt="" loading="lazy"/>`
      : "";
    html += `
    <div class="note-card" data-id="${note.id}">
      ${thumbHtml}
      <div class="card-title">${escapeHtml(note.title) || "未命名"}</div>
      <div class="card-preview">${escapeHtml(preview) || "无内容"}</div>
      <div class="card-meta">
        <span class="card-group">${escapeHtml(note.group || "通用")}</span>
        <div class="card-time">
          <span class="card-date" title="创建时间">${formatDate(note.createdAt)}</span>
        </div>
      </div>
    </div>`;
  });
  dom.noteList.innerHTML = html;

  dom.noteList.querySelectorAll(".note-card").forEach((card) => {
    card.addEventListener("click", () => {
      openNote(card.dataset.id);
    });
  });
}

function renderEditor() {
  const note = getNoteById(currentNoteId);
  if (!note) {
    currentNoteId = null;
    renderAll();
    return;
  }

  dom.editorTitle.value = note.title;
  dom.editorContent.value = note.content || "";
  noteImage = note.image || null;

  const allGroups = getAllGroups();
  dom.editorGroup.innerHTML = allGroups
    .map((g) => `<option value="${escapeHtml(g)}" ${g === note.group ? "selected" : ""}>${escapeHtml(g)}</option>`)
    .join("");

  dom.editorDate.textContent = `创建于 ${formatDate(note.createdAt)} · 更新于 ${formatDate(note.updatedAt)}`;

  renderImagePreview();
  updatePreviewMode();
}

function renderImagePreview() {
  if (noteImage) {
    dom.editorImagePreview.classList.remove("hidden");
    dom.editorImage.src = noteImage;
  } else {
    dom.editorImagePreview.classList.add("hidden");
    dom.editorImage.src = "";
  }
}

function updatePreviewMode() {
  const content = dom.editorContent.value;

  let previewRatio = 0;
  if (isSplitMode && dom.editorPreview) {
    const max = dom.editorPreview.scrollHeight - dom.editorPreview.clientHeight;
    if (max > 0) previewRatio = dom.editorPreview.scrollTop / max;
  }

  dom.editorContent.classList.toggle("hidden", isPreviewMode);
  dom.editorPreview.classList.toggle("hidden", false);
  dom.btnPreview.classList.toggle("active", isPreviewMode);
  dom.btnSplit.classList.toggle("active", isSplitMode);
  dom.formatToolbar.classList.toggle("hidden", false);
  dom.editorPreview.innerHTML = marked.parse(content) || "<p style='color:var(--text-muted)'>无内容可预览</p>";

  if (isSplitMode && previewRatio > 0) {
    requestAnimationFrame(() => {
      if (!dom.editorPreview) return;
      const max = dom.editorPreview.scrollHeight - dom.editorPreview.clientHeight;
      if (max > 0) dom.editorPreview.scrollTop = previewRatio * max;
    });
  }

  if (isSplitMode) {
    dom.editorContent.style.position = "absolute";
    dom.editorContent.style.left = "0";
    dom.editorContent.style.top = "0";
    dom.editorContent.style.bottom = "0";
    dom.editorContent.style.width = "50%";
    dom.editorContent.style.height = "100%";
    dom.editorContent.style.paddingRight = "14px";
    dom.editorContent.style.borderRight = "1px solid var(--border-color)";

    dom.editorPreview.style.position = "absolute";
    dom.editorPreview.style.left = "50%";
    dom.editorPreview.style.right = "0";
    dom.editorPreview.style.top = "0";
    dom.editorPreview.style.bottom = "0";
    dom.editorPreview.style.width = "auto";
    dom.editorPreview.style.paddingLeft = "14px";
    dom.editorPreview.style.overflowY = "auto";

    const editorBody = document.querySelector(".editor-body");
    if (editorBody) { editorBody.style.maxWidth = "100%"; editorBody.style.padding = "20px 16px"; }
  } else {
    dom.editorContent.style.position = "";
    dom.editorContent.style.left = "";
    dom.editorContent.style.top = "";
    dom.editorContent.style.bottom = "";
    dom.editorContent.style.width = "";
    dom.editorContent.style.height = "";
    dom.editorContent.style.paddingRight = "";
    dom.editorContent.style.borderRight = "";

    dom.editorPreview.style.position = "";
    dom.editorPreview.style.left = "";
    dom.editorPreview.style.right = "";
    dom.editorPreview.style.top = "";
    dom.editorPreview.style.bottom = "";
    dom.editorPreview.style.width = "";
    dom.editorPreview.style.paddingLeft = "";
    dom.editorPreview.style.overflowY = "";

    const editorBody = document.querySelector(".editor-body");
    if (editorBody) { editorBody.style.maxWidth = ""; editorBody.style.padding = ""; }
  }
}

// ==================== Sound ====================
function gv(base) {
  return base * (settings.soundVolume / 100);
}

function playSound(type) {
  if (!settings.soundEnabled) return;
  try {
    if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = _audioCtx;
    const now = ctx.currentTime;
    const theme = settings.soundTheme || "crisp";
    const vol = settings.soundVolume / 100;

    function tone(oscType, freqStart, freqEnd, duration, gainBase, options = {}) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = oscType;
      const { delay = 0, ramp = "exp", freqCurve } = options;
      const t = now + delay;
      if (typeof freqStart === "number") {
        osc.frequency.setValueAtTime(freqStart, t);
        if (freqEnd !== undefined && freqEnd !== freqStart) {
          if (ramp === "exp") osc.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
          else osc.frequency.linearRampToValueAtTime(freqEnd, t + duration);
        }
      }
      if (freqCurve) freqCurve(osc, t);
      gain.gain.setValueAtTime(gv(gainBase), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t); osc.stop(t + duration + 0.02);
      return { osc, gain, endTime: t + duration };
    }

    function noise(duration, gainBase, options = {}) {
      const { delay = 0, lowpass = 3000, highpass = 200 } = options;
      const t = now + delay;
      const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(lowpass, t);
      if (highpass) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(highpass, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(gv(gainBase), t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        src.connect(hp).connect(lp).connect(gain).connect(ctx.destination);
      } else {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(gv(gainBase), t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        src.connect(lp).connect(gain).connect(ctx.destination);
      }
      src.start(t); src.stop(t + duration + 0.02);
    }

    switch (type) {
      // ==================== TYPE ====================
      case "type": {
        if (theme === "mechanical") {
          tone("square", 2400, 400, 0.05, 0.10);
          noise(0.03, 0.08, { lowpass: 6000, highpass: 800 });
        } else if (theme === "soft") {
          tone("triangle", 800, 400, 0.10, 0.08);
        } else {
          tone("sine", 1800, 800, 0.07, 0.12);
        }
        break;
      }

      // ==================== SAVE ====================
      case "save": {
        if (theme === "mechanical") {
          tone("square", 523, undefined, 0.10, 0.10);
          tone("square", 659, undefined, 0.10, 0.10, { delay: 0.08 });
          tone("square", 784, undefined, 0.14, 0.10, { delay: 0.16 });
        } else if (theme === "soft") {
          tone("triangle", 523, undefined, 0.25, 0.10);
          tone("sine", 659, undefined, 0.20, 0.08, { delay: 0.10 });
          tone("sine", 784, undefined, 0.22, 0.06, { delay: 0.18 });
        } else {
          tone("sine", 660, 1100, 0.32, 0.15, { freqCurve: (o, t) => { o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(880, t + 0.08); o.frequency.setValueAtTime(1100, t + 0.16); } });
        }
        break;
      }

      // ==================== DELETE ====================
      case "delete": {
        if (theme === "mechanical") {
          tone("sawtooth", 400, 150, 0.18, 0.08);
          noise(0.12, 0.05, { delay: 0.04, lowpass: 3000, highpass: 300 });
        } else if (theme === "soft") {
          tone("sine", 500, 200, 0.30, 0.08);
        } else {
          tone("triangle", 600, 250, 0.24, 0.10);
        }
        break;
      }

      // ==================== NEW ====================
      case "new": {
        if (theme === "mechanical") {
          tone("square", 1500, 3000, 0.08, 0.10);
          noise(0.04, 0.06, { lowpass: 8000, highpass: 1000 });
        } else if (theme === "soft") {
          tone("triangle", 800, 1600, 0.15, 0.08);
        } else {
          tone("sine", 1200, 2400, 0.12, 0.10);
        }
        break;
      }

      // ==================== ERROR ====================
      case "error": {
        if (theme === "mechanical") {
          tone("sawtooth", 150, undefined, 0.15, 0.08);
          tone("sawtooth", 155, undefined, 0.15, 0.06, { delay: 0.03 });
        } else if (theme === "soft") {
          tone("triangle", 300, 200, 0.25, 0.06);
        } else {
          tone("square", 200, undefined, 0.12, 0.06);
          tone("square", 203, undefined, 0.18, 0.06, { delay: 0.04 });
        }
        break;
      }

      // ==================== CLICK ====================
      case "click": {
        if (theme === "mechanical") {
          tone("square", 1800, 800, 0.04, 0.08);
          noise(0.02, 0.06, { lowpass: 8000, highpass: 1500 });
        } else if (theme === "soft") {
          tone("sine", 1000, 600, 0.08, 0.07);
        } else {
          tone("sine", 1400, undefined, 0.05, 0.08);
        }
        break;
      }

      // ==================== COMPLETE ====================
      case "complete": {
        const notes = theme === "soft" ? [392, 494, 587] : [523, 659, 784];
        const oscType = theme === "mechanical" ? "square" : "sine";
        notes.forEach((freq, i) => {
          tone(oscType, freq, undefined, 0.22, 0.12, { delay: i * 0.07 });
        });
        break;
      }
    }
  } catch (_) {}
}

function playTypeSound() {
  playSound("type");
}

// ==================== Scroll Sync ====================
function syncScroll(source) {
  if (!isSplitMode) return;
  const editor = dom.editorContent;
  const preview = dom.editorPreview;
  if (!editor || !preview) return;

  _scrollSyncSource = source;

  const sourceEl = source === "editor" ? editor : preview;
  const targetEl = source === "editor" ? preview : editor;

  const sourceMax = sourceEl.scrollHeight - sourceEl.clientHeight;
  const targetMax = targetEl.scrollHeight - targetEl.clientHeight;

  if (sourceMax <= 0 || targetMax <= 0) return;

  const ratio = sourceEl.scrollTop / sourceMax;
  targetEl.scrollTop = ratio * targetMax;

  requestAnimationFrame(() => {
    _scrollSyncSource = null;
  });
}

function onEditorScroll() {
  if (_scrollSyncSource || _scrollSyncSource === "preview") return;
  syncScroll("editor");
}

function onPreviewScroll() {
  if (_scrollSyncSource || _scrollSyncSource === "editor") return;
  syncScroll("preview");
}

// ==================== Actions ====================
function openNote(id) {
  if (hasUnsavedChanges && currentNoteId && currentNoteId !== id) {
    showConfirmDialog(
      "未保存的更改",
      "有未保存的更改，是否丢弃？",
      () => {
        hasUnsavedChanges = false;
        currentNoteId = id;
        isPreviewMode = true;
        isSplitMode = false;
        playSound("click");
        renderAll();
      }
    );
    return;
  }
  currentNoteId = id;
  isPreviewMode = true;
  isSplitMode = false;
  hasUnsavedChanges = false;
  playSound("click");
  renderAll();
}

async function handleNewNote() {
  try {
  if (hasUnsavedChanges) {
    showConfirmDialog(
      "未保存的更改",
      "有未保存的更改，丢弃并创建新笔记？",
      async () => {
        const note = await Api.createNote();
        playSound("new");
        await refreshData();
        hasUnsavedChanges = false;
        currentNoteId = note.id;
        isPreviewMode = false;
        isSplitMode = true;
        renderAll();
        dom.editorTitle.focus();
      }
    );
    return;
  }
  const note = await Api.createNote();
  playSound("new");
  await refreshData();
  currentNoteId = note.id;
  isPreviewMode = false;
  isSplitMode = true;
  renderAll();
  dom.editorTitle.focus();
  } catch (e) { showError("新建笔记失败：" + (e.message || e)); }
}

async function handleSave() {
  try {
  if (!currentNoteId) return;
  const title = dom.editorTitle.value.trim() || "未命名";
  const content = dom.editorContent.value;
  const group = dom.editorGroup.value;
  const image = noteImage || "";
  await Api.updateNote(currentNoteId, title, content, group, image);
  playSound("save");
  hasUnsavedChanges = false;
  await refreshData();
  const note = getNoteById(currentNoteId);
  if (note && currentGroup !== "All" && note.group !== currentGroup) {
    currentNoteId = null;
  }
  renderAll();
  } catch (e) { showError("保存失败：" + (e.message || e)); }
}

async function handleDelete() {
  try {
  if (!currentNoteId) return;
  const note = getNoteById(currentNoteId);
  const title = note ? note.title : "此笔记";
  showConfirmDialog(
    "删除笔记",
    `确定要删除"${title}"吗？此操作不可撤销。`,
    async () => {
      try {
      await Api.deleteNote(currentNoteId);
      playSound("delete");
      currentNoteId = null;
      hasUnsavedChanges = false;
      await refreshData();
      renderAll();
      } catch (e) { showError("删除失败：" + (e.message || e)); }
    }
  );
  } catch (e) { showError("删除失败：" + (e.message || e)); }
}

function handleBack() {
  if (hasUnsavedChanges) {
    showConfirmDialog(
      "未保存的更改",
      "有未保存的更改，是否丢弃？",
      () => {
        hasUnsavedChanges = false;
        currentNoteId = null;
        renderAll();
      }
    );
    return;
  }
  currentNoteId = null;
  renderAll();
}

function handleImageSelect() {
  dom.imageInput.click();
}

function handleImageFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (ev) {
    noteImage = ev.target.result;
    hasUnsavedChanges = true;
    renderImagePreview();
  };
  reader.readAsDataURL(file);
  e.target.value = "";
}

function handleRemoveImage() {
  noteImage = null;
  hasUnsavedChanges = true;
  renderImagePreview();
}

function handleSearch(e) {
  searchQuery = e.target.value;
  if (searchQuery) {
    dom.btnSearchClear.classList.remove("hidden");
  } else {
    dom.btnSearchClear.classList.add("hidden");
  }
  currentNoteId = null;
  renderMain();
}

function handleSearchClear() {
  searchQuery = "";
  dom.searchInput.value = "";
  dom.btnSearchClear.classList.add("hidden");
  currentNoteId = null;
  renderMain();
}

function markDirty() {
  hasUnsavedChanges = true;
}

// ==================== Group Management ====================
async function handleAddGroup() {
  showInputDialog(
    "添加分组",
    "输入新分组名称",
    "请输入分组名称...",
    "添加",
    async (value) => {
      try {
      const trimmed = value.trim();
      if (!trimmed) return;
      await Api.addGroup(trimmed);
      playSound("save");
      await refreshData();
      renderSidebar();
      if (currentNoteId) {
        const note = getNoteById(currentNoteId);
        if (note) {
          dom.editorGroup.innerHTML = getAllGroups()
            .map((g) => `<option value="${escapeHtml(g)}" ${g === note.group ? "selected" : ""}>${escapeHtml(g)}</option>`)
            .join("");
        }
      }
      } catch (e) { showError("添加分组失败：" + (e.message || e)); }
    }
  );
}

// ==================== Input Dialog ====================
function showInputDialog(title, message, placeholder, confirmText, onConfirm) {
  const overlay = document.createElement("div");
  overlay.className = "dialog-overlay";
  overlay.innerHTML = `
    <div class="dialog-box">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <input type="text" class="dialog-input" id="dialogInput" placeholder="${escapeHtml(placeholder)}" autofocus/>
      <div class="dialog-actions">
        <button class="btn btn-cancel" id="dialogCancel">取消</button>
        <button class="btn btn-primary" id="dialogConfirm" style="width:auto;padding:8px 16px;">${escapeHtml(confirmText)}</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const input = overlay.querySelector("#dialogInput");

  overlay.querySelector("#dialogCancel").addEventListener("click", () => {
    document.body.removeChild(overlay);
  });
  overlay.querySelector("#dialogConfirm").addEventListener("click", () => {
    const value = input.value;
    document.body.removeChild(overlay);
    onConfirm(value);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const value = input.value;
      document.body.removeChild(overlay);
      onConfirm(value);
    } else if (e.key === "Escape") {
      document.body.removeChild(overlay);
    }
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) document.body.removeChild(overlay);
  });

  setTimeout(() => input.focus(), 50);
}

// ==================== Error Dialog ====================
function showError(message) {
    playSound("error");
    const overlay = document.createElement("div");
    overlay.className = "dialog-overlay";
    overlay.innerHTML = `
    <div class="dialog-box">
      <h3>❌ 错误</h3>
      <p>${escapeHtml(message)}</p>
      <div class="dialog-actions">
        <button class="btn btn-primary" id="dialogOk" style="width:auto;padding:8px 24px;">确定</button>
      </div>
    </div>
  `;
    document.body.appendChild(overlay);
    overlay.querySelector("#dialogOk").addEventListener("click", () => {
        document.body.removeChild(overlay);
    });
    overlay.addEventListener("click", (e) => {
        if (e.target === overlay) document.body.removeChild(overlay);
    });
}

// ==================== Confirm Dialog ====================
function showConfirmDialog(title, message, onConfirm) {
  const overlay = document.createElement("div");
  overlay.className = "dialog-overlay";
  overlay.innerHTML = `
    <div class="dialog-box">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <div class="dialog-actions">
        <button class="btn btn-cancel" id="dialogCancel">取消</button>
        <button class="btn btn-danger-solid" id="dialogConfirm">删除</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector("#dialogCancel").addEventListener("click", () => {
    document.body.removeChild(overlay);
  });
  overlay.querySelector("#dialogConfirm").addEventListener("click", () => {
    document.body.removeChild(overlay);
    onConfirm();
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) document.body.removeChild(overlay);
  });
}

// ==================== Escape HTML ====================
function escapeHtml(str) {
  if (!str) return "";
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(str).replace(/[&<>"']/g, (c) => map[c]);
}

// ==================== Keyboard Shortcuts ====================
function handleKeyboard(e) {
  if ((e.ctrlKey || e.metaKey) && e.key === "s") {
    e.preventDefault();
    if (currentNoteId) handleSave();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "n") {
    e.preventDefault();
    handleNewNote();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "b") {
    e.preventDefault();
    if (currentNoteId && isSplitMode) insertFmt("**", "**");
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "i") {
    e.preventDefault();
    if (currentNoteId && isSplitMode) insertFmt("*", "*");
  }
  if (e.key === "Escape") {
    if (isSplitMode) {
      isPreviewMode = true;
      isSplitMode = false;
      updatePreviewMode();
    }
  }
}

// ==================== Event Registration ====================
function bindEvents() {
  dom.btnNewNote.addEventListener("click", handleNewNote);
  dom.btnSave.addEventListener("click", handleSave);
  dom.btnDelete.addEventListener("click", handleDelete);
  dom.btnBack.addEventListener("click", handleBack);
  dom.btnImage.addEventListener("click", handleImageSelect);
  dom.imageInput.addEventListener("change", handleImageFile);
  dom.btnRemoveImage.addEventListener("click", handleRemoveImage);
  dom.searchInput.addEventListener("input", handleSearch);
  dom.btnSearchClear.addEventListener("click", handleSearchClear);

  dom.btnPreview.addEventListener("click", () => {
    isPreviewMode = true;
    isSplitMode = false;
    updatePreviewMode();
  });
  dom.btnSplit.addEventListener("click", () => {
    isPreviewMode = false;
    isSplitMode = true;
    updatePreviewMode();
  });

  dom.editorTitle.addEventListener("input", markDirty);
  dom.editorContent.addEventListener("input", () => {
    markDirty();
    playTypeSound();
    if (isPreviewMode || isSplitMode) updatePreviewMode();
  });
  dom.editorGroup.addEventListener("change", markDirty);

  dom.editorContent.addEventListener("scroll", onEditorScroll);
  dom.editorPreview.addEventListener("scroll", onPreviewScroll);

  dom.btnAddGroup.addEventListener("click", handleAddGroup);

  dom.btnBold.addEventListener("click", () => insertFmt("**", "**"));
  dom.btnItalic.addEventListener("click", () => insertFmt("*", "*"));
  dom.btnStrike.addEventListener("click", () => insertFmt("~~", "~~"));
  dom.btnHeading.addEventListener("click", () => insertBlock("## "));
  dom.btnListUl.addEventListener("click", () => insertBlock("- "));
  dom.btnListOl.addEventListener("click", () => insertBlock("1. "));
  dom.btnQuote.addEventListener("click", () => insertBlock("> "));
  dom.btnCode.addEventListener("click", () => insertFmt("```\n", "\n```"));
  dom.btnLink.addEventListener("click", () => insertFmt("[", "](url)"));
  dom.btnHr.addEventListener("click", () => insertBlock("---\n"));
  dom.btnFontColor.addEventListener("click", handleFontColor);
  dom.fontColorInput.addEventListener("input", (e) => applyFontColor(e.target.value));

  const colorDropdown = document.getElementById("colorDropdown");
  if (colorDropdown) {
      colorDropdown.querySelector(".color-dropdown-grid").addEventListener("click", (e) => {
          const swatch = e.target.closest(".color-dropdown-swatch");
          if (swatch) applyFontColor(swatch.dataset.color);
      });
      colorDropdown.querySelector("#colorDropdownCustom").addEventListener("click", (e) => {
          e.stopPropagation();
          dom.fontColorInput.click();
      });
  }

  document.addEventListener("click", (e) => {
      if (colorDropdown && !colorDropdown.classList.contains("hidden")) {
          if (!colorDropdown.contains(e.target) && e.target !== dom.btnFontColor && !dom.btnFontColor.contains(e.target)) {
              colorDropdown.classList.add("hidden");
          }
      }
  });

  dom.btnFontSize.addEventListener("click", handleFontSize);
  const sizeDropdown = document.getElementById("sizeDropdown");
  if (sizeDropdown) {
      sizeDropdown.querySelector(".size-dropdown-grid").addEventListener("click", (e) => {
          const item = e.target.closest(".size-dropdown-item");
          if (item) applyFontSize(item.dataset.size);
      });
  }

  document.addEventListener("click", (e) => {
      if (sizeDropdown && !sizeDropdown.classList.contains("hidden")) {
          if (!sizeDropdown.contains(e.target) && e.target !== dom.btnFontSize && !dom.btnFontSize.contains(e.target)) {
              sizeDropdown.classList.add("hidden");
          }
      }
  });

  const btnSettings = document.getElementById("btnSettings");
  if (btnSettings) btnSettings.addEventListener("click", showSettingsDialog);

  document.addEventListener("keydown", handleKeyboard);
}

// ==================== Init ====================
async function init() {
  try {
  loadSettings();
  applyTheme();
  watchSystemTheme();
  await refreshData();
  bindEvents();
  renderAll();
  } catch (e) { showError("初始化失败：" + (e.message || e)); }
}

document.addEventListener("DOMContentLoaded", init);
