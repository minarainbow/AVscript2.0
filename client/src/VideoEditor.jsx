import React from "react";
import { Player } from "@remotion/player";
import { RemotionVideo } from "./RemotionVideo";

export const VideoEditor = React.forwardRef(
  ({ videoSrc, intervals }, ref) => {
    const fps = 30;
    const durationInFrames = intervals.reduce(
      (sum, s) => sum + Math.round((s.end - s.start) * fps),
      0
    );
    return (
      <Player
        ref={ref}
        component={RemotionVideo}
        inputProps={{ videoSrc, intervals, fps }}
        durationInFrames={durationInFrames}
        fps={fps}
        compositionWidth={640}
        compositionHeight={360}
        controls
        autoPlay={false}
      />
    );
  }
);
