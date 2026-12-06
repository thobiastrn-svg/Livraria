/* global supabase */

const { createClient } = supabase;
const db = createClient(window.SUPABASE_CONFIG.url, window.SUPABASE_CONFIG.anonKey);

let currentUser = null;
let books = [];
let activeBookId = null;
let activeBookNotes = [];

const el = (id) => document.getElementById(id);

/* ---------- AUTH ---------- */

const authTabs = document.querySelectorAll("#auth-tabs button");
let authMode = "login";

authTabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    authMode = btn.dataset.mode;
    authTabs.forEach((b) => b.classList.toggle("active", b === btn));
    el("auth-title").textContent = authMode === "login" ? "Entrar" : "Criar conta";
    el("auth-submit").textContent = authMode === "login" ? "Entrar" : "Criar conta";
    el("auth-error").textContent = "";
  });
});

el("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = el("auth-email").value.trim();
  const password = el("auth-password").value;
  el("auth-error").textContent = "";

  const { data, error } =
    authMode === "login"
      ? await db.auth.signInWithPassword({ email, password })
      : await db.auth.signUp({ email, password });

  if (error) {
    el("auth-error").textContent = error.message;
    return;
  }

  if (authMode === "signup" && !data.session) {
    el("auth-error").textContent = "Conta criada. Verifique seu e-mail para confirmar o login.";
    return;
  }

  onAuthed(data.user);
});

el("btn-logout").addEventListener("click", async () => {
  await db.auth.signOut();
  currentUser = null;
  el("app-screen").classList.add("hidden");
  el("btn-logout").classList.add("hidden");
  el("auth-screen").classList.remove("hidden");
});

async function onAuthed(user) {
  currentUser = user;
  el("auth-screen").classList.add("hidden");
  el("app-screen").classList.remove("hidden");
  el("btn-logout").classList.remove("hidden");
  await loadBooks();
}

(async function initSession() {
  const { data } = await db.auth.getSession();
  if (data.session) {
    await onAuthed(data.session.user);
  }
})();

/* ---------- BOOKS CRUD ---------- */

async function loadBooks() {
  const { data, error } = await db
    .from("books")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    alert("Erro ao carregar livros: " + error.message);
    return;
  }
  books = data;
  renderGrid();
}

function renderGrid() {
  const grid = el("book-grid");
  const search = el("search-box").value.trim().toLowerCase();
  const statusFilter = el("filter-status").value;

  const filtered = books.filter((b) => {
    const matchesSearch =
      !search ||
      b.title.toLowerCase().includes(search) ||
      (b.authors || "").toLowerCase().includes(search) ||
      (b.categories || []).some((c) => c.toLowerCase().includes(search));
    const matchesStatus = !statusFilter || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  grid.innerHTML = "";
  el("empty-state").classList.toggle("hidden", books.length > 0);

  filtered.forEach((b) => {
    const card = document.createElement("div");
    card.className = "book-card";
    card.innerHTML = `
      <img class="cover" src="${b.cover_url || ""}" onerror="this.style.background='#ddd4c6'; this.src='';" />
      <div class="info">
        <div class="title">${escapeHtml(b.title)}</div>
        <div class="author">${escapeHtml(b.authors || "")}</div>
        <span class="status-badge status-${b.status}">${statusLabel(b.status)}</span>
      </div>`;
    card.addEventListener("click", () => openBookModal(b.id));
    grid.appendChild(card);
  });
}

function statusLabel(status) {
  return {
    quero_ler: "Quero ler",
    lendo: "Lendo",
    lido: "Lido",
    abandonado: "Abandonado",
  }[status] || status;
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

el("search-box").addEventListener("input", renderGrid);
el("filter-status").addEventListener("change", renderGrid);

/* ---------- MODAL ---------- */

el("btn-new-book").addEventListener("click", () => openBookModal(null));
el("btn-cancel").addEventListener("click", closeModal);

function openBookModal(bookId) {
  activeBookId = bookId;
  const book = bookId ? books.find((b) => b.id === bookId) : null;

  el("modal-title").textContent = book ? "Editar livro" : "Adicionar livro";
  el("book-id").value = book ? book.id : "";
  el("field-title").value = book ? book.title : "";
  el("field-authors").value = book ? book.authors || "" : "";
  el("field-isbn").value = book ? book.isbn || "" : "";
  el("field-cover").value = book ? book.cover_url || "" : "";
  el("field-categories").value = book ? (book.categories || []).join(", ") : "";
  el("field-synopsis").value = book ? book.synopsis || "" : "";
  el("field-status").value = book ? book.status : "quero_ler";
  el("field-rating").value = book ? book.rating ?? "" : "";
  el("field-start-date").value = book ? book.start_date || "" : "";
  el("field-end-date").value = book ? book.end_date || "" : "";

  el("google-search-field").classList.toggle("hidden", !!book);
  el("google-search-box").value = "";
  el("search-results").innerHTML = "";

  el("notes-field").classList.toggle("hidden", !book);
  el("new-note-text").value = "";
  el("btn-delete-book").classList.toggle("hidden", !book);

  if (book) {
    loadNotes(book.id);
  } else {
    activeBookNotes = [];
    renderNotes();
  }

  el("book-modal").classList.remove("hidden");
}

function closeModal() {
  el("book-modal").classList.add("hidden");
  activeBookId = null;
}

el("book-form").addEventListener("submit", async (e) => {
  e.preventDefault();

  const payload = {
    user_id: currentUser.id,
    title: el("field-title").value.trim(),
    authors: el("field-authors").value.trim(),
    isbn: el("field-isbn").value.trim(),
    cover_url: el("field-cover").value.trim(),
    categories: el("field-categories").value
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean),
    synopsis: el("field-synopsis").value.trim(),
    status: el("field-status").value,
    rating: el("field-rating").value ? Number(el("field-rating").value) : null,
    start_date: el("field-start-date").value || null,
    end_date: el("field-end-date").value || null,
  };

  const id = el("book-id").value;
  let error;
  if (id) {
    ({ error } = await db.from("books").update(payload).eq("id", id));
  } else {
    ({ error } = await db.from("books").insert(payload));
  }

  if (error) {
    alert("Erro ao salvar: " + error.message);
    return;
  }

  closeModal();
  await loadBooks();
});

el("btn-delete-book").addEventListener("click", async () => {
  const id = el("book-id").value;
  if (!id) return;
  if (!confirm("Excluir este livro e todas as suas anotações?")) return;

  const { error } = await db.from("books").delete().eq("id", id);
  if (error) {
    alert("Erro ao excluir: " + error.message);
    return;
  }
  closeModal();
  await loadBooks();
});

/* ---------- NOTES ---------- */

async function loadNotes(bookId) {
  const { data, error } = await db
    .from("notes")
    .select("*")
    .eq("book_id", bookId)
    .order("created_at", { ascending: false });
  if (error) {
    alert("Erro ao carregar anotações: " + error.message);
    return;
  }
  activeBookNotes = data;
  renderNotes();
}

function renderNotes() {
  const list = el("notes-list");
  list.innerHTML = "";
  activeBookNotes.forEach((n) => {
    const item = document.createElement("div");
    item.className = "note-item";
    const date = new Date(n.created_at).toLocaleString("pt-BR");
    item.innerHTML = `
      <div class="note-date">${date}</div>
      <div>${escapeHtml(n.content)}</div>
      <button class="delete-note" data-id="${n.id}">excluir</button>`;
    list.appendChild(item);
  });
  list.querySelectorAll(".delete-note").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await db.from("notes").delete().eq("id", btn.dataset.id);
      await loadNotes(activeBookId);
    });
  });
}

el("btn-add-note").addEventListener("click", async () => {
  const content = el("new-note-text").value.trim();
  if (!content) return;

  if (!activeBookId) {
    alert("Salve o livro antes de adicionar anotações.");
    return;
  }

  const { error } = await db.from("notes").insert({
    user_id: currentUser.id,
    book_id: activeBookId,
    content,
  });

  if (error) {
    alert("Erro ao salvar anotação: " + error.message);
    return;
  }

  el("new-note-text").value = "";
  await loadNotes(activeBookId);
});

/* ---------- GOOGLE BOOKS SEARCH ---------- */

el("google-search-box").addEventListener("keydown", async (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const query = el("google-search-box").value.trim();
  if (!query) return;

  const resultsBox = el("search-results");
  resultsBox.innerHTML = "<p>Buscando...</p>";

  try {
    const res = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=8`
    );
    const data = await res.json();
    resultsBox.innerHTML = "";

    if (!data.items || data.items.length === 0) {
      resultsBox.innerHTML = "<p>Nenhum resultado encontrado.</p>";
      return;
    }

    data.items.forEach((item) => {
      const info = item.volumeInfo || {};
      const row = document.createElement("div");
      row.className = "search-result";
      const thumb = info.imageLinks?.thumbnail || "";
      row.innerHTML = `
        <img src="${thumb}" />
        <div class="meta">
          <div class="t">${escapeHtml(info.title || "Sem título")}</div>
          <div>${escapeHtml((info.authors || []).join(", "))}</div>
        </div>`;
      row.addEventListener("click", () => applyGoogleBook(info));
      resultsBox.appendChild(row);
    });
  } catch (err) {
    resultsBox.innerHTML = "<p>Erro ao buscar. Tente novamente.</p>";
  }
});

function applyGoogleBook(info) {
  el("field-title").value = info.title || "";
  el("field-authors").value = (info.authors || []).join(", ");
  el("field-isbn").value =
    (info.industryIdentifiers || []).find((i) => i.type === "ISBN_13")?.identifier ||
    (info.industryIdentifiers || [])[0]?.identifier ||
    "";
  el("field-cover").value = (info.imageLinks?.thumbnail || "").replace("http://", "https://");
  el("field-categories").value = (info.categories || []).join(", ");
  el("field-synopsis").value = info.description || "";
  el("search-results").innerHTML = "";
  el("google-search-box").value = "";
}
