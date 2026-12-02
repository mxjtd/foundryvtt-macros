import { SURGE_TABLE } from "./surge-table.js";

const MODULE_ID = "wild-magic-surge";

// Same flag the original macros used, so existing surge pools carry over.
const FLAG_SCOPE = "world";
const FLAG_KEY = "wildMagicSurgeCounter";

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
});

Hooks.once("ready", () => {
  game.modules.get(MODULE_ID).api = { getPool, setPool, reset, isWildMagicActor };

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

function severityFor(d20) {
  if (d20 <= 3) return { column: 0, label: "Extreme", cssClass: "wms-extreme" };
  if (d20 <= 14) return { column: 1, label: "Moderate", cssClass: "wms-moderate" };
  return { column: 2, label: "Nuisance", cssClass: "wms-nuisance" };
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
    flags: { [MODULE_ID]: { type: "prompt", actorUuid: actor.uuid, pool } }
  });
}

// =============================================================
// 2. Every screen renders the prompt. Anyone who owns the
//    character (the player, or the GM) gets a working Roll button.
//    The button is added at render time, so chat sanitizing can't strip it.
// =============================================================

const resolving = new Set();

Hooks.on("renderChatMessageHTML", (message, html) => {
  const data = message.flags?.[MODULE_ID];
  if (data?.type !== "prompt") return;

  const slot = html.querySelector(".wms-button-slot");
  if (!slot) return;

  const lookup = foundry.utils?.fromUuidSync ?? globalThis.fromUuidSync;
  const actor = lookup(data.actorUuid);
  if (!actor?.isOwner) {
    slot.textContent = "Waiting for the caster to roll…";
    return;
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "wms-roll";
  button.textContent = "🎲 Roll d20!";
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    if (resolving.has(message.id)) return;
    resolving.add(message.id);
    button.disabled = true;
    button.textContent = "⏳ Rolling…";
    try {
      await resolvePrompt(message, actor, data.pool);
    } catch (err) {
      console.error("Wild Magic Surge |", err);
      ui.notifications.error("Wild Magic Surge | The roll failed. Check the console (F12) for details.");
      button.disabled = false;
      button.textContent = "🎲 Roll d20!";
    } finally {
      resolving.delete(message.id);
    }
  });
  slot.replaceChildren(button);
});

// =============================================================
// 3. Resolve: roll the d20, then surge or grow the pool.
// =============================================================

async function resolvePrompt(message, actor, pool) {
  const speaker = ChatMessage.getSpeaker({ actor });

  const check = await new Roll("1d20").evaluate();
  await check.toMessage({ speaker, flavor: `🌀 Wild Magic Surge Check, surge on ${pool} or lower` });

  // Remove the prompt so nobody else can roll it again.
  if (game.messages.has(message.id) && message.canUserModify(game.user, "delete")) {
    await message.delete();
  }

  if (check.total <= pool) return surge(actor, pool, check.total, speaker);

  const newPool = pool + 1;
  await setPool(actor, newPool);
  await ChatMessage.create({
    speaker,
    content: `
      <div class="wms-card wms-check">
        <h3 class="wms-center">🌀 Wild Magic Surge Check</h3>
        <p><strong>${actor.name}</strong> | <strong>Pool:</strong> ${pool} | <strong>Rolled:</strong> ${check.total}, <span class="wms-safe">Safe!</span></p>
        <p class="wms-muted">Surge pool grows to <strong>${newPool}</strong>.</p>
      </div>`
  });
}

async function surge(actor, pool, rolled, speaker) {
  await setPool(actor, 1);

  const rowRoll = await new Roll("1d100").evaluate();
  const severityRoll = await new Roll("1d20").evaluate();
  const severity = severityFor(severityRoll.total);
  const effect = SURGE_TABLE[rowRoll.total - 1]?.[severity.column] ?? "A strange magical effect occurs!";

  await rowRoll.toMessage({ speaker, flavor: "💥 Wild Magic Surge, d100 table roll" });
  await severityRoll.toMessage({ speaker, flavor: "💥 Wild Magic Surge, severity roll (1–3 Extreme, 4–14 Moderate, 15–20 Nuisance)" });

  await ChatMessage.create({
    speaker,
    content: `
      <div class="wms-card wms-surge">
        <h2 class="wms-center">💥 WILD MAGIC SURGE!</h2>
        <p class="wms-center"><strong>${actor.name}</strong> has surged!</p>
        <hr>
        <p><strong>Surge Pool:</strong> ${pool} | <strong>Rolled:</strong> ${rolled} ≤ ${pool}, <span class="wms-extreme">SURGE!</span></p>
        <p><strong>Table Row:</strong> ${rowRoll.total} | <strong>Severity:</strong> <span class="${severity.cssClass}">${severity.label}</span> (rolled ${severityRoll.total})</p>
        <hr>
        <p class="wms-effect">${effect}</p>
        <p class="wms-muted wms-small">Surge pool reset to <strong>1</strong>.</p>
      </div>`
  });
}

// =============================================================
// 4. Reset: automatic on long rest, or manual via the API.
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
      </div>`
  });
}
