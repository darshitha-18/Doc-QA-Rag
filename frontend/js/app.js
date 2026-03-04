const API = "http://127.0.0.1:8000";

// ── Elements ──────────────────────────────────────────────────────────────────
const dropzone      = document.getElementById("dropzone");
const fileInput     = document.getElementById("file-input");
const queueSection  = document.getElementById("queue-section");
const queueList     = document.getElementById("queue-list");
const uploadBtn     = document.getElementById("upload-btn");
const statusBox     = document.getElementById("status-box");
const indexedList   = document.getElementById("indexed-list");
const chatMessages  = document.getElementById("chat-messages");
const questionInput = document.getElementById("question-input");
const sendBtn       = document.getElementById("send-btn");

// ── State ─────────────────────────────────────────────────────────────────────
let queue        = [];   // File objects pending upload
let indexedFiles = [];   // filenames confirmed indexed on backend

// ── Drag & drop ───────────────────────────────────────────────────────────────
dropzone.addEventListener("dragover",  e => { e.preventDefault(); dropzone.classList.add("dragover"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", e => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  addToQueue(Array.from(e.dataTransfer.files).filter(f => f.name.endsWith(".pdf")));
});

fileInput.addEventListener("change", e => {
  addToQueue(Array.from(e.target.files));
  fileInput.value = "";
});

function addToQueue(files) {
  files.forEach(f => {
    if (!queue.find(q => q.name === f.name) && !indexedFiles.includes(f.name)) {
      queue.push(f);
    }
  });
  renderQueue();
}

function renderQueue() {
  queueSection.style.display = queue.length ? "block" : "none";
  queueList.innerHTML = queue.map((f, i) => `
    <div class="file-row">
      <span class="file-name">📄 ${f.name}</span>
      <button onclick="removeFromQueue(${i})" title="Remove">✕</button>
    </div>
  `).join("");
}

window.removeFromQueue = i => {
  queue.splice(i, 1);
  renderQueue();
};

// ── Upload ────────────────────────────────────────────────────────────────────
uploadBtn.addEventListener("click", async () => {
  if (!queue.length) return;

  uploadBtn.disabled = true;
  setStatus("Uploading…", "loading");

  for (const file of queue) {
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res  = await fetch(`${API}/upload`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setStatus(`❌ ${file.name}: ${data.detail}`, "error");
      }
    } catch {
      setStatus("❌ Backend unreachable.", "error");
    }
  }

  queue = [];
  renderQueue();
  await syncIndexed();
  uploadBtn.disabled = false;
});

// ── Indexed files ─────────────────────────────────────────────────────────────
async function syncIndexed() {
  try {
    const res  = await fetch(`${API}/files`);
    const data = await res.json();
    indexedFiles = data.files || [];
    renderIndexed();
    updateWelcome();
  } catch {
    /* silently fail */
  }
}

function renderIndexed() {
  if (!indexedFiles.length) {
    indexedList.innerHTML = `<div class="empty-hint">No documents yet</div>`;
    setStatus("", "");
    return;
  }

  setStatus(`${indexedFiles.length} document${indexedFiles.length > 1 ? "s" : ""} indexed ✅`, "success");

  indexedList.innerHTML = indexedFiles.map(name => `
    <div class="file-row indexed">
      <div class="file-dot"></div>
      <span class="file-name" title="${name}">${name}</span>
      <button onclick="deleteFile('${name}')" title="Delete">🗑</button>
    </div>
  `).join("");
}

window.deleteFile = async name => {
  if (!confirm(`Delete "${name}" from the knowledge base?`)) return;
  setStatus(`Deleting ${name}…`, "loading");
  try {
    const res = await fetch(`${API}/files/${encodeURIComponent(name)}`, { method: "DELETE" });
    if (!res.ok) { setStatus("❌ Delete failed.", "error"); return; }
    await syncIndexed();
  } catch {
    setStatus("❌ Backend unreachable.", "error");
  }
};

function updateWelcome() {
  const welcome = document.getElementById("welcome");
  if (!welcome) return;
  if (indexedFiles.length > 0) {
    welcome.innerHTML = `
      <div class="welcome-icon">⬡</div>
      <h2>${indexedFiles.length} document${indexedFiles.length > 1 ? "s" : ""} ready</h2>
      <p>Ask anything about your uploaded documents.</p>
    `;
  } else {
    welcome.innerHTML = `
      <div class="welcome-icon">⬡</div>
      <h2>Ask your documents anything</h2>
      <p>Upload PDFs on the left, then start asking questions.</p>
    `;
  }
}

// ── Chat ──────────────────────────────────────────────────────────────────────
questionInput.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
});
sendBtn.addEventListener("click", send);

// Auto-resize textarea
questionInput.addEventListener("input", () => {
  questionInput.style.height = "auto";
  questionInput.style.height = questionInput.scrollHeight + "px";
});

async function send() {
  const q = questionInput.value.trim();
  if (!q) return;

  if (!indexedFiles.length) {
    setStatus("⚠️ Upload a PDF first.", "error");
    return;
  }

  // Remove welcome screen on first message
  const welcome = document.getElementById("welcome");
  if (welcome) welcome.remove();

  addMessage(q, "user");
  questionInput.value = "";
  questionInput.style.height = "auto";
  sendBtn.disabled = true;

  const tid = addTyping();

  try {
    const res  = await fetch(`${API}/ask`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ question: q }),
    });
    const data = await res.json();
    removeTyping(tid);
    addMessage(data.answer, "bot", data.sources);
  } catch {
    removeTyping(tid);
    addMessage("❌ Could not reach backend.", "bot");
  }

  sendBtn.disabled = false;
}

function addMessage(text, role, sources = []) {
  const div = document.createElement("div");
  div.className = `msg ${role}`;

  const avatar = role === "user" ? "you" : "AI";
  let srcHTML = "";
  if (sources?.length) {
    srcHTML = `<div class="sources">${sources.map(s =>
      `<span class="source-tag">📄 ${s}</span>`).join("")}</div>`;
  }

  div.innerHTML = `
    <div class="avatar">${avatar === "you" ? "👤" : "⬡"}</div>
    <div>
      <div class="bubble">${escHtml(text)}</div>
      ${srcHTML}
    </div>
  `;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addTyping() {
  const id  = "t" + Date.now();
  const div = document.createElement("div");
  div.className = "msg bot";
  div.id        = id;
  div.innerHTML = `
    <div class="avatar">⬡</div>
    <div class="bubble">
      <div class="typing-dots"><span></span><span></span><span></span></div>
    </div>
  `;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return id;
}

function removeTyping(id) {
  document.getElementById(id)?.remove();
}

function setStatus(msg, type) {
  statusBox.textContent = msg;
  statusBox.className   = `status-box ${type}`;
}

function escHtml(str) {
  return str.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
            .replace(/\n/g,"<br>");
}

// ── Boot ──────────────────────────────────────────────────────────────────────
syncIndexed();