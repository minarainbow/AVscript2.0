// RemotionVideo.jsx
import React from "react";
import { Sequence, Video } from "remotion";

export const RemotionVideo = ({ videoSrc, intervals, fps }) => {
  let frameOffset = 0;

  return (
    <>
      {intervals
        .filter(section => section.end > section.start) // <-- Filter here
        .map((section, idx) => {
          const sectionFrames = Math.round((section.end - section.start) * fps);
          const startFrame = Math.round(section.start * fps);
          const offset = frameOffset;
          frameOffset += sectionFrames;

          return (
            <Sequence
              key={idx}
              from={offset}
              durationInFrames={sectionFrames}
            >
              <Video
                src={videoSrc}
                startFrom={startFrame}
                endAt={startFrame + sectionFrames}
                playbackRate={1}
              />
            </Sequence>
          );
        })}
    </>
  );
};
