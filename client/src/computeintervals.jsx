export function computeCutIntervals(keptWords, allWords, deletedPauses = []) {
  if (!keptWords.length) return [];

  let intervals = [];
  let curStart = keptWords[0].start;
  let lastEnd = keptWords[0].end;

  for (let i = 1; i < keptWords.length; ++i) {
    const prev = keptWords[i - 1];
    const cur = keptWords[i];
    const gap = cur.start - prev.end;

    // Check for a long pause and if it's NOT deleted
    if (
      gap >= 3.0 &&
      !deletedPauses.some(
        p =>
          Math.abs(p.pauseStart - prev.end) < 0.01 &&
          Math.abs(p.pauseEnd - cur.start) < 0.01
      )
    ) {
      // End current interval at prev.end, start new at cur.start
      intervals.push({ start: curStart, end: prev.end });
      curStart = cur.start;
    }
    lastEnd = cur.end;
  }
  // Add last interval
  intervals.push({ start: curStart, end: lastEnd });

  return intervals;
}
