# Mattakokilā

A browser-based, playable model of a **modular tensegrity string instrument**: carbon-fibre struts held apart by a web of tuned steel wires, where the wires are both the structure and the strings.

Built by **Ritwik Kumar**, Noida, India.

**Live demo:** https://mattakokila.netlify.app/

## What it does

- **Physics** (`src/engine/tensegrity.ts`): geometry, equilibrium, wire tuning and the response to pressing a hub, for 4, 8 or 12 modules.
- **Sound** (`src/audio/synthEngine.ts`): Web Audio synthesis of the wires, with sustain.
- **Touchless play** (`src/vision/handAnalyzer.ts`, `src/components/CameraPlayPanel.tsx`): webcam hand tracking with MediaPipe's Hand Landmarker. Two modes: *pluck* (sweep, point, pinch to bend hub tension, peace sign to sustain, fist to mute) and *finger-code* (a left/right-hand scheme addressing 27 strings).
- **3D scene and CAD export** (`src/scene/`, `src/cad/`, `src/components/StlExportSection.tsx`): a Three.js view of the instrument, and in-browser export of a 26-part STL set (13 standard, 7 collapsible, 6 early single-prism parts: hubs, struts, wires, turnbuckles, coils, stand, master box).
- **Research pages** (`src/components/ResearchPages.tsx`): the design story, physics, circuits and code walkthrough.

## Status (please read)

- This repository is the **software model and design**. The physical instrument has **not been built**; see `docs/DESIGN_NOTES.md` for the design and its known limits.
- Hand tracking: early versions lagged behind the hands and were not playable; the current version tracks in real time in my testing.
- Design documents: `docs/mattakokila_paper.pdf` (design study) and `docs/mattakokila_monograph.pdf` (full blueprint). Both state that no physical prototype exists.

## Stack

React 19, TypeScript, Vite, Tailwind CSS, Three.js, `@mediapipe/tasks-vision`, Web Audio API. Unit tests sit next to the source (`*.test.ts`).

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build in dist/
```

The camera needs `localhost` or HTTPS. The hand-landmark model and WASM are fetched at runtime from jsDelivr and Google Cloud Storage, so internet access is required for camera play.

## Deploy (Netlify)

`netlify.toml` is included: connect the GitHub repo to Netlify and it will run `npm run build` and publish `dist/`.

## How this was built

I designed the instrument, its CAD and the theory: the shared-hub tensegrity structure, the number of modules, struts and wires, how it moves under a press, the tuning and sound design, the interface and the logo. The paper and monograph in `docs/` are mine.

AI wrote code from my specifications. Anthropic Claude produced the equilibrium solver, CAD and schematic generators, firmware and synthesis code (disclosed in the monograph). **Google AI Studio's app builder** turned my specification and documents into this web app; most of the iteration there was visual polish, including the CAD view. I remixed my own earlier versions so that each base version stayed intact. I directed and reviewed the work and am responsible for its claims.

The design notes in `docs/DESIGN_NOTES.md` are the specification the app implements.

## License

Code: [MIT License](LICENSE), Copyright (c) 2026 Ritwik Kumar. You may use, copy and modify it, provided the copyright notice stays.

The paper and monograph in `docs/` are Copyright (c) 2026 Ritwik Kumar, shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): you may share and adapt them with attribution.
