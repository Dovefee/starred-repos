const STORAGE_KEY = "dovefee-starred-repos:v1";
const PREFS_KEY = "dovefee-starred-repos:prefs:v1";
const DEFAULT_ACCENT = "#8b9cff";
const ICONS = {
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-4-6 4V4.75Z"/></svg>',
  note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h8"/></svg>',
};

const elements = {
  total: document.querySelector("#total-stat"),
  categories: document.querySelector("#category-stat"),
  updated: document.querySelector("#updated-stat"),
  search: document.querySelector("#search-input"),
  language: document.querySelector("#language-filter"),
  sort: document.querySelector("#sort-select"),
  chips: document.querySelector("#category-chips"),
  pinnedToggle: document.querySelector("#pinned-toggle"),
  gridView: document.querySelector("#grid-view"),
  listView: document.querySelector("#list-view"),
  results: document.querySelector("#results-count"),
  saveStatus: document.querySelector("#save-status"),
  grid: document.querySelector("#repo-grid"),
  empty: document.querySelector("#empty-state"),
  error: document.querySelector("#error-state"),
  errorMessage: document.querySelector("#error-message"),
  clear: document.querySelector("#clear-filters"),
  exportButton: document.querySelector("#export-button"),
  importButton: document.querySelector("#import-button"),
  importFile: document.querySelector("#import-file"),
  appearanceButton: document.querySelector("#appearance-button"),
  appearancePanel: document.querySelector("#appearance-panel"),
  themeOptions: [...document.querySelectorAll("[data-theme-value]")],
  accentSwatches: [...document.querySelectorAll(".accent-swatch")],
  customAccent: document.querySelector("#custom-accent"),
};

let repositories = [];
let selectedCategory = "";
let showPinnedOnly = false;
let viewMode = "grid";
let savedState = loadSavedState();
let preferences = loadPreferences();
let saveTimer;

function loadPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return {
      theme: saved.theme === "amoled" ? "amoled" : "dark",
      accent: typeof saved.accent === "string" && /^#[\da-f]{6}$/i.test(saved.accent)
        ? saved.accent.toLowerCase()
        : DEFAULT_ACCENT,
    };
  } catch (error) {
    console.warn("Preferensi tampilan tidak dapat dibaca:", error);
    return { theme: "dark", accent: DEFAULT_ACCENT };
  }
}

function applyPreferences() {
  const root = document.documentElement;
  root.dataset.theme = preferences.theme;
  root.style.setProperty("--accent", preferences.accent);
  root.style.setProperty("--accent-text", contrastText(preferences.accent));
  document.querySelector('meta[name="theme-color"]').content =
    preferences.theme === "amoled" ? "#000000" : "#0d1117";
  elements.themeOptions.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.themeValue === preferences.theme));
  });
  elements.accentSwatches.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.accent === preferences.accent));
  });
  elements.customAccent.value = preferences.accent;
}

function contrastText(hex) {
  const channels = hex.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16) / 255);
  const luminance = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  )).reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
  return luminance > 0.4 ? "#0d1117" : "#ffffff";
}

function savePreferences() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
    applyPreferences();
  } catch (error) {
    console.error("Preferensi tampilan tidak dapat disimpan:", error);
    elements.saveStatus.textContent = "Preferensi tampilan tidak dapat disimpan";
  }
}

function createIcon(name) {
  const template = document.createElement("template");
  template.innerHTML = ICONS[name];
  return template.content.firstElementChild;
}

function loadSavedState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      pinned: Array.isArray(saved.pinned)
        ? saved.pinned.filter((name) => typeof name === "string")
        : [],
      notes: saved.notes && typeof saved.notes === "object" && !Array.isArray(saved.notes)
        ? Object.fromEntries(Object.entries(saved.notes).filter(([name, note]) => typeof name === "string" && typeof note === "string"))
        : {},
    };
  } catch (error) {
    console.warn("Data lokal tidak dapat dibaca:", error);
    return { pinned: [], notes: {} };
  }
}

function persistSavedState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedState));
    elements.saveStatus.textContent = "Tersimpan di browser";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { elements.saveStatus.textContent = ""; }, 1800);
  } catch (error) {
    console.error("Data lokal tidak dapat disimpan:", error);
    elements.saveStatus.textContent = "Penyimpanan browser tidak tersedia";
  }
}

function isPinned(fullName) {
  return savedState.pinned.includes(fullName);
}

function setText(element, text) {
  element.textContent = text;
}

function formatDate(dateString) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak diketahui";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

function buildChip(category, count) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chip";
  button.dataset.category = category;
  button.textContent = `${category} · ${count}`;
  button.addEventListener("click", () => {
    selectedCategory = selectedCategory === category ? "" : category;
    render();
  });
  return button;
}

function renderFilters() {
  const categories = new Map();
  const languages = new Set();
  for (const repo of repositories) {
    categories.set(repo.category, (categories.get(repo.category) || 0) + 1);
    if (repo.language) languages.add(repo.language);
  }

  const allChip = elements.chips.querySelector("[data-category='']");
  allChip.textContent = `Semua · ${repositories.length}`;
  allChip.addEventListener("click", () => {
    selectedCategory = "";
    render();
  });
  elements.chips.replaceChildren(allChip);
  for (const [category, count] of [...categories.entries()].sort(([a], [b]) => a.localeCompare(b, "id"))) {
    elements.chips.append(buildChip(category, count));
  }
  elements.chips.querySelectorAll(".chip").forEach((chip) => {
    chip.classList.toggle("is-active", chip.dataset.category === selectedCategory);
  });

  const previousLanguage = elements.language.value;
  elements.language.replaceChildren(new Option("Semua bahasa", ""));
  for (const language of [...languages].sort((a, b) => a.localeCompare(b))) {
    elements.language.add(new Option(language, language));
  }
  if (languages.has(previousLanguage)) elements.language.value = previousLanguage;
}

function visibleRepositories() {
  const query = elements.search.value.trim().toLocaleLowerCase();
  return repositories.filter((repo) => {
    if (selectedCategory && repo.category !== selectedCategory) return false;
    if (elements.language.value && repo.language !== elements.language.value) return false;
    if (showPinnedOnly && !isPinned(repo.full_name)) return false;
    const searchable = [repo.full_name, repo.description, repo.category, repo.language].join(" ").toLocaleLowerCase();
    return !query || searchable.includes(query);
  }).sort((a, b) => {
    if (elements.sort.value === "az") return a.full_name.localeCompare(b.full_name, undefined, { sensitivity: "base" });
    if (elements.sort.value === "stars") {
      return (Number(b.stars) || 0) - (Number(a.stars) || 0)
        || new Date(b.starred_at) - new Date(a.starred_at);
    }
    return new Date(b.starred_at) - new Date(a.starred_at) || a.full_name.localeCompare(b.full_name);
  });
}

function createRepoCard(repo) {
  const card = document.createElement("article");
  card.className = "repo-card";

  const head = document.createElement("div");
  head.className = "repo-head";
  const link = document.createElement("a");
  link.className = "repo-name";
  link.href = repo.url;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = repo.full_name;

  const actions = document.createElement("div");
  actions.className = "repo-actions";
  const copy = document.createElement("button");
  copy.className = "repo-action";
  copy.type = "button";
  copy.append(createIcon("copy"));
  copy.title = "Copy URL";
  copy.setAttribute("aria-label", `Copy URL ${repo.full_name}`);
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(repo.url);
      elements.saveStatus.textContent = "URL berhasil disalin";
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { elements.saveStatus.textContent = ""; }, 1800);
    } catch (error) {
      console.error("URL tidak dapat disalin:", error);
      elements.saveStatus.textContent = "Gagal menyalin URL";
    }
  });
  const pin = document.createElement("button");
  pin.className = "repo-action";
  pin.type = "button";
  pin.setAttribute("aria-label", `${isPinned(repo.full_name) ? "Lepas pin" : "Pin"} ${repo.full_name}`);
  pin.setAttribute("aria-pressed", String(isPinned(repo.full_name)));
  pin.dataset.pinned = String(isPinned(repo.full_name));
  pin.title = isPinned(repo.full_name) ? "Lepas pin" : "Pin favorit";
  pin.append(createIcon("bookmark"));
  pin.addEventListener("click", () => {
    savedState.pinned = isPinned(repo.full_name)
      ? savedState.pinned.filter((name) => name !== repo.full_name)
      : [...savedState.pinned, repo.full_name];
    persistSavedState();
    render();
  });
  const noteToggle = document.createElement("button");
  noteToggle.className = `repo-action note-action${savedState.notes[repo.full_name] ? " has-note" : ""}`;
  noteToggle.type = "button";
  noteToggle.setAttribute("aria-label", `${savedState.notes[repo.full_name] ? "Edit catatan" : "Tambah catatan"} ${repo.full_name}`);
  noteToggle.setAttribute("aria-expanded", "false");
  noteToggle.title = savedState.notes[repo.full_name] ? "Edit catatan" : "Tambah catatan";
  noteToggle.append(createIcon("note"));
  actions.append(copy, noteToggle, pin);
  head.append(link, actions);
  card.append(head);

  const description = document.createElement("p");
  description.className = "repo-description";
  description.textContent = repo.description || "Belum ada deskripsi.";
  if (!repo.description) description.classList.add("is-empty");
  card.append(description);

  const meta = document.createElement("div");
  meta.className = "repo-meta";
  if (repo.language) {
    const language = document.createElement("span");
    language.className = "language";
    const dot = document.createElement("span");
    dot.className = "language-dot";
    dot.style.setProperty("--language-color", languageColor(repo.language));
    const label = document.createElement("span");
    label.textContent = repo.language;
    language.append(dot, label);
    meta.append(language);
  }
  const category = document.createElement("span");
  category.className = "repo-tag";
  category.textContent = repo.category;
  meta.append(category);
  const date = document.createElement("span");
  date.className = "repo-date";
  date.textContent = formatDate(repo.starred_at);
  const stars = document.createElement("span");
  stars.className = "star-count";
  stars.setAttribute("aria-label", Number.isFinite(repo.stars) ? `${formatStarCount(repo.stars)} stars` : "Jumlah stars belum tersedia");
  const starIcon = document.createElement("span");
  starIcon.className = "star-icon";
  starIcon.setAttribute("aria-hidden", "true");
  starIcon.textContent = "★";
  const starValue = document.createElement("span");
  starValue.textContent = Number.isFinite(repo.stars) ? formatStarCount(repo.stars) : "—";
  stars.append(starIcon, starValue);
  meta.append(stars, date);
  card.append(meta);

  const note = document.createElement("textarea");
  note.className = "repo-note";
  note.rows = 1;
  note.maxLength = 500;
  note.placeholder = "Tambahkan catatan singkat...";
  note.setAttribute("aria-label", `Catatan untuk ${repo.full_name}`);
  note.hidden = true;
  note.value = savedState.notes[repo.full_name] || "";
  noteToggle.addEventListener("click", () => {
    note.hidden = !note.hidden;
    noteToggle.setAttribute("aria-expanded", String(!note.hidden));
    noteToggle.classList.toggle("has-note", Boolean(savedState.notes[repo.full_name]));
    noteToggle.setAttribute(
      "aria-label",
      note.hidden
        ? `${savedState.notes[repo.full_name] ? "Edit catatan" : "Tambah catatan"} ${repo.full_name}`
        : `Sembunyikan catatan ${repo.full_name}`,
    );
    if (!note.hidden) note.focus();
  });
  note.addEventListener("input", () => {
    if (note.value.trim()) savedState.notes[repo.full_name] = note.value;
    else delete savedState.notes[repo.full_name];
    noteToggle.classList.toggle("has-note", Boolean(note.value.trim()));
    persistSavedState();
  });
  note.classList.add("note-editor");
  card.append(note);
  return card;
}

function formatStarCount(stars) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })
    .format(stars).toLowerCase();
}

function languageColor(language) {
  const known = {
    JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572a5",
    Rust: "#dea584", Go: "#00add8", Java: "#b07219", Kotlin: "#a97bff",
    "C++": "#f34b7d", C: "#555555", HTML: "#e34c26", CSS: "#663399",
    Shell: "#89e051", Swift: "#f05138", Ruby: "#701516", PHP: "#4f5d95",
  };
  if (known[language]) return known[language];
  let hash = 0;
  for (const character of language) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(hash) % 360} 55% 62%)`;
}

function render() {
  const visible = visibleRepositories();
  elements.grid.replaceChildren(...visible.map(createRepoCard));
  elements.grid.classList.toggle("is-list", viewMode === "list");
  elements.gridView.classList.toggle("is-active", viewMode === "grid");
  elements.listView.classList.toggle("is-active", viewMode === "list");
  elements.gridView.setAttribute("aria-pressed", String(viewMode === "grid"));
  elements.listView.setAttribute("aria-pressed", String(viewMode === "list"));
  elements.results.textContent = `Menampilkan ${visible.length} dari ${repositories.length} repositori`;
  elements.empty.hidden = visible.length > 0;
  elements.grid.hidden = visible.length === 0;
  elements.chips.querySelectorAll(".chip").forEach((chip) => {
    chip.classList.toggle("is-active", chip.dataset.category === selectedCategory);
  });
  elements.pinnedToggle.setAttribute("aria-pressed", String(showPinnedOnly));
}

function showError(message) {
  elements.results.textContent = "";
  elements.errorMessage.textContent = message;
  elements.error.hidden = false;
  elements.grid.hidden = true;
  elements.empty.hidden = true;
}

async function initialize() {
  try {
    const response = await fetch("data/stars.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!data || !Array.isArray(data.repositories) || !data.metadata) {
      throw new Error("Format data katalog tidak valid");
    }
    repositories = data.repositories.filter((repo) =>
      repo && typeof repo.full_name === "string" && typeof repo.url === "string"
      && typeof repo.category === "string" && typeof repo.starred_at === "string");
    setText(elements.total, String(data.metadata.total_repositories ?? repositories.length));
    setText(elements.categories, String(new Set(repositories.map((repo) => repo.category)).size));
    setText(elements.updated, data.metadata.last_updated ? formatDate(data.metadata.last_updated) : "—");
    renderFilters();
    render();
  } catch (error) {
    console.error("Katalog gagal dimuat:", error);
    showError("Pastikan file data/stars.json tersedia dan coba muat ulang halaman.");
  }
}

function exportNotes() {
  const content = {
    version: 1,
    exported_at: new Date().toISOString(),
    pinned: savedState.pinned,
    notes: savedState.notes,
  };
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "dovefee-starred-repos-notes.json";
  link.click();
  URL.revokeObjectURL(url);
}

async function importNotes(file) {
  try {
    const imported = JSON.parse(await file.text());
    if (!imported || imported.version !== 1 || !Array.isArray(imported.pinned)
      || !imported.notes || typeof imported.notes !== "object" || Array.isArray(imported.notes)) {
      throw new Error("Struktur file tidak dikenali.");
    }
    const pinned = imported.pinned.filter((name) => typeof name === "string");
    const notes = Object.fromEntries(Object.entries(imported.notes)
      .filter(([name, note]) => typeof name === "string" && typeof note === "string"));
    savedState = { pinned, notes };
    persistSavedState();
    render();
    elements.saveStatus.textContent = "Catatan berhasil diimpor";
  } catch (error) {
    console.error("Impor catatan gagal:", error);
    window.alert(`File tidak dapat diimpor: ${error.message}`);
  } finally {
    elements.importFile.value = "";
  }
}

elements.search.addEventListener("input", render);
elements.language.addEventListener("change", render);
elements.sort.addEventListener("change", render);
elements.pinnedToggle.addEventListener("click", () => {
  showPinnedOnly = !showPinnedOnly;
  render();
});
elements.gridView.addEventListener("click", () => {
  viewMode = "grid";
  render();
});
elements.listView.addEventListener("click", () => {
  viewMode = "list";
  render();
});
elements.clear.addEventListener("click", () => {
  elements.search.value = "";
  elements.language.value = "";
  elements.sort.value = "recent";
  selectedCategory = "";
  showPinnedOnly = false;
  render();
  elements.search.focus();
});
elements.exportButton.addEventListener("click", exportNotes);
elements.importButton.addEventListener("click", () => elements.importFile.click());
elements.importFile.addEventListener("change", () => {
  if (elements.importFile.files[0]) importNotes(elements.importFile.files[0]);
});
elements.appearanceButton.addEventListener("click", () => {
  const isOpen = elements.appearanceButton.getAttribute("aria-expanded") === "true";
  elements.appearanceButton.setAttribute("aria-expanded", String(!isOpen));
  elements.appearancePanel.hidden = isOpen;
});
elements.themeOptions.forEach((button) => {
  button.addEventListener("click", () => {
    preferences.theme = button.dataset.themeValue;
    savePreferences();
  });
});
elements.accentSwatches.forEach((button) => {
  button.addEventListener("click", () => {
    preferences.accent = button.dataset.accent;
    savePreferences();
  });
});
elements.customAccent.addEventListener("input", () => {
  preferences.accent = elements.customAccent.value.toLowerCase();
  savePreferences();
});
document.addEventListener("click", (event) => {
  if (!elements.appearancePanel.hidden && !event.target.closest(".appearance")) {
    elements.appearancePanel.hidden = true;
    elements.appearanceButton.setAttribute("aria-expanded", "false");
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
  if (event.key === "Escape" && document.activeElement === elements.search) {
    elements.search.value = "";
    render();
  }
  if (event.key === "Escape" && !elements.appearancePanel.hidden) {
    elements.appearancePanel.hidden = true;
    elements.appearanceButton.setAttribute("aria-expanded", "false");
    elements.appearanceButton.focus();
  }
});

applyPreferences();
initialize();
