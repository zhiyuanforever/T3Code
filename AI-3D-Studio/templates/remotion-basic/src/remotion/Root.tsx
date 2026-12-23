import React from 'react';
import { Composition } from 'remotion';
import { VIDEO_PRESETS } from '@ai3d/shared';
import { MainVideo } from './Video';

export const ProjectRoot: React.FC = () => {
  const std = VIDEO_PRESETS['standard-1080p'];
  return (
    <Composition
      id="MainVideo"
      component={MainVideo}
      durationInFrames={std.fps * 5}
      fps={std.fps}
      width={std.width}
      height={std.height}
    />
  );
};
