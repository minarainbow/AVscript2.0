import React, { useState, useMemo, useEffect, useRef } from "react";
import transcriptWords from "./shopping.json";
import { computeCutIntervals } from "./computeintervals";
import { VideoEditor } from "./VideoEditor";
import { TranscriptEditor } from "./TranscriptEditor";
import { ApiKeyField } from "./ApiKeyField";
import { prefetch } from "remotion";
import { EditorState, ContentState } from "draft-js";

// Your public video URL
const videoUrl = "https://pub-cc3528f03bcd441aa5aba17d8df00b45.r2.dev/shopping.mp4";

const FPS = 30;

export default function App() {
  const [editorState, setEditorState] = useState(() =>
    EditorState.createWithContent(ContentState.createFromText(
      transcriptWords.map(w => w.word).join(" ")
    ))
  );
  const [keptWords, setKeptWords] = useState(transcriptWords);

  const intervals = useMemo(
    () => computeCutIntervals(keptWords, transcriptWords),
    [keptWords]
  );

  // Preloading
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [prefetchedVideoUrl, setPrefetchedVideoUrl] = useState(null);

  useEffect(() => {
    let free, waitUntilDone;
    const { free: freeFunc, waitUntilDone: waitFunc } = prefetch(videoUrl, {
      method: "blob-url",
    });
    free = freeFunc;
    waitUntilDone = waitFunc;
    waitUntilDone().then((blobUrl) => {
      setPrefetchedVideoUrl(blobUrl);
      setVideoLoaded(true);
      console.log("Video has finished loading");
    });
    return () => { if (free) free(); };
  }, [videoUrl]);

  // Editor state in parent so we can control cursor from outside
  const initialText = transcriptWords.map(w => w.word).join(" ");
  const transcriptEditorRef = useRef();

  // --- Player control via ref ---
  const playerRef = useRef();

  // Map from transcript/cut word index to composed video frame
  function getFrameForWordIndex(wordIdx) {
    if (!keptWords.length || !intervals.length) return 0;
    let frame = 0, wordCounter = 0;
    for (const interval of intervals) {
      // All words in this interval
      const startIdx = transcriptWords.findIndex(
        w => w.start === interval.start && w.end === interval.end
      );
      const endIdx = transcriptWords.findLastIndex(
        w => w.start === interval.start && w.end === interval.end
      );
      const wordsInInterval = keptWords.filter(w => w.start >= interval.start && w.end <= interval.end);
      for (let i = 0; i < wordsInInterval.length; i++, wordCounter++) {
        if (wordCounter === wordIdx) {
          // This is the word!
          const offset = wordsInInterval[i].start - interval.start;
          return frame + Math.round(offset * FPS);
        }
      }
      frame += Math.round((interval.end - interval.start) * FPS);
    }
    return 0;
  }

  // Map from frame to keptWords index
  function getWordIndexForFrame(frame) {
    if (!keptWords.length || !intervals.length) return 0;
    let frameCounter = 0;
    let wordCounter = 0;
    for (const interval of intervals) {
      const intervalFrames = Math.round((interval.end - interval.start) * FPS);
      if (frame < frameCounter + intervalFrames) {
        // frame is inside this interval
        const secondsInInterval = (frame - frameCounter) / FPS;
        // Find nearest word whose start <= secondsInInterval
        let candidate = 0;
        for (let i = 0; i < keptWords.length; ++i) {
          if (keptWords[i].start >= interval.start && keptWords[i].end <= interval.end) {
            const wordStartOffset = keptWords[i].start - interval.start;
            if (wordStartOffset >= secondsInInterval) {
              return i === 0 ? 0 : i - 1;
            }
            candidate = i;
          }
        }
        return candidate;
      }
      frameCounter += intervalFrames;
      // move wordCounter forward for each word in this interval
      for (let i = 0; i < keptWords.length; ++i) {
        if (keptWords[i].start >= interval.start && keptWords[i].end <= interval.end) wordCounter++;
      }
    }
    return wordCounter;
  }

  // Spacebar handler
  const handleTranscriptSpace = (wordIdx) => {
    if (!videoLoaded || !intervals.length || !playerRef.current) return;

    if (!playerRef.current.isPlaying()) {
      // Jump to frame and play
      const frame = getFrameForWordIndex(wordIdx);
      playerRef.current.seekTo(frame);
      playerRef.current.play();
      // Always restore focus to transcript editor
      setTimeout(() => {
        if (transcriptEditorRef.current) transcriptEditorRef.current.focus();
      }, 0);
    } else {
      // Pause and move caret to current word, and focus the editor
      playerRef.current.pause();
      const currentFrame = playerRef.current.getCurrentFrame();
      const wordIndex = getWordIndexForFrame(currentFrame);
      if (transcriptEditorRef.current) {
        transcriptEditorRef.current.focusWord(wordIndex);
        // This will also focus the editor
      }
    }
  };


  return (
    <div style={{ display: "flex", height: "100vh", fontSize: 18 }}>
      <div style={{ flex: 1, borderRight: "1px solid #ddd", padding: 20 }}>
        <h2>Video Player</h2>
        {!videoLoaded ? (
          <div role="status" aria-live="polite">Loading video...</div>
        ) : (
          <VideoEditor
            ref={playerRef}
            videoSrc={prefetchedVideoUrl}
            intervals={intervals}
          />
        )}
      </div>
      <div style={{ flex: 1, padding: 20 }}>
        <h2>Transcript Editor</h2>
        <ApiKeyField />
        <TranscriptEditor
          ref={transcriptEditorRef}
          transcriptWords={transcriptWords}
          editorState={editorState}
          setEditorState={setEditorState}
          setKeptWords={setKeptWords}
          onSpaceOnWord={handleTranscriptSpace}
        />
      </div>
    </div>
  );
}