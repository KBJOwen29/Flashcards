let currentDeck = null;
let editingDeckId = null;
let editingCardId = null;
let studyCards = [];
let studyIndex = 0;
let score = 0;
let answered = false;

const $ = id => document.getElementById(id);

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: {"Content-Type": "application/json"},
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function showView(name) {
  document.querySelectorAll(".view").forEach(v => v.classList.add("hidden"));
  $(`${name}View`).classList.remove("hidden");
  window.scrollTo({top:0, behavior:"smooth"});
  if (name === "dashboard") loadDecks();
}

async function loadDecks() {
  try {
    const decks = await api("/api/decks");
    $("deckSummary").textContent = `${decks.length} deck${decks.length === 1 ? "" : "s"} available`;
    const grid = $("deckGrid");
    if (!decks.length) {
      grid.innerHTML = `<div class="empty">No decks yet. Create your first deck.</div>`;
      return;
    }
    grid.innerHTML = decks.map(deck => `
      <article class="deck-card">
        <h3>${escapeHtml(deck.name)}</h3>
        <p>${escapeHtml(deck.description || "No description.")}</p>
        <div class="deck-meta">${deck.card_count} card${deck.card_count === 1 ? "" : "s"}</div>
        <div class="deck-actions">
          <button class="primary-btn" onclick="openDeck(${deck.id})">Open deck</button>
          <button class="secondary-btn" onclick="startStudyById(${deck.id})">Study</button>
        </div>
      </article>
    `).join("");
  } catch (e) { toast(e.message); }
}

async function openDeck(id) {
  try {
    currentDeck = await api(`/api/decks/${id}`);
    renderManage();
    showView("manage");
  } catch (e) { toast(e.message); }
}

function openCurrentDeck() {
  if (currentDeck) {
    renderManage();
    showView("manage");
  } else showView("dashboard");
}

function renderManage() {
  $("manageTitle").textContent = currentDeck.name;
  $("manageDescription").textContent = currentDeck.description || "No description.";
  $("cardSummary").textContent = `${currentDeck.cards.length} card${currentDeck.cards.length === 1 ? "" : "s"}`;

  $("cardList").innerHTML = currentDeck.cards.length ? currentDeck.cards.map((card, i) => `
    <article class="card-row">
      <div><span class="side-label">Question</span><p>${escapeHtml(card.question)}</p></div>
      <div><span class="side-label">Answer</span><p>${escapeHtml(card.answer)}</p></div>
      <div class="row-actions">
        <button class="small-btn" onclick="editCard(${card.id})">Edit</button>
        <button class="small-btn" onclick="deleteCard(${card.id})">Delete</button>
      </div>
    </article>
  `).join("") : `<div class="empty">This deck has no cards yet. Add one to start studying.</div>`;

  $("historyList").innerHTML = currentDeck.history.length ? currentDeck.history.map(h => `
    <div class="history-item"><span>${new Date(h.studied_at + "Z").toLocaleString()}</span><strong>${h.score}/${h.total} (${Math.round(h.score / h.total * 100)}%)</strong></div>
  `).join("") : `<p class="muted">No study sessions yet.</p>`;
}

function openDeckModal(edit = false) {
  editingDeckId = edit && currentDeck ? currentDeck.id : null;
  $("deckModalTitle").textContent = editingDeckId ? "Edit deck" : "Create a deck";
  $("deckName").value = editingDeckId ? currentDeck.name : "";
  $("deckDescription").value = editingDeckId ? currentDeck.description : "";
  $("deckModal").classList.remove("hidden");
  setTimeout(() => $("deckName").focus(), 50);
}

function editCurrentDeck() { openDeckModal(true); }

$("deckForm").addEventListener("submit", async e => {
  e.preventDefault();
  const payload = {name:$("deckName").value, description:$("deckDescription").value};
  try {
    if (editingDeckId) {
      await api(`/api/decks/${editingDeckId}`, {method:"PUT", body:JSON.stringify(payload)});
      toast("Deck updated.");
    } else {
      const deck = await api("/api/decks", {method:"POST", body:JSON.stringify(payload)});
      toast("Deck created.");
      currentDeck = await api(`/api/decks/${deck.id}`);
    }
    closeModals();
    if (editingDeckId) {
      currentDeck = await api(`/api/decks/${editingDeckId}`);
      renderManage();
    } else {
      renderManage();
      showView("manage");
    }
    loadDecks();
  } catch (e) { toast(e.message); }
});

function openCardModal(edit = false) {
  editingCardId = edit ? editingCardId : null;
  $("cardModalTitle").textContent = editingCardId ? "Edit card" : "Add a card";
  const card = currentDeck?.cards.find(c => c.id === editingCardId);
  $("cardQuestion").value = card?.question || "";
  $("cardAnswer").value = card?.answer || "";
  $("cardModal").classList.remove("hidden");
  setTimeout(() => $("cardQuestion").focus(), 50);
}

function editCard(id) { editingCardId = id; openCardModal(true); }

$("cardForm").addEventListener("submit", async e => {
  e.preventDefault();
  const payload = {question:$("cardQuestion").value, answer:$("cardAnswer").value};
  try {
    if (editingCardId) {
      await api(`/api/cards/${editingCardId}`, {method:"PUT", body:JSON.stringify(payload)});
      toast("Card updated.");
    } else {
      await api(`/api/decks/${currentDeck.id}/cards`, {method:"POST", body:JSON.stringify(payload)});
      toast("Card added.");
    }
    closeModals();
    currentDeck = await api(`/api/decks/${currentDeck.id}`);
    renderManage();
  } catch (e) { toast(e.message); }
});

async function deleteCard(id) {
  if (!confirm("Delete this flashcard?")) return;
  try {
    await api(`/api/cards/${id}`, {method:"DELETE"});
    currentDeck = await api(`/api/decks/${currentDeck.id}`);
    renderManage();
    toast("Card deleted.");
  } catch (e) { toast(e.message); }
}

async function deleteCurrentDeck() {
  if (!currentDeck || !confirm(`Delete "${currentDeck.name}" and all its cards?`)) return;
  try {
    await api(`/api/decks/${currentDeck.id}`, {method:"DELETE"});
    currentDeck = null;
    showView("dashboard");
    toast("Deck deleted.");
  } catch (e) { toast(e.message); }
}

async function startStudyById(id) {
  await openDeck(id);
  startStudy();
}

function startStudy() {
  if (!currentDeck?.cards.length) {
    toast("Add at least one card before studying.");
    return;
  }
  studyCards = [...currentDeck.cards].sort(() => Math.random() - 0.5);
  studyIndex = 0;
  score = 0;
  answered = false;
  $("studyDeckName").textContent = currentDeck.name;
  showView("study");
  renderStudyCard();
}

function renderStudyCard() {
  const card = studyCards[studyIndex];
  $("studyProgress").textContent = `${studyIndex + 1} / ${studyCards.length}`;
  $("progressBar").style.width = `${(studyIndex / studyCards.length) * 100}%`;
  $("questionText").textContent = card.question;
  $("answerText").textContent = card.answer;
  $("flashcard").classList.remove("flipped");
  $("answerControls").classList.add("hidden");
  answered = false;
}

function flipCard() {
  if (answered) return;
  $("flashcard").classList.toggle("flipped");
  if ($("flashcard").classList.contains("flipped")) {
    $("answerControls").classList.remove("hidden");
  } else {
    $("answerControls").classList.add("hidden");
  }
}

async function gradeCard(correct) {
  if (answered) return;
  answered = true;
  if (correct) score++;
  if (studyIndex < studyCards.length - 1) {
    studyIndex++;
    setTimeout(renderStudyCard, 280);
  } else {
    $("progressBar").style.width = "100%";
    await finishStudy();
  }
}

async function finishStudy() {
  const total = studyCards.length;
  const percent = Math.round(score / total * 100);
  $("resultDeck").textContent = currentDeck.name;
  $("resultScore").textContent = `${percent}%`;
  $("correctCount").textContent = score;
  $("incorrectCount").textContent = total - score;
  $("resultTotal").textContent = total;
  $("resultMessage").textContent =
    percent === 100 ? "Perfect score. You know this deck cold!" :
    percent >= 80 ? "Great work. A little more practice and you'll have it mastered." :
    percent >= 50 ? "Good start. Review the cards you missed and try again." :
    "Keep going. Repetition is how the information sticks.";
  showView("results");
  try {
    await api(`/api/decks/${currentDeck.id}/results`, {
      method:"POST", body:JSON.stringify({score, total})
    });
    currentDeck = await api(`/api/decks/${currentDeck.id}`);
  } catch (_) {}
}

function leaveStudy() {
  if (confirm("Exit this study session? Your current score will not be saved.")) openCurrentDeck();
}

function closeModals() {
  document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));
  editingDeckId = null;
  editingCardId = null;
}

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => el.classList.remove("show"), 2500);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;"
  }[ch]));
}

$("themeBtn").addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("theme", next);
  $("themeBtn").textContent = next === "dark" ? "☀" : "☾";
});

$("flashcard").addEventListener("keydown", e => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    flipCard();
  }
});

document.addEventListener("keydown", e => {
  if ($("studyView").classList.contains("hidden")) return;
  if (e.key === "ArrowRight" && $("answerControls").classList.contains("hidden")) flipCard();
});

const savedTheme = localStorage.getItem("theme");
if (savedTheme) {
  document.documentElement.dataset.theme = savedTheme;
  $("themeBtn").textContent = savedTheme === "dark" ? "☀" : "☾";
}

loadDecks();
