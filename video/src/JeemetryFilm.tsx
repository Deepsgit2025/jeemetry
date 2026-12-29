import React from 'react';
import { Audio, Sequence, staticFile } from 'remotion';
import { FPS } from './theme';
import { Scene1Lamp } from './scenes/Scene1Lamp';
import { Scene2Door } from './scenes/Scene2Door';
import { Scene3Books } from './scenes/Scene3Books';
import { Scene4PyqNotes } from './scenes/Scene4PyqNotes';
import { Scene5PaperBuilder } from './scenes/Scene5PaperBuilder';
import { Scene6Progress } from './scenes/Scene6Progress';
import { Scene7Morning } from './scenes/Scene7Morning';
import { Scene8End } from './scenes/Scene8End';

const VOICE_CLIPS = [
  { file: 'audio/vo_1_sync.mp3', startSec: 0.15 },
  { file: 'audio/vo_2_sync.mp3', startSec: 4.45 },
  { file: 'audio/vo_3_sync.mp3', startSec: 11.35 },
  { file: 'audio/vo_4_sync.mp3', startSec: 18.2 },
  { file: 'audio/vo_5_sync.mp3', startSec: 26.25 },
  { file: 'audio/vo_6_sync.mp3', startSec: 33.25 },
  { file: 'audio/vo_7_sync.mp3', startSec: 40.25 },
  { file: 'audio/vo_8_sync.mp3', startSec: 46.15 },
];

export const JeemetryFilm: React.FC = () => {
  return (
    <div style={{ flex: 1, backgroundColor: '#202321', display: 'flex' }}>
      {/* Soft piano + subtle SFX track (ducked during VO, silent 17s-18s) */}
      <Audio src={staticFile('audio/bgm_piano.wav')} volume={0.85} />

      {/* Synced Hinglish voiceover clips (hi-IN-MadhurNeural) */}
      {VOICE_CLIPS.map((clip) => (
        <Sequence key={clip.file} from={Math.round(clip.startSec * FPS)}>
          <Audio src={staticFile(clip.file)} volume={1.0} />
        </Sequence>
      ))}

      {/* 0-4s (0..120) */}
      <Sequence from={0 * FPS} durationInFrames={4 * FPS}>
        <Scene1Lamp />
      </Sequence>

      {/* 4-11s (120..330) */}
      <Sequence from={4 * FPS} durationInFrames={7 * FPS}>
        <Scene2Door />
      </Sequence>

      {/* 11-18s (330..540) — freezes at 17s (frame 510) for beat silence */}
      <Sequence from={11 * FPS} durationInFrames={7 * FPS}>
        <Scene3Books />
      </Sequence>

      {/* 18-26s (540..780) */}
      <Sequence from={18 * FPS} durationInFrames={8 * FPS}>
        <Scene4PyqNotes />
      </Sequence>

      {/* 26-33s (780..990) */}
      <Sequence from={26 * FPS} durationInFrames={7 * FPS}>
        <Scene5PaperBuilder />
      </Sequence>

      {/* 33-40s (990..1200) */}
      <Sequence from={33 * FPS} durationInFrames={7 * FPS}>
        <Scene6Progress />
      </Sequence>

      {/* 40-46s (1200..1380) */}
      <Sequence from={40 * FPS} durationInFrames={6 * FPS}>
        <Scene7Morning />
      </Sequence>

      {/* 46-50s (1380..1500) */}
      <Sequence from={46 * FPS} durationInFrames={4 * FPS}>
        <Scene8End />
      </Sequence>
    </div>
  );
};
