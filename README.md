# Quill

A personal Mac graphing calculator app that works like a TI-Nspire CX II-T handheld:
the same keypad layout, Home screen, Scratchpad, documents with pages (1.1, 1.2 …)
and numbered menus. Original name, icons and artwork; no TI logos, ROMs or OS code.

Maths runs on **Giac** (the engine behind Xcas), compiled to WebAssembly, fully offline.

## Run it

```bash
npm install
npm run dev        # opens at http://localhost:1420 in a browser
npm test           # unit tests
```

Mac app (Tauri, in `src-tauri/`):

```bash
npm run app:dev    # native window
npm run app:build  # builds Quill.app / .dmg
```

## Keys on a Mac keyboard

| Handheld | Mac |
|---|---|
| enter / ctrl+enter (≈) | Return / ⌘Return |
| esc, tab, del | Esc, Tab, Backspace |
| menu, doc, home, scratchpad | ⌘M, ⌘D, ⌘H or F1, ⌘P |
| ctrl+◂ / ctrl+▸ (switch page) | ⌥← / ⌥→ |
| ctrl+doc (insert page) | ⌘I |
| ctrl+del (clear line) | ⌘Backspace |

Everything on the on-screen keypad is also clickable; ctrl and shift latch for the next key.

## Layout of the code

```
src/
  engine/      Giac in a Web Worker (giac.ts), the handheld's function names (prelude.ts),
               input translation (translate.ts) and Calculator evaluation (calc.ts)
  state/       model.ts (Doc, Page, …), store.ts (single app store), actions.ts (keys, menus, docs)
  apps/        one folder per app; types.ts is the plug-in contract, registry.ts lists apps
  ui/          device frame, Keypad, keypadLayout.ts (data-driven), Screen, Icons
```

### Adding an app

Write an `AppModule` (see `src/apps/types.ts`): `newState()`, a React `View`,
`onKey(key, page)` and `menu(page)`. Register it in `src/apps/registry.ts`.
Change page state with `updatePageState()`; open menus with `openMenu()`.

## Defaults (easy to change)

- Engine: non-CAS behaviour by default (numeric answers, fractions kept), CAS switchable in Settings.
- Keypad shown on screen by default; hide it from Settings or doc ▸ View.
- Display digits Float 6, Radian.

## Licence

GPL-3.0-or-later, because the Giac engine is GPL.

## Getting the Mac app

**Easiest:** on GitHub open *Actions ▸ Build Mac app ▸ Run workflow*. After about 10 minutes the
run page has a **Quill-mac** download containing `Quill_0.1.0_universal.dmg`. The app is not
signed, so the first time right-click Quill.app ▸ Open.

**Build it yourself on the Mac** (one-time setup: `xcode-select --install`, then Node from
nodejs.org and Rust from rustup.rs):

```bash
git clone https://github.com/vonschirmeistermark-code/quill-calculator
cd quill-calculator
npm install
npm run app:build   # Quill.app lands in src-tauri/target/release/bundle/macos/
```
