import React, {
  useState,
  useEffect,
  useImperativeHandle,
  forwardRef,
  useRef
} from "react";
import {
  Editor,
  EditorState,
  convertFromRaw,
  Modifier,
  SelectionState,
  getDefaultKeyBinding,
  DefaultDraftBlockRenderMap
} from "draft-js";
import Immutable from "immutable";
import chaptersList from "./chapters.json";


// ---- CONFIG ----
const blockRenderMap = DefaultDraftBlockRenderMap.merge(
  Immutable.Map({
    "header-two": {
      element: "h2",
      wrapper: <section aria-label="chapter-heading" />
    }
  })
);

export const TranscriptEditor = forwardRef(
  ({ transcriptWords, keptWords, setKeptWords, onSpaceOnWord }, ref) => {
    const editorComponentRef = useRef();
    const liveRegionRef = useRef();

    // ---- 1. INITIAL CONTENT ----
    function buildInitialContent() {
      const blocks = [];
      let curChapterIdx = 0;
      for (let i = 0; i < transcriptWords.length;) {
        // Heading
        if (
          curChapterIdx < chaptersList.length &&
          i === chaptersList[curChapterIdx].startWordIdx
        ) {
          blocks.push({
            type: "header-two",
            text: chaptersList[curChapterIdx].title,
            data: { chapterId: chaptersList[curChapterIdx].id }
          });
          curChapterIdx++;
        }
        // Gather all words until the next chapter
        const nextChapterIdx =
          curChapterIdx < chaptersList.length
            ? chaptersList[curChapterIdx].startWordIdx
            : transcriptWords.length;
        let paraWords = [];
        let paraStartIdx = i;
        while (i < nextChapterIdx) {
          paraWords.push(transcriptWords[i].word);
          i++;
        }
        if (paraWords.length > 0) {
          blocks.push({
            type: "unstyled",
            text: paraWords.join(" "),
            data: { startWordIdx: paraStartIdx, endWordIdx: i - 1 }
          });
        }
      }
      return convertFromRaw({ blocks, entityMap: {} });
    }

    const [editorState, setEditorState] = useState(() =>
      EditorState.createWithContent(buildInitialContent())
    );

    // ---- 2. CHAPTERS ----
    const [chapters, setChapters] = useState(() =>
      chaptersList.map((ch, idx) => ({
        ...ch,
        startBlockIdx: null,
        endBlockIdx: null
      }))
    );
    useEffect(() => {
      const content = editorState.getCurrentContent();
      const blocksArray = content.getBlocksAsArray();
      const newChapters = [];
      blocksArray.forEach((block, idx) => {
        if (block.getType() === "header-two") {
          const chapterTitle = block.getText();
          const chapterDef = chaptersList.find(ch => ch.title === chapterTitle);
          if (chapterDef) {
            if (newChapters.length > 0) {
              newChapters[newChapters.length - 1].endBlockIdx = idx - 1;
            }
            newChapters.push({
              ...chapterDef,
              startBlockIdx: idx,
              endBlockIdx: null
            });
          }
        }
      });
      if (newChapters.length > 0) {
        newChapters[newChapters.length - 1].endBlockIdx = blocksArray.length - 1;
      }
      setChapters(newChapters);
    }, [editorState]);

    // ---- 3. IMPERATIVE HANDLE ----
    useImperativeHandle(ref, () => ({
      focus: () => {
        if (editorComponentRef.current) editorComponentRef.current.focus();
      },
      focusWord: (wordIdx) => {
        // Move caret to wordIdx in the paragraph
        const content = editorState.getCurrentContent();
        const blocksArray = content.getBlocksAsArray();
        let blockIdx = blocksArray.findIndex(
          blk => {
            const start = blk.getData().get("startWordIdx");
            const end = blk.getData().get("endWordIdx");
            return typeof start === "number" && typeof end === "number" &&
              wordIdx >= start && wordIdx <= end;
          }
        );
        if (blockIdx === -1) blockIdx = 0;
        const block = blocksArray[blockIdx];
        const startIdx = block.getData().get("startWordIdx");
        const text = block.getText();
        const words = text.split(/\s+/);
        let offset = 0;
        for (let i = 0; i < wordIdx - startIdx; ++i) {
          offset += (words[i]?.length ?? 0) + 1; // +1 for space
        }
        if (offset > text.length) offset = text.length;
        const blockKey = block.getKey();
        const selection = SelectionState.createEmpty(blockKey).merge({
          anchorOffset: offset,
          focusOffset: offset
        });
        setEditorState(EditorState.forceSelection(editorState, selection));
        setTimeout(() => {
          if (editorComponentRef.current) {
            editorComponentRef.current.focus();
          }
        }, 0);
      }
    }));

    // ---- 4. FILTER CHANGE (block all insertions) ----
    function filterEditorChange(newState, prevState) {
      // Only allow deletions (not insertions or replacements)
      const prevText = prevState.getCurrentContent().getPlainText();
      const newText = newState.getCurrentContent().getPlainText();
      if (newText.length <= prevText.length && prevText.startsWith(newText)) {
        return newState;
      }
      return prevState; // block insertion
    }

    // ---- 5. KEY HANDLERS ----
    const keyBindingFn = (e) => {
      if (e.key === " " && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        return "play-pause";
      }
      if (e.key.toLowerCase() === "i" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        return "inspect";
      }
      if (["Backspace", "Delete"].includes(e.key)) {
        return getDefaultKeyBinding(e);
      }
      return null; // block everything else
    };

    const handleKeyCommand = (command, _editorState) => {
      if (command === "play-pause") {
        // Play/pause from chapter or word
        const selection = _editorState.getSelection();
        const content = _editorState.getCurrentContent();
        const blockKey = selection.getAnchorKey();
        const block = content.getBlockForKey(blockKey);

        if (block.getType() === "header-two") {
          const chapterTitle = block.getText();
          const chapter = chapters.find(ch => ch.title === chapterTitle);
          if (chapter) {
            const blocksArray = content.getBlocksAsArray();
            for (
              let idx = chapter.startBlockIdx + 1;
              idx <= chapter.endBlockIdx;
              idx++
            ) {
              const blk = blocksArray[idx];
              const sIdx = blk.getData().get("startWordIdx");
              if (typeof sIdx === "number") {
                onSpaceOnWord(sIdx);
                break;
              }
            }
          }
        } else {
          const startIdx = block.getData().get("startWordIdx");
          if (typeof startIdx === "number") {
            const text = block.getText();
            const caret = selection.getAnchorOffset();
            // Find which word caret is at
            const wordBoundaries = [];
            let lastSpace = -1;
            for (let i = 0; i <= text.length; i++) {
              if (i === text.length || text[i] === " ") {
                wordBoundaries.push([lastSpace + 1, i]);
                lastSpace = i;
              }
            }
            let wordIdxInBlock = 0;
            for (let i = 0; i < wordBoundaries.length; i++) {
              const [start, end] = wordBoundaries[i];
              if (caret >= start && caret <= end) {
                wordIdxInBlock = i;
                break;
              }
            }
            const globalWordIdx = startIdx + wordIdxInBlock;
            onSpaceOnWord(globalWordIdx);
          }
        }
        return "handled";
      }
      if (command === "inspect") {
        // Get wordIdx at caret
        const selection = _editorState.getSelection();
        const content = _editorState.getCurrentContent();
        const blockKey = selection.getAnchorKey();
        const block = content.getBlockForKey(blockKey);
        let wordIdx = null;
        if (block.getType() === "header-two") {
          // Use first word after heading
          const chapterTitle = block.getText();
          const chapter = chapters.find(ch => ch.title === chapterTitle);
          if (chapter) {
            const blocksArray = content.getBlocksAsArray();
            for (
              let idx = chapter.startBlockIdx + 1;
              idx <= chapter.endBlockIdx;
              idx++
            ) {
              const blk = blocksArray[idx];
              const sIdx = blk.getData().get("startWordIdx");
              if (typeof sIdx === "number") {
                wordIdx = sIdx;
                break;
              }
            }
          }
        } else {
          const startIdx = block.getData().get("startWordIdx");
          const text = block.getText();
          const caret = selection.getAnchorOffset();
          const wordBoundaries = [];
          let lastSpace = -1;
          for (let i = 0; i <= text.length; i++) {
            if (i === text.length || text[i] === " ") {
              wordBoundaries.push([lastSpace + 1, i]);
              lastSpace = i;
            }
          }
          let wordIdxInBlock = 0;
          for (let i = 0; i < wordBoundaries.length; i++) {
            const [start, end] = wordBoundaries[i];
            if (caret >= start && caret <= end) {
              wordIdxInBlock = i;
              break;
            }
          }
          wordIdx = startIdx + wordIdxInBlock;
        }
        if (wordIdx != null) {
          const frameId = String(wordIdx).padStart(4, "0");
          const imageUrl = `https://storage.googleapis.com/video-task-assistance/shopping_frames/frame_${frameId}.jpg`;
          fetchOpenAIDescription(imageUrl).then(desc => {
            speakTTS(desc);
            if (liveRegionRef.current) {
              liveRegionRef.current.innerText = desc;
            }
          });
        }
        return "handled";
      }
      // block all other input
      return "not-handled";
    };

    // Prevent all input except deletions/backspace/space/i
    function handleBeforeInput() { return "handled"; }
    function handlePastedText() { return "handled"; }

    // ---- API + TTS ----
    async function fetchOpenAIDescription(imageUrl) {
      console.log(imageUrl)
      try {
        const response = await fetch("https://resolute-circular-silkworm.glitch.me/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/dd/Gfp-wisconsin-madison-the-nature-boardwalk.jpg/2560px-Gfp-wisconsin-madison-the-nature-boardwalk.jpg",
        });
    
        if (!response.ok) {
          throw new Error("Proxy server error");
        }
        const data = await response.json();
        // Adjust the returned property to match your proxy's response shape
        return data.description || "No description found.";
      } catch (e) {
        return "Failed to retrieve description.";
      }
    }

    function speakTTS(text) {
      if ("speechSynthesis" in window) {
        const msg = new window.SpeechSynthesisUtterance(text);
        msg.rate = 1.2;
        window.speechSynthesis.speak(msg);
      }
    }

    // ---- 10. RENDER ----
    return (
      <div
        role="region"
        aria-label="Transcript editor with chapters"
        style={{
          border: "1px solid #aaa",
          borderRadius: 6,
          minHeight: 120,
          padding: 10
        }}
      >
        {/* Visually hidden live region for screen reader announcement */}
        <div
          ref={liveRegionRef}
          aria-live="assertive"
          style={{
            position: "absolute",
            left: "-9999px",
            width: "1px",
            height: "1px",
            overflow: "hidden"
          }}
        />
        <Editor
          ref={editorComponentRef}
          editorState={editorState}
          onChange={newState =>
            setEditorState(filterEditorChange(newState, editorState))
          }
          spellCheck={false}
          keyBindingFn={keyBindingFn}
          handleKeyCommand={handleKeyCommand}
          handleBeforeInput={handleBeforeInput}
          handlePastedText={handlePastedText}
          blockRenderMap={blockRenderMap}
        />
      </div>
    );
  }
);
