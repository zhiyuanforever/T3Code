import path from 'node:path';
import { Config } from '@remotion/cli/config';

const studioRoot = path.resolve(process.cwd(), '..', '..');

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setPublicDir(path.resolve(process.cwd(), 'public'));
Config.overrideWebpackConfig((currentConfig) => ({
  ...currentConfig,
  resolve: {
    ...currentConfig.resolve,
    alias: {
      ...(currentConfig.resolve?.alias || {}),
      '@ai3d/shared': path.join(studioRoot, 'packages/shared/src/index.ts'),
      '@ai3d/animation-engine': path.join(studioRoot, 'packages/animation-engine/src/index.ts'),
      '@ai3d/three-components': path.join(studioRoot, 'packages/three-components/src/index.ts'),
      '@ai3d/video-components': path.join(studioRoot, 'packages/video-components/src/index.tsx'),
      '@ai3d/utilities': path.join(studioRoot, 'packages/utilities/src/index.ts'),
    },
  },
}));
