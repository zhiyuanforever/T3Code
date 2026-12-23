import React from 'react';
import { Composition } from 'remotion';
import { VIDEO_PRESETS } from '@ai3d/shared';
import { ProjectVideo } from './Video';

export const ProjectRoot: React.FC = () => {
  const std = VIDEO_PRESETS['standard-1080p'];
  return (
    <Composition
      id="MainVideo"
      component={ProjectVideo}
      durationInFrames={std.fps * 10}
      fps={std.fps}
      width={std.width}
      height={std.height}
    />
  );
};
