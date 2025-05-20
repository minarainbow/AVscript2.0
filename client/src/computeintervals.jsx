// computeCutIntervals.js
export function computeCutIntervals(keptWords, allWords) {
  if (!keptWords.length) return [];
  // Find the indices in the original array
  const originalIndices = keptWords.map(word => allWords.indexOf(word));
  // Group consecutive indices
  let intervals = [];
  let startIdx = 0;
  while (startIdx < originalIndices.length) {
    let endIdx = startIdx;
    while (
      endIdx + 1 < originalIndices.length &&
      originalIndices[endIdx + 1] === originalIndices[endIdx] + 1
    ) {
      endIdx++;
    }
    const from = originalIndices[startIdx];
    const to = originalIndices[endIdx];
    intervals.push({
      start: allWords[from].start,
      end: allWords[to].end,
    });
    startIdx = endIdx + 1;
  }
  return intervals;
}
