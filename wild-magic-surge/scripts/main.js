import { SURGE_TABLE } from "./surge-table.js";

const MODULE_ID = "wild-magic-surge";

// Same flag the original macros used, so existing surge pools carry over.
const FLAG_SCOPE = "world";
const FLAG_KEY = "wildMagicSurgeCounter";

const LOG_JOURNAL_NAME = "Wild Magic Surge Log";
const LOG_TEMPLATE = `
<p>Every Wild Magic Surge, logged automatically by the Wild Magic Surge Tracker.</p>
<table>
  <thead>
    <tr><th>Date</th><th>Row</th><th>Severity</th><th>Effect</th></tr>
  </thead>
  <tbody>
  </tbody>
</table>`;

// =============================================================
// Settings
// =============================================================

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "actorNames", {
    name: "Wild Magic characters",
    hint: "Exact actor names, separated by commas (for example: Fezzini The Magnificent). Spells cast by these actors trigger a surge check.",
    scope: "world",
    config: true,
    type: String,
    default: ""
  });

  game.settings.register(MODULE_ID, "autoReset", {
    name: "Reset surge pool on long rest",
    hint: "When a Wild Magic character finishes a long rest, their surge pool drops back to 1 automatically.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, "surgeLog", {
    name: "Keep a surge log",
    hint: `Record every surge in a journal named "${LOG_JOURNAL_NAME}", with one page per character. The GM must be logged in for entries to be written. The journal is GM-only unless you change its ownership.`,
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });
});

Hooks.once("ready", () => {
  game.modules.get(MODULE_ID).api = { getPool, setPool, reset, editPool, isWildMagicActor };

  if (game.user.isGM && !wildMagicNames().length) {
    ui.notifications.warn("Wild Magic Surge | No characters set. Add them in Game Settings → Configure Settings → Wild Magic Surge Tracker.");
  }
});

// =============================================================
// Helpers
// =============================================================

function wildMagicNames() {
  return game.settings.get(MODULE_ID, "actorNames")
    .split(",")
    .map(name => name.trim().toLowerCase())
    .filter(Boolean);
}

function isWildMagicActor(actor) {
  return !!actor && wildMagicNames().includes(actor.name.trim().toLowerCase());
}

function getPool(actor) {
  return actor.getFlag(FLAG_SCOPE, FLAG_KEY) ?? 1;
}

async function setPool(actor, value) {
  return actor.setFlag(FLAG_SCOPE, FLAG_KEY, value);
}

function resolveActor(actorOrName) {
  if (typeof actorOrName === "string") return game.actors.getName(actorOrName);
  return actorOrName;
}

function actorFromUuid(uuid) {
  const lookup = foundry.utils?.fromUuidSync ?? globalThis.fromUuidSync;
  return uuid ? lookup(uuid) : null;
}

function severityFor(d20) {
  if (d20 <= 3) return { column: 0, label: "Extreme", cssClass: "wms-extreme" };
  if (d20 <= 14) return { column: 1, label: "Moderate", cssClass: "wms-moderate" };
  return { column: 2, label: "Nuisance", cssClass: "wms-nuisance" };
}

function makeButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    try {
      await onClick(button);
    } catch (err) {
      console.error("Wild Magic Surge |", err);
      ui.notifications.error("Wild Magic Surge | Something went wrong. Check the console (F12) for details.");
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  });
  return button;
}

// =============================================================
// 1. A Wild Magic character casts a spell → post a prompt card.
//    This hook runs on the caster's own screen.
// =============================================================

Hooks.on("dnd5e.preUseActivity", (activity) => {
  const actor = activity.actor;
  if (activity.item?.type !== "spell" || !isWildMagicActor(actor)) return;
  postPrompt(actor);
});

async function postPrompt(actor) {
  const pool = getPool(actor);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wms-card wms-check wms-center">
        <h3>🌀 Wild Magic Surge Check</h3>
        <p><strong>${actor.name}</strong> | Surge pool: <strong>${pool}</strong>, surge on ${pool} or lower</p>
        <div class="wms-button-slot"></div>
      </div>`,
    flags: { [MODULE_ID]: { type: "prompt", actorUuid: actor.uuid } }
  });
}

// =============================================================
// 2. Rendering: every screen renders the cards. Buttons are added
//    at render time (so chat cleanup can't strip them) and only for
//    the people allowed to use them.
// =============================================================

const resolving = new Set();

Hooks.on("renderChatMessageHTML", (message, html) => {
  const data = message.flags?.[MODULE_ID];
  if (!data) return;
  const actor = actorFromUuid(data.actorUuid);

  if (data.type === "prompt") renderPromptButton(message, html, actor);
  if (data.type === "surge" && data.rerolled) markRerolled(html);
  if (game.user.isGM && actor) renderGmControls(message, html, data, actor);
});

function renderPromptButton(message, html, actor) {
  const slot = html.querySelector(".wms-button-slot");
  if (!slot) return;

  if (!actor?.isOwner) {
    slot.textContent = "Waiting for the caster to roll…";
    return;
  }

  const button = makeButton("🎲 Roll d20!", "wms-roll", async (btn) => {
    if (resolving.has(message.id)) return;
    resolving.add(message.id);
    btn.textContent = "⏳ Rolling…";
    try {
      await resolvePrompt(message, actor);
    } catch (err) {
      btn.textContent = "🎲 Roll d20!";
      throw err;
    } finally {
      resolving.delete(message.id);
    }
  });
  slot.replaceChildren(button);
}

function markRerolled(html) {
  const card = html.querySelector(".wms-card");
  if (!card || card.querySelector(".wms-rerolled-note")) return;
  card.classList.add("wms-rerolled");
  const note = document.createElement("p");
  note.className = "wms-rerolled-note";
  note.textContent = "↩ Rerolled by the GM. See the newer surge below.";
  card.prepend(note);
}

function renderGmControls(message, html, data, actor) {
  const card = html.querySelector(".wms-card");
  if (!card || card.querySelector(".wms-gm-controls")) return;

  const controls = document.createElement("div");
  controls.className = "wms-gm-controls";

  const label = document.createElement("span");
  label.className = "wms-gm-label";
  label.textContent = "GM";
  controls.append(label);

  controls.append(makeButton("✏️ Edit Pool", "wms-gm-btn", () => editPool(actor)));

  if (data.type === "surge" && !data.rerolled) {
    controls.append(makeButton("🔁 Reroll Surge", "wms-gm-btn", () => rerollSurge(message, actor)));
  }

  card.append(controls);
}

// =============================================================
// 3. Resolve: roll the d20, then surge or grow the pool.
//    Uses the pool at roll time, so a GM edit made after the
//    prompt appeared still counts.
// =============================================================

async function resolvePrompt(message, actor) {
  const speaker = ChatMessage.getSpeaker({ actor });
  const pool = getPool(actor);

  const check = await new Roll("1d20").evaluate();
  await check.toMessage({ speaker, flavor: `🌀 Wild Magic Surge Check, surge on ${pool} or lower` });

  // Remove the prompt so nobody else can roll it again.
  if (game.messages.has(message.id) && message.canUserModify(game.user, "delete")) {
    await message.delete();
  }

  if (check.total <= pool) {
    await setPool(actor, 1);
    return rollSurgeEffect(actor, pool, check.total);
  }

  const newPool = pool + 1;
  await setPool(actor, newPool);
  await ChatMessage.create({
    speaker,
    content: `
      <div class="wms-card wms-check">
        <h3 class="wms-center">🌀 Wild Magic Surge Check</h3>
        <p><strong>${actor.name}</strong> | <strong>Pool:</strong> ${pool} | <strong>Rolled:</strong> ${check.total}, <span class="wms-safe">Safe!</span></p>
        <p class="wms-muted">Surge pool grows to <strong>${newPool}</strong>.</p>
      </div>`,
    flags: { [MODULE_ID]: { type: "result", actorUuid: actor.uuid } }
  });
}

async function rollSurgeEffect(actor, pool, rolled, { rerollOf = null } = {}) {
  const speaker = ChatMessage.getSpeaker({ actor });
  const rowRoll = await new Roll("1d100").evaluate();
  const severityRoll = await new Roll("1d20").evaluate();
  const severity = severityFor(severityRoll.total);
  const effect = SURGE_TABLE[rowRoll.total - 1]?.[severity.column] ?? "A strange magical effect occurs!";
  const tag = rerollOf ? " (GM reroll)" : "";

  await rowRoll.toMessage({ speaker, flavor: `💥 Wild Magic Surge${tag}, d100 table roll` });
  await severityRoll.toMessage({ speaker, flavor: `💥 Wild Magic Surge${tag}, severity roll (1–3 Extreme, 4–14 Moderate, 15–20 Nuisance)` });

  const header = rerollOf
    ? `<p class="wms-center wms-muted">🔁 The GM rerolled the surge.</p>`
    : `<p><strong>Surge Pool:</strong> ${pool} | <strong>Rolled:</strong> ${rolled} ≤ ${pool}, <span class="wms-extreme">SURGE!</span></p>`;

  await ChatMessage.create({
    speaker,
    content: `
      <div class="wms-card wms-surge">
        <h2 class="wms-center">💥 WILD MAGIC SURGE!</h2>
        <p class="wms-center"><strong>${actor.name}</strong> has surged!</p>
        <hr>
        ${header}
        <p><strong>Table Row:</strong> ${rowRoll.total} | <strong>Severity:</strong> <span class="${severity.cssClass}">${severity.label}</span> (rolled ${severityRoll.total})</p>
        <hr>
        <p class="wms-effect">${effect}</p>
        <p class="wms-muted wms-small">Surge pool reset to <strong>1</strong>.</p>
      </div>`,
    flags: {
      [MODULE_ID]: {
        type: "surge",
        actorUuid: actor.uuid,
        actorName: actor.name,
        pool,
        rolled,
        row: rowRoll.total,
        severity: severity.label,
        effect,
        rerollOf
      }
    }
  });
}

// =============================================================
// 4. GM tools: edit the pool, reroll a surge.
// =============================================================

async function editPool(actorOrName) {
  const actor = resolveActor(actorOrName);
  if (!actor) {
    ui.notifications.error(`Wild Magic Surge | Actor "${actorOrName}" not found. Check the spelling.`);
    return;
  }
  const current = getPool(actor);
  const value = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Wild Magic Surge Pool" },
    content: `
      <p>${actor.name}'s surge pool is currently <strong>${current}</strong>.</p>
      <p class="hint">A pool of 20 or more means the next cast is a guaranteed surge.</p>
      <label>New pool: <input type="number" name="pool" value="${current}" min="1" max="20" autofocus></label>`,
    ok: { label: "Set Pool", callback: (event, button) => button.form.elements.pool.valueAsNumber },
    rejectClose: false
  });
  if (!Number.isInteger(value) || value < 1) return;
  await setPool(actor, value);
  ui.notifications.info(`${actor.name}'s surge pool: ${current} → ${value}`);
}

async function rerollSurge(message, actor) {
  const data = message.flags?.[MODULE_ID];
  if (!data || data.type !== "surge" || data.rerolled) return;
  await message.update({ [`flags.${MODULE_ID}.rerolled`]: true });
  await rollSurgeEffect(actor, data.pool, data.rolled, { rerollOf: message.id });
}

// =============================================================
// 5. Surge log: the active GM's screen writes each surge to a
//    journal page, so players don't need journal permissions.
// =============================================================

let logQueue = Promise.resolve();

Hooks.on("createChatMessage", (message) => {
  const data = message.flags?.[MODULE_ID];
  if (data?.type !== "surge") return;
  if (!game.settings.get(MODULE_ID, "surgeLog")) return;
  if (!game.users.activeGM?.isSelf) return;
  logQueue = logQueue
    .then(() => appendToLog(data))
    .catch(err => console.error("Wild Magic Surge | Couldn't write the surge log:", err));
});

async function getLogPage(actorName) {
  let journal = game.journal.getName(LOG_JOURNAL_NAME);
  if (!journal) journal = await JournalEntry.create({ name: LOG_JOURNAL_NAME });

  let page = journal.pages.getName(actorName);
  if (!page) {
    [page] = await journal.createEmbeddedDocuments("JournalEntryPage", [
      { name: actorName, type: "text", text: { content: LOG_TEMPLATE } }
    ]);
  }
  return page;
}

async function appendToLog(data) {
  const actorName = data.actorName ?? actorFromUuid(data.actorUuid)?.name ?? "Unknown";
  const page = await getLogPage(actorName);
  const date = new Date().toLocaleString();
  const effect = data.rerollOf ? `<em>GM reroll, replaces the previous entry.</em> ${data.effect}` : data.effect;
  const row = `<tr><td>${date}</td><td>${data.row}</td><td>${data.severity}</td><td>${effect}</td></tr>`;

  const content = page.text?.content || LOG_TEMPLATE;
  const end = content.lastIndexOf("</tbody>");
  const updated = end === -1
    ? `${content}<table><tbody>${row}</tbody></table>`
    : `${content.slice(0, end)}${row}\n  ${content.slice(end)}`;

  await page.update({ "text.content": updated });
}

// =============================================================
// 6. Reset: automatic on long rest, or manual via the API.
// =============================================================

Hooks.on("dnd5e.restCompleted", (actor, result) => {
  if (!game.settings.get(MODULE_ID, "autoReset")) return;
  if (!result?.longRest || !isWildMagicActor(actor) || !actor.isOwner) return;
  if (getPool(actor) === 1) return;
  reset(actor);
});

async function reset(actorOrName) {
  const actor = resolveActor(actorOrName);
  if (!actor) {
    ui.notifications.error(`Wild Magic Surge | Actor "${actorOrName}" not found. Check the spelling.`);
    return;
  }
  const before = getPool(actor);
  await setPool(actor, 1);
  ui.notifications.info(`Wild Magic surge pool reset: ${before} → 1 for "${actor.name}".`);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wms-card wms-check">
        <h3 class="wms-center">🌀 Wild Magic Surge Pool Reset</h3>
        <p><strong>${actor.name}</strong>'s surge pool has been reset to <strong>1</strong>.</p>
      </div>`,
    flags: { [MODULE_ID]: { type: "reset", actorUuid: actor.uuid } }
  });
}
