import React from 'react';
import { Composition } from 'remotion';
import { JeemetryFilm } from './JeemetryFilm';
import { FPS, HEIGHT, TOTAL_FRAMES, WIDTH } from './theme';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="JeemetryFilm"
      component={JeemetryFilm}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />
  );
};
