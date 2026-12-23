import React from 'react';
import { Composition } from 'remotion';
import { VIDEO_PRESETS } from '@ai3d/shared';
import { PlanetLabVideo } from './PlanetLabVideo';

export const PlanetLabRoot: React.FC = () => {
  const std = VIDEO_PRESETS['standard-1080p'];
  const quick = VIDEO_PRESETS['quick-preview'];
  const vert = VIDEO_PRESETS['vertical-9x16'];

  return (
    <>
      <Composition
        id="PlanetLaboratory-1080p"
        component={PlanetLabVideo}
        durationInFrames={std.fps * 10}
        fps={std.fps}
        width={std.width}
        height={std.height}
        defaultProps={{
          showWatermark: true,
          sunAngleDeg: 28,
          modelPublicPath: 'models/orbital_station.glb',
        }}
      />
      <Composition
        id="PlanetLaboratory-Preview"
        component={PlanetLabVideo}
        durationInFrames={quick.fps * 10}
        fps={quick.fps}
        width={quick.width}
        height={quick.height}
        defaultProps={{
          showWatermark: true,
          sunAngleDeg: 28,
          modelPublicPath: 'models/orbital_station.glb',
        }}
      />
      <Composition
        id="PlanetLaboratory-Vertical"
        component={PlanetLabVideo}
        durationInFrames={vert.fps * 10}
        fps={vert.fps}
        width={vert.width}
        height={vert.height}
        defaultProps={{
          showWatermark: true,
          sunAngleDeg: 28,
          modelPublicPath: 'models/orbital_station.glb',
        }}
      />
    </>
  );
};
