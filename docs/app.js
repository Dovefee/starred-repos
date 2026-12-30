const STORAGE_KEY = "dovefee-starred-repos:v1";

const elements = {
  total: document.querySelector("#total-stat"),
  categories: document.querySelector("#category-stat"),
  updated: document.querySelector("#updated-stat"),
  search: document.querySelector("#search-input"),
  language: document.querySelector("#language-filter"),
  sort: document.querySelector("#sort-select"),
  chips: document.querySelector("#category-chips"),
  pinnedToggle: document.querySelector("#pinned-toggle"),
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
};

let repositories = [];
let selectedCategory = "";
let showPinnedOnly = false;
let savedState = loadSavedState();
let saveTimer;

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

  elements.chips.replaceChildren(elements.chips.querySelector("[data-category='']"));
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
  const pin = document.createElement("button");
  pin.className = "pin-button";
  pin.type = "button";
  pin.setAttribute("aria-label", `${isPinned(repo.full_name) ? "Lepas pin" : "Pin"} ${repo.full_name}`);
  pin.setAttribute("aria-pressed", String(isPinned(repo.full_name)));
  pin.title = isPinned(repo.full_name) ? "Lepas pin" : "Pin favorit";
  pin.textContent = isPinned(repo.full_name) ? "★" : "☆";
  pin.addEventListener("click", () => {
    savedState.pinned = isPinned(repo.full_name)
      ? savedState.pinned.filter((name) => name !== repo.full_name)
      : [...savedState.pinned, repo.full_name];
    persistSavedState();
    render();
  });
  head.append(link, pin);
  card.append(head);

  const description = document.createElement("p");
  description.className = "repo-description";
  description.textContent = repo.description || "Belum ada deskripsi.";
  if (!repo.description) description.classList.add("is-empty");
  card.append(description);

  const meta = document.createElement("div");
  meta.className = "repo-meta";
  for (const value of [repo.category, repo.language].filter(Boolean)) {
    const tag = document.createElement("span");
    tag.className = "repo-tag";
    tag.textContent = value;
    meta.append(tag);
  }
  const date = document.createElement("span");
  date.className = "repo-date";
  date.textContent = formatDate(repo.starred_at);
  meta.append(date);
  card.append(meta);

  const noteWrap = document.createElement("div");
  noteWrap.className = "note-wrap";
  const noteLabel = document.createElement("label");
  noteLabel.className = "note-label";
  noteLabel.textContent = "Catatan pribadi";
  const note = document.createElement("textarea");
  note.className = "repo-note";
  note.rows = 1;
  note.maxLength = 500;
  note.placeholder = "Tambahkan catatan singkat...";
  note.setAttribute("aria-label", `Catatan untuk ${repo.full_name}`);
  note.value = savedState.notes[repo.full_name] || "";
  noteLabel.htmlFor = `note-${encodeURIComponent(repo.full_name)}`;
  note.id = noteLabel.htmlFor;
  note.addEventListener("input", () => {
    if (note.value.trim()) savedState.notes[repo.full_name] = note.value;
    else delete savedState.notes[repo.full_name];
    persistSavedState();
  });
  noteWrap.append(noteLabel, note);
  card.append(noteWrap);
  return card;
}

function render() {
  const visible = visibleRepositories();
  elements.grid.replaceChildren(...visible.map(createRepoCard));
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
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
  if (event.key === "Escape" && document.activeElement === elements.search) {
    elements.search.value = "";
    render();
  }
});

initialize();
