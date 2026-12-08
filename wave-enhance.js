/* WaveForge Enhanced Audio DSP
 * Browser-first processing. Optional FFmpeg server enhancement is explicit opt-in.
 * No upsampling is presented as recovered source detail.
 */
(function () {
  'use strict';

  const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  async function process(buffer, settings) {
    const s = settings || {};
    const channels = buffer.numberOfChannels;
    const rate = buffer.sampleRate;
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline) throw new Error('Offline Audio Processing is not supported by this browser.');

    const context = new Offline(channels, buffer.length, rate);
    const source = context.createBufferSource();
    source.buffer = buffer;
    let node = source;

    if (s.noise) {
      const highPass = context.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = 28;
      highPass.Q.value = 0.707;
      node.connect(highPass);
      node = highPass;
    }

    BANDS.forEach((frequency, index) => {
      const gain = Number((s.eq || [])[index] || 0);
      if (Math.abs(gain) < 0.05 || frequency >= rate * 0.48) return;
      const filter = context.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = frequency;
      filter.Q.value = 1.05;
      filter.gain.value = clamp(gain, -12, 12);
      node.connect(filter);
      node = filter;
    });

    if (Number(s.bass || 0) !== 0) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowshelf';
      filter.frequency.value = Math.min(120, rate * 0.2);
      filter.gain.value = clamp(Number(s.bass), -12, 12);
      node.connect(filter);
      node = filter;
    }

    if (Number(s.treble || 0) !== 0 && rate > 18000) {
      const filter = context.createBiquadFilter();
      filter.type = 'highshelf';
      filter.frequency.value = Math.min(8500, rate * 0.42);
      filter.gain.value = clamp(Number(s.treble), -12, 12);
      node.connect(filter);
      node = filter;
    }

    if (s.compressor) {
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -20;
      compressor.knee.value = 12;
      compressor.ratio.value = 2.5;
      compressor.attack.value = 0.012;
      compressor.release.value = 0.22;
      node.connect(compressor);
      node = compressor;
    }

    if (s.limiter) {
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.09;
      node.connect(limiter);
      node = limiter;
    }

    node.connect(context.destination);
    source.start(0);
    const rendered = await context.startRendering();
    const output = Array.from({ length: rendered.numberOfChannels }, (_, channel) =>
      new Float32Array(rendered.getChannelData(channel))
    );

    // Conservative local fallback: a smoothed downward expander, not spectral denoising.
    // The optional FFmpeg path performs spectral denoising when explicitly enabled.
    if (s.noise) {
      const frameSize = Math.max(256, Math.floor(rate * 0.02));
      const threshold = Math.pow(10, -58 / 20);
      const floor = 0.16;
      output.forEach((data) => {
        let envelope = 1;
        for (let start = 0; start < data.length; start += frameSize) {
          const end = Math.min(data.length, start + frameSize);
          let energy = 0;
          for (let i = start; i < end; i++) energy += data[i] * data[i];
          const rms = Math.sqrt(energy / Math.max(1, end - start));
          const target = rms < threshold
            ? floor + (1 - floor) * clamp(rms / threshold, 0, 1)
            : 1;
          const coefficient = target < envelope ? 0.35 : 0.08;
          envelope += (target - envelope) * coefficient;
          for (let i = start; i < end; i++) data[i] *= envelope;
        }
      });
    }

    // Mid/side stereo width; 100% leaves the stereo image unchanged.
    if (output.length >= 2) {
      const width = clamp(Number(s.width ?? 100), 0, 150) / 100;
      const left = output[0], right = output[1];
      for (let i = 0; i < left.length; i++) {
        const mid = (left[i] + right[i]) * 0.5;
        const side = (left[i] - right[i]) * 0.5 * width;
        left[i] = mid + side;
        right[i] = mid - side;
      }
    }

    // Loudness adjustment with a peak ceiling. This is RMS normalization, not LUFS.
    if (s.normalize) {
      let sum = 0, count = 0, peak = 0;
      output.forEach((data) => {
        for (let i = 0; i < data.length; i++) {
          const value = data[i];
          sum += value * value;
          count++;
          peak = Math.max(peak, Math.abs(value));
        }
      });
      const rms = Math.sqrt(sum / Math.max(1, count));
      const target = Math.pow(10, Number(s.targetDb ?? -16) / 20);
      const gain = rms > 1e-7 ? Math.min(target / rms, 0.98 / Math.max(peak, 1e-7)) : 1;
      output.forEach((data) => {
        for (let i = 0; i < data.length; i++) data[i] = clamp(data[i] * gain, -1, 1);
      });
    }

    // Return a genuine Web Audio AudioBuffer. A plain object exposing
    // getChannelData() is not accepted by AudioBufferSourceNode.buffer.
    const processedBuffer = context.createBuffer(output.length, rendered.length, rate);
    output.forEach((data, channel) => {
      if (typeof processedBuffer.copyToChannel === 'function') {
        processedBuffer.copyToChannel(data, channel);
      } else {
        processedBuffer.getChannelData(channel).set(data);
      }
    });
    return processedBuffer;
  }

  window.WaveForgeDSP = { bands: BANDS, process };
})();