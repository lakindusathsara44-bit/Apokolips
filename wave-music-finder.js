/* WaveForge Free Music Finder
 * Searches Internet Archive audio items and exposes only files with an
 * explicit Creative Commons or public-domain licence in item metadata.
 * Original WAV files are downloaded unchanged; FLAC remains FLAC.
 */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const form = $('musicFinderForm');
  if (!form) return;

  const queryInput = $('musicFinderQuery');
  const resultsHost = $('musicFinderResults');
  const status = $('musicFinderStatus');
  const searchButton = $('musicFinderSearch');
  let activeController = null;

  const setStatus = (message, type = '') => {
    status.textContent = message;
    status.className = 'status' + (type ? ' ' + type : '');
  };

  const safeText = (value, fallback = 'Unknown') => {
    if (value === null || value === undefined || value === '') return fallback;
    return String(value);
  };

  const formatSize = (bytes) => {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value <= 0) return 'Size unavailable';
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = value, index = 0;
    while (size >= 1024 && index < units.length - 1) {
      size /= 1024;
      index++;
    }
    return size.toFixed(index ? 1 : 0) + ' ' + units[index];
  };

  const allowedLicence = (value) => {
    const url = String(value || '').toLowerCase();
    return url.includes('creativecommons.org/licenses/') ||
      url.includes('creativecommons.org/publicdomain/') ||
      url.includes('creativecommons.org/choose/zero/') ||
      url.includes('creativecommons.org/publicdomain/zero/');
  };

  const licenceLabel = (value) => {
    const url = String(value || '');
    if (!url) return 'Licence not supplied';
    if (/publicdomain|zero/i.test(url)) return 'Public domain / CC0';
    const match = url.match(/licenses\/([^/]+)/i);
    return match ? 'Creative Commons ' + match[1].toUpperCase() : 'Creative Commons';
  };

  const audioFiles = (files) => (Array.isArray(files) ? files : [])
    .filter((file) => {
      const format = String(file.format || '').toLowerCase();
      const name = String(file.name || '').toLowerCase();
      return file.source !== 'derivative' &&
        (format.includes('wave') || format === 'wav' || format.includes('flac') ||
         name.endsWith('.wav') || name.endsWith('.flac'));
    })
    .map((file) => {
      const name = String(file.name || '');
      const format = String(file.format || '').toLowerCase();
      const isWav = format.includes('wave') || format === 'wav' || name.toLowerCase().endsWith('.wav');
      const isFlac = format.includes('flac') || name.toLowerCase().endsWith('.flac');
      return { ...file, kind: isWav ? 'WAV' : (isFlac ? 'FLAC' : 'AUDIO') };
    })
    .filter((file) => file.kind === 'WAV' || file.kind === 'FLAC')
    .sort((a, b) => (a.kind === 'WAV' ? -1 : 1) - (b.kind === 'WAV' ? -1 : 1));

  const makeLink = (href, label, className = 'w-btn') => {
    const link = document.createElement('a');
    link.className = className;
    link.href = href;
    link.textContent = label;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  };

  const renderItem = (item) => {
    const card = document.createElement('article');
    card.className = 'music-result';

    const heading = document.createElement('div');
    heading.className = 'music-result-main';

    const title = document.createElement('strong');
    title.className = 'music-result-title';
    title.textContent = safeText(item.title, item.identifier);

    const creator = document.createElement('div');
    creator.className = 'music-result-meta';
    creator.textContent = safeText(item.creator, 'Artist / uploader not listed');

    const details = document.createElement('div');
    details.className = 'music-result-meta';
    details.textContent = [item.file.kind, formatSize(item.file.size), licenceLabel(item.licence)].join(' · ');

    heading.append(title, creator, details);
    card.append(heading);

    const actions = document.createElement('div');
    actions.className = 'music-result-actions';

    if (allowedLicence(item.licence)) {
      const downloadUrl = 'https://archive.org/download/' +
        encodeURIComponent(item.identifier) + '/' +
        item.file.name.split('/').map(encodeURIComponent).join('/');
      actions.append(makeLink(downloadUrl, item.file.kind === 'WAV' ? '↓ Download original WAV' : '↓ Download lossless FLAC', 'w-btn primary'));
    } else {
      const restricted = document.createElement('span');
      restricted.className = 'music-license-warning';
      restricted.textContent = 'No verified open licence — download disabled';
      actions.append(restricted);
    }

    actions.append(makeLink('https://archive.org/details/' + encodeURIComponent(item.identifier), 'View source ↗'));
    card.append(actions);

    if (item.file.kind === 'FLAC') {
      const note = document.createElement('p');
      note.className = 'music-result-note';
      note.textContent = 'Lossless FLAC source. Download it and import it into Convert to WAV. Conversion preserves decoded audio samples but does not recreate an unavailable original WAV file.';
      card.append(note);
    } else {
      const note = document.createElement('p');
      note.className = 'music-result-note';
      note.textContent = 'Original WAV file offered by the archive; the file is linked directly and is not re-encoded by WaveForge.';
      card.append(note);
    }
    return card;
  };

  async function getItem(identifier, signal) {
    const response = await fetch('https://archive.org/metadata/' + encodeURIComponent(identifier), {
      signal,
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error('Archive metadata request failed (' + response.status + ').');
    const data = await response.json();
    const metadata = data.metadata || {};
    const licence = metadata.licenseurl || metadata.license_url || metadata.license || '';
    const files = audioFiles(data.files);
    if (!files.length) return null;

    // Prefer a real WAV upload. If absent, expose a lossless FLAC alternative.
    const file = files.find((entry) => entry.kind === 'WAV') || files.find((entry) => entry.kind === 'FLAC');
    if (!file || file.name.includes('__ia_thumb')) return null;
    return {
      identifier,
      title: metadata.title,
      creator: metadata.creator || metadata.artist || metadata.uploader,
      licence,
      file
    };
  }

  async function search(query) {
    if (activeController) activeController.abort();
    activeController = new AbortController();
    const signal = activeController.signal;

    resultsHost.replaceChildren();
    searchButton.disabled = true;
    searchButton.textContent = 'Searching…';
    setStatus('Searching Internet Archive for audio records…');

    try {
      const params = new URLSearchParams();
      params.set('q', '(' + query + ') AND mediatype:audio');
      params.append('fl[]', 'identifier');
      params.append('fl[]', 'title');
      params.set('rows', '12');
      params.set('page', '1');
      params.set('output', 'json');
      params.append('sort[]', 'downloads desc');
      const response = await fetch('https://archive.org/advancedsearch.php?' + params.toString(), {
        signal,
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Search service returned HTTP ' + response.status + '.');
      const payload = await response.json();
      const docs = payload.response && Array.isArray(payload.response.docs) ? payload.response.docs : [];
      if (!docs.length) {
        setStatus('No audio records found. Try a shorter title or artist name.');
        return;
      }

      setStatus('Checking file formats and licence details for ' + docs.length + ' results…');
      const items = [];
      // Keep metadata requests modest for mobile devices and public archive services.
      for (let index = 0; index < docs.length; index += 3) {
        const group = docs.slice(index, index + 3);
        const checked = await Promise.all(group.map((doc) =>
          getItem(doc.identifier, signal).catch((error) => {
            if (error.name === 'AbortError') throw error;
            return null;
          })
        ));
        checked.filter(Boolean).forEach((item) => items.push(item));
      }

      if (signal.aborted) return;
      if (!items.length) {
        setStatus('No WAV or FLAC files were found in these results. Try another search term.');
        return;
      }

      const fragment = document.createDocumentFragment();
      items.forEach((item) => fragment.append(renderItem(item)));
      resultsHost.append(fragment);
      const openCount = items.filter((item) => allowedLicence(item.licence)).length;
      setStatus(items.length + ' WAV/FLAC source(s) found · ' + openCount + ' with an explicit Creative Commons or public-domain licence.', 'ok');
    } catch (error) {
      if (error.name === 'AbortError') return;
      setStatus(error.message || 'Music search failed. Please try again.', 'error');
    } finally {
      if (!signal.aborted) {
        searchButton.disabled = false;
        searchButton.textContent = 'Search music';
      }
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = queryInput.value.trim();
    if (query.length < 2) {
      setStatus('Enter at least two characters to search.', 'error');
      queryInput.focus();
      return;
    }
    search(query);
  });

  $('musicFinderClear').addEventListener('click', () => {
    if (activeController) activeController.abort();
    queryInput.value = '';
    resultsHost.replaceChildren();
    setStatus('Search cleared.');
    queryInput.focus();
  });
})();