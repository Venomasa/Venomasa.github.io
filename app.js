(() => {
  'use strict';

  /* Strip trailing /index.html from address bar if visited directly */
  if (window.location.pathname.endsWith('/index.html')) {
    const clean = window.location.pathname.slice(0, -10) || '/';
    window.history.replaceState(null, '', clean + window.location.search + window.location.hash);
  }

  /* -----------------------------------------------------------------------
     1. Two-state color-scheme toggle (system default <-> opposite override)
     ----------------------------------------------------------------------- */
  const STORAGE_KEY = 'color-scheme';
  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

  function readStoredScheme() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      return v === 'light' || v === 'dark' ? v : null;
    } catch {
      return null;
    }
  }

  function applyScheme(stored) {
    if (metaScheme) {
      metaScheme.content = stored ?? 'light dark';
    }
  }

  function toggleTheme() {
    const systemScheme = darkMedia.matches ? 'dark' : 'light';
    const currentRendered = readStoredScheme() ?? systemScheme;
    const target = currentRendered === 'dark' ? 'light' : 'dark';

    if (target === systemScheme) {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      applyScheme(null);
    } else {
      try { localStorage.setItem(STORAGE_KEY, target); } catch { /* ignore */ }
      applyScheme(target);
    }
  }

  const themeBtn = document.querySelector('[data-theme-toggle]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (themeBtn) {
    let latestSwitch = null;
    themeBtn.addEventListener('click', () => {
      const root = document.documentElement;
      root.classList.add('is-theming');

      if (!document.startViewTransition || reducedMotion.matches) {
        toggleTheme();
        root.getBoundingClientRect(); /* settle colours before transitions return */
        window.requestAnimationFrame(() => root.classList.remove('is-theming'));
        return;
      }

      const box = themeBtn.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      root.style.setProperty('--ink-x', `${x}px`);
      root.style.setProperty('--ink-y', `${y}px`);
      root.style.setProperty('--ink-r', `${r}px`);

      const current = document.startViewTransition(toggleTheme);
      latestSwitch = current;
      current.ready.catch(() => { /* skipped: the theme still changed */ });
      current.finished.finally(() => {
        if (latestSwitch === current) root.classList.remove('is-theming');
      });
    });
  }

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      applyScheme(readStoredScheme());
    }
  });

  /* -----------------------------------------------------------------------
     2. Live Egypt local clock (quiet 15s updates, tabular numerals)
     ----------------------------------------------------------------------- */
  const clockEl = document.querySelector('[data-local-clock]');
  if (clockEl) {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const renderClock = () => {
      try {
        clockEl.textContent = `${fmt.format(new Date())} EET`;
      } catch {
        clockEl.textContent = 'UTC+2 EET';
      }
    };
    renderClock();
    window.setInterval(renderClock, 15000);
  }

  /* -----------------------------------------------------------------------
     3. Mikhail Tal avatar interactive speech-bubble note
     ----------------------------------------------------------------------- */
  const avatarWrap = document.querySelector('[data-avatar-wrap]');
  const avatarBtn = document.querySelector('[data-avatar-btn]');
  const avatarNote = document.querySelector('[data-avatar-note]');
  if (avatarWrap && avatarBtn && avatarNote) {
    const lines = [
      'sacrifice first. calculate later.',
      "yes, that's Mikhail Tal.",
      'Tal vs Smyslov, 1959. 19.Qxf7!!',
      'take the queen. i dare you.',
    ];
    let idx = 0;
    let hasClicked = false;
    let pinTimer = null;

    avatarBtn.addEventListener('click', () => {
      if (hasClicked) {
        idx = (idx + 1) % lines.length;
      }
      hasClicked = true;
      avatarNote.textContent = lines[idx];
      avatarWrap.setAttribute('data-pinned', 'true');
      window.clearTimeout(pinTimer);
      pinTimer = window.setTimeout(() => {
        avatarWrap.removeAttribute('data-pinned');
      }, 3400);
    });
  }

  /* -----------------------------------------------------------------------
     4. Currently-working-on status cycler
     ----------------------------------------------------------------------- */
  const statusBtn = document.querySelector('[data-status-btn]');
  const statusText = document.querySelector('[data-status-text]');
  if (statusBtn && statusText) {
    const notes = [
      'fixing small annoyances with smaller scripts.',
      'building desktop utilities & offline web tools.',
      'replaying Tal games while debugging.',
    ];
    let sIdx = 0;
    statusBtn.addEventListener('click', () => {
      sIdx = (sIdx + 1) % notes.length;
      statusText.textContent = notes[sIdx];
      statusText.classList.remove('is-swapping');
      void statusText.offsetWidth; /* restart the animation on quick clicks */
      statusText.classList.add('is-swapping');
    });
  }

  /* -----------------------------------------------------------------------
     4b. Peelable SCRAPPY tape (mouse only, so touch scrolling is untouched)
     ----------------------------------------------------------------------- */
  const tape = document.querySelector('[data-tape]');
  if (tape) {
    const line = tape.parentElement;
    let start = null;

    tape.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY };
      tape.setPointerCapture(e.pointerId);
      line.classList.add('is-peeled');
    });
    tape.addEventListener('pointermove', (e) => {
      if (!start) return;
      tape.style.translate = `${e.clientX - start.x}px ${e.clientY - start.y}px`;
    });
    tape.addEventListener('lostpointercapture', () => {
      start = null;
      line.classList.remove('is-peeled');
      tape.style.translate = '';
    });
  }

  /* -----------------------------------------------------------------------
     5. Email one-click copy with tilted paper-stamp badge
     ----------------------------------------------------------------------- */
  const copyBtn = document.querySelector('[data-copy-email]');
  if (copyBtn) {
    const email = copyBtn.getAttribute('data-copy-email');
    let resetTimer = null;

    copyBtn.addEventListener('click', async () => {
      if (!email) return;
      try {
        await navigator.clipboard.writeText(email);
        copyBtn.classList.add('is-copied');
        copyBtn.setAttribute('aria-label', `Copied ${email} to clipboard`);
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          copyBtn.classList.remove('is-copied');
          copyBtn.setAttribute('aria-label', `Copy email address ${email}`);
        }, 2200);
      } catch {
        window.location.href = `mailto:${email}`;
      }
    });
  }

  /* -----------------------------------------------------------------------
     6. Work Archive category filtering (work.html)
     ----------------------------------------------------------------------- */
  const filterButtons = document.querySelectorAll('[data-filter]');
  const archiveCards = document.querySelectorAll('[data-category]');
  const archiveCount = document.querySelector('[data-archive-count]');

  if (filterButtons.length && archiveCards.length) {
    const total = archiveCards.length;
    const syncSpan = () => {
      const shown = Array.from(archiveCards).filter((c) => !c.hidden);
      archiveCards.forEach((c) => c.classList.remove('is-span-full'));
      if (shown.length % 2 === 1) {
        shown[0].classList.add('is-span-full');
      }
    };
    syncSpan();

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = btn.getAttribute('data-filter');
        filterButtons.forEach((b) => {
          b.setAttribute('aria-pressed', String(b === btn));
        });

        let visible = 0;
        archiveCards.forEach((card) => {
          const cat = card.getAttribute('data-category');
          const show = chosen === 'all' || cat === chosen;
          card.hidden = !show;
          if (show) visible += 1;
        });

        syncSpan();

        if (archiveCount) {
          archiveCount.textContent = `Showing ${visible} of ${total} apps`;
        }
      });
    });
  }

  /* -----------------------------------------------------------------------
     8. App Store Screenshot Gallery & Native <dialog> Lightbox
     ----------------------------------------------------------------------- */
  const galleryStrip = document.querySelector('[data-gallery-strip]');
  const shotTriggers = Array.from(document.querySelectorAll('[data-shot-src]'));
  const lightbox = document.querySelector('[data-lightbox]');

  if (galleryStrip) {
    const prevStrip = document.querySelector('[data-gallery-prev]');
    const nextStrip = document.querySelector('[data-gallery-next]');
    const step = () => Math.max(280, Math.round(galleryStrip.clientWidth * 0.7));
    if (prevStrip) {
      prevStrip.addEventListener('click', () => {
        galleryStrip.scrollBy({ left: -step(), behavior: 'smooth' });
      });
    }
    if (nextStrip) {
      nextStrip.addEventListener('click', () => {
        galleryStrip.scrollBy({ left: step(), behavior: 'smooth' });
      });
    }
  }

  if (lightbox && shotTriggers.length) {
    const lbImg = lightbox.querySelector('[data-lightbox-img]');
    const lbCaption = lightbox.querySelector('[data-lightbox-caption]');
    const lbCounter = lightbox.querySelector('[data-lightbox-counter]');
    const lbPrev = lightbox.querySelector('[data-lightbox-prev]');
    const lbNext = lightbox.querySelector('[data-lightbox-next]');
    const lbClose = lightbox.querySelector('[data-lightbox-close]');
    let currentIndex = 0;

    const showSlide = (i) => {
      currentIndex = (i + shotTriggers.length) % shotTriggers.length;
      const trigger = shotTriggers[currentIndex];
      const src = trigger.getAttribute('data-shot-src') || '';
      const alt = trigger.getAttribute('data-shot-alt') || '';
      if (lbImg) {
        lbImg.src = src;
        lbImg.alt = alt;
      }
      if (lbCaption) lbCaption.textContent = alt;
      if (lbCounter) lbCounter.textContent = `${currentIndex + 1} / ${shotTriggers.length}`;
    };

    shotTriggers.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        showSlide(idx);
        lightbox.showModal();
      });
    });

    if (lbPrev) lbPrev.addEventListener('click', () => showSlide(currentIndex - 1));
    if (lbNext) lbNext.addEventListener('click', () => showSlide(currentIndex + 1));
    if (lbClose) lbClose.addEventListener('click', () => lightbox.close());

    lightbox.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        showSlide(currentIndex - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        showSlide(currentIndex + 1);
      }
    });

    /* Fallback light-dismiss for browsers without <dialog closedby="any"> */
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      lightbox.addEventListener('click', (event) => {
        if (event.target !== lightbox) return;
        const rect = lightbox.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) lightbox.close();
      });
    }
  }

  /* -----------------------------------------------------------------------
     7. Automatic GitHub Releases & Commits live sync
        1) Instant 0ms paint from localStorage (never caches null/errors)
        2) Fallback baseline from /data/apps.json (never overwrites newer data)
        3) Conditional GET with If-None-Match ETag, at most once per repo every
           10 minutes: GitHub allows 60 requests an hour without sign-in
     ----------------------------------------------------------------------- */
  const relStorageKey = (repo) => `venomasa-rel-etag-v3:${repo}`;
  const commitStorageKey = (repo) => `venomasa-commit-etag-v3:${repo}`;
  const LIVE_CHECK_MS = 10 * 60 * 1000;
  const inFlightRel = new Map();
  const inFlightCommit = new Map();
  const appliedReleaseTs = new Map();
  const appliedCommitTs = new Map();
  const liveRelApplied = new Set();
  const liveCommitApplied = new Set();
  let manifestPromise = null;

  function formatBytes(bytes) {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.round(bytes / 1024)} KB`;
  }

  function formatIsoDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(d);
  }

  function sanitizeText(str) {
    return String(str || '')
      .replace(/\u2014/g, ':')
      .replace(/offline\x2dfirst/gi, 'offline')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isSafeGitHubDownload(url) {
    return typeof url === 'string' && /^https:\/\/github\.com\/Venomasa\/[^/]+\/releases\//i.test(url);
  }

  function isSafeGitHubUrl(url) {
    return typeof url === 'string' && /^https:\/\/github\.com\/Venomasa\//i.test(url);
  }

  function parseEpoch(iso) {
    if (!iso) return 0;
    const t = Date.parse(iso);
    return Number.isFinite(t) ? t : 0;
  }

  function isNewerDate(candidateIso, currentIso) {
    if (!currentIso) return true;
    const candMs = parseEpoch(candidateIso);
    const currMs = parseEpoch(currentIso);
    if (candMs === 0) return currMs === 0;
    return candMs >= currMs;
  }

  function readStoredRecord(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      return parsed && typeof parsed === 'object' && parsed.data ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeStoredRecord(key, etag, data) {
    if (!data) return;
    try {
      localStorage.setItem(key, JSON.stringify({ etag: etag || '', data, checkedAt: Date.now() }));
    } catch { /* ignore */ }
  }

  function pickReleaseAssets(assets) {
    if (!Array.isArray(assets) || !assets.length) return { primary: null, secondary: null };
    const valid = assets.filter((a) => a && isSafeGitHubDownload(a.browser_download_url));
    if (!valid.length) return { primary: null, secondary: null };

    const primary =
      valid.find((a) => /setup.*\.exe$/i.test(a.name)) ||
      valid.find((a) => /\.apk$/i.test(a.name)) ||
      valid.find((a) => /\.exe$/i.test(a.name) && !/portable/i.test(a.name)) ||
      valid.find((a) => /\.exe$/i.test(a.name)) ||
      valid[0];

    const secondary =
      valid.find((a) => a !== primary && /portable/i.test(a.name)) ||
      valid.find((a) => a !== primary && /\.zip$/i.test(a.name)) ||
      valid.find((a) => a !== primary && /\.exe$/i.test(a.name)) ||
      null;

    return { primary, secondary };
  }

  function summarizeReleaseNotes(release) {
    if (release.summary) return sanitizeText(release.summary);
    const title = (release.name || '').trim();
    const raw = (release.body || '').replace(/\r\n/g, '\n');
    const cleanLines = raw
      .split('\n')
      .map((line) =>
        sanitizeText(
          line
            .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/<[^>]+>/g, '')
            .replace(/^[\s#>*\-+]+/, '')
            .replace(/[*`~]/g, '')
        )
      )
      .filter((line) => line.length > 14 && !/^https?:\/\//i.test(line));

    if (cleanLines.length) {
      const joined = cleanLines.slice(0, 3).join(' ');
      return joined.length > 260 ? `${joined.slice(0, 257).trim()}...` : joined;
    }
    if (title && title !== release.tag_name && title !== release.tag) {
      return sanitizeText(title);
    }
    return '';
  }

  function cleanCommitMessage(msg) {
    const first = sanitizeText(String(msg || '').split(/\r?\n/)[0]);
    if (!first) return '';
    return first.length > 110 ? `${first.slice(0, 107).trim()}...` : first;
  }

  function loadBakedManifest() {
    if (manifestPromise) return manifestPromise;
    manifestPromise = fetch('/data/apps.json', { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    return manifestPromise;
  }

  function fetchGitHubWithEtag(url, storageKey, transform) {
    const stored = readStoredRecord(storageKey);
    /* Checked a moment ago: the stored copy and the manifest are already on the page */
    const age = stored && stored.checkedAt ? Date.now() - stored.checkedAt : -1;
    if (age >= 0 && age < LIVE_CHECK_MS) return Promise.resolve(null);
    const headers = { Accept: 'application/vnd.github+json' };
    if (stored && stored.etag) {
      headers['If-None-Match'] = stored.etag;
    }

    return fetch(url, { cache: 'no-store', headers })
      .then((res) => {
        if (res.status === 304 && stored && stored.data) {
          writeStoredRecord(storageKey, stored.etag, stored.data);
          return stored.data;
        }
        if (!res.ok) return null;
        return res.json().then((json) => {
          const data = transform(json);
          if (!data) return null;
          const etag = res.headers.get('ETag') || '';
          writeStoredRecord(storageKey, etag, data);
          return data;
        });
      })
      .catch(() => null);
  }

  function transformReleaseJson(rel) {
    if (!rel || !rel.tag_name) return null;
    return {
      tag: rel.tag_name,
      name: rel.name || '',
      body: rel.body || '',
      publishedAt: rel.published_at || '',
      htmlUrl: rel.html_url || '',
      assets: Array.isArray(rel.assets)
        ? rel.assets.map((a) => ({
            name: a.name,
            size: a.size,
            browser_download_url: a.browser_download_url,
          }))
        : [],
    };
  }

  function transformCommitJson(list) {
    const c = Array.isArray(list) && list[0] ? list[0] : null;
    const sha = c && c.sha ? String(c.sha).slice(0, 7) : '';
    const url = c && isSafeGitHubUrl(c.html_url) ? c.html_url : '';
    if (!sha || !url) return null;
    const msg = c && c.commit ? cleanCommitMessage(c.commit.message) : '';
    const date = c && c.commit && c.commit.committer ? c.commit.committer.date : '';
    return { sha, url, message: msg, date };
  }

  function fetchLatestRelease(repo) {
    if (!repo) return Promise.resolve(null);
    if (inFlightRel.has(repo)) return inFlightRel.get(repo);
    const p = fetchGitHubWithEtag(
      `https://api.github.com/repos/Venomasa/${encodeURIComponent(repo)}/releases/latest`,
      relStorageKey(repo),
      transformReleaseJson
    );
    inFlightRel.set(repo, p);
    return p;
  }

  function fetchLatestCommit(repo) {
    if (!repo) return Promise.resolve(null);
    if (inFlightCommit.has(repo)) return inFlightCommit.get(repo);
    const p = fetchGitHubWithEtag(
      `https://api.github.com/repos/Venomasa/${encodeURIComponent(repo)}/commits?per_page=1`,
      commitStorageKey(repo),
      transformCommitJson
    );
    inFlightCommit.set(repo, p);
    return p;
  }

  function canApplyRelease(repo, rel, source) {
    if (!rel || !rel.tag) return false;
    if (source === 'manifest' && liveRelApplied.has(repo)) return false;
    const currentTs = appliedReleaseTs.get(repo);
    if (!isNewerDate(rel.publishedAt || '', currentTs || '')) return false;
    appliedReleaseTs.set(repo, rel.publishedAt || currentTs || '');
    if (source === 'live') liveRelApplied.add(repo);
    return true;
  }

  function canApplyCommit(repo, commit, source) {
    if (!commit || !commit.sha || !isSafeGitHubUrl(commit.url)) return false;
    if (source === 'manifest' && liveCommitApplied.has(repo)) return false;
    const currentTs = appliedCommitTs.get(repo);
    if (!isNewerDate(commit.date || '', currentTs || '')) return false;
    appliedCommitTs.set(repo, commit.date || currentTs || '');
    if (source === 'live') liveCommitApplied.add(repo);
    return true;
  }

  function applyReleaseToStorePage(repo, rel, source) {
    if (!canApplyRelease(repo, rel, source)) return;
    const tag = rel.tag;
    const plainVer = tag.replace(/^v/i, '');
    const dateStr = rel.dateFormatted || formatIsoDate(rel.publishedAt);
    const picked = rel.primaryUrl
      ? {
          primary: { browser_download_url: rel.primaryUrl, size: rel.primaryBytes || 0 },
          secondary: rel.secondaryUrl ? { browser_download_url: rel.secondaryUrl, size: rel.secondaryBytes || 0 } : null,
        }
      : pickReleaseAssets(rel.assets);

    const primary = picked.primary && isSafeGitHubDownload(picked.primary.browser_download_url) ? picked.primary : null;
    const secondary = picked.secondary && isSafeGitHubDownload(picked.secondary.browser_download_url) ? picked.secondary : null;
    const primarySize = rel.primarySize || (primary ? formatBytes(primary.size) : '');
    const secondarySize = rel.secondarySize || (secondary ? formatBytes(secondary.size) : '');

    document.querySelectorAll('[data-rel-version]').forEach((el) => {
      el.textContent = tag;
    });
    document.querySelectorAll('[data-rel-version-plain]').forEach((el) => {
      el.textContent = plainVer;
    });
    if (dateStr) {
      document.querySelectorAll('[data-rel-date]').forEach((el) => {
        el.textContent = dateStr;
      });
    }
    if (primarySize) {
      document.querySelectorAll('[data-rel-size="primary"]').forEach((el) => {
        const prefix = el.getAttribute('data-size-prefix') || '';
        const suffix = el.getAttribute('data-size-suffix') || '';
        el.textContent = `${prefix}${primarySize}${suffix}`;
      });
    }
    if (secondarySize) {
      document.querySelectorAll('[data-rel-size="secondary"]').forEach((el) => {
        el.textContent = secondarySize;
      });
    }

    if (primary) {
      document.querySelectorAll('[data-rel-download="primary"]').forEach((a) => {
        a.href = primary.browser_download_url;
        const label = a.querySelector('[data-rel-btn-label]');
        const prefix = a.getAttribute('data-label-prefix');
        if (label && prefix) {
          label.textContent = primarySize ? `${prefix} (${primarySize})` : `${prefix} ${tag}`;
        }
      });
    }

    if (secondary) {
      document.querySelectorAll('[data-rel-download="secondary"]').forEach((a) => {
        a.href = secondary.browser_download_url;
      });
    }

    document.querySelectorAll('[data-rel-meta]').forEach((el) => {
      const suffix = el.getAttribute('data-meta-suffix') || '';
      el.textContent = suffix ? `${tag} \u00B7 ${suffix}` : tag;
    });

    document.querySelectorAll('[data-rel-whats-new-ver]').forEach((el) => {
      el.textContent = dateStr ? `Release ${tag} \u00B7 ${dateStr}` : `Release ${tag}`;
    });

    const summary = summarizeReleaseNotes(rel);
    if (summary) {
      document.querySelectorAll('[data-rel-whats-new-body]').forEach((el) => {
        el.textContent = summary;
      });
    }
  }

  function applyCommitToStorePage(repo, commit, source) {
    if (!canApplyCommit(repo, commit, source)) return;
    const dateStr = commit.dateFormatted || formatIsoDate(commit.date);

    document.querySelectorAll('[data-commit-link]').forEach((a) => {
      a.href = commit.url;
      a.textContent = dateStr ? `${commit.sha} \u00B7 ${dateStr}` : commit.sha;
    });

    document.querySelectorAll('[data-commit-bar]').forEach((bar) => {
      const link = bar.querySelector('[data-commit-msg-link]');
      const shaEl = bar.querySelector('[data-commit-sha]');
      const msgEl = bar.querySelector('[data-commit-msg]');
      if (link) link.href = commit.url;
      if (shaEl) shaEl.textContent = commit.sha;
      if (msgEl) msgEl.textContent = commit.message || '';
      bar.hidden = false;
    });
  }

  function renderCompactVersion(repo, rel) {
    if (!rel || !rel.tag) return;
    const picked = rel.primarySize ? null : pickReleaseAssets(rel.assets);
    const sizeStr = rel.primarySize || (picked && picked.primary ? formatBytes(picked.primary.size) : '');
    document
      .querySelectorAll(`[data-repo-latest-ver="${CSS.escape(repo)}"]`)
      .forEach((el) => {
        const tpl = el.getAttribute('data-ver-template');
        if (tpl) {
          el.textContent = tpl.replace('{ver}', rel.tag).replace('{size}', sizeStr || '');
        } else {
          el.textContent = rel.tag;
        }
      });
  }

  /* Hydrate active store detail page (<body data-release-repo="...">) */
  const activeRepo = document.body.getAttribute('data-release-repo');
  if (activeRepo) {
    const storedRel = readStoredRecord(relStorageKey(activeRepo));
    if (storedRel) applyReleaseToStorePage(activeRepo, storedRel.data, 'cache');

    const storedCommit = readStoredRecord(commitStorageKey(activeRepo));
    if (storedCommit) applyCommitToStorePage(activeRepo, storedCommit.data, 'cache');

    loadBakedManifest().then((manifest) => {
      const entry = manifest && manifest.apps ? manifest.apps[activeRepo] : null;
      if (entry && entry.release) applyReleaseToStorePage(activeRepo, entry.release, 'manifest');
      if (entry && entry.commit) applyCommitToStorePage(activeRepo, entry.commit, 'manifest');
    });

    fetchLatestRelease(activeRepo).then((rel) => applyReleaseToStorePage(activeRepo, rel, 'live'));
    fetchLatestCommit(activeRepo).then((commit) => applyCommitToStorePage(activeRepo, commit, 'live'));
  }

  /* Hydrate compact version tags across cards, archive, and sidebar links */
  const versionNodes = Array.from(document.querySelectorAll('[data-repo-latest-ver]'));
  if (versionNodes.length) {
    const repos = Array.from(new Set(versionNodes.map((el) => el.getAttribute('data-repo-latest-ver')).filter(Boolean)));
    const badgeTs = new Map();
    const badgeLive = new Set();

    const tryApplyBadge = (repo, rel, source) => {
      if (!rel || !rel.tag) return;
      if (source === 'manifest' && badgeLive.has(repo)) return;
      const cur = badgeTs.get(repo);
      if (!isNewerDate(rel.publishedAt || '', cur || '')) return;
      badgeTs.set(repo, rel.publishedAt || cur || '');
      if (source === 'live') badgeLive.add(repo);
      renderCompactVersion(repo, rel);
    };

    repos.forEach((repo) => {
      const stored = readStoredRecord(relStorageKey(repo));
      if (stored) tryApplyBadge(repo, stored.data, 'cache');
    });

    loadBakedManifest().then((manifest) => {
      if (!manifest || !manifest.apps) return;
      repos.forEach((repo) => {
        const entry = manifest.apps[repo];
        if (entry && entry.release) tryApplyBadge(repo, entry.release, 'manifest');
      });
    });

    repos.forEach((repo) => {
      fetchLatestRelease(repo).then((rel) => tryApplyBadge(repo, rel, 'live'));
    });
  }
})();
