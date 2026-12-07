/* Shared WaveForge API client for the Audio Studio and Media Tools pages. */
(function () {
  'use strict';
  const base = () => String(window.WAVE_API_BASE || '').trim().replace(/\/+$/, '');
  async function readError(response) {
    try { const data = await response.json(); return data && data.error ? data.error : 'The media service returned an error.'; }
    catch (_) { return 'The media service returned an unexpected response.'; }
  }
  async function status() {
    const root = base();
    if (!root) throw new Error('The Railway API URL has not been configured yet.');
    const response = await fetch(root + '/api/status', { method: 'GET', cache: 'no-store' });
    if (!response.ok) throw new Error(await readError(response));
    return response.json();
  }
  async function convert(options) {
    const root = base();
    if (!root) throw new Error('The Railway API URL has not been configured yet.');
    const response = await fetch(root + '/api/convert', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: options.url, format: options.format, rightsConfirmed: options.rightsConfirmed === true })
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
    const response = await fetch(root + '/api/enhance', {
      method: 'POST',
      body: form
    });
    if (!response.ok) throw new Error(await readError(response));
    const blob = await response.blob();
    if (!blob.size || blob.type !== 'audio/wav') throw new Error('The server returned an invalid WAV file.');
    const disposition = response.headers.get('Content-Disposition') || '';
    const utf8 = disposition.match(/filename\\*=UTF-8''([^;]+)/i);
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
  window.WaveForgeAPI = { isConfigured: () => Boolean(base()), status, convert, enhance, download };
})();
