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
    },
    "pause": {
      element: "div",
      wrapper: <section aria-label="pause-block" />
    }
  })
);

// Custom style for pause blocks (optional)
function blockStyleFn(block) {
  if (block.getType() === "pause") {
    return "pause-block";
  }
  return "";
}

export const TranscriptEditor = forwardRef(
  ({ transcriptWords, setKeptWords, onSpaceOnWord, onPauseDeleted }, ref) => {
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
        // Gather all words until the next chapter or next pause
        const nextChapterIdx =
          curChapterIdx < chaptersList.length
            ? chaptersList[curChapterIdx].startWordIdx
            : transcriptWords.length;
        let paraWords = [];
        let paraStartIdx = i;
        while (i < nextChapterIdx) {
          paraWords.push(transcriptWords[i].word);
          // Check for a pause (insert after this block)
          if (i + 1 < transcriptWords.length) {
            const gap = transcriptWords[i + 1].start - transcriptWords[i].end;
            if (gap >= 3.0) {
              i++;
              break;
            }
          }
          i++;
        }
        if (paraWords.length > 0) {
          blocks.push({
            type: "unstyled",
            text: paraWords.join(" "),
            data: { startWordIdx: paraStartIdx, endWordIdx: i - 1 }
          });
        }
        // Add pause block if appropriate
        if (
          i < transcriptWords.length &&
          i > 0 &&
          transcriptWords[i].start - transcriptWords[i - 1].end >= 3.0
        ) {
          const gap = transcriptWords[i].start - transcriptWords[i - 1].end;
          blocks.push({
            type: "pause",
            text: `[Pause: ${gap.toFixed(1)}s]`,
            data: {
              pauseStart: transcriptWords[i - 1].end,
              pauseEnd: transcriptWords[i].start,
              duration: gap
            }
          });
        }
      }
      return convertFromRaw({ blocks, entityMap: {} });
    }

    const [editorState, setEditorState] = useState(() =>
      EditorState.createWithContent(buildInitialContent())
    );

    // ---- 2. Imperative handle for parent (focus, focusWord)
    useImperativeHandle(ref, () => ({
      focus: () => {
        if (editorComponentRef.current) editorComponentRef.current.focus();
      },
      focusWord: (wordIdx) => {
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
          offset += (words[i]?.length ?? 0) + 1;
        }
        if (offset > text.length) offset = text.length;
        const blockKey = block.getKey();
        const selection = SelectionState.createEmpty(blockKey).merge({
          anchorOffset: offset,
          focusOffset: offset
        });
        setEditorState(EditorState.forceSelection(editorState, selection));
        setTimeout(() => {
          if (editorComponentRef.current) editorComponentRef.current.focus();
        }, 0);
      }
    }));

    // ---- API + TTS ----
const SERVER_URL =
  import.meta.env.VITE_SERVER_URL || "https://avscript2-0.onrender.com";

async function fetchOpenAIDescription(imageUrl) {
  try {
    const response = await fetch(`${SERVER_URL}/image-describe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageUrl })
    });
    if (!response.ok) throw new Error("Proxy server error");
    const data = await response.json();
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


    // ---- 3. Detect pause deletion
    const prevPausesRef = useRef([]);
    useEffect(() => {
      const content = editorState.getCurrentContent();
      const blocksArray = content.getBlocksAsArray();
      const currentPauses = blocksArray
        .filter(block => block.getType() === "pause")
        .map(block => {
          const data = block.getData();
          return {
            pauseStart: data.get("pauseStart"),
            pauseEnd: data.get("pauseEnd")
          };
        });
      const prevPauses = prevPausesRef.current;
      if (prevPauses.length) {
        for (const prevPause of prevPauses) {
          const stillExists = currentPauses.some(
            p =>
              Math.abs(p.pauseStart - prevPause.pauseStart) < 0.01 &&
              Math.abs(p.pauseEnd - prevPause.pauseEnd) < 0.01
          );
          if (!stillExists && typeof onPauseDeleted === "function") {
            onPauseDeleted(prevPause.pauseStart, prevPause.pauseEnd);
          }
        }
      }
      prevPausesRef.current = currentPauses;
    }, [editorState, onPauseDeleted]);

    // ---- 4. Key Handlers (fully editable, space still triggers play/pause)
    const keyBindingFn = (e) => {
      if (e.key === " " && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        return "play-pause";
      }
      if (e.key.toLowerCase() === "i" && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        return "inspect";
      }
      return getDefaultKeyBinding(e);
    };

    function handleEditorChange(newEditorState) {
      setEditorState(newEditorState);
      if (setKeptWords) {
        // Only consider real word blocks (unstyled)
        const content = newEditorState.getCurrentContent();
        const blocks = content.getBlocksAsArray();
        let newWords = [];
        for (let block of blocks) {
          if (block.getType() === "unstyled") {
            const blockText = block.getText();
            const words = blockText.match(/\S+/g) || [];
            newWords = newWords.concat(words);
          }
        }
        // Map to transcriptWords
        let cursor = 0;
        const updatedKeptWords = [];
        for (const w of newWords) {
          while (
            cursor < transcriptWords.length &&
            transcriptWords[cursor].word !== w
          ) {
            cursor++;
          }
          if (cursor < transcriptWords.length) {
            updatedKeptWords.push(transcriptWords[cursor]);
            cursor++;
          }
        }
        setKeptWords(updatedKeptWords);
      }
    }

    const handleKeyCommand = (command, _editorState) => {
      if (command === "play-pause") {
        // Get wordIdx under cursor, or handle pause
        const selection = _editorState.getSelection();
        const content = _editorState.getCurrentContent();
        const blockKey = selection.getAnchorKey();
        const block = content.getBlockForKey(blockKey);
        if (block.getType() === "pause") {
          // Optional: move focus to next block if playing from pause block
          const blocksArray = content.getBlocksAsArray();
          const idx = blocksArray.findIndex(b => b.getKey() === blockKey);
          if (idx !== -1 && idx < blocksArray.length - 1) {
            const nextBlock = blocksArray[idx + 1];
            const selection = SelectionState.createEmpty(nextBlock.getKey());
            setEditorState(EditorState.forceSelection(_editorState, selection));
            setTimeout(() => {
              if (editorComponentRef.current) editorComponentRef.current.focus();
            }, 0);
          }
          return "handled";
        }
        // Otherwise, play/pause based on word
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
          if (onSpaceOnWord) onSpaceOnWord(globalWordIdx);
          setTimeout(() => {
            if (editorComponentRef.current) editorComponentRef.current.focus();
          }, 0);
          return "handled";
        }
        return "not-handled";
      }
      if (command === "inspect") {
        const selection = _editorState.getSelection();
        const content = _editorState.getCurrentContent();
        const blockKey = selection.getAnchorKey();
        const block = content.getBlockForKey(blockKey);
      
        let wordIdx = null;
        if (block.getType() === "pause") {
          // Optionally ignore or provide special pause description
          speakTTS("This is a pause in the video.");
          return "handled";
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
            wordIdx = startIdx + wordIdxInBlock;
          }
        }
        if (wordIdx != null) {
          // Compose image URL for this word index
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
      
      return "not-handled";
    };

    // ---- 5. Render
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
          onChange={handleEditorChange}
          spellCheck={false}
          keyBindingFn={keyBindingFn}
          handleKeyCommand={handleKeyCommand}
          blockRenderMap={blockRenderMap}
          blockStyleFn={blockStyleFn}
        />
      </div>
    );
  }
);
