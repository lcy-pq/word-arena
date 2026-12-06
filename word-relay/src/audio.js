const BoutAudio = (context) => {
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -15;
  compressor.knee.value = 15;
  compressor.ratio.value = 4.5;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.095;
  const master = context.createGain();
  master.gain.value = 0.84;
  compressor.connect(master).connect(context.destination);

  const musicLevel = 0.28;
  const music = context.createGain();
  music.gain.value = musicLevel;
  music.connect(compressor);
  let decodedTheme;
  let playingTheme;
  let themeOffset = 0;
  let themeWanted = false;

  const noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.65), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function envelope(output, at, duration, level, rise = 0.003) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + rise);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    gain.connect(output);
    return gain;
  }

  function texture(output, at, duration, level, from, to, width, rise) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = width;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + duration);
    source.buffer = noise;
    const gain = envelope(output, at, duration, level, rise);
    source.connect(filter).connect(gain);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    source.start(at, Math.random() * (noise.duration - duration), duration);
  }

  function tone(output, at, duration, level, from, to = from, type = 'sine') {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + duration);
    const gain = envelope(output, at, duration, level);
    oscillator.connect(gain);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(at);
    oscillator.stop(at + duration);
  }

  function pan(position) {
    if (!context.createStereoPanner) return compressor;
    const panner = context.createStereoPanner();
    panner.pan.value = position;
    panner.connect(compressor);
    return panner;
  }
  const channels = [pan(-0.36), pan(0.36)];

  return {
    mute(muted) {
      master.gain.setTargetAtTime(muted ? 0 : 0.84, context.currentTime, 0.012);
    },
    notes(notes, level, spacing, delay = 0) {
      notes.forEach((note, index) => tone(compressor, context.currentTime + delay + index * spacing, 0.13, level, note));
    },
    playMusic(encoded) {
      themeWanted = true;
      decodedTheme ||= context.decodeAudioData(Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0)).buffer)
        .catch(() => null);
      return decodedTheme.then((buffer) => {
        if (!buffer || !themeWanted || playingTheme) return;
        const source = context.createBufferSource();
        const gain = context.createGain();
        const started = context.currentTime;
        gain.gain.setValueAtTime(0, started);
        gain.gain.linearRampToValueAtTime(1, started + 0.029);
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain).connect(music);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
        };
        source.start(started, themeOffset);
        playingTheme = { source, gain, started };
      });
    },
    stopMusic(reset = false) {
      themeWanted = false;
      if (playingTheme) {
        const { source, gain, started } = playingTheme;
        const now = context.currentTime;
        themeOffset = (themeOffset + now - started) % source.buffer.duration;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, 0.009);
        source.stop(now + 0.04);
        playingTheme = null;
      }
      if (reset) themeOffset = 0;
    },
    punch({ side, streak, special, shielded }) {
      const start = context.currentTime + 0.008;
      const travel = special ? 0.185 : 0.139;
      const contact = start + travel;
      if (playingTheme) {
        music.gain.cancelScheduledValues(start);
        music.gain.setTargetAtTime(special ? 0.17 : 0.21, contact, 0.009);
        music.gain.setTargetAtTime(musicLevel, contact + 0.09, 0.075);
      }
      const glove = channels[side];
      const opponent = channels[1 - side];
      const variation = 0.92 + Math.random() * 0.16;
      const weight = special ? 1.35 : [0.8, 0.94, 1.08][Math.min(3, Math.max(1, streak)) - 1];

      texture(glove, start, travel + 0.018, 0.21 * weight, 470, 1750 * variation, 0.7, travel * 0.72);
      if (shielded) {
        texture(opponent, contact, 0.108, 0.64, 2300, 710, 0.85);
        tone(opponent, contact, 0.165, 0.14, 850, 590, 'triangle');
        tone(opponent, contact + 0.006, 0.12, 0.10, 1320, 960);
        return;
      }

      // 拳套先发出短促的脆响，随后是低频重击和布料摩擦。
      texture(opponent, contact, 0.046, 0.72 * weight, 1960 * variation, 925, 0.73);
      texture(opponent, contact + 0.005, special ? 0.15 : 0.103, 0.63 * weight, 425, 135, 0.8);
      tone(opponent, contact + 0.004, special ? 0.175 : 0.114, 0.47 * weight, 128 * variation, 47, 'triangle');

      if (special) {
        texture(opponent, contact + 0.045, 0.17, 0.38, 620, 178, 0.9);
        tone(opponent, contact + 0.047, 0.22, 0.27, 76, 38);
      }
    }
  };
};
