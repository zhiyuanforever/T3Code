import path from 'node:path';
import { renderStudioVideo } from './render-video.mjs';
import { STUDIO_DIRS } from './lib/paths.mjs';

const args = process.argv.slice(2);
const compositionIdx = args.indexOf('--composition');
const composition = compositionIdx >= 0 ? args[compositionIdx + 1] : 'PlanetLaboratory-Preview';
const framesIdx = args.indexOf('--frames');
const frames = framesIdx >= 0 ? args[framesIdx + 1] : '0-71';

renderStudioVideo({
  composition,
  preset: 'quick-preview',
  project: 'Planet-Laboratory',
  output: path.join(STUDIO_DIRS.videos, 'planet-laboratory-quick-preview.mp4'),
  frames,
  stillFrame: null,
  concurrency: 4,
  gl: 'angle',
  durationSec: null,
  propsJson: '{}',
}).catch((err) => {
  console.error('[preview] 快速预览渲染失败:', err.message);
  process.exit(1);
});
