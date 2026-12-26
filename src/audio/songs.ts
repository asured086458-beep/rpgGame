/**
 * Original music in numbered notation (jianpu), one token per eighth note:
 * 1 2 3 5 6 = pentatonic degrees, ' = octave up, , = octave down, - = hold, . = rest, | = bar line.
 * Percussion has one character per sixteenth: X strong, x soft, o rim, G gong, . rest.
 */
export type SongId = 'title' | 'battle' | 'boss';

export interface SongPart {
  instrument: 'string' | 'flute';
  volume: number;
  notes: string;
}

export interface Song {
  /** Quarter notes per minute. */
  bpm: number;
  /** Frequency of degree 1. */
  tonic: number;
  parts: SongPart[];
  drumVolume: number;
  drums: string;
}

const repeat = (s: string, n: number) => Array(n).fill(s).join(' | ');

export const SONGS: Record<SongId, Song> = {
  // Calm mountain morning, D gong mode
  title: {
    bpm: 76,
    tonic: 293.66,
    parts: [
      {
        instrument: 'flute',
        volume: 0.15,
        notes: `
          5 - 6 1' - 6 5 3 | 2 - 3 5 3 - - . | 2 - 3 5 6 - 5 3 | 2 - 1 2 - - - . |
          3 - 5 6 - 1' 6 5 | 6 - - - 5 3 2 3 | 5 - 6 1' 2' - 1' 6 | 5 - - - - - . . |
          1' - 2' 3' - 2' 1' 6 | 5 - 6 1' - - - . | 6 - 1' 6 5 - 3 2 | 3 - - - 2 - - . |
          5 - 6 1' - 6 5 3 | 2 - 3 5 3 - - . | 2 - 3 5 3 2 1 6, | 1 - - - - - . .`,
      },
      {
        instrument: 'string',
        volume: 0.27,
        notes: `
          1, 5, 1 3 5 3 1 5, | 6, 3 6 1' 6 3 1 3 | 2, 6, 2 5 6 5 2 6, | 5,, 2, 5, 2 5 2 5, 2, |
          6,, 3, 6, 1 3 1 6, 3, | 2, 6, 2 5 6 5 2 6, | 5,, 2, 5, 2 5 2 5, 2, | 1, 5, 1 3 5 3 1 5, |
          6,, 3, 6, 1 3 1 6, 3, | 1, 5, 1 3 5 3 1 5, | 2, 6, 2 5 6 5 2 6, | 5,, 2, 5, 2 5 2 5, 2, |
          1, 5, 1 3 5 3 1 5, | 6,, 3, 6, 1 3 1 6, 3, | 5,, 2, 5, 2 5 2 5, 2, | 1, 5, 1 3 5 - 1' -`,
      },
    ],
    drumVolume: 0.16,
    drums: repeat('x.......o...o...', 16),
  },

  // Steady march, A yu mode
  battle: {
    bpm: 112,
    tonic: 261.63,
    parts: [
      {
        instrument: 'flute',
        volume: 0.13,
        notes: `
          6 - 6 5 6 - 1' - | 6 5 3 5 6 - - . | 3 - 3 2 3 - 5 - | 3 2 1 2 3 - - . |
          6 - 6 5 6 - 1' 2' | 3' - 2' 1' 6 - - . | 5 6 1' 6 5 3 2 3 | 6, - - - - - . . |
          3' - 3' 2' 1' - 2' - | 1' 6 5 6 1' - - . | 2' - 2' 1' 6 - 5 - | 3 5 6 5 3 - - . |
          6 1' 6 5 3 5 3 2 | 1 2 3 5 6 - - . | 1' - 6 5 3 2 3 5 | 6 - - - - - . . |
          ${repeat('. . . . . . . .', 4)}`,
      },
      {
        instrument: 'string',
        volume: 0.24,
        notes: `
          6,, 6, 3 6, 5 6, 3 6, | 6,, 6, 3 6, 5 6, 3 5, | 3,, 3, 6, 3, 1 3, 6, 3, | 3,, 3, 6, 3, 2 3, 6, 3, |
          6,, 6, 3 6, 5 6, 3 6, | 1, 1 5 1 6 1 5 1 | 2, 2 5 2 6 2 5 2 | 6,, 6, 3 6, 5 6, 3 6, |
          1, 1 5 1 6 1 5 1 | 6,, 6, 3 6, 5 6, 3 6, | 2, 2 5 2 6 2 5 2 | 3,, 3, 6, 3, 1 3, 6, 3, |
          6,, 6, 3 6, 5 6, 3 6, | 1, 1 5 1 6 1 5 1 | 2, 2 5 2 3,, 3, 6, 3, | 6,, 6, 3 6, 5 6, 3 6, |
          6 1' 6 5 6 5 3 5 | 3 5 3 2 3 2 1 2 | 1 2 1 6, 1 2 3 5 | 6 - 3 - 6, - . .`,
      },
    ],
    drumVolume: 0.3,
    drums: `${repeat('X..xo.x.X.x.o...', 15)} | X..xo.x.X.X.XxXx | ${repeat('X.x.X.xxX.x.X.o.', 3)} | X.X.X.XxX.......`,
  },

  // Boss fight and duel, E yu mode
  boss: {
    bpm: 138,
    tonic: 196,
    parts: [
      {
        instrument: 'flute',
        volume: 0.13,
        notes: `
          6 - - 5 6 1' 6 - | 3 - - 2 3 5 3 - | 6 - 1' 2' 3' - 2' 1' | 2' - - - 6 - . . |
          3' - 3' 2' 3' - 6 - | 1' - 1' 6 1' - 5 - | 6 5 3 2 3 5 6 1' | 6 - - - - - . . |
          ${repeat('. . . . . . . .', 4)} |
          6' - - 5' 3' - - . | 5' - - 3' 2' - - . | 3' 2' 1' 6 1' 2' 3' 5' | 6' - - - - - . .`,
      },
      {
        instrument: 'string',
        volume: 0.27,
        notes: `
          6,, 6,, 6, 6,, 5, 6,, 6, 6,, | 6,, 6,, 6, 6,, 5, 6,, 3, 5, | 6,, 6,, 6, 6,, 5, 6,, 6, 6,, | 2, 2, 2 2, 1 2, 6, 2, |
          6,, 6,, 6, 6,, 5, 6,, 6, 6,, | 1, 1, 1 1, 6, 1, 5, 1, | 2, 2, 2 2, 3, 3, 3 3, | 6,, 6,, 6, 6,, 5, 6,, 6, 6,, |
          6, 1 3 6 3 1 6, 1 | 5, 1 3 5 3 1 5, 1 | 6, 2 3 6 3 2 6, 2 | 3, 6, 1 3 5 3 1 6, |
          6,, 6,, 6, 6,, 5, 6,, 6, 6,, | 5,, 5,, 5, 5,, 3, 5,, 5, 5,, | 1, 1, 1 1, 2, 2, 2 2, | 6,, 6,, 6, 6,, 5, 6,, 6, 6,,`,
      },
    ],
    drumVolume: 0.36,
    drums: `G.xxX.x.X.xxX.x. | ${repeat('X.xxX.x.X.xxX.x.', 6)} | X.xxX.xxXxXxXXXX | G...x...X...x.x. | ${repeat('X...x...X...x.x.', 2)} | X.X.X.X.XxXxXxXx | G.xxX.x.X.xxX.x. | ${repeat('X.xxX.x.X.xxX.x.', 2)} | X.xxX.xxXxXxXXXX`,
  },
};

export interface NoteEvent {
  /** Position in quarter notes from the start of the song. */
  beat: number;
  /** Length in quarter notes. */
  beats: number;
  instrument: 'string' | 'flute' | 'drum' | 'rim' | 'gong';
  /** 0 for percussion. */
  freq: number;
  volume: number;
}

const SEMITONES: Record<string, number> = { '1': 0, '2': 2, '3': 4, '5': 7, '6': 9 };

/** Turns the notation into events sorted by time. */
export function parseSong(song: Song): { events: NoteEvent[]; beats: number } {
  const events: NoteEvent[] = [];
  let beats = 0;
  for (const part of song.parts) {
    let beat = 0;
    let held: NoteEvent | null = null;
    for (const token of part.notes.split(/[\s|]+/).filter(Boolean)) {
      if (token === '-') {
        if (held) held.beats += 0.5;
      } else if (token === '.') {
        held = null;
      } else {
        const semitone = SEMITONES[token[0]];
        if (semitone === undefined) throw new Error(`Unknown note ${token}`);
        const octave = token.split("'").length - token.split(',').length;
        held = {
          beat,
          beats: 0.5,
          instrument: part.instrument,
          freq: song.tonic * Math.pow(2, octave + semitone / 12),
          volume: part.volume,
        };
        events.push(held);
      }
      beat += 0.5;
    }
    beats = Math.max(beats, beat);
  }
  let hit = 0;
  for (const ch of song.drums.replace(/[\s|]/g, '')) {
    if (ch !== '.') {
      events.push({
        beat: hit * 0.25,
        beats: 0.25,
        instrument: ch === 'o' ? 'rim' : ch === 'G' ? 'gong' : 'drum',
        freq: 0,
        volume: song.drumVolume * (ch === 'X' ? 1 : ch === 'G' ? 0.8 : 0.5),
      });
    }
    hit++;
  }
  beats = Math.max(beats, hit * 0.25);
  events.sort((a, b) => a.beat - b.beat);
  return { events, beats };
}
