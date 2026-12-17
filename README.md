# AVscript 2.0

**A web-based, screen-reader-first video editor: you edit the video by editing its transcript.**

AVscript 2.0 is a lightweight web reimplementation of ideas from
[**AVscript: Accessible Video Editing with Audio-Visual Scripts**](https://minahuh.com/AVscript/) (CHI 2023).
Blind and low-vision (BLV) creators can navigate, review and cut a video
entirely from the keyboard. They can also ask for on-demand AI descriptions of what is on screen.

![AVscript 2.0: a video player on the left, a chaptered transcript editor on the right](docs/screenshot.jpg)

---

## Background

Video editing tools are built around a visual timeline, and most of them are inaccessible to BLV creators.
The original [AVscript](https://minahuh.com/AVscript/) paper found that creators struggle to
**access visual content**, **assess visual quality** and **navigate the timeline efficiently**.
It proposed an *audio-visual script*: a text document that combines the narration transcript, scene
descriptions and detected edit points such as pauses and visual errors. Editing that document edits the video.
In a study with 12 BLV creators, AVscript lowered their mental demand and increased their confidence and
independence when editing.

AVscript 2.0 brings the core interaction to the browser with a small, hackable codebase:

| AVscript concept | In AVscript 2.0 |
| --- | --- |
| Audio-visual script | Word-level transcript in an editable rich-text editor |
| Scene segmentation / outline | Chapter headings (`<h2>`) that screen readers can jump between |
| Edit points (pauses) | `[Pause: 5.2s]` blocks inserted wherever speech pauses for 3 seconds or more |
| Inspect mode | Press <kbd>i</kbd> on any word to hear an AI description of that moment |
| Text-based editing | Delete words in the transcript to cut them from the video |

## What it does

- **Edit the video by editing the text.** The transcript is aligned word by word with the video.
  When you delete words, the matching spans are removed from playback. The player renders a cut
  composition with [Remotion](https://www.remotion.dev/), so the result previews immediately without re-encoding.
- **Navigate by structure.** The transcript is split into chapters (for example *Holiday Shopping Begins* or
  *Candle Scent Guessing Game*). Each chapter is a real heading inside a labelled region, so
  screen-reader heading navigation (such as <kbd>H</kbd> in NVDA or VoiceOver's rotor) jumps between scenes.
- **Find long pauses.** Silences of 3 seconds or more appear as their own `[Pause: Ns]` blocks.
  They are easy to find, and you can delete them to tighten the edit.
- **Play from where you are reading.** Press <kbd>Space</kbd> with the caret on a word to start playback
  from that word. Press <kbd>Space</kbd> again to pause, and the caret moves to the word being spoken,
  so reading and listening stay in sync.
- **Ask what is on screen.** Press <kbd>i</kbd> (inspect) on a word. The frame for that moment is
  sent to a vision model (`gpt-4.1-mini`) using **your own OpenAI API key**, and the model returns
  a description of three sentences or fewer.
  The description is spoken with the browser's text-to-speech and announced through an
  `aria-live` region for screen-reader users.

### Keyboard shortcuts (in the transcript editor)

| Key | Action |
| --- | --- |
| <kbd>Space</kbd> | Play from the word under the caret; press again to pause and move the caret to the current word |
| <kbd>i</kbd> | Inspect: speak an AI description of the current frame |
| <kbd>Backspace</kbd> / <kbd>Delete</kbd> | Remove words or pause blocks, which cuts them from the video |
| Screen-reader heading navigation | Jump between chapters |

## How it works

```
┌─────────────────────────── browser (React + Vite) ───────────────────────────┐
│                                                                               │
│  shopping.json ──► TranscriptEditor (Draft.js)                                │
│  (word, start, end)   • chapter headings from chapters.json                   │
│                       • pause blocks for gaps ≥ 3 s                           │
│                       • keptWords ──► computeCutIntervals()                   │
│                                             │                                 │
│                                             ▼                                 │
│                       VideoEditor (@remotion/player)                          │
│                       plays only the kept intervals as one sequence           │
│                                                                               │
│  "i" on a word ──► frame image URL ──► OpenAI gpt-4.1-mini (user's own key)   │
│  speechSynthesis + aria-live ◄──────── description                            │
└───────────────────────────────────────────────────────────────────────────────┘
```

There is no backend: everything runs in the browser.

- **`client/src/shopping.json`**: word-level transcript (`{ word, start, end }`) of the demo video.
- **`client/src/chapters.json`**: chapter titles and the word index where each one starts.
- **`client/src/TranscriptEditor.jsx`**: the accessible Draft.js editor (chapters, pause blocks,
  key bindings, inspect, text-to-speech, live region).
- **`client/src/computeintervals.jsx`**: turns the words that remain into time intervals to play.
- **`client/src/VideoEditor.jsx`, `RemotionVideo.jsx`**: the Remotion player that stitches the intervals together.
- **`client/src/ApiKeyField.jsx`, `openai.js`**: the API key field and the call to OpenAI that describes a frame.

## Running locally

Requirements: Node.js 18+.

```bash
cd client
npm install
npm run dev
```

Open the URL that Vite prints. Click into the transcript and press <kbd>Space</kbd> to play.

### Your OpenAI API key

Everything except inspect works without a key. To hear frame descriptions, paste your own
[OpenAI API key](https://platform.openai.com/api-keys) into the **OpenAI API key** field above the transcript.

- The key is saved in this browser's `localStorage` and is sent only to `api.openai.com`.
  It never goes to any other server, and no key is included in this repository.
- Use **Remove key** to delete it from the browser.
- To be safe, use a project key with a low spending limit, and don't paste your key on a computer you share.

### Using your own video

The demo is wired to a single video. To try another one:

1. Host the `.mp4` somewhere the browser can stream it, then set `videoUrl` in `client/src/App.jsx`.
2. Produce a word-level transcript (for example with WhisperX) in the same
   `{ "word", "start", "end" }` format, and import it in `App.jsx` in place of `shopping.json`.
3. Edit `client/src/chapters.json` to set the chapter titles and the word index where each starts.
4. Inspect looks up frame images by word index
   (`.../shopping_frames/frame_0000.jpg`, `frame_0001.jpg`, …), so extract one frame per word
   and update the image URL in `TranscriptEditor.jsx`.

## Status

This is a research prototype. The demo video, transcript and frame images are hard-coded,
and edits are not saved or exported yet.

## Citation

If you build on this work, please cite the original AVscript paper:

```bibtex
@inproceedings{10.1145/3544548.3581494,
  author    = {Huh, Mina and Yang, Saelyne and Peng, Yi-Hao and Chen, Xiang 'Anthony' and Kim, Young-Ho and Pavel, Amy},
  title     = {AVscript: Accessible Video Editing with Audio-Visual Scripts},
  year      = {2023},
  isbn      = {9781450394215},
  publisher = {Association for Computing Machinery},
  address   = {New York, NY, USA},
  url       = {https://doi.org/10.1145/3544548.3581494},
  doi       = {10.1145/3544548.3581494},
  booktitle = {Proceedings of the 2023 CHI Conference on Human Factors in Computing Systems},
  articleno = {796},
  numpages  = {17},
  keywords  = {video, accessibility, authoring tools},
  location  = {Hamburg, Germany},
  series    = {CHI '23}
}
```

Project page: <https://minahuh.com/AVscript/> · Paper: [ACM DL](https://dl.acm.org/doi/10.1145/3544548.3581494) · [arXiv](https://arxiv.org/abs/2302.14117)
