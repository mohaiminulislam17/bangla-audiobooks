const audio = document.getElementById("audioPlayer");
const grid = document.getElementById("libraryGrid");
const searchInput = document.getElementById("searchInput");
const filterSelect = document.getElementById("filterSelect");
const localAudioInput = document.getElementById("localAudioInput");

const playBtn = document.getElementById("playBtn");
const backBtn = document.getElementById("backBtn");
const fwdBtn = document.getElementById("fwdBtn");
const speedSelect = document.getElementById("speedSelect");
const seekBar = document.getElementById("seekBar");
const currentTimeEl = document.getElementById("currentTime");
const durationTimeEl = document.getElementById("durationTime");
const nowTitle = document.getElementById("nowTitle");
const nowMeta = document.getElementById("nowMeta");

let books = [];
let currentId = null;

const fmt = (sec) => {
  if (!Number.isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

async function loadLibrary() {
  try {
    const res = await fetch("./library.json");
    books = await res.json();
    renderBooks();
  } catch {
    grid.innerHTML = "<p>Could not load library.json. Run via a local server or GitHub Pages.</p>";
  }
}

function renderBooks() {
  const q = searchInput.value.toLowerCase().trim();
  const type = filterSelect.value;
  const filtered = books.filter((b) => {
    const matchesType = type === "ALL" || b.type === type;
    const matchesText =
      b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q);
    return matchesType && matchesText;
  });

  grid.innerHTML = filtered.map((b) => `
    <article class="card">
      <span class="badge">${b.type || "BN"}</span>
      <h3>${b.title}</h3>
      <p>${b.author || "Unknown Author"}</p>
      <button type="button" onclick="playBook('${b.id}')">Play</button>
    </article>
  `).join("") || "<p>No matching books.</p>";
}

window.playBook = function(id) {
  const book = books.find((b) => b.id === id);
  if (!book) return;
  currentId = `book_${book.id}`;
  audio.src = book.audioUrl;
  nowTitle.textContent = book.title;
  nowMeta.textContent = `${book.author} • ${book.type}`;
  const saved = Number(localStorage.getItem(currentId) || 0);
  audio.addEventListener("loadedmetadata", function onMeta() {
    if (saved > 0 && saved < audio.duration - 2) audio.currentTime = saved;
    audio.removeEventListener("loadedmetadata", onMeta);
  });
  audio.play();
};

localAudioInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  currentId = `local_${file.name}`;
  audio.src = URL.createObjectURL(file);
  nowTitle.textContent = file.name;
  nowMeta.textContent = "Local device file";
  audio.play();
});

playBtn.addEventListener("click", () => (audio.paused ? audio.play() : audio.pause()));
backBtn.addEventListener("click", () => (audio.currentTime = Math.max(0, audio.currentTime - 15)));
fwdBtn.addEventListener("click", () => (audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 30)));
speedSelect.addEventListener("change", () => (audio.playbackRate = Number(speedSelect.value)));

audio.addEventListener("play", () => (playBtn.textContent = "Pause"));
audio.addEventListener("pause", () => (playBtn.textContent = "Play"));
audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  seekBar.value = (audio.currentTime / audio.duration) * 100;
  currentTimeEl.textContent = fmt(audio.currentTime);
  durationTimeEl.textContent = fmt(audio.duration);
  if (currentId) localStorage.setItem(currentId, String(audio.currentTime));
});

seekBar.addEventListener("input", () => {
  if (!audio.duration) return;
  audio.currentTime = (Number(seekBar.value) / 100) * audio.duration;
});

document.addEventListener("keydown", (e) => {
  if (["INPUT", "SELECT"].includes(document.activeElement.tagName)) return;
  if (e.code === "Space") { e.preventDefault(); audio.paused ? audio.play() : audio.pause(); }
  if (e.code === "ArrowLeft") audio.currentTime = Math.max(0, audio.currentTime - 15);
  if (e.code === "ArrowRight") audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 30);
});

searchInput.addEventListener("input", renderBooks);
filterSelect.addEventListener("change", renderBooks);
loadLibrary();