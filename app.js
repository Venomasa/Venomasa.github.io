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
  if (themeBtn) {
    themeBtn.addEventListener('click', toggleTheme);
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
     3. OK Computer avatar interactive speech-bubble note
     ----------------------------------------------------------------------- */
  const avatarWrap = document.querySelector('[data-avatar-wrap]');
  const avatarBtn = document.querySelector('[data-avatar-btn]');
  const avatarNote = document.querySelector('[data-avatar-note]');
  if (avatarWrap && avatarBtn && avatarNote) {
    const lines = [
      'fitter. happier. more productive.',
      "yes, that's OK Computer.",
      'no alarms and no surprises.',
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
      'listening to OK Computer while debugging.',
    ];
    let sIdx = 0;
    statusBtn.addEventListener('click', () => {
      sIdx = (sIdx + 1) % notes.length;
      statusText.textContent = notes[sIdx];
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
        1) Reads baked /data/apps.json immediately (zero rate-limit baseline)
        2) Refreshes live from GitHub API (10-min sessionStorage cache) so new
           releases and commits show up right away without waiting for rebuild.
     ----------------------------------------------------------------------- */
  const REL_TTL = 10 * 60 * 1000;
  const relCacheKey = (repo) => `venomasa-rel-v2:${repo}`;
  const commitCacheKey = (repo) => `venomasa-commit-v1:${repo}`;
  const inFlightRel = new Map();
  const inFlightCommit = new Map();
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

  function fetchLatestRelease(repo) {
    if (!repo) return Promise.resolve(null);
    try {
      const cached = JSON.parse(sessionStorage.getItem(relCacheKey(repo)) || 'null');
      if (cached && Date.now() - cached.ts < REL_TTL) {
        return Promise.resolve(cached.data);
      }
    } catch { /* ignore */ }

    if (inFlightRel.has(repo)) return inFlightRel.get(repo);

    const p = fetch(`https://api.github.com/repos/Venomasa/${encodeURIComponent(repo)}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((rel) => {
        const data = rel && rel.tag_name
          ? {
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
            }
          : null;
        try {
          sessionStorage.setItem(relCacheKey(repo), JSON.stringify({ ts: Date.now(), data }));
        } catch { /* ignore */ }
        return data;
      })
      .catch(() => null);

    inFlightRel.set(repo, p);
    return p;
  }

  function fetchLatestCommit(repo) {
    if (!repo) return Promise.resolve(null);
    try {
      const cached = JSON.parse(sessionStorage.getItem(commitCacheKey(repo)) || 'null');
      if (cached && Date.now() - cached.ts < REL_TTL) {
        return Promise.resolve(cached.data);
      }
    } catch { /* ignore */ }

    if (inFlightCommit.has(repo)) return inFlightCommit.get(repo);

    const p = fetch(`https://api.github.com/repos/Venomasa/${encodeURIComponent(repo)}/commits?per_page=1`, {
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((list) => {
        const c = Array.isArray(list) && list[0] ? list[0] : null;
        const sha = c && c.sha ? String(c.sha).slice(0, 7) : '';
        const url = c && isSafeGitHubUrl(c.html_url) ? c.html_url : '';
        const msg = c && c.commit ? cleanCommitMessage(c.commit.message) : '';
        const date = c && c.commit && c.commit.committer ? c.commit.committer.date : '';
        const data = sha && url ? { sha, url, message: msg, date } : null;
        try {
          sessionStorage.setItem(commitCacheKey(repo), JSON.stringify({ ts: Date.now(), data }));
        } catch { /* ignore */ }
        return data;
      })
      .catch(() => null);

    inFlightCommit.set(repo, p);
    return p;
  }

  function applyReleaseToStorePage(rel) {
    if (!rel || !rel.tag) return;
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

  function applyCommitToStorePage(commit) {
    if (!commit || !commit.sha || !isSafeGitHubUrl(commit.url)) return;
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

  function applyCompactVersion(repo, rel) {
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
    loadBakedManifest().then((manifest) => {
      const entry = manifest && manifest.apps ? manifest.apps[activeRepo] : null;
      if (entry && entry.release) applyReleaseToStorePage(entry.release);
      if (entry && entry.commit) applyCommitToStorePage(entry.commit);
    });
    fetchLatestRelease(activeRepo).then(applyReleaseToStorePage);
    fetchLatestCommit(activeRepo).then(applyCommitToStorePage);
  }

  /* Hydrate compact version tags across cards, archive, and sidebar links */
  const versionNodes = Array.from(document.querySelectorAll('[data-repo-latest-ver]'));
  if (versionNodes.length) {
    const repos = Array.from(new Set(versionNodes.map((el) => el.getAttribute('data-repo-latest-ver')).filter(Boolean)));
    loadBakedManifest().then((manifest) => {
      if (!manifest || !manifest.apps) return;
      repos.forEach((repo) => {
        const entry = manifest.apps[repo];
        if (entry && entry.release) applyCompactVersion(repo, entry.release);
      });
    });
    repos.forEach((repo) => {
      fetchLatestRelease(repo).then((rel) => applyCompactVersion(repo, rel));
    });
  }
})();
