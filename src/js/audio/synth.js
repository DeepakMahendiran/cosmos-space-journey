/**
 * src/js/audio/synth.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Ambient Synthesis Utilities
 * 
 * Reusable Web Audio API building blocks for procedural soundscapes.
 * No external samples used. All nodes should be stopped/disconnected
 * when the sector is disposed.
 * ════════════════════════════════════════════════════════════════
 */

/**
 * Creates an oscillator with an output gain node.
 * 
 * @param {AudioContext} ctx 
 * @param {string} type - 'sine' | 'triangle' | 'sawtooth' | 'square'
 * @param {number} freq - Frequency in Hz
 * @param {number} detune - Detune in cents
 * @returns {object} { osc, gain, start, stop, connect }
 */
export function createOscillator(ctx, type = 'sine', freq = 440, detune = 0) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  osc.detune.setValueAtTime(detune, ctx.currentTime);
  osc.connect(gain);
  gain.gain.setValueAtTime(0, ctx.currentTime); // Start silent

  return {
    osc,
    gain,
    connect: (dest) => gain.connect(dest),
    start: () => osc.start(),
    stop: () => {
      try { osc.stop(); } catch (e) {}
      try { osc.disconnect(); } catch (e) {}
      try { gain.disconnect(); } catch (e) {}
    }
  };
}

/**
 * Creates a thick oscillator layer with multiple detuned voices.
 * 
 * @param {AudioContext} ctx
 * @param {string} type
 * @param {number} freq
 * @param {number} spread - Detune spread (e.g. 10 cents)
 * @param {number} voices - Number of voices (e.g. 3)
 * @returns {object} { start, stop, connect, gain }
 */
export function createOscillatorLayer(ctx, type = 'sawtooth', freq = 110, spread = 12, voices = 3) {
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0, ctx.currentTime);
  const oscs = [];

  for (let i = 0; i < voices; i++) {
    // Spread evenly around 0
    const detune = voices > 1 ? (i / (voices - 1) - 0.5) * spread : 0;
    const osc = createOscillator(ctx, type, freq, detune);
    osc.gain.gain.value = 1 / voices; // normalize volume
    osc.connect(masterGain);
    oscs.push(osc);
  }

  return {
    gain: masterGain,
    connect: (dest) => masterGain.connect(dest),
    start: () => oscs.forEach(o => o.start()),
    stop: () => {
      oscs.forEach(o => o.stop());
      try { masterGain.disconnect(); } catch (e) {}
    }
  };
}

/**
 * Creates a noise generator (White/Pink approx) using an AudioBufferSourceNode.
 * We generate a looping buffer of noise.
 * 
 * @param {AudioContext} ctx
 * @param {string} type - 'white' | 'pink' | 'brown'
 * @returns {object} { node, gain, start, stop, connect }
 */
export function createNoiseGenerator(ctx, type = 'white') {
  const bufferSize = ctx.sampleRate * 2; // 2 seconds of noise
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const output = buffer.getChannelData(0);

  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;

    if (type === 'pink') {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      output[i] *= 0.11; // compensate gain
      b6 = white * 0.115926;
    } else if (type === 'brown') {
      b0 = (b0 + (0.02 * white)) / 1.02;
      output[i] = b0 * 3.5; // compensate gain
    } else {
      // white
      output[i] = white;
    }
  }

  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = buffer;
  noiseSrc.loop = true;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  noiseSrc.connect(gain);

  return {
    node: noiseSrc,
    gain,
    connect: (dest) => gain.connect(dest),
    start: () => noiseSrc.start(),
    stop: () => {
      try { noiseSrc.stop(); } catch (e) {}
      try { noiseSrc.disconnect(); } catch (e) {}
      try { gain.disconnect(); } catch (e) {}
    }
  };
}

/**
 * Creates an LFO (Low Frequency Oscillator) to modulate an AudioParam.
 * 
 * @param {AudioContext} ctx
 * @param {number} rate - Frequency in Hz (e.g. 0.1)
 * @param {number} depth - Amplitude of modulation
 * @param {AudioParam} targetParam - The parameter to modulate (e.g. gain.gain)
 * @param {string} type - Waveform type
 * @returns {object} { lfo, gain, start, stop }
 */
export function createLFO(ctx, rate, depth, targetParam, type = 'sine') {
  const lfo = ctx.createOscillator();
  const gain = ctx.createGain();
  
  lfo.type = type;
  lfo.frequency.setValueAtTime(rate, ctx.currentTime);
  
  gain.gain.setValueAtTime(depth, ctx.currentTime);
  
  lfo.connect(gain);
  gain.connect(targetParam);

  return {
    lfo,
    gain,
    start: () => lfo.start(),
    stop: () => {
      try { lfo.stop(); } catch (e) {}
      try { lfo.disconnect(); } catch (e) {}
      try { gain.disconnect(); } catch (e) {}
    }
  };
}

/**
 * Applies a logarithmic fade-in and fade-out to an AudioParam (ADSR-style).
 * Useful for slow atmospheric swells.
 * 
 * @param {AudioParam} param - The parameter to automate (typically gain)
 * @param {number} startTime - When to start the envelope (ctx.currentTime)
 * @param {number} targetValue - Max value to reach
 * @param {number} attackTime - Seconds to fade in
 */
export function applyAttack(param, startTime, targetValue, attackTime) {
  param.cancelScheduledValues(startTime);
  param.setValueAtTime(param.value || 0.001, startTime);
  // exponentialRampToValueAtTime cannot ramp from 0, so we use a small value or setTargetAtTime
  param.setTargetAtTime(targetValue, startTime, attackTime / 3);
}

/**
 * Creates a synthetic reverb using a generated impulse response.
 * 
 * @param {AudioContext} ctx
 * @param {number} duration - Tail length in seconds
 * @param {number} decay - Decay factor (larger = faster decay)
 * @returns {ConvolverNode}
 */
export function createReverb(ctx, duration = 2.0, decay = 2.0) {
  const length = ctx.sampleRate * duration;
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  const left = impulse.getChannelData(0);
  const right = impulse.getChannelData(1);

  for (let i = 0; i < length; i++) {
    const n = Math.pow(1 - i / length, decay);
    left[i] = (Math.random() * 2 - 1) * n;
    right[i] = (Math.random() * 2 - 1) * n;
  }

  const convolver = ctx.createConvolver();
  convolver.buffer = impulse;
  return convolver;
}

/**
 * Creates a simple delay line.
 * 
 * @param {AudioContext} ctx
 * @param {number} delayTime - Delay time in seconds
 * @param {number} feedback - Feedback amount (0-1)
 * @returns {object} { input, output, stop }
 */
export function createDelay(ctx, delayTime = 0.3, feedback = 0.4) {
  const input = ctx.createGain();
  const delayNode = ctx.createDelay(delayTime * 2);
  const feedbackGain = ctx.createGain();
  const output = ctx.createGain();

  delayNode.delayTime.value = delayTime;
  feedbackGain.gain.value = feedback;

  input.connect(delayNode);
  input.connect(output);
  
  delayNode.connect(feedbackGain);
  feedbackGain.connect(delayNode);
  delayNode.connect(output);

  return {
    input,
    output,
    connect: (dest) => output.connect(dest),
    stop: () => {
      try { input.disconnect(); } catch (e) {}
      try { delayNode.disconnect(); } catch (e) {}
      try { feedbackGain.disconnect(); } catch (e) {}
      try { output.disconnect(); } catch (e) {}
    }
  };
}

/**
 * Creates a StereoPannerNode with LFO modulation.
 * 
 * @param {AudioContext} ctx
 * @param {number} rate - Panning rate (Hz)
 * @param {number} depth - Pan depth (-1 to 1)
 * @returns {object} { panner, start, stop, connect }
 */
export function createAutoPanner(ctx, rate = 0.1, depth = 0.5) {
  const panner = ctx.createStereoPanner();
  const lfo = createLFO(ctx, rate, depth, panner.pan, 'sine');

  return {
    panner,
    connect: (dest) => panner.connect(dest),
    start: () => lfo.start(),
    stop: () => {
      lfo.stop();
      try { panner.disconnect(); } catch (e) {}
    }
  };
}
