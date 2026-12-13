/* Shared WaveForge API client for the Audio Studio and Media Tools pages. */
(function () {
  'use strict';
  const base = () => String(window.WAVE_API_BASE || '').trim().replace(/\/+$/, '');
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  async function requestWithRetry(url, options, attempts) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const response = await fetch(url, options);
        if (![502, 503, 504].includes(response.status) || attempt === attempts - 1) return response;
        lastError = new Error('The media server is temporarily starting or unavailable (HTTP ' + response.status + ').');
      } catch (error) {
        lastError = error;
        if (!(error instanceof TypeError) && error.name !== 'NetworkError') throw error;
      }
      if (attempt < attempts - 1) await wait(900 * (attempt + 1));
    }
    if (lastError instanceof TypeError || (lastError && lastError.name === 'NetworkError')) {
      throw new Error('Could not reach the WaveForge server after ' + attempts + ' attempts. Check your internet connection, then try again. If the problem continues, the server may be offline or blocking this website through CORS.');
    }
    throw lastError || new Error('The WaveForge server is temporarily unavailable.');
  }

  async function readError(response) {
    try {
      const data = await response.json();
      if (data && data.error) return data.error;
    } catch (_) {}
    return 'The media service returned HTTP ' + response.status + ' without a readable error message.';
  }
  async function status() {
    const root = base();
    if (!root) throw new Error('The Railway API URL has not been configured yet.');
    const response = await requestWithRetry(root + '/api/status', { method: 'GET', cache: 'no-store' }, 3);
    if (!response.ok) throw new Error(await readError(response));
    return response.json();
  }
  async function info(url) {
    const root = base();
    if (!root) throw new Error('The Railway API URL has not been configured yet.');
    const response = await requestWithRetry(root + '/api/info', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }), cache: 'no-store'
    }, 2);
    if (!response.ok) throw new Error(await readError(response));
    return response.json();
  }
  async function convert(options) {
    const root = base();
    if (!root) throw new Error('The Railway API URL has not been configured yet.');
    const response = await fetch(root + '/api/convert', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: options.url,
        format: options.format,
        audioQuality: String(options.audioQuality || '192'),
        rightsConfirmed: options.rightsConfirmed === true
      })
    });
    if (!response.ok) throw new Error(await readError(response));
    const blob = await response.blob();
    if (!blob.size) throw new Error('The server returned an empty file.');
    const disposition = response.headers.get('Content-Disposition') || '';
    const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    const plain = disposition.match(/filename="?([^";]+)"?/i);
    const filename = utf8 ? decodeURIComponent(utf8[1]) : (plain ? plain[1] : 'waveforge.' + options.format);
    return { blob, filename };
  }

  async function enhance(file, settings, output) {
    const root = base();
    if (!root) throw new Error('The WaveForge server is not configured.');
    const form = new FormData();
    form.append('file', file, file.name || 'audio-upload');
    form.append('settings', JSON.stringify(settings || {}));
    form.append('bitDepth', String(output.bitDepth));
    form.append('sampleRate', String(output.sampleRate));
    form.append('channels', String(output.channels || 'keep'));
    const response = await requestWithRetry(root + '/api/enhance', {
      method: 'POST',
      body: form,
      cache: 'no-store'
    }, 2);
    if (!response.ok) throw new Error(await readError(response));
    const engine = response.headers.get('X-WaveForge-Engine');
    if (engine !== 'ffmpeg') throw new Error('The server did not confirm that FFmpeg enhancement was applied. No server-enhanced file was accepted.');
    const blob = await response.blob();
    if (!blob.size || blob.type.toLowerCase().split(';')[0] !== 'audio/wav') throw new Error('The server returned an invalid WAV content type.');
    const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    const riff = String.fromCharCode(...header.slice(0, 4));
    const wave = String.fromCharCode(...header.slice(8, 12));
    if (header.length < 12 || riff !== 'RIFF' || wave !== 'WAVE') throw new Error('The server response is not a valid RIFF/WAVE audio file.');
    const disposition = response.headers.get('Content-Disposition') || '';
    const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    const plain = disposition.match(/filename="?([^";]+)"?/i);
    const filename = utf8 ? decodeURIComponent(utf8[1]) : (plain ? plain[1] : 'waveforge-enhanced.wav');
    return { blob, filename };
  }

  function download(result) {
    const url = URL.createObjectURL(result.blob);
    const link = document.createElement('a'); link.href = url; link.download = result.filename;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  window.WaveForgeAPI = { isConfigured: () => Boolean(base()), status, info, convert, enhance, download };
})();
