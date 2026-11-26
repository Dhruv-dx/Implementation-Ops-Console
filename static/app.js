/* OMAP(R) Admin Operations Console — SPA logic (hash routing + module views) */
"use strict";

/* ---------------- Routing ---------------- */
const ROUTES = {
  "": { view: "home", title: "" },
  "chats": { view: "chats", title: "Chats Review" },
  "tickets-automation": { view: "tickets-automation", title: "Tickets Automation" },
  "osd-imap": { view: "osd-imap", title: "OSD → IMAP" },
  "close-tickets": { view: "close-tickets", title: "Close Tickets" },
  "comment-tix": { view: "comment-tix", title: "Comment on Tix" },
  "s3-dumps": { view: "s3-dumps", title: "S3 Dumps" },
};

function route() {
  const slug = location.hash.replace(/^#\/?/, "").replace(/\/$/, "");
  const r = ROUTES[slug] || ROUTES[""];
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById(`view-${r.view}`).classList.add("active");
  document.body.dataset.view = r.view;
  document.getElementById("crumb-current").textContent = r.title;
  document.title = r.title ? `${r.title} · OMAP® Admin Operations Console` : "OMAP® Admin Operations Console";
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();

/* ---------------- Helpers ---------------- */
const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function toast(msg, kind = "info") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $("toasts").appendChild(el);
  setTimeout(() => {
    el.classList.add("toast-out");
    el.addEventListener("animationend", () => el.remove(), { once: true });
  }, 4000);
}

function setLoading(btn, loading, labelIdle) {
  btn.disabled = loading;
  if (loading) {
    btn.dataset.idle = btn.innerHTML;
    btn.innerHTML = `<span class="spinner" aria-hidden="true"></span> Working…`;
  } else if (btn.dataset.idle) {
    btn.innerHTML = labelIdle || btn.dataset.idle;
  }
}

function skeleton(rows = 5) {
  return `<div class="skeleton" role="status" aria-label="Loading">` +
    Array.from({ length: rows }, () => `<div class="sk-row"></div>`).join("") + `</div>`;
}

function stateBox(title, detail, isError = false) {
  const icon = isError
    ? `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>`
    : `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;
  return `<div class="state-box${isError ? " error" : ""}">${icon}
    <div class="state-title">${esc(title)}</div><div>${esc(detail || "")}</div></div>`;
}

async function api(path, opts = {}) {
  const resp = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try { detail = (await resp.json()).detail || detail; } catch { /* not json */ }
    throw new Error(detail);
  }
  return resp.json();
}

function statCard(label, value, kind = "") {
  return `<div class="stat ${kind}"><div class="stat-label">${esc(label)}</div>
    <div class="stat-value">${esc(value)}</div></div>`;
}

function sentimentBadge(s) {
  const v = (s || "N/A").toLowerCase();
  const kind = v.includes("pos") ? "badge-success" : v.includes("neg") ? "badge-danger" : "";
  return `<span class="badge ${kind}">${esc(s || "N/A")}</span>`;
}

function sentimentInfo(s) {
  const v = (s || "").toLowerCase();
  if (v.includes("pos")) return { emoji: "😊", cls: "positive" };
  if (v.includes("neg")) return { emoji: "😟", cls: "negative" };
  return { emoji: "😐", cls: "" };
}

const ICON = {
  calendar: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>`,
  messages: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  tag: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42Z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>`,
  pin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  search: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  files: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>`,
};

// files_searched items may be Mongo sub-documents (objects) — render as a Python-dict-style string
function formatFileTag(f) {
  if (typeof f === "string") return f;
  if (f && typeof f === "object") {
    const parts = Object.entries(f).map(([k, v]) => `'${k}': ${v === null || v === undefined ? "None" : `'${v}'`}`);
    return `{${parts.join(", ")}}`;
  }
  return String(f ?? "");
}

/* =========================================================== Chats Review */
let md = null;
function renderMarkdown(text) {
  if (!md && window.markdownit) md = window.markdownit({ linkify: true, breaks: true });
  return md ? md.render(String(text ?? "")) : `<p>${esc(text)}</p>`;
}

let chatsEnv = "prod";
let chatsTab = "chats";

const CHATS_TAB_META = {
  chats: { label: "Load sessions", hint: "Leave empty to list every session for the organization." },
  traces: { label: "Load traces", hint: "Leave empty to list the latest traces for the organization (up to 100)." },
};

function showChatsTab(tab) {
  chatsTab = tab;
  document.querySelectorAll("#chats-tabs button").forEach(b => {
    const on = b.dataset.tab === tab;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on);
  });
  $("chats-results").hidden = tab !== "chats";
  $("chats-stats").hidden = tab !== "chats" || !$("chats-stats").innerHTML;
  $("traces-results").hidden = tab !== "traces";
  $("traces-stats").hidden = tab !== "traces" || !$("traces-stats").innerHTML;
  $("chats-submit-label").textContent = CHATS_TAB_META[tab].label;
  $("chats-hint").textContent = CHATS_TAB_META[tab].hint;
}
document.querySelectorAll("#chats-tabs button").forEach(b => b.addEventListener("click", () => showChatsTab(b.dataset.tab)));

document.querySelectorAll("#chats-env button").forEach(btn => {
  btn.addEventListener("click", () => {
    chatsEnv = btn.dataset.env;
    document.querySelectorAll("#chats-env button").forEach(b => {
      const on = b === btn;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", on);
    });
    // results belong to the previous environment, so clear them
    for (const id of ["chats-results", "traces-results", "chats-stats", "traces-stats"]) $(id).innerHTML = "";
    $("chats-stats").hidden = true;
    $("traces-stats").hidden = true;
  });
});

const fmtMs = (ms) => ms == null ? "—" : ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`;
const fmtNum = (n) => n == null ? "—" : Number(n).toLocaleString();
const jsonBlock = (label, value) => {
  const empty = value == null || (typeof value === "object" && !Object.keys(value).length);
  if (empty) return "";
  return `<details class="trace-details"><summary>${esc(label)}</summary><pre class="json">${esc(JSON.stringify(value, null, 2))}</pre></details>`;
};
const errText = (e) => esc(typeof e === "string" ? e : JSON.stringify(e));

function renderTurn(t) {
  const u = t.usage || {};
  const loop = t.tool_loop || {};
  const calls = t.tool_calls || [];
  const hasErr = !!t.error;
  return `
    <div class="trace-turn${hasErr ? " has-error" : ""}">
      <div class="trace-turn-head">
        <span class="trace-turn-title">Turn ${esc(t.turn_number)}</span>
        <span class="chat-pill version">${esc(t.model || "—")}</span>
        <span class="chat-meta-item">${esc(t.provider || "")}</span>
        <span class="chat-meta-item">${ICON.calendar}${esc(t.timestamp)}</span>
        ${t.stop_reason ? `<span class="chat-pill category">${esc(t.stop_reason)}</span>` : ""}
      </div>
      <div class="trace-kv">
        <span>Latency <b>${fmtMs(t.latency_ms)}</b></span>
        <span>Input tokens <b>${fmtNum(u.input_tokens)}</b></span>
        <span>Output tokens <b>${fmtNum(u.output_tokens)}</b></span>
        <span>Cached <b>${fmtNum(u.cached_tokens)}</b></span>
        <span>Reasoning <b>${fmtNum(u.reasoning_tokens)}</b></span>
        <span>Total <b>${fmtNum(u.total_tokens)}</b></span>
        <span>Tool loop <b>${esc(loop.iterations ?? 0)}/${esc(loop.max ?? "—")}</b></span>
        <span>Steps <b>${(t.steps || []).length}</b></span>
      </div>
      ${hasErr ? `<div class="trace-error"><strong>Error:</strong> ${errText(t.error)}</div>` : ""}
      ${(t.queries || []).length ? `
        <div class="trace-section"><div class="chat-tags-label">${ICON.search} Queries:</div>
          <div class="chat-tags-grid">${t.queries.map(q => `<span class="chat-tag query">${esc(typeof q === "string" ? q : JSON.stringify(q))}</span>`).join("")}</div></div>` : ""}
      ${calls.length ? `
        <div class="trace-section"><div class="chat-tags-label">Tool calls (${calls.length}):</div>
          ${calls.map(c => {
            const failed = c.success === false || !!c.error;
            return `<div class="tool-call${failed ? " fail" : ""}">
              <div class="tool-call-head">
                <span class="tool-name">${esc(c.tool_name || "tool")}</span>
                <span class="chat-pill ${failed ? "bad" : "ok"}">${failed ? "failed" : "success"}</span>
                <span class="chat-meta-item">step ${esc(c.step_index ?? "—")}</span>
                <span class="chat-meta-item">${fmtMs(c.latency_ms)}</span>
              </div>
              ${c.error ? `<div class="trace-error">${errText(c.error)}</div>` : ""}
              ${jsonBlock("Input", c.tool_input)}${jsonBlock("Output", c.tool_output)}
            </div>`;
          }).join("")}</div>` : ""}
      ${jsonBlock("Steps", t.steps && t.steps.length ? t.steps : null)}
      ${jsonBlock("Reasoning", t.reasoning)}
      ${jsonBlock("Provider metadata", t.provider_metadata)}
    </div>`;
}

function renderTrace(tr, i) {
  return `
  <div class="session-card" id="trace-${i}">
    <div class="session-head" role="button" tabindex="0" aria-expanded="false" aria-controls="trace-body-${i}">
      <div class="session-head-top">
        <svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        <span class="session-id">${esc(tr.session_id)}</span>
      </div>
      <div class="session-meta">
        <span class="chat-meta-item">${ICON.calendar}${esc(tr.created_at)}</span>
        <span class="chat-meta-item">${ICON.messages}${tr.turn_count} turns</span>
        <span class="chat-meta-item">${ICON.tag}<span class="chat-pill version">${esc(tr.model || "—")}</span></span>
        <span class="chat-meta-item">Agent ${esc(tr.agent_id ?? "—")} · v${esc(tr.agent_version_id ?? "—")}</span>
        <span class="chat-meta-item">${fmtNum(tr.total_tokens)} tokens</span>
        <span class="chat-meta-item">${fmtMs(tr.total_latency_ms)}</span>
        <span class="chat-meta-item">${tr.tool_call_count} tool call${tr.tool_call_count === 1 ? "" : "s"}</span>
        ${tr.error_count ? `<span class="chat-pill bad">${tr.error_count} error${tr.error_count === 1 ? "" : "s"}</span>` : ""}
        ${tr.sandbox ? `<span class="chat-pill sandbox">sandbox</span>` : ""}
      </div>
    </div>
    <div class="session-body" id="trace-body-${i}">
      <div class="session-body-inner">
        <div class="chat-divider"></div>
        <div class="trace-kv">
          <span>Chat ID <b>${esc(tr.chat_id || "—")}</b></span>
          <span>Router <b>${esc(tr.router_version || "—")}</b></span>
          <span>Channel <b>${esc(tr.distribution_type || "—")}</b></span>
          <span>Provider <b>${esc(tr.provider || "—")}</b></span>
          <span>Updated <b>${esc(tr.updated_at)}</b></span>
        </div>
        ${jsonBlock("Channel & device metadata", tr.channel)}
        ${tr.turns.map(renderTurn).join("")}
      </div>
    </div>
  </div>`;
}

function bindSessionToggles(root) {
  root.querySelectorAll(".session-head").forEach(head => {
    const toggle = () => {
      const card = head.closest(".session-card");
      const open = card.classList.toggle("open");
      head.setAttribute("aria-expanded", String(open));
    };
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(); }
    });
  });
}

async function loadTraces(org, session) {
  const results = $("traces-results");
  const stats = $("traces-stats");
  setLoading($("chats-submit"), true);
  stats.hidden = true;
  results.innerHTML = skeleton(4);
  try {
    const data = await api(`/api/chats/traces?organization_id=${encodeURIComponent(org)}&session_id=${encodeURIComponent(session)}&env=${chatsEnv}`);
    const all = data.traces;
    stats.innerHTML =
      statCard("Traces", data.total_traces) +
      statCard("Tool calls", all.reduce((n, t) => n + t.tool_call_count, 0), "stat-info") +
      statCard("Total tokens", fmtNum(all.reduce((n, t) => n + t.total_tokens, 0)), "stat-success") +
      statCard("Traces with errors", all.filter(t => t.error_count).length, all.some(t => t.error_count) ? "stat-danger" : "");
    stats.hidden = false;
    if (!all.length) {
      results.innerHTML = stateBox("No traces found",
        `Organization ${esc(org)} has no matching traces in ${chatsEnv.toUpperCase()}${session ? " for that session ID" : ""}.` +
        (data.source ? ` [queried ${esc(data.source.database)}.${esc(data.source.collection)}: ${data.source.collection_total} docs total, ${data.source.org_total} for this org]` : ""));
      return;
    }
    const note = data.total_traces > data.shown
      ? `<p class="hint" style="color:var(--text-faint);font-size:13px;margin:0 0 10px">Showing the latest ${data.shown} of ${data.total_traces} traces. Filter by Session ID to narrow down.</p>` : "";
    results.innerHTML = note + all.map(renderTrace).join("");
    bindSessionToggles(results);
  } catch (err) {
    stats.hidden = true;
    results.innerHTML = stateBox("Could not load traces", err.message, true);
  } finally {
    setLoading($("chats-submit"), false);
  }
}

$("chats-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const org = $("chats-org").value.trim();
  const session = $("chats-session").value.trim();
  if (chatsTab === "traces") return loadTraces(org, session);
  const results = $("chats-results");
  const stats = $("chats-stats");
  setLoading($("chats-submit"), true);
  stats.hidden = true;
  results.innerHTML = skeleton(4);
  try {
    const data = await api(`/api/chats/sessions?organization_id=${encodeURIComponent(org)}&session_id=${encodeURIComponent(session)}&env=${chatsEnv}`);
    const sc = data.sentiment_counts || {};
    stats.innerHTML =
      statCard("Sessions", data.total_sessions) +
      statCard("Positive", sc.Positive || 0, "stat-success") +
      statCard("Neutral", sc.Neutral || 0, "stat-info") +
      statCard("Negative", sc.Negative || 0, "stat-danger");
    stats.hidden = false;

    if (!data.sessions.length) {
      results.innerHTML = stateBox("No sessions found",
        `Organization ${esc(org)} has no matching chat sessions in ${chatsEnv.toUpperCase()}${session ? " for that session ID" : ""}.`);
      return;
    }
    results.innerHTML = data.sessions.map((s, i) => {
      const sentiment = sentimentInfo(s.sentiment);
      return `
      <div class="session-card" id="sess-${i}">
        <div class="session-head" role="button" tabindex="0" aria-expanded="false" aria-controls="sess-body-${i}">
          <div class="session-head-top">
            <svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
            <span class="session-id">${esc(s.session_id)}</span>
          </div>
          <div class="session-meta">
            <span class="chat-meta-item">${ICON.calendar}${esc(s.created_at)}</span>
            <span class="chat-meta-item">${ICON.messages}${s.message_count} messages</span>
            <span class="chat-meta-item">${ICON.pin}<span class="chat-pill category">${esc(s.category)}</span></span>
            <span class="chat-meta-item">${sentiment.emoji}<span class="chat-pill sentiment ${sentiment.cls}">${esc(s.sentiment)}</span></span>
            <span class="chat-meta-item">${ICON.tag}<span class="chat-pill version">${esc(s.agent_version)}</span></span>
          </div>
        </div>
        <div class="session-body" id="sess-body-${i}">
        <div class="session-body-inner">
          <div class="chat-divider"></div>
          ${s.messages.map(m => `
            <div class="msg ${m.role}">
              <span class="msg-avatar" aria-hidden="true">${m.role === "user"
                ? `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`
                : `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" x2="8" y1="16" y2="16"/><line x1="16" x2="16" y1="16" y2="16"/></svg>`}</span>
              <div class="msg-body">
                <div class="msg-role-line">
                  <span class="msg-role">${m.role === "user" ? "User" : "Assistant"}</span>
                </div>
                <div class="msg-content">${m.role === "assistant" ? renderMarkdown(m.content) : `<p>${esc(m.content)}</p>`}</div>
                <div class="msg-ts">${esc(m.timestamp)}</div>
              </div>
            </div>
            ${m.role === "user" && m.source_page && m.source_page !== "N/A" ? `
              <div class="chat-source-row">${ICON.pin}<span>Source Page:</span><span class="chat-source-badge">${esc(m.source_page)}</span></div>` : ""}
            ${m.role === "assistant" && (m.queries || []).length ? `
              <div class="chat-tags-section">
                <div class="chat-tags-label">${ICON.search} Queries:</div>
                <div class="chat-tags-grid">${(m.queries || []).map(q => `<span class="chat-tag query">${esc(q)}</span>`).join("")}</div>
              </div>` : ""}
            ${m.role === "assistant" && (m.files_searched || []).length ? `
              <div class="chat-tags-section">
                <div class="chat-tags-label">${ICON.files} Files Searched:</div>
                <div class="chat-tags-grid">${(m.files_searched || []).map(f => `<span class="chat-tag file">${esc(formatFileTag(f))}</span>`).join("")}</div>
              </div>` : ""}
          `).join("")}
        </div>
        </div>
      </div>`;
    }).join("");

    results.querySelectorAll(".session-head").forEach(head => {
      const toggle = () => {
        const card = head.closest(".session-card");
        const open = card.classList.toggle("open");
        head.setAttribute("aria-expanded", String(open));
      };
      head.addEventListener("click", toggle);
      head.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(); }
      });
    });
  } catch (err) {
    stats.hidden = true;
    results.innerHTML = stateBox("Could not load sessions", err.message, true);
  } finally {
    setLoading($("chats-submit"), false);
  }
});

/* ====================================================== Tickets Automation */
let taRows = [];
let taEnv = "prod";

const TA_ENV_HINTS = {
  prod: "Prod reads admin-note tickets from Jira. Dev / QA / UAT read notes from that environment's MongoDB by date.",
  other: "Reads chat notes from the {env} MongoDB. Filter by Organization ID, Agent ID and/or dates (names are stored only in Jira).",
};

document.querySelectorAll("#ta-env button").forEach(btn => {
  btn.addEventListener("click", () => {
    taEnv = btn.dataset.env;
    document.querySelectorAll("#ta-env button").forEach(b => {
      const on = b === btn;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", on);
    });
    const mongo = taEnv !== "prod";
    $("ta-org-name").disabled = mongo;
    if (mongo) $("ta-org-name").value = "";
    $("ta-org-name").placeholder = mongo ? "Prod only" : "e.g. National Fitness";
    $("ta-agent-label").firstChild.textContent = mongo ? "Agent ID " : "Agent name ";
    $("ta-agent").placeholder = mongo ? "e.g. 60" : "e.g. HARPER";
    $("ta-env-hint").textContent = taEnv === "prod" ? TA_ENV_HINTS.prod : TA_ENV_HINTS.other.replace("{env}", taEnv.toUpperCase());
  });
});

function taPayload() {
  return JSON.stringify({
    env: taEnv,
    org_id: $("ta-org").value.trim(),
    org_name: $("ta-org-name").value.trim(),
    agent_name: $("ta-agent").value.trim(),
    date_from: $("ta-from").value || null,
    date_to: $("ta-to").value || null,
  });
}

$("ta-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const results = $("ta-results");
  const stats = $("ta-stats");
  if (!$("ta-org").value.trim() && !$("ta-org-name").value.trim() && !$("ta-agent").value.trim()
      && !$("ta-from").value && !$("ta-to").value) {
    toast("Provide an Organization ID, Organization name, Agent name, or a date range", "error");
    return;
  }
  setLoading($("ta-submit"), true);
  $("ta-download").disabled = true;
  $("ta-sharepoint").disabled = true;
  $("ta-copy-panel").hidden = true;
  stats.hidden = true;
  results.innerHTML = skeleton(6);
  try {
    const data = await api("/api/ticket-automation/process", { method: "POST", body: taPayload() });
    taRows = data.rows;
    stats.innerHTML =
      statCard(data.source === "mongodb" ? "Sessions with notes" : "Fetched from Jira", data.fetched) +
      statCard("Matched", data.matched, "stat-info") +
      statCard("Sessions resolved", data.resolved, "stat-success") +
      statCard("Unresolved", data.unresolved, data.unresolved ? "stat-warning" : "");
    stats.hidden = false;

    if (!data.rows.length) {
      let filterDesc = "the selected dates";
      if (data.org_id) filterDesc = `Organization ID ${esc(data.org_id)}`;
      else if (data.org_name) filterDesc = `Organization ${esc(data.org_name)}`;
      else if (data.agent_name) filterDesc = `Agent ${esc(data.agent_name)}`;
      if (taEnv !== "prod") filterDesc = `${taEnv.toUpperCase()}: ${filterDesc}`;
      results.innerHTML = stateBox("No tickets matched",
        `No admin-note tickets found for ${filterDesc} in the selected range.`);
      return;
    }
    $("ta-download").disabled = false;
    $("ta-sharepoint").disabled = false;
    $("ta-copy-panel").hidden = false;
    const orgHeader = data.org_name || data.org_id;
    results.innerHTML = `${orgHeader ? `<h3 class="table-org-header">Organization: ${esc(orgHeader)}</h3>` : ""}
      <div class="table-wrap"><table>
      <thead><tr><th>Ticket</th><th>Status</th><th>Created</th><th>Session URL</th><th>Note</th><th></th></tr></thead>
      <tbody>${data.rows.map((r, i) => `<tr>
        <td class="mono">${esc(r.ticket_id)}</td>
        <td><span class="badge">${esc(r.status || "—")}</span></td>
        <td class="mono">${esc(r.created || "—")}</td>
        <td>${r.session_url
          ? `<a href="${esc(r.session_url)}" target="_blank" rel="noopener">Open chat log</a>`
          : `<span class="badge badge-warning">Not found</span>`}</td>
        <td class="note-cell">${esc(r.note || "—")}</td>
        <td><button class="btn btn-secondary" style="min-height:36px;padding:0 12px" data-copy="${i}" title="Copy ticket | note">Copy</button></td>
      </tr>`).join("")}</tbody></table></div>`;

    results.querySelectorAll("[data-copy]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const r = taRows[Number(btn.dataset.copy)];
        await navigator.clipboard.writeText(`${r.ticket_id} | ${r.note}`);
        toast(`Copied ${r.ticket_id}`, "success");
      });
    });
  } catch (err) {
    stats.hidden = true;
    results.innerHTML = stateBox("Export failed", err.message, true);
  } finally {
    setLoading($("ta-submit"), false);
  }
});

$("ta-copy-all").addEventListener("click", async () => {
  if (!taRows.length) return;
  await navigator.clipboard.writeText(taRows.map(r => `${r.ticket_id} | ${r.note}`).join("\n"));
  toast(`Copied ${taRows.length} rows to clipboard`, "success");
});

$("ta-download").addEventListener("click", async () => {
  const btn = $("ta-download");
  setLoading(btn, true);
  try {
    const resp = await fetch("/api/ticket-automation/download", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: taPayload(),
    });
    if (!resp.ok) {
      let detail = `HTTP ${resp.status}`;
      try { detail = (await resp.json()).detail || detail; } catch { /* not json */ }
      throw new Error(detail);
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    let label = $("ta-org").value.trim() || $("ta-org-name").value.trim() || $("ta-agent").value.trim()
      || `${$("ta-from").value || "start"}_to_${$("ta-to").value || "today"}`;
    if (taEnv !== "prod") label = `${taEnv}_${label}`;
    a.download = `${label}_sessions.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Excel downloaded", "success");
  } catch (err) {
    toast(`Download failed: ${err.message}`, "error");
  } finally {
    setLoading(btn, false);
  }
});

$("ta-sharepoint").addEventListener("click", async () => {
  const btn = $("ta-sharepoint");
  setLoading(btn, true);
  try {
    const data = await api("/api/ticket-automation/sharepoint", { method: "POST", body: taPayload() });
    toast(`Added ${data.added} new ticket${data.added === 1 ? "" : "s"} to SharePoint (${data.skipped_duplicates} already present)`, "success");
  } catch (err) {
    toast(`SharePoint update failed: ${err.message}`, "error");
  } finally {
    setLoading(btn, false);
  }
});

/* ============================================================= OSD -> IMAP */
(() => {
  const today = new Date().toISOString().slice(0, 10);
  const dateInput = $("osd-date");
  dateInput.max = today;
  if (!dateInput.value) dateInput.value = today;
  dateInput.addEventListener("wheel", (ev) => ev.preventDefault(), { passive: false });
})();

$("osd-dry").addEventListener("change", () => {
  $("osd-submit-label").textContent = $("osd-dry").checked ? "Preview copy" : "Copy tickets";
});

function osdList(items, cols) {
  return `<div class="table-wrap"><table>
    <thead><tr>${cols.map(c => `<th>${esc(c.label)}</th>`).join("")}</tr></thead>
    <tbody>${items.map(it => `<tr>${cols.map(c =>
      `<td class="${c.mono ? "mono" : c.wrap ? "note-cell" : ""}">${c.render ? c.render(it) : esc(it[c.key] ?? "—")}</td>`
    ).join("")}</tr>`).join("")}</tbody></table></div>`;
}

$("osd-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const dry = $("osd-dry").checked;
  if (!dry && !window.confirm("This will create real tickets in the target project. Continue?")) return;
  const results = $("osd-results");
  const stats = $("osd-stats");
  setLoading($("osd-submit"), true);
  stats.hidden = true;
  results.innerHTML = skeleton(4);
  try {
    const data = await api("/api/osd-imap/copy", {
      method: "POST",
      body: JSON.stringify({
        date: $("osd-date").value,
        dry_run: dry,
        ticket_numbers: $("osd-tickets").value.trim(),
      }),
    });
    const createdCount = dry ? data.would_create.length : data.created.length;
    stats.innerHTML =
      statCard(`Found in ${data.source_project}`, data.source_count) +
      statCard(dry ? "Would create" : "Created", createdCount, "stat-success") +
      statCard("Skipped (duplicate)", data.skipped.length, "stat-warning") +
      statCard("Errors", data.errors.length, data.errors.length ? "stat-danger" : "");
    stats.hidden = false;

    let html = "";
    if (data.not_found && data.not_found.length) {
      html += `<div class="result-section"><h3><span class="badge badge-warning">Not found</span> Not in ${esc(data.source_project)} on ${esc(data.date)}</h3>` +
        osdList(data.not_found.map(key => ({ key })), [
          { key: "key", label: "Ticket", mono: true },
        ]) + `</div>`;
    }
    if (dry && data.would_create.length) {
      html += `<div class="result-section"><h3><span class="badge badge-info">Dry run</span> Would be copied to ${esc(data.target_project)} (status: ${esc(data.target_status)})</h3>` +
        osdList(data.would_create, [
          { key: "key", label: "Source", mono: true },
          { key: "summary", label: "Summary", wrap: true },
        ]) + `</div>`;
    }
    if (!dry && data.created.length) {
      html += `<div class="result-section"><h3><span class="badge badge-success">Created</span> New tickets in ${esc(data.target_project)}</h3>` +
        osdList(data.created, [
          { key: "source_key", label: "Source", mono: true },
          { key: "new_key", label: "New ticket", mono: true },
          { key: "summary", label: "Summary", wrap: true },
        ]) + `</div>`;
    }
    if (data.skipped.length) {
      html += `<div class="result-section"><h3><span class="badge badge-warning">Skipped</span> Already exist in ${esc(data.target_project)}</h3>` +
        osdList(data.skipped, [
          { key: "key", label: "Source", mono: true },
          { key: "summary", label: "Summary", wrap: true },
        ]) + `</div>`;
    }
    if (data.errors.length) {
      html += `<div class="result-section"><h3><span class="badge badge-danger">Errors</span></h3>` +
        osdList(data.errors, [
          { key: "key", label: "Source", mono: true },
          { key: "summary", label: "Summary", wrap: true },
          { key: "error", label: "Error", wrap: true },
        ]) + `</div>`;
    }
    if (!html) html = stateBox("Nothing to copy", `No "Admin Note Created" tickets were created in ${esc(data.source_project)} on ${esc(data.date)}.`);
    results.innerHTML = html;
    toast(dry ? "Dry run complete — nothing was created" : `Copy complete: ${createdCount} created`, data.errors.length ? "error" : "success");
  } catch (err) {
    stats.hidden = true;
    results.innerHTML = stateBox("Copy failed", err.message, true);
  } finally {
    setLoading($("osd-submit"), false);
    $("osd-submit-label").textContent = $("osd-dry").checked ? "Preview copy" : "Copy tickets";
  }
});

/* ============================================================ Close Tickets */
let ctTickets = [];

function ctSelectedKeys() {
  return [...document.querySelectorAll("#ct-results .select-col input:checked")].map(cb => cb.value);
}

function ctUpdateToolbar() {
  const n = ctSelectedKeys().length;
  $("ct-selection-count").textContent = `${n} of ${ctTickets.length} selected`;
  $("ct-close-btn").disabled = n === 0;
}

$("ct-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pattern = $("ct-pattern").value.trim();
  const results = $("ct-results");
  setLoading($("ct-submit"), true);
  $("ct-toolbar").hidden = true;
  results.innerHTML = skeleton(6);
  try {
    const data = await api("/api/close-tickets/find", { method: "POST", body: JSON.stringify({ pattern }) });
    ctTickets = data.tickets;
    if (!ctTickets.length) {
      results.innerHTML = stateBox("No open tickets matched", `Nothing open matches "${pattern}".`);
      return;
    }
    $("ct-toolbar").hidden = false;
    results.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th class="select-col"><span class="sr-only">Select</span></th><th>Ticket</th><th>Summary</th><th>Result</th></tr></thead>
      <tbody>${ctTickets.map(t => `<tr data-key="${esc(t.key)}">
        <td class="select-col"><input type="checkbox" value="${esc(t.key)}" checked aria-label="Select ${esc(t.key)}"></td>
        <td class="mono">${esc(t.key)}</td>
        <td class="note-cell">${esc(t.summary)}</td>
        <td class="ct-result">—</td>
      </tr>`).join("")}</tbody></table></div>`;
    results.querySelectorAll(".select-col input").forEach(cb => cb.addEventListener("change", ctUpdateToolbar));
    ctUpdateToolbar();
  } catch (err) {
    results.innerHTML = stateBox("Search failed", err.message, true);
  } finally {
    setLoading($("ct-submit"), false);
  }
});

$("ct-select-all").addEventListener("click", () => {
  document.querySelectorAll("#ct-results .select-col input").forEach(cb => cb.checked = true);
  ctUpdateToolbar();
});
$("ct-select-none").addEventListener("click", () => {
  document.querySelectorAll("#ct-results .select-col input").forEach(cb => cb.checked = false);
  ctUpdateToolbar();
});

/* Confirm modal */
function confirmDialog(message) {
  return new Promise(resolve => {
    $("confirm-msg").textContent = message;
    $("confirm-backdrop").classList.add("open");
    const done = (val) => {
      $("confirm-backdrop").classList.remove("open");
      $("confirm-ok").onclick = $("confirm-cancel").onclick = null;
      document.onkeydown = null;
      resolve(val);
    };
    $("confirm-ok").onclick = () => done(true);
    $("confirm-cancel").onclick = () => done(false);
    document.onkeydown = (ev) => { if (ev.key === "Escape") done(false); };
    $("confirm-cancel").focus();
  });
}

const CT_STATUS_BADGE = {
  closed: `<span class="badge badge-success">Closed</span>`,
  already_closed: `<span class="badge badge-warning">Already closed</span>`,
  permission_denied: `<span class="badge badge-danger">Permission denied</span>`,
  error: `<span class="badge badge-danger">Error</span>`,
};

$("ct-close-btn").addEventListener("click", async () => {
  const keys = ctSelectedKeys();
  if (!keys.length) return;
  const ok = await confirmDialog(
    `You are about to close ${keys.length} ticket(s) in Jira. This transitions them to Done and is not easily undone.`);
  if (!ok) return;

  const btn = $("ct-close-btn");
  setLoading(btn, true);
  try {
    const workers = Number($("ct-workers").value) || 50;
    const data = await api("/api/close-tickets/close", {
      method: "POST",
      body: JSON.stringify({ keys, workers }),
    });
    data.results.forEach(r => {
      const row = document.querySelector(`#ct-results tr[data-key="${CSS.escape(r.key)}"]`);
      if (row) {
        row.querySelector(".ct-result").innerHTML =
          (CT_STATUS_BADGE[r.status] || esc(r.status)) + (r.detail ? ` <span class="mono" style="font-size:12px">${esc(r.detail)}</span>` : "");
        row.querySelector(".select-col input").checked = false;
      }
    });
    ctUpdateToolbar();
    const c = data.counts;
    toast(`Done: ${c.closed || 0} closed, ${c.already_closed || 0} already closed, ${(c.permission_denied || 0) + (c.error || 0)} failed`,
      (c.permission_denied || c.error) ? "error" : "success");
  } catch (err) {
    toast(`Bulk close failed: ${err.message}`, "error");
  } finally {
    setLoading(btn, false);
    ctUpdateToolbar();
  }
});


/* ========================================================== Comment on Tix */
let cmMode = "internal";

const CM_MODE_META = {
  internal: { label: "Add internal note", hint: "Internal notes are visible to agents only." },
  reply: { label: "Reply to customer", hint: "Replies are public and visible to the customer." },
};

const CM_SEND_ICON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`;

const CM_STATUS_BADGE = {
  commented: `<span class="badge badge-success">Commented</span>`,
  not_found: `<span class="badge badge-warning">Not found</span>`,
  invalid: `<span class="badge badge-warning">Invalid key</span>`,
  permission_denied: `<span class="badge badge-danger">Permission denied</span>`,
  error: `<span class="badge badge-danger">Error</span>`,
};

$("cm-mode").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-mode]");
  if (!btn) return;
  cmMode = btn.dataset.mode;
  $("cm-mode").querySelectorAll("button").forEach(b => {
    const on = b === btn;
    b.classList.toggle("active", on);
    b.setAttribute("aria-checked", on ? "true" : "false");
  });
  $("cm-submit-label").textContent = CM_MODE_META[cmMode].label;
  $("cm-mode-hint").textContent = CM_MODE_META[cmMode].hint;
});

$("cm-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const tickets = $("cm-tickets").value.trim();
  const comment = $("cm-comment").value.trim();
  if (!tickets || !comment) return;
  const count = new Set(tickets.split(/[,\s]+/).filter(Boolean).map(t => t.toUpperCase())).size;
  const ok = await confirmDialog(
    `You are about to post this comment as ${cmMode === "reply" ? "a PUBLIC reply to the customer" : "an internal note"} on ${count} ticket(s).`);
  if (!ok) return;

  const results = $("cm-results");
  const stats = $("cm-stats");
  setLoading($("cm-submit"), true);
  stats.hidden = true;
  results.innerHTML = skeleton(4);
  try {
    const data = await api("/api/comment-tickets/comment", {
      method: "POST",
      body: JSON.stringify({ ticket_numbers: tickets, comment, mode: cmMode }),
    });
    const c = data.counts;
    const failed = data.total - (c.commented || 0);
    stats.innerHTML =
      statCard("Tickets", data.total) +
      statCard("Commented", c.commented || 0, "stat-success") +
      statCard("Failed", failed, failed ? "stat-danger" : "");
    stats.hidden = false;
    results.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Ticket</th><th>Result</th></tr></thead>
      <tbody>${data.results.map(r => `<tr>
        <td class="mono">${esc(r.key)}</td>
        <td>${CM_STATUS_BADGE[r.status] || esc(r.status)}${r.detail ? ` <span class="mono" style="font-size:12px">${esc(r.detail)}</span>` : ""}</td>
      </tr>`).join("")}</tbody></table></div>`;
    if (!failed) $("cm-comment").value = "";
    toast(`${c.commented || 0} of ${data.total} commented`, failed ? "error" : "success");
  } catch (err) {
    stats.hidden = true;
    results.innerHTML = stateBox("Comment failed", err.message, true);
  } finally {
    setLoading($("cm-submit"), false,
      `${CM_SEND_ICON}<span id="cm-submit-label">${CM_MODE_META[cmMode].label}</span>`);
  }
});

/* =============================================================== S3 Dumps */
let s3Env = "prod";
let s3Query = null; // env + IDs behind the results currently on screen (used by "Download all")

const S3_DL_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`;

function formatBytes(n) {
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
  return `${(n / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${units[i]}`;
}

document.querySelectorAll("#s3-env button").forEach(btn => {
  btn.addEventListener("click", () => {
    s3Env = btn.dataset.env;
    document.querySelectorAll("#s3-env button").forEach(b => {
      const on = b === btn;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", on);
    });
    // results belong to the previous environment
    $("s3-results").innerHTML = "";
    $("s3-stats").hidden = true;
  });
});

$("s3-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const results = $("s3-results");
  const stats = $("s3-stats");
  const env = s3Env;
  setLoading($("s3-submit"), true);
  stats.hidden = true;
  results.innerHTML = skeleton(6);
  try {
    const agentId = $("s3-agent-id").value.trim();
    const versionId = $("s3-agent-version-id").value.trim();
    if (!agentId || !versionId) {
      results.innerHTML = stateBox("Agent ID and version ID required", "Enter both the agent ID and the agent version ID.", true);
      return;
    }
    const data = await api(
      `/api/s3-dumps/list?env=${env}&agent_id=${encodeURIComponent(agentId)}&agent_version_id=${encodeURIComponent(versionId)}`);
    if (env !== s3Env) return; // user switched environment while loading
    stats.innerHTML =
      statCard("Environment", env.toUpperCase()) +
      statCard("Files", data.total) +
      statCard("Bucket", data.bucket, "stat-text") +
      statCard("Prefix", data.prefix || "(root)", "stat-text");
    stats.hidden = false;
    if (!data.files.length) {
      results.innerHTML = stateBox("No files found", "No dump matches this agent ID and agent version ID in this environment.");
      return;
    }
    s3Query = { env, agentId, versionId };
    results.innerHTML = `<div style="display:flex;justify-content:flex-end;margin-bottom:12px">
        <button class="btn btn-primary" type="button" id="s3-dl-all">${S3_DL_ICON} Download all (${data.total} files, ${formatBytes(data.total_size)})</button>
      </div>
      <div class="table-wrap"><table>
      <thead><tr><th>File</th><th>Size</th><th>Last modified</th><th></th></tr></thead>
      <tbody>${data.files.map(f => `<tr>
        <td class="mono">${esc(f.name)}</td>
        <td>${formatBytes(f.size)}</td>
        <td>${esc(new Date(f.last_modified).toLocaleString())}</td>
        <td><button class="btn btn-secondary s3-dl" type="button" data-key="${esc(f.key)}">${S3_DL_ICON} Download</button></td>
      </tr>`).join("")}</tbody></table></div>`;
  } catch (err) {
    stats.hidden = true;
    results.innerHTML = stateBox("Could not list dumps", err.message, true);
  } finally {
    setLoading($("s3-submit"), false);
  }
});

/* ---- Custom scraper output on EC2 ---- */
const scraperSelect = $("s3-scraper-select");
const scraperLatestBtn = $("s3-scraper-latest");
const scraperRuns = $("s3-scraper-runs");

async function loadScraperList() {
  try {
    const data = await api("/api/s3-dumps/scrapers");
    scraperSelect.innerHTML = `<option value="">Select a scraper...</option>` +
      data.scrapers.map(s => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join("");
  } catch (err) {
    scraperSelect.innerHTML = `<option value="">Could not load scrapers</option>`;
  }
}
loadScraperList();

async function downloadScraperZip(btn, folder) {
  const scraper = scraperSelect.value;
  if (!scraper) return;
  setLoading(btn, true);
  toast(`Pulling ${folder || "latest run"} from ${s3Env.toUpperCase()} EC2, this can take a moment...`, "info");
  try {
    const res = await fetch(`/api/s3-dumps/scraper-download?env=${s3Env}&scraper=${encodeURIComponent(scraper)}` +
      `&folder=${encodeURIComponent(folder || "")}`);
    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try { msg = (await res.json()).detail || msg; } catch (_) { /* non-JSON error body */ }
      throw new Error(msg);
    }
    const m = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") || "");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = m ? m[1] : "scraper_run.zip";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast(`Download started: ${a.download}`, "success");
  } catch (err) {
    toast(`Scraper download failed: ${err.message}`, "error");
  } finally {
    setLoading(btn, false);
  }
}

async function loadScraperRuns() {
  const scraper = scraperSelect.value;
  const env = s3Env;
  scraperLatestBtn.disabled = !scraper;
  if (!scraper) { scraperRuns.innerHTML = ""; return; }
  scraperRuns.innerHTML = skeleton(3);
  try {
    const data = await api(`/api/s3-dumps/scraper-runs?env=${env}&scraper=${encodeURIComponent(scraper)}`);
    if (env !== s3Env || scraper !== scraperSelect.value) return; // selection changed while loading
    if (!data.runs.length) {
      scraperRuns.innerHTML = stateBox("No runs yet", "This scraper has no output folders on the server.");
      return;
    }
    scraperRuns.innerHTML = `<div class="table-wrap"><table>
      <thead><tr><th>Run folder</th><th>Last modified</th><th></th></tr></thead>
      <tbody>${data.runs.map(r => `<tr>
        <td class="mono">${esc(r.name)}${r.latest ? ` <span class="badge">latest</span>` : ""}</td>
        <td>${esc(new Date(r.modified).toLocaleString())}</td>
        <td><button class="btn btn-secondary s3-scraper-dl" type="button" data-folder="${esc(r.name)}">${S3_DL_ICON} Download</button></td>
      </tr>`).join("")}</tbody></table></div>`;
  } catch (err) {
    scraperRuns.innerHTML = stateBox("Could not list runs", err.message, true);
  }
}

scraperSelect.addEventListener("change", loadScraperRuns);
scraperLatestBtn.addEventListener("click", () => downloadScraperZip(scraperLatestBtn, ""));
scraperRuns.addEventListener("click", (e) => {
  const btn = e.target.closest("button.s3-scraper-dl");
  if (btn) downloadScraperZip(btn, btn.dataset.folder);
});
// runs belong to the environment they were loaded from
document.querySelectorAll("#s3-env button").forEach(b => b.addEventListener("click", () => {
  if (scraperSelect.value) loadScraperRuns();
}));

$("s3-results").addEventListener("click", async (e) => {
  const allBtn = e.target.closest("#s3-dl-all");
  if (allBtn && s3Query) {
    setLoading(allBtn, true);
    toast("Preparing zip, this can take a moment...", "info");
    try {
      const { env, agentId, versionId } = s3Query;
      const res = await fetch(
        `/api/s3-dumps/zip?env=${env}&agent_id=${encodeURIComponent(agentId)}&agent_version_id=${encodeURIComponent(versionId)}`);
      if (!res.ok) {
        let msg = `Request failed (${res.status})`;
        try { msg = (await res.json()).detail || msg; } catch (_) { /* non-JSON error body */ }
        throw new Error(msg);
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${agentId}_${versionId}_clean_files.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast("Download started: all files (zip)", "success");
    } catch (err) {
      toast(`Download all failed: ${err.message}`, "error");
    } finally {
      setLoading(allBtn, false);
    }
    return;
  }
  const btn = e.target.closest("button.s3-dl");
  if (!btn) return;
  setLoading(btn, true);
  try {
    const data = await api(`/api/s3-dumps/link?env=${s3Env}&key=${encodeURIComponent(btn.dataset.key)}`);
    const a = document.createElement("a");
    a.href = data.url;
    a.download = data.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast(`Download started: ${data.filename}`, "success");
  } catch (err) {
    toast(`Download failed: ${err.message}`, "error");
  } finally {
    setLoading(btn, false);
  }
});
