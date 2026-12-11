import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export const AUDIO_CACHE_DIR = path.resolve(process.cwd(), "scripts/ad-audio-cache");
const VOICES_DIR = path.join(AUDIO_CACHE_DIR, "voices");
fs.mkdirSync(AUDIO_CACHE_DIR, { recursive: true });
fs.mkdirSync(VOICES_DIR, { recursive: true });

const SAMPLE_RATE = 44100;

function writeStereoWav(filePath, leftBuf, rightBuf) {
  const numSamples = leftBuf.length;
  const dataSize = numSamples * 4;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  const pcm = Buffer.allocUnsafe(dataSize);
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-0.98, Math.min(0.98, leftBuf[i]));
    const r = Math.max(-0.98, Math.min(0.98, rightBuf[i]));
    pcm.writeInt16LE(Math.round(l * 32767), i * 4);
    pcm.writeInt16LE(Math.round(r * 32767), i * 4 + 2);
  }
  fs.writeFileSync(filePath, Buffer.concat([header, pcm]));
}

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

const MUSIC_PRESETS = {
  pop: {
    bpm: 118,
    chords: [[60, 64, 67, 71], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 64]],
    bass: [36, 43, 45, 41],
    arp: [72, 76, 79, 84, 79, 76, 74, 79],
  },
  afro: {
    bpm: 108,
    chords: [[55, 59, 62, 66], [52, 55, 59, 64], [48, 52, 55, 60], [50, 54, 57, 62]],
    bass: [43, 40, 36, 38],
    arp: [67, 71, 74, 71, 76, 74, 71, 69],
  },
  sunny: {
    bpm: 122,
    chords: [[62, 66, 69, 74], [57, 61, 64, 69], [59, 62, 66, 71], [55, 59, 62, 67]],
    bass: [38, 45, 47, 43],
    arp: [74, 78, 81, 86, 81, 78, 76, 81],
  },
  uplift: {
    bpm: 114,
    chords: [[53, 57, 60, 65], [60, 64, 67, 72], [50, 53, 57, 62], [58, 62, 65, 70]],
    bass: [41, 36, 38, 34],
    arp: [69, 72, 77, 81, 77, 72, 74, 79],
  },
};

export function ensureMusicBed(styleKey = "pop") {
  const key = MUSIC_PRESETS[styleKey] ? styleKey : "pop";
  const outPath = path.join(AUDIO_CACHE_DIR, `music-${key}.wav`);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1_000_000) return outPath;

  const preset = MUSIC_PRESETS[key];
  const durationSec = 32;
  const totalSamples = SAMPLE_RATE * durationSec;
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const stepSec = 60 / preset.bpm / 2;
  const totalSteps = Math.floor(durationSec / stepSec);

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };

  for (let s = 0; s < totalSteps; s++) {
    const startSample = Math.floor(s * stepSec * SAMPLE_RATE);
    const barIdx = Math.floor(s / 8) % preset.chords.length;
    const stepInBar = s % 8;

    if (stepInBar === 0 || stepInBar === 4 || (key === "afro" && stepInBar === 3)) {
      const kickLen = Math.min(Math.floor(0.16 * SAMPLE_RATE), totalSamples - startSample);
      for (let i = 0; i < kickLen; i++) {
        const t = i / SAMPLE_RATE;
        const val = Math.sin(2 * Math.PI * (50 + 95 * Math.exp(-t * 32)) * t) * Math.exp(-t * 18) * 0.42;
        left[startSample + i] += val;
        right[startSample + i] += val;
      }
    }

    if (stepInBar === 2 || stepInBar === 6) {
      const snapLen = Math.min(Math.floor(0.08 * SAMPLE_RATE), totalSamples - startSample);
      for (let i = 0; i < snapLen; i++) {
        const t = i / SAMPLE_RATE;
        const val = (Math.sin(2 * Math.PI * 1650 * t) * 0.35 + nextRand() * 0.65) * Math.exp(-t * 48) * 0.16;
        left[startSample + i] += val * 0.9;
        right[startSample + i] += val * 1.1;
      }
    }

    {
      const hatLen = Math.min(Math.floor(0.035 * SAMPLE_RATE), totalSamples - startSample);
      const accent = stepInBar % 2 === 1 ? 0.08 : 0.045;
      for (let i = 0; i < hatLen; i++) {
        const val = nextRand() * Math.exp(-(i / SAMPLE_RATE) * 95) * accent;
        left[startSample + i] += val * (stepInBar % 2 === 0 ? 1.1 : 0.7);
        right[startSample + i] += val * (stepInBar % 2 === 0 ? 0.7 : 1.1);
      }
    }

    if (stepInBar === 0) {
      const chordLen = Math.min(Math.floor(stepSec * 7.8 * SAMPLE_RATE), totalSamples - startSample);
      const chord = preset.chords[barIdx];
      for (let i = 0; i < chordLen; i++) {
        const t = i / SAMPLE_RATE;
        const env = Math.min(1, t / 0.025) * Math.exp(-t * 1.1) * 0.055;
        let sumL = 0, sumR = 0;
        for (let n = 0; n < chord.length; n++) {
          const f = midiToFreq(chord[n]);
          const osc = Math.sin(2 * Math.PI * f * t) + 0.18 * Math.sin(4 * Math.PI * f * t);
          const pan = n % 2 === 0 ? 0.85 : 1.15;
          sumL += osc * pan;
          sumR += osc * (2 - pan);
        }
        left[startSample + i] += sumL * env;
        right[startSample + i] += sumR * env;
      }
    }

    if (stepInBar === 0 || stepInBar === 3 || stepInBar === 4 || stepInBar === 6) {
      const bassLen = Math.min(Math.floor(stepSec * 1.6 * SAMPLE_RATE), totalSamples - startSample);
      const f = midiToFreq(preset.bass[barIdx] + (stepInBar === 6 ? 7 : 0));
      for (let i = 0; i < bassLen; i++) {
        const t = i / SAMPLE_RATE;
        const val = (Math.sin(2 * Math.PI * f * t) + 0.28 * Math.sin(4 * Math.PI * f * t)) * Math.min(1, t / 0.01) * Math.exp(-t * 4.5) * 0.22;
        left[startSample + i] += val;
        right[startSample + i] += val;
      }
    }

    if (stepInBar % 2 === 0 || stepInBar === 5) {
      const noteLen = Math.min(Math.floor(stepSec * 1.3 * SAMPLE_RATE), totalSamples - startSample);
      const f = midiToFreq(preset.arp[(s + barIdx) % preset.arp.length]);
      const panL = stepInBar % 4 === 0 ? 1.12 : 0.88;
      for (let i = 0; i < noteLen; i++) {
        const t = i / SAMPLE_RATE;
        const val = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(6 * Math.PI * f * t)) * Math.min(1, t / 0.008) * Math.exp(-t * 7.2) * 0.11;
        left[startSample + i] += val * panL;
        right[startSample + i] += val * (2 - panL);
      }
    }
  }

  writeStereoWav(outPath, left, right);
  return outPath;
}

function splitSpeechChunks(text, maxLen = 175) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return [clean];
  const clauses = clean.split(/(?<=[.!?,;])\s+/);
  const chunks = [];
  let cur = "";
  for (const c of clauses) {
    if (!cur) cur = c;
    else if (cur.length + 1 + c.length <= maxLen) cur += " " + c;
    else {
      chunks.push(cur);
      cur = c;
    }
  }
  if (cur) chunks.push(cur);
  return chunks.flatMap((chunk) => {
    if (chunk.length <= maxLen) return [chunk];
    const words = chunk.split(" ");
    const out = [];
    let part = "";
    for (const w of words) {
      if ((part + " " + w).trim().length > maxLen) {
        if (part) out.push(part);
        part = w;
      } else {
        part = (part + " " + w).trim();
      }
    }
    if (part) out.push(part);
    return out;
  });
}

async function fetchTtsChunk(chunk) {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en&q=${encodeURIComponent(chunk)}`;
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) throw new Error(`TTS HTTP ${resp.status}`);
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 400) throw new Error(`TTS short (${buf.length})`);
      return buf;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  throw lastErr;
}

export async function ensureRawVoiceMp3(id, spokenText) {
  const outMp3 = path.join(VOICES_DIR, `${id}.mp3`);
  if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 2500) return outMp3;

  const chunks = splitSpeechChunks(spokenText);
  const partBuffers = [];
  for (const chunk of chunks) {
    partBuffers.push(await fetchTtsChunk(chunk));
  }
  fs.writeFileSync(outMp3, Buffer.concat(partBuffers));
  return outMp3;
}

export async function prefetchVoices(items, concurrency = 8) {
  for (let i = 0; i < items.length; i += concurrency) {
    await Promise.all(
      items.slice(i, i + concurrency).map(async (it) => {
        try {
          await ensureRawVoiceMp3(it.id, it.spokenScript);
        } catch {}
      })
    );
  }
}

const VOICE_PROFILES = {
  man: { rateFactor: 0.86, eq: "bass=g=3:f=140,treble=g=2:f=4000" },
  adv: { rateFactor: 0.89, eq: "bass=g=2.5:f=150,treble=g=2.5:f=4200" },
  woman: { rateFactor: 0.99, eq: "treble=g=2.5:f=3800,equalizer=f=240:t=q:w=1.2:g=1.5" },
  duo: { rateFactor: 0.97, eq: "treble=g=2:f=3600" },
  boy: { rateFactor: 1.07, eq: "treble=g=2:f=4200" },
  girl: { rateFactor: 1.15, eq: "treble=g=3:f=4500" },
};

async function probeAudioDuration(filePath) {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1", filePath,
    ]);
    return Math.max(0.5, parseFloat(stdout.trim()) || 6);
  } catch {
    return 6;
  }
}

export async function renderAudioMix({ id, presenterKey = "woman", spokenText, duration, musicStyle = "pop", outWavPath }) {
  const musicWav = ensureMusicBed(musicStyle);
  let rawMp3 = null;
  try {
    rawMp3 = await ensureRawVoiceMp3(id, spokenText);
  } catch (err) {
    console.warn(`[audio] TTS failed for ${id}, fallback music-only:`, err?.message || err);
  }

  if (!rawMp3) {
    await execFileAsync("ffmpeg", [
      "-y", "-nostdin", "-i", musicWav, "-t", String(duration),
      "-af", `volume=0.55,afade=t=in:st=0:d=0.35,afade=t=out:st=${Math.max(0.5, duration - 0.6)}:d=0.6`,
      "-ar", "44100", "-ac", "2", outWavPath,
    ]);
    return outWavPath;
  }

  const prof = VOICE_PROFILES[presenterKey] || VOICE_PROFILES.woman;
  const rawDur = await probeAudioDuration(rawMp3);
  const pitchedDur = rawDur / prof.rateFactor;
  const maxAllowed = Math.max(2.5, duration - 0.75);
  let tempo = 1.0;
  if (pitchedDur > maxAllowed) tempo = Math.min(1.42, pitchedDur / maxAllowed);
  else if (pitchedDur < maxAllowed * 0.55) tempo = 0.96;

  const pitchRate = Math.round(24000 * prof.rateFactor);
  const voiceFilter = [
    `asetrate=${pitchRate}`, `aresample=44100`, `atempo=${tempo.toFixed(3)}`,
    prof.eq, `adelay=300|300`, `dynaudnorm=f=150:g=11`, `volume=1.32`,
  ].join(",");

  const fadeOutSt = Math.max(0.5, duration - 0.65).toFixed(2);
  const filterComplex = [
    `[0:a]${voiceFilter},apad=whole_dur=${duration}[v]`,
    `[1:a]atrim=0:${duration},volume=0.22,afade=t=in:st=0:d=0.3,afade=t=out:st=${fadeOutSt}:d=0.65[m]`,
    `[v][m]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.95[outa]`,
  ].join(";");

  await execFileAsync("ffmpeg", [
    "-y", "-nostdin", "-i", rawMp3, "-i", musicWav,
    "-filter_complex", filterComplex, "-map", "[outa]",
    "-t", String(duration), "-ar", "44100", "-ac", "2", outWavPath,
  ]);
  return outWavPath;
}
