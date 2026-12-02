# Wild Magic Surge Tracker (Foundry module)

The module version of the Wild Magic Surge macros. Once installed, it **runs on everyone's screen automatically**. Nobody runs a setup macro, and refreshing the page doesn't turn it off.

## What it does
- Every time a listed character casts a spell (cantrips included), a **Wild Magic Surge Check** card appears in chat.
- Whoever **owns** the character (the player, or the GM) gets a **🎲 Roll d20!** button. Everyone else sees "Waiting for the caster to roll…".
- Roll **≤ the surge pool** → **surge**: d100 for the table row, d20 for severity (1–3 Extreme, 4–14 Moderate, 15–20 Nuisance). The pool resets to 1.
- Roll **> the pool** → safe, and the pool grows by 1.
- **Long rests reset the pool automatically** (can be turned off in settings).
- Uses the **same saved counter** as the old macros, so the current pool carries over.

### GM tools (v1.1)
- **✏️ Edit Pool**: on every surge-tracker chat card, GM only. Opens a small window to set the pool. The next roll uses the new value, even if the check card was already posted.
- **🔁 Reroll Surge**: on surge results, GM only. Rolls a new table row and severity. The old card is faded and marked "Rerolled by the GM", and the pool stays at 1.

### Surge log (v1.1)
- Every surge is added to a journal called **Wild Magic Surge Log**, with **one page per character**: the date, table row, severity, and effect. GM rerolls are logged as well.
- The journal is created automatically on the first surge and is **GM-only**. Change its ownership if you want players to see it.
- The log is written by the GM's screen, so **the GM needs to be logged in** for entries to be recorded. Turn it off in settings if you don't want it.

### Surge pool clock (v1.2)
Requires the [Global Progress Clocks](https://foundryvtt.com/packages/global-progress-clocks) module.
- Each Wild Magic character gets a **20-slice clock** named "*Name*: Wild Magic" that fills as their surge pool grows. **Filled slices out of 20 is their exact chance to surge** on the next cast.
- It's **two-way**: the GM can click the clock (left to add, right to remove) to change the pool. The pool can't go below 1, so clicking down to 0 puts it back at 1.
- The clock is created automatically when the GM loads the world. You can rename it, recolor it, or move it in the clock panel, and the link still works. If you delete it, it comes back on the next pool change.
- The GM's screen does the syncing, so **the GM needs to be logged in**. Turn it off with **Show the surge pool as a clock** in settings. Turning it off leaves the existing clock in place, so delete it from the panel if you don't want it.

## Install

### Option A: Manifest URL (recommended)
In Foundry: **Add-on Modules → Install Module**, paste into **Manifest URL**:
```
https://github.com/mxjtd/foundryvtt-macros/releases/latest/download/module.json
```

### Option B: Manual install
1. Unzip `wild-magic-surge.zip`.
2. Copy the `wild-magic-surge` folder into your Foundry user data's `Data/modules/` folder.
3. Restart Foundry (or return to Setup) so it sees the new module.

## Set up in your world
1. **Game Settings → Manage Modules** → enable **Wild Magic Surge Tracker**, then save.
2. **Game Settings → Configure Settings → Wild Magic Surge Tracker**: enter the character's exact name in **Wild Magic characters** (for example, `Fezzini The Magnificent`). Separate multiple names with commas.
3. **Delete or stop running the old Setup macro.** If both run, every spell posts two cards.

## Macros (optional)
Long rests reset the pool automatically, and the GM can edit it from any chat card. If you also want hotbar macros, make Script macros with one of these lines:
```js
// Reset the pool to 1
game.modules.get("wild-magic-surge").api.reset("Fezzini The Magnificent");

// Open the Edit Pool window
game.modules.get("wild-magic-surge").api.editPool("Fezzini The Magnificent");
```

## Changing the surge table
Edit `scripts/surge-table.js`. Each row is `[extreme, moderate, nuisance]`.

## Compatibility
- Foundry VTT v13–v14
- dnd5e 5.x and later (uses the `dnd5e.preUseActivity` and `dnd5e.restCompleted` hooks)

## Changelog
- **1.2.0**: **Surge pool clock** via Global Progress Clocks, two-way (click the clock to change the pool).
- **1.1.0**: GM **Edit Pool** and **Reroll Surge** buttons on chat cards. Automatic **surge log** journal. The surge check now uses the pool at roll time, so GM edits count right away.
- **1.0.0**: First module release. Auto-runs for every player, with a Roll button for the character's owner, configurable characters, and long-rest reset.
