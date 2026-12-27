(() => {
  const STORAGE_KEY = "dev_second_brain_state_v1";
  const SEED_URL = "./data.json";

  let state = {
    counters: {
      next_thought_id: 1,
      next_task_id: 1,
      next_resource_id: 1,
      next_checkin_id: 1,
      next_habit_id: 1,
    },
    journal: {},
    resources: [],
    habits: [],
    dictionary: {},
  };

  // --- Helpers ---
  const $ = (id) => document.getElementById(id);

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function nowTime() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  let statusTimer = null;
  function showStatus(msg, isError = false) {
    const el = $("status-msg");
    el.textContent = msg;
    el.style.color = isError ? "var(--danger)" : "var(--success)";
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      el.textContent = "";
    }, 3500);
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function ensureDay(dateStr) {
    if (!state.journal[dateStr]) {
      state.journal[dateStr] = { thoughts: [], tasks: [], checkins: [] };
    }
    return state.journal[dateStr];
  }

  function normalizeState(raw) {
    return {
      counters: {
        next_thought_id: raw?.counters?.next_thought_id ?? 1,
        next_task_id: raw?.counters?.next_task_id ?? 1,
        next_resource_id: raw?.counters?.next_resource_id ?? 1,
        next_checkin_id: raw?.counters?.next_checkin_id ?? 1,
        next_habit_id: raw?.counters?.next_habit_id ?? 1,
      },
      journal: raw?.journal && typeof raw.journal === "object" ? raw.journal : {},
      resources: Array.isArray(raw?.resources) ? raw.resources : [],
      habits: Array.isArray(raw?.habits) ? raw.habits : [],
      dictionary: raw?.dictionary && typeof raw.dictionary === "object" ? raw.dictionary : {},
    };
  }

  // --- Data Loading ---
  async function loadSeed() {
    const res = await fetch(SEED_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`Failed to load ${SEED_URL} (HTTP ${res.status})`);
    return normalizeState(await res.json());
  }

  async function initData() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        state = normalizeState(JSON.parse(saved));
        return;
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
    try {
      state = await loadSeed();
      saveState();
      showStatus("Loaded seed data from data.json");
    } catch (err) {
      showStatus(err.message + " — starting with empty state.", true);
    }
  }

  // --- Render Functions ---
  function renderDictionary() {
    const query = $("dict-search").value.trim().toLowerCase();
    const list = $("dict-list");
    list.innerHTML = "";

    const entries = Object.entries(state.dictionary)
      .filter(([w, def]) => {
        if (!query) return true;
        return w.toLowerCase().includes(query) || String(def).toLowerCase().includes(query);
      })
      .sort(([a], [b]) => a.localeCompare(b));

    $("dict-count").textContent = Object.keys(state.dictionary).length;

    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "item-meta";
      empty.textContent = "No dictionary entries found.";
      list.appendChild(empty);
      return;
    }

    for (const [word, def] of entries) {
      const card = document.createElement("div");
      card.className = "dict-card";

      const top = document.createElement("div");
      top.style.display = "flex";
      top.style.justifyContent = "space-between";
      top.style.alignItems = "center";
      top.style.width = "100%";
      top.style.gap = "0.5rem";

      const wordEl = document.createElement("span");
      wordEl.className = "word";
      wordEl.textContent = word;

      const delBtn = document.createElement("button");
      delBtn.className = "icon-btn delete";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        delete state.dictionary[word];
        saveState();
        renderDictionary();
        showStatus(`Removed "${word}"`);
      });

      top.append(wordEl, delBtn);

      const defEl = document.createElement("p");
      defEl.className = "def";
      defEl.textContent = def;

      card.append(top, defEl);
      list.appendChild(card);
    }
  }

  function renderJournal() {
    const dateStr = $("journal-date").value || todayISO();
    const day = state.journal[dateStr] || { thoughts: [], tasks: [], checkins: [] };

    // Thoughts
    const thoughtList = $("thought-list");
    thoughtList.innerHTML = "";
    if (!day.thoughts.length) {
      thoughtList.innerHTML = `<li class="item-meta">No thoughts for ${dateStr}.</li>`;
    } else {
      for (const t of day.thoughts) {
        const li = document.createElement("li");
        const content = document.createElement("div");
        const text = document.createElement("div");
        text.textContent = t.text;
        const meta = document.createElement("div");
        meta.className = "item-meta";
        meta.textContent = `${t.id} • ${t.category || "General"} • ${t.timestamp || ""}`;
        content.append(text, meta);

        const actions = document.createElement("div");
        actions.className = "item-actions";
        const del = document.createElement("button");
        del.className = "icon-btn delete";
        del.textContent = "Delete";
        del.addEventListener("click", () => {
          day.thoughts = day.thoughts.filter((x) => x.id !== t.id);
          saveState();
          renderJournal();
        });
        actions.appendChild(del);

        li.append(content, actions);
        thoughtList.appendChild(li);
      }
    }

    // Tasks
    const taskList = $("task-list");
    taskList.innerHTML = "";
    if (!day.tasks.length) {
      taskList.innerHTML = `<li class="item-meta">No tasks for ${dateStr}.</li>`;
    } else {
      for (const k of day.tasks) {
        const li = document.createElement("li");
        const content = document.createElement("div");
        const title = document.createElement("div");
        title.textContent = k.title;
        if (k.done) title.classList.add("done");

        const meta = document.createElement("div");
        meta.className = "item-meta";
        meta.textContent = `${k.id} • Priority: ${k.priority || "Medium"}`;
        content.append(title, meta);

        const actions = document.createElement("div");
        actions.className = "item-actions";

        const toggle = document.createElement("button");
        toggle.className = "icon-btn";
        toggle.textContent = k.done ? "Undo" : "Done";
        toggle.addEventListener("click", () => {
          k.done = !k.done;
          saveState();
          renderJournal();
        });

        const del = document.createElement("button");
        del.className = "icon-btn delete";
        del.textContent = "Delete";
        del.addEventListener("click", () => {
          day.tasks = day.tasks.filter((x) => x.id !== k.id);
          saveState();
          renderJournal();
        });

        actions.append(toggle, del);
        li.append(content, actions);
        taskList.appendChild(li);
      }
    }

    // Check-ins
    const checkinList = $("checkin-list");
    checkinList.innerHTML = "";
    if (!day.checkins.length) {
      checkinList.innerHTML = `<li class="item-meta">No check-ins for ${dateStr}.</li>`;
    } else {
      for (const c of day.checkins) {
        const li = document.createElement("li");
        const content = document.createElement("div");
        const text = document.createElement("div");
        text.textContent = c.note || c.text || "";
        const meta = document.createElement("div");
        meta.className = "item-meta";
        meta.textContent = `${c.id} • ${c.timestamp || ""}`;
        content.append(text, meta);

        const actions = document.createElement("div");
        actions.className = "item-actions";
        const del = document.createElement("button");
        del.className = "icon-btn delete";
        del.textContent = "Delete";
        del.addEventListener("click", () => {
          day.checkins = day.checkins.filter((x) => x.id !== c.id);
          saveState();
          renderJournal();
        });
        actions.appendChild(del);

        li.append(content, actions);
        checkinList.appendChild(li);
      }
    }
  }

  function renderHabits() {
    const dateStr = $("habit-date").value || todayISO();
    const list = $("habit-list");
    list.innerHTML = "";

    if (!state.habits.length) {
      list.innerHTML = `<li class="item-meta">No habits yet. Add one above.</li>`;
      return;
    }

    for (const h of state.habits) {
      const doneDates = Array.isArray(h.completed_dates) ? h.completed_dates : [];
      const isDone = doneDates.includes(dateStr);

      const li = document.createElement("li");
      const content = document.createElement("div");
      const name = document.createElement("div");
      name.textContent = h.name;
      if (isDone) name.classList.add("done");

      const meta = document.createElement("div");
      meta.className = "item-meta";
      meta.textContent = `${h.id} • Completed ${doneDates.length} day(s)`;
      content.append(name, meta);

      const actions = document.createElement("div");
      actions.className = "item-actions";

      const toggle = document.createElement("button");
      toggle.className = "icon-btn";
      toggle.textContent = isDone ? "Mark Undone" : "Mark Done";
      toggle.addEventListener("click", () => {
        if (!Array.isArray(h.completed_dates)) h.completed_dates = [];
        if (isDone) {
          h.completed_dates = h.completed_dates.filter((d) => d !== dateStr);
        } else {
          h.completed_dates.push(dateStr);
        }
        saveState();
        renderHabits();
      });

      const del = document.createElement("button");
      del.className = "icon-btn delete";
      del.textContent = "Delete";
      del.addEventListener("click", () => {
        state.habits = state.habits.filter((x) => x.id !== h.id);
        saveState();
        renderHabits();
      });

      actions.append(toggle, del);
      li.append(content, actions);
      list.appendChild(li);
    }
  }

  function renderResources() {
    const list = $("resource-list");
    list.innerHTML = "";

    if (!state.resources.length) {
      list.innerHTML = `<li class="item-meta">No resources saved yet.</li>`;
      return;
    }

    for (const r of state.resources) {
      const li = document.createElement("li");
      const content = document.createElement("div");

      const link = document.createElement("a");
      link.href = r.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = r.title || r.url;

      const meta = document.createElement("div");
      meta.className = "item-meta";
      meta.textContent = `${r.id}${r.tag ? " • " + r.tag : ""}`;
      content.append(link, meta);

      const actions = document.createElement("div");
      actions.className = "item-actions";
      const del = document.createElement("button");
      del.className = "icon-btn delete";
      del.textContent = "Delete";
      del.addEventListener("click", () => {
        state.resources = state.resources.filter((x) => x.id !== r.id);
        saveState();
        renderResources();
      });
      actions.appendChild(del);

      li.append(content, actions);
      list.appendChild(li);
    }
  }

  function renderAll() {
    renderDictionary();
    renderJournal();
    renderHabits();
    renderResources();
  }

  // --- Tabs ---
  function setupTabs() {
    const tabs = document.querySelectorAll(".tab");
    const panels = document.querySelectorAll(".panel");

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.tab;
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        panels.forEach((p) => {
          const active = p.id === `tab-${target}`;
          p.classList.toggle("active", active);
          p.hidden = !active;
        });
      });
    });
  }

  // --- Event Listeners ---
  function bindEvents() {
    // Dictionary
    $("dict-search").addEventListener("input", renderDictionary);
    $("dict-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const word = $("dict-word").value.trim().toLowerCase();
      const def = $("dict-def").value.trim();
      if (!word || !def) return;
      state.dictionary[word] = def;
      saveState();
      $("dict-form").reset();
      renderDictionary();
      showStatus(`Saved "${word}"`);
    });

    // Journal date
    $("journal-date").addEventListener("change", renderJournal);

    // Thought
    $("thought-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const dateStr = $("journal-date").value || todayISO();
      const text = $("thought-text").value.trim();
      const category = $("thought-category").value.trim() || "Personal";
      if (!text) return;
      const day = ensureDay(dateStr);
      const id = `T${state.counters.next_thought_id++}`;
      day.thoughts.push({ id, text, category, timestamp: nowTime() });
      saveState();
      $("thought-text").value = "";
      renderJournal();
      showStatus(`Added thought ${id}`);
    });

    // Task
    $("task-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const dateStr = $("journal-date").value || todayISO();
      const title = $("task-title").value.trim();
      const priority = $("task-priority").value;
      if (!title) return;
      const day = ensureDay(dateStr);
      const id = `K${state.counters.next_task_id++}`;
      day.tasks.push({ id, title, priority, done: false });
      saveState();
      $("task-title").value = "";
      renderJournal();
      showStatus(`Added task ${id}`);
    });

    // Check-in
    $("checkin-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const dateStr = $("journal-date").value || todayISO();
      const note = $("checkin-note").value.trim();
      if (!note) return;
      const day = ensureDay(dateStr);
      const id = `C${state.counters.next_checkin_id++}`;
      day.checkins.push({ id, note, timestamp: nowTime() });
      saveState();
      $("checkin-note").value = "";
      renderJournal();
      showStatus(`Added check-in ${id}`);
    });

    // Habits
    $("habit-date").addEventListener("change", renderHabits);
    $("habit-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("habit-name").value.trim();
      if (!name) return;
      const id = `H${state.counters.next_habit_id++}`;
      state.habits.push({ id, name, completed_dates: [] });
      saveState();
      $("habit-form").reset();
      renderHabits();
      showStatus(`Added habit ${id}`);
    });

    // Resources
    $("resource-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const title = $("resource-title").value.trim();
      const url = $("resource-url").value.trim();
      const tag = $("resource-tag").value.trim();
      if (!title || !url) return;
      const id = `R${state.counters.next_resource_id++}`;
      state.resources.push({ id, title, url, tag });
      saveState();
      $("resource-form").reset();
      renderResources();
      showStatus(`Added resource ${id}`);
    });

    // Export JSON
    $("export-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "data.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showStatus("Exported data.json");
    });

    // Import JSON
    $("import-file").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        state = normalizeState(JSON.parse(text));
        saveState();
        renderAll();
        showStatus(`Imported ${file.name}`);
      } catch {
        showStatus("Invalid JSON file.", true);
      } finally {
        e.target.value = "";
      }
    });

    // Reset to seed
    $("reset-btn").addEventListener("click", async () => {
      if (!confirm("Reset all local changes back to data.json?")) return;
      try {
        state = await loadSeed();
        saveState();
        renderAll();
        showStatus("Reset to data.json");
      } catch (err) {
        showStatus(err.message, true);
      }
    });
  }

  // --- Boot ---
  async function boot() {
    const today = todayISO();
    $("journal-date").value = today;
    $("habit-date").value = today;
    setupTabs();
    bindEvents();
    await initData();
    renderAll();
  }

  boot();
})();