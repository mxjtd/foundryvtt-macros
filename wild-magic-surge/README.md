# Wild Magic Surge Tracker (Foundry module)

The module version of the Wild Magic Surge macros. Once installed, it **runs on everyone's screen automatically**. Nobody runs a setup macro, and refreshing the page doesn't turn it off.

## What it does
- Every time a listed character casts a spell (cantrips included), a **Wild Magic Surge Check** card appears in chat.
- Whoever **owns** the character (the player, or the GM) gets a **🎲 Roll d20!** button. Everyone else sees "Waiting for the caster to roll…".
- Roll **≤ the surge pool** → **surge**: d100 for the table row, d20 for severity (1–3 Extreme, 4–14 Moderate, 15–20 Nuisance). The pool resets to 1.
- Roll **> the pool** → safe, and the pool grows by 1.
- **Long rests reset the pool automatically** (can be turned off in settings).
- Uses the **same saved counter** as the old macros, so the current pool carries over.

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

## Manual reset (optional)
Long rests reset automatically. To reset by hand, make a Script macro:
```js
game.modules.get("wild-magic-surge").api.reset("Fezzini The Magnificent");
```

## Changing the surge table
Edit `scripts/surge-table.js`. Each row is `[extreme, moderate, nuisance]`.

## Compatibility
- Foundry VTT v13–v14
- dnd5e 5.x and later (uses the `dnd5e.preUseActivity` and `dnd5e.restCompleted` hooks)
