import React from 'react';
import { Composition } from 'remotion';
import { VIDEO_PRESETS } from '@ai3d/shared';
import { PlanetLabVideo } from '../../../projects/Planet-Laboratory/src/remotion/PlanetLabVideo';
import { RemotionBasicDemo } from './compositions/RemotionBasicDemo';
import { ThreeRemotionDemo } from './compositions/ThreeRemotionDemo';

export const RemotionStudioRoot: React.FC = () => {
  const std = VIDEO_PRESETS['standard-1080p'];
  const quick = VIDEO_PRESETS['quick-preview'];
  const cinema = VIDEO_PRESETS['cinema-24fps'];
  const vert = VIDEO_PRESETS['vertical-9x16'];
  const sq = VIDEO_PRESETS['square-1x1'];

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
        id="PlanetLaboratory-Cinema24"
        component={PlanetLabVideo}
        durationInFrames={cinema.fps * 10}
        fps={cinema.fps}
        width={cinema.width}
        height={cinema.height}
        defaultProps={{
          showWatermark: false,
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
      <Composition
        id="PlanetLaboratory-Square"
        component={PlanetLabVideo}
        durationInFrames={sq.fps * 10}
        fps={sq.fps}
        width={sq.width}
        height={sq.height}
        defaultProps={{
          showWatermark: true,
          sunAngleDeg: 28,
          modelPublicPath: 'models/orbital_station.glb',
        }}
      />
      <Composition
        id="RemotionBasicDemo"
        component={RemotionBasicDemo}
        durationInFrames={std.fps * 5}
        fps={std.fps}
        width={std.width}
        height={std.height}
      />
      <Composition
        id="ThreeRemotionDemo"
        component={ThreeRemotionDemo}
        durationInFrames={std.fps * 5}
        fps={std.fps}
        width={std.width}
        height={std.height}
      />
    </>
  );
};
