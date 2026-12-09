# Klang

[한국어](README.md) | **English**

**Overlay headphone measurements, then hear the difference on PC and phone**

Search 13,000+ public measurements from AutoEQ and squig.link, compare them on one graph, and apply EQ to the headphones or IEMs you own to preview how another model sounds.

- **Free · No ads · No sign-up needed · Open source**
- **Windows PC app**: [Releases → pc-latest](https://github.com/jindosz/Klang/releases/tag/pc-latest) ([install guide, Korean](docs/pc-install.md))
- **Android app**: [Releases → android-latest](https://github.com/jindosz/Klang/releases/tag/android-latest) ([install guide, Korean](docs/android-install.md))
- **Web (PC · phone browser)**: **https://jindosz.github.io/Klang/** (installable to your home screen)

> **Note:** the app interface is currently in **Korean only**. Screenshots below are from the Korean UI; button names are given in parentheses, e.g. **Apply to PC** (`PC에 적용`).

<p>
  <img src="docs/intro/img/pc-compare.png" alt="Comparison graph" width="720" />
</p>

> Everything on one image: [docs/intro/klang-intro.en.webp](docs/intro/klang-intro.en.webp)

---

## 00 · Good to know

Comparing, finding similar models and calculating EQ work the same on PC, phone and the web. Applying EQ directly to other apps' audio works in the **Windows PC app** and the **Android app**.

| ✓ What it does | ✕ What it doesn't |
|---|---|
| Search and compare measurements, find similar-sounding models | The interface is in Korean only for now |
| Automatic EQ, fine-tune by dragging points on the graph | No system-wide EQ on iPhone (iOS doesn't allow it) |
| **Windows PC app · Android app: system-wide EQ** | The PC app's EQ needs the free **VB-CABLE** driver and adds tens of ms of latency (for listening, not gaming) |
| Export to Equalizer APO · Wavelet | No crinacle measurements (he doesn't want them reused) |
| PC ↔ phone auto sync, JSON backup | |

---

## 01 · Device list (`13,000+`)

~3,000 headphones · 10,000+ IEMs ([AutoEQ](https://github.com/jaakkopasanen/AutoEq) + ~120 [squig.link](https://squig.link) reviewers)

- Search and tap to add a model to the comparison graph
- **Owned** and **wishlisted** models get their own sections at the top
- **Filters**: brand · measurer (**searchable**) · wired/wireless · ANC · open/closed
- **Sound tags** derived from the measurement (bass-heavy, dark treble, sibilant peak, …)
- Right-click a model on PC to open its details; on phone, swipe the list to switch headphones ↔ IEMs

---

## 02 · Comparison graph

<p>
  <img src="docs/intro/img/pc-target.png" alt="Target and difference graph" width="720" />
</p>

- **Comparison tabs**: keep several comparisons open like browser tabs; swipe between them on phone
- **Target curves**: Harman and other targets as a dashed line, with a warning when the measurement rigs differ
- **Difference graph**: pick a reference (a target or a model) and see the difference in a separate graph below
- **Compare by measurer**: fetch the same model from different measurers and view them side by side

---

## 03 · Find similar models

<p>
  <img src="docs/intro/img/pc-recommend.png" alt="Find similar models" width="720" />
</p>

- Ranked by the distance (dB) between curves, with a short reason based on tonal differences
- Measurements from the **same measurer** come first (the same model can differ a lot between rigs)
- Start from **"average of my owned models"** and adjust **bass · upper mids · treble** sliders to find your taste

---

## 04 · Preview with EQ & fine-tune

1. **Your model & the goal**: pick what you own and what you want to hear (a model or a target)
2. **Auto EQ · match measurers**: builds an EQ from the difference and shows how close it gets (`HD 600 → HD 800 S: 2.0 dB → 0.2 dB`)
3. **Fine-tune on the graph**: drag band points for frequency/gain, scroll over a point for width (Q), click the legend to show/hide curves
4. **Wide PC layout & right-click menu**: two-column editor on wide screens; right-click an EQ to rename, duplicate, favorite or delete

---

## 05 · System-wide EQ (Windows PC & Android)

Applies EQ directly to Spotify, YouTube and any other app.

- **Windows PC app**
  - One click on **Apply to PC** (`PC에 적용`) and all PC audio gets the EQ (via VB-CABLE)
  - Switches the Windows default output automatically and restores the original device on exit
  - Keyboard volume keys follow the real output device
  - Right after auto EQ, applies **the exact target curve** (minimum-phase FIR)
- **Android app**
  - One tap on **Apply to phone** (`폰에 적용`) applies **the exact target curve** with 127 bands
  - Edits apply seamlessly 0.3 s later
  - Stays on after closing the app or rebooting; turn it off from the notification
  - **Ear balance and ear compensation** applied on top

> On the web or with other EQ apps, export a file for **Equalizer APO** (Windows) or **Wavelet** (Android).

---

## 06 · Tuned to your ears

- **Ear balance**: center a beep in your head and it corrects the left/right volume difference
- **Ear compensation**: measures your hearing threshold per frequency and gently fills in where you hear less (works on top of any EQ)
- *Not a medical hearing test. If the difference is large, please see a doctor.*

---

## 07 · Account · Backup · Feedback

- **No sign-up needed**: all data is stored on your device; an account is optional
- **Auto sync**: sign in with email and owned models, EQs and comparison tabs stay in sync across PC and phone
- **Backup file**: export and import everything as a single JSON file
- **In-app feedback**: send a message and screenshots (`Ctrl+V`) from Settings, no account needed

---

## 08 · Get started

1. **Windows PC app**: install `klang-pc-0.1.N-setup.exe` from [pc-latest](https://github.com/jindosz/Klang/releases/tag/pc-latest) (+ the free [VB-CABLE](https://vb-audio.com/Cable/)). Updates install automatically. The installer isn't code-signed, so Windows SmartScreen may warn you: click **More info → Run anyway**.
2. **Android app**: install `audio-gear-0.1.N.apk` from [android-latest](https://github.com/jindosz/Klang/releases/tag/android-latest) (allow "install from this source" the first time). The app updates itself afterwards.
3. **Web**: open **https://jindosz.github.io/Klang/** and start right away. Add it to your home screen to use it like an app.

---

## Measurement sources

Measurements are not bundled with the app. When you pick a model, only that measurement is downloaded from where it was originally published and saved on your device, labeled with its source (`AutoEQ · oratory1990`, `squig.link · site name`). All rights to the measurements belong to their measurers. Sources that don't want their measurements reused (crinacle's graph.hangout.audio) are not used.

## Development

React + TypeScript + Vite, storage in IndexedDB (Dexie), graphs with Chart.js, Android app with Capacitor, Windows PC app with Tauri 2.

```bash
npm install
npm run dev            # dev server http://localhost:5173
npm test               # unit tests (vitest)
npm run lint           # oxlint
npx tsc -b             # type check
npm run build          # web build (dist/)
npm run build:android  # Android build + sync android/
npm run build:pc       # web build for the Windows PC app
```

- Pushing to `main` makes GitHub Actions build and publish the web app (GitHub Pages), the APK (`android-latest`) and the Windows installer (`pc-latest`).
- Design notes and decisions (Korean): [CLAUDE.md](CLAUDE.md), `docs/superpowers/specs/`
