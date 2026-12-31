const LIBRARY_URL = "library.json";

const gridEl = document.getElementById("libraryGrid");
const searchInput = document.getElementById("searchInput");
const typeFilter = document.getElementById("typeFilter");
const localFileInput = document.getElementById("localFileInput");

const audio = document.getElementById("audioPlayer");
const nowTitle = document.getElementById("nowTitle");
const nowMeta = document.getElementById("nowMeta");
const chapterBar = document.getElementById("chapterBar");

const backBtn = document.getElementById("backBtn");
const playPauseBtn = document.getElementById("playPauseBtn");
const fwdBtn = document.getElementById("fwdBtn");
const speedSelect = document.getElementById("speedSelect");
const seekBar = document.getElementById("seekBar");
const currentTimeEl = document.getElementById("currentTime");
const durationTimeEl = document.getElementById("durationTime");

let books = [];
let activeBook = null;
let currentChapters = [];
let currentChapterIdx = 0;
let currentProgressKey = null;
let localObjectUrl = null;
let isSeeking = false;

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getBookChapters(book) {
  if (Array.isArray(book.chapters) && book.chapters.length > 0) {
    return book.chapters.map((ch, idx) => ({
      title: ch.title || `Chapter ${idx + 1}`,
      audioUrl: ch.audioUrl
    }));
  }
  if (book.audioUrl) {
    return [{ title: "Full Audio", audioUrl: book.audioUrl }];
  }
  return [];
}

function renderChapterBar() {
  if (!chapterBar) return;
  if (!activeBook || currentChapters.length <= 1) {
    chapterBar.innerHTML = "";
    return;
  }

  chapterBar.innerHTML = currentChapters
    .map((ch, idx) => {
      const activeClass = idx === currentChapterIdx ? "chapter-btn active" : "chapter-btn";
      return `<button type="button" class="${activeClass}" data-ch-idx="${idx}">${escapeHtml(ch.title)}</button>`;
    })
    .join("");
}

function playChapter(book, idx) {
  const chapters = getBookChapters(book);
  const ch = chapters[idx];
  if (!ch || !ch.audioUrl) return;

  if (localObjectUrl) {
    URL.revokeObjectURL(localObjectUrl);
    localObjectUrl = null;
  }

  activeBook = book;
  currentChapters = chapters;
  currentChapterIdx = idx;
  currentProgressKey = `audiobook_pos_${book.id}_ch_${idx}`;

  renderChapterBar();

  nowTitle.textContent =
    chapters.length > 1 ? `${book.title} — ${ch.title}` : book.title;
  const voicePart = book.voice ? ` • ${book.voice}` : "";
  nowMeta.textContent = `${book.author || "Unknown"} • ${book.type || "BN"}${voicePart}`;

  const savedSec = Number(localStorage.getItem(currentProgressKey) || 0);

  audio.pause();
  audio.src = ch.audioUrl;
  audio.playbackRate = Number(speedSelect.value || 1);
  audio.load();

  const onLoadedMetadata = () => {
    if (savedSec > 0 && Number.isFinite(audio.duration) && savedSec < audio.duration - 3) {
      audio.currentTime = savedSec;
    }
    audio.removeEventListener("loadedmetadata", onLoadedMetadata);
  };
  audio.addEventListener("loadedmetadata", onLoadedMetadata);

  audio.play().catch((err) => {
    console.error("Playback failed:", err);
  });
}

window.playBook = function playBook(id) {
  const book = books.find((b) => b.id === id);
  if (!book) return;
  playChapter(book, 0);
};

function renderBooks() {
  const q = (searchInput.value || "").trim().toLowerCase();
  const selectedType = typeFilter.value;

  const filtered = books.filter((b) => {
    const matchesType = selectedType === "ALL" || b.type === selectedType;
    const hay = `${b.title || ""} ${b.author || ""}`.toLowerCase();
    const matchesQuery = !q || hay.includes(q);
    return matchesType && matchesQuery;
  });

  if (!filtered.length) {
    gridEl.innerHTML = `<p class="empty">No audiobooks match your filter.</p>`;
    return;
  }

  gridEl.innerHTML = filtered
    .map((book) => {
      const chCount = getBookChapters(book).length;
      const badge = chCount > 1 ? `${escapeHtml(book.type || "BN")} • ${chCount} ch` : escapeHtml(book.type || "BN");
      const meta = [book.author, book.duration].filter(Boolean).map(escapeHtml).join(" • ");
      return `
        <article class="card">
          <div class="badge">${badge}</div>
          <h2 class="card-title">${escapeHtml(book.title)}</h2>
          <p class="card-meta">${meta}</p>
          <button type="button" class="play-btn" data-book-id="${escapeHtml(book.id)}">Play</button>
        </article>
      `;
    })
    .join("");
}

async function loadLibrary() {
  try {
    const res = await fetch(`${LIBRARY_URL}?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    books = Array.isArray(data) ? data : [];
    renderBooks();
  } catch (err) {
    console.error("Failed to load library.json:", err);
    gridEl.innerHTML = `<p class="empty">Could not load library.json.</p>`;
  }
}

// Event delegation for book cards
gridEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-book-id]");
  if (!btn) return;
  playBook(btn.dataset.bookId);
});

// Event delegation for clickable chapter buttons
if (chapterBar) {
  chapterBar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-ch-idx]");
    if (!btn || !activeBook) return;
    const idx = Number(btn.dataset.chIdx);
    if (Number.isInteger(idx)) {
      playChapter(activeBook, idx);
    }
  });
}

// Local MP3 fallback
localFileInput.addEventListener("change", () => {
  const file = localFileInput.files && localFileInput.files[0];
  if (!file) return;

  if (localObjectUrl) {
    URL.revokeObjectURL(localObjectUrl);
  }
  localObjectUrl = URL.createObjectURL(file);

  activeBook = null;
  currentChapters = [];
  currentChapterIdx = 0;
  currentProgressKey = null;
  renderChapterBar();

  nowTitle.textContent = file.name;
  nowMeta.textContent = "Local File";
  audio.pause();
  audio.src = localObjectUrl;
  audio.playbackRate = Number(speedSelect.value || 1);
  audio.play().catch((err) => console.error("Local playback failed:", err));
});

// Player controls
playPauseBtn.addEventListener("click", () => {
  if (!audio.src) return;
  if (audio.paused) {
    audio.play().catch((err) => console.error("Play failed:", err));
  } else {
    audio.pause();
  }
});

backBtn.addEventListener("click", () => {
  if (!audio.src) return;
  audio.currentTime = Math.max(0, audio.currentTime - 15);
});

fwdBtn.addEventListener("click", () => {
  if (!audio.src) return;
  const maxT = Number.isFinite(audio.duration) ? audio.duration : audio.currentTime + 30;
  audio.currentTime = Math.min(maxT, audio.currentTime + 30);
});

speedSelect.addEventListener("change", () => {
  audio.playbackRate = Number(speedSelect.value || 1);
});

seekBar.addEventListener("input", () => {
  isSeeking = true;
  if (Number.isFinite(audio.duration)) {
    currentTimeEl.textContent = formatTime((Number(seekBar.value) / 100) * audio.duration);
  }
});

seekBar.addEventListener("change", () => {
  if (Number.isFinite(audio.duration)) {
    audio.currentTime = (Number(seekBar.value) / 100) * audio.duration;
  }
  isSeeking = false;
});

audio.addEventListener("play", () => {
  playPauseBtn.textContent = "Pause";
});

audio.addEventListener("pause", () => {
  playPauseBtn.textContent = "Play";
});

audio.addEventListener("timeupdate", () => {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  if (!isSeeking) {
    seekBar.value = String((audio.currentTime / audio.duration) * 100);
    currentTimeEl.textContent = formatTime(audio.currentTime);
  }
  durationTimeEl.textContent = formatTime(audio.duration);

  if (currentProgressKey && Math.floor(audio.currentTime) % 5 === 0) {
    localStorage.setItem(currentProgressKey, String(Math.floor(audio.currentTime)));
  }
});

audio.addEventListener("ended", () => {
  if (currentProgressKey) {
    localStorage.removeItem(currentProgressKey);
  }
  if (activeBook && currentChapterIdx + 1 < currentChapters.length) {
    playChapter(activeBook, currentChapterIdx + 1);
  } else {
    playPauseBtn.textContent = "Play";
  }
});

searchInput.addEventListener("input", renderBooks);
typeFilter.addEventListener("change", renderBooks);

loadLibrary();
