import React from "react";
import chapters from "./chapters.json";
import transcriptWords from "./shopping.json";
import { TranscriptEditor } from "./TranscriptEditor";

export default function TranscriptEditorWithChapters({ keptWords, setKeptWords, ...rest }) {
  function getChapterWordRange(chapter, nextChapter) {
    // Compute the slice indices for this chapter
    const startIdx = chapter.startWordIdx;
    const endIdx = nextChapter ? nextChapter.startWordIdx : transcriptWords.length;
    return [startIdx, endIdx];
  }

  function getKeptWordsForChapter(startIdx, endIdx) {
    // Only words in this chapter range, in transcript order
    const keptInChapter = [];
    for (let idx = startIdx; idx < endIdx; idx++) {
      const word = transcriptWords[idx];
      if (keptWords.includes(word)) {
        keptInChapter.push(word);
      }
    }
    return keptInChapter;
  }

  const rendered = [];
  chapters.forEach((chapter, i) => {
    const nextChapter = chapters[i + 1];
    const [startIdx, endIdx] = getChapterWordRange(chapter, nextChapter);
    const allWordsForChapter = transcriptWords.slice(startIdx, endIdx);
    const keptInChapter = getKeptWordsForChapter(startIdx, endIdx);

    if (keptInChapter.length) {
      rendered.push(
        <h2
          key={chapter.id}
          tabIndex={0}
          aria-level={2}
          role="heading"
          style={{
            background: "#f3f3f3",
            color: "#512c12",
            margin: "16px 0 4px 0",
            padding: "4px 8px",
            borderRadius: 4,
            fontSize: 20,
            fontWeight: 700,
          }}
        >
          {chapter.title}
        </h2>
      );
      rendered.push(
        <TranscriptEditor
          key={chapter.id + "-editor"}
          allWords={allWordsForChapter}       // ONLY words for this chapter
          keptWords={keptInChapter}          // ONLY kept words for this chapter
          setKeptWords={chapterKeptWords => {
            // Update parent keptWords, replacing only this chapter's part
            const nonChapterWords = keptWords.filter(w => {
              const idx = transcriptWords.indexOf(w);
              return idx < startIdx || idx >= endIdx;
            });
            setKeptWords([...nonChapterWords, ...chapterKeptWords].sort(
              (a, b) => transcriptWords.indexOf(a) - transcriptWords.indexOf(b)
            ));
          }}
          // Don't pass the global editorState/setEditorState unless you want only one big undo/redo stack
          {...rest}
        />
      );
    }
  });

  if (!rendered.length) {
    rendered.push(
      <div key="no-content" style={{ color: "#888", marginTop: 40 }}>
        No transcript content remaining.
      </div>
    );
  }

  return (
    <div role="region" aria-label="Transcript with chapters">
      {rendered}
    </div>
  );
}
