# PDF Enhancer — Product Promotional Animation Storyboard

**Target Duration:** ~30 seconds (seamless loop / launch video)  
**Format:** `1280×720` @ `30 FPS` — exported as both **MP4 (H.264)** (for Twitter/X, Bilibili, YouTube, Obsidian Forum) and **Animated WebP** (for GitHub README hero)  
**Visual Style:** Dark Obsidian aesthetic (`#0D0C14` / `#1E1E1E`), crisp white PDF contrast, soft translucent color-coded accents (`#ffd43b`, `#69db7c`, `#74c0fc`, `#faa2c1`, `#b197fc`), kinetic typography, smooth cubic-bezier motion, zero clutter.

---

## Visual Identity & Logo Concept

* **Logo (`docs/assets/logo.svg`)**:
  * **Obsidian Rounded Badge**: Deep midnight-violet container with subtle top-left radial glow.
  * **Stacked Card + PDF Sheet**: A crisp white PDF page layered over a tilted dark knowledge card, representing the **Two-Stage (PDF → Topic Card)** philosophy.
  * **Three Semantic Highlight Bars** (Yellow, Green, Blue) with embedded dark text lines symbolizing crisp, non-destructive `multiply` highlighting.
  * **Faceted Violet Crystal + Sparkle**: A nod to Obsidian's knowledge graph & the "Enhancer" magic that turns discrete marks into structured Markdown.

---

## Scene-by-Scene Storyboard

### Scene 1 — The Hook: Reading Friction (`0:00 – 0:04`)
* **Visual**: Minimalist dark canvas. Two subtle floating glass cards show the old pain points briefly—a chaotic pile of tiny fragment files (`note-1.md`, `note-2.md`...) and a PDF losing math formulas—then sweep cleanly off-screen.
* **Kinetic Copy**:
  * `Reading PDFs in Obsidian?`
  * *(dissolves into)* `Highlight freely. Synthesize cleanly.`
* **Motion**: Fast ease-out slide + gentle opacity crossfade.

---

### Scene 2 — Brand Reveal: Logo & Positioning (`0:04 – 0:08`)
* **Visual**:
  * The **PDF Enhancer** logo scales in at center with a smooth spring curve.
  * The 3 highlight bars sweep left-to-right sequentially; the violet crystal fades in with a gentle sparkle glint.
* **Kinetic Copy**:
  * **PDF Enhancer**
  * *The Two-Stage PDF Workbench for Obsidian*
* **Motion**: Spring entrance (`scale 0.85 → 1.0`), sequential bar reveal, radial glow pulse.

---

### Scene 3 — Highlighting, Keyboard Pens & Live LaTeX (`0:08 – 0:14`)
* **Visual**:
  * Full Obsidian dark UI frame glides up with a subtle perspective lift.
  * Left: Crisp white PDF page (*Transformer Attention Guide*). Right: `PDF Highlights` sidebar.
  * Cursor selects a key sentence → floating dark toolbar pops with 5 soft translucent icon pills (`★ 💡 📖 ? ”`) → clicks green `Insight` → soft multiply green highlight lands cleanly on text while keeping black text razor sharp.
  * Keycap **`C`** pops → second sentence highlights in pink → sidebar focuses comment input, types `$\sqrt{d_k}$` → saves (`Ctrl+Enter`) and renders crisp math inline.
* **Overlay Headline**: `5 Customizable Pens · Instant Comments · Native LaTeX`

---

### Scene 4 — Hero Moment: Cross-Page Snapshot Stitching (`0:14 – 0:20`)
* **Visual**:
  * Camera focuses on a table split across the dark gap between **Page 6** and **Page 7**.
  * Keycap **`Alt + Drag`** appears → dashed violet crop box sweeps cleanly across Page 6 bottom, right over the dark gap, onto Page 7 top.
  * **Magic Transition**: On release, both pages light up in soft blue, and in the right sidebar the two separate halves visually **snap together**, erasing the page gap into one seamless stitched table PNG (`p.6–7`).
* **Overlay Headline**: `Cross-Page Snapshots. Zero Page Gaps.`

---

### Scene 5 — Thematic Packing & Smooth Left-Split Sync (`0:20 – 0:26`)
* **Visual**:
  * Three scattered highlights pack into a clean Obsidian Markdown note rendered with **Color-Coded Callouts** (`💡 Insight · p.1`, `★ Key Point · p.3`, `? Question · p.6–7` — tinted backgrounds, colored icons, zero ugly `^hl-` IDs).
  * Cursor clicks **`p.3`** on the yellow Callout → the workspace **smoothly splits open on the left**, loading the PDF directly at the Scaled Dot-Product Attention equation!
  * Cursor clicks **`p.1`** → left PDF reuses the exact same pane and glides smoothly back to Page 1, deepening & fading out the highlight's own green color.
* **Overlay Headline**: `100% Native Markdown · Smooth Left-Split Sync`

---

### Scene 6 — Outro & Call to Action (`0:26 – 0:30`)
* **Visual**:
  * UI frame gently zooms back and dissolves into the dark gradient backdrop.
  * **PDF Enhancer** logo lockup centers cleanly with 3 crisp feature pills:
    * `100% Native Markdown` · `English & 简体中文` · `Open Source (MIT)`
  * Bottom badge: **`github.com/fickit/obsidian-pdf-enhancer`**
* **Motion**: Calm settle + subtle sparkle loop for clean ending.

---

## Production Plan (Once Approved)
1. Build a deterministic HTML5/CSS/SVG animation stage (`1280×720`) that incorporates our new `logo.svg` and authentic UI compositions.
2. Render 900 crisp frames (`30s × 30fps`) via isolated headless Chrome CDP.
3. Encode with `ffmpeg` into:
   * `docs/assets/promo-video.mp4` (H.264, `yuv420p`, high quality, ready for social media / YouTube / Bilibili)
   * Optionally a compact `docs/assets/promo-hero.webp` if desired for the top of `README.md`.
