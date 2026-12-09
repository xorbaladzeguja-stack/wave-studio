function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

export async function generateDemoBeatBlob(): Promise<Blob> {
  const sampleRate = 44100;
  const bpm = 120;
  const beatDur = 60 / bpm; // 0.5s per beat
  const totalBeats = 32; // 16 seconds
  const duration = totalBeats * beatDur;
  const offline = new OfflineAudioContext(2, Math.floor(sampleRate * duration), sampleRate);

  const master = offline.createGain();
  master.gain.value = 0.85;
  master.connect(offline.destination);

  // Reusable noise buffer for hats & snare
  const noiseLen = Math.floor(sampleRate * 0.25);
  const noiseBuf = offline.createBuffer(1, noiseLen, sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const bassNotes = [55, 55, 65.41, 73.42, 49, 49, 61.74, 65.41]; // A1, C2, D2, G1...
  const chordRoots = [220, 261.63, 196, 174.61]; // Am, C, G, F

  for (let beat = 0; beat < totalBeats; beat++) {
    const t = beat * beatDur;

    // Punchy Kick on every beat (120 BPM 4-on-the-floor)
    const kickOsc = offline.createOscillator();
    const kickGain = offline.createGain();
    kickOsc.type = 'sine';
    kickOsc.frequency.setValueAtTime(145, t);
    kickOsc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    kickGain.gain.setValueAtTime(0.9, t);
    kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    kickOsc.connect(kickGain).connect(master);
    kickOsc.start(t);
    kickOsc.stop(t + 0.38);

    // Snare/Clap on beats 1 and 3 (backbeat)
    if (beat % 2 === 1) {
      const snare = offline.createBufferSource();
      snare.buffer = noiseBuf;
      const filter = offline.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.8;
      const sg = offline.createGain();
      sg.gain.setValueAtTime(0.45, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      snare.connect(filter).connect(sg).connect(master);
      snare.start(t);
      snare.stop(t + 0.21);
    }

    // Crisp 8th-note Hi-hats
    for (let sub = 0; sub < 2; sub++) {
      const ht = t + sub * (beatDur / 2);
      const hat = offline.createBufferSource();
      hat.buffer = noiseBuf;
      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7500;
      const hg = offline.createGain();
      hg.gain.setValueAtTime(sub === 1 ? 0.22 : 0.1, ht);
      hg.gain.exponentialRampToValueAtTime(0.001, ht + 0.07);
      hat.connect(hp).connect(hg).connect(master);
      hat.start(ht);
      hat.stop(ht + 0.08);
    }

    // Rolling Sub/Mid Bassline on 16th/8th groove
    const noteHz = bassNotes[Math.floor(beat / 4) % bassNotes.length];
    for (let sub = 0; sub < 2; sub++) {
      const bt = t + sub * (beatDur / 2) + (sub === 0 ? 0.04 : 0);
      const bOsc = offline.createOscillator();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(sub === 1 ? noteHz * 2 : noteHz, bt);
      const lp = offline.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, bt);
      lp.frequency.exponentialRampToValueAtTime(160, bt + 0.2);
      const bg = offline.createGain();
      bg.gain.setValueAtTime(0.28, bt);
      bg.gain.exponentialRampToValueAtTime(0.001, bt + 0.22);
      bOsc.connect(lp).connect(bg).connect(master);
      bOsc.start(bt);
      bOsc.stop(bt + 0.23);
    }

    // Warm Synth Pad + Pluck Arpeggio every bar
    if (beat % 4 === 0) {
      const root = chordRoots[Math.floor(beat / 4) % chordRoots.length];
      [root, root * 1.2, root * 1.5].forEach((freq) => {
        const padOsc = offline.createOscillator();
        padOsc.type = 'triangle';
        padOsc.frequency.value = freq;
        const pg = offline.createGain();
        pg.gain.setValueAtTime(0.001, t);
        pg.gain.linearRampToValueAtTime(0.09, t + 0.15);
        pg.gain.exponentialRampToValueAtTime(0.015, t + beatDur * 3.9);
        padOsc.connect(pg).connect(master);
        padOsc.start(t);
        padOsc.stop(t + beatDur * 3.95);
      });
    }

    // High melodic synth pluck on off-beats
    const root = chordRoots[Math.floor(beat / 4) % chordRoots.length];
    const arpMult = [2, 2.5, 3, 2.5][beat % 4];
    const pt = t + beatDur * 0.5;
    const pOsc = offline.createOscillator();
    pOsc.type = 'sine';
    pOsc.frequency.value = root * arpMult;
    const pg = offline.createGain();
    pg.gain.setValueAtTime(0.16, pt);
    pg.gain.exponentialRampToValueAtTime(0.001, pt + 0.24);
    pOsc.connect(pg).connect(master);
    pOsc.start(pt);
    pOsc.stop(pt + 0.25);
  }

  const rendered = await offline.startRendering();
  return audioBufferToWavBlob(rendered);
}
