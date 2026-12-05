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
        shown[shown.length - 1].classList.add('is-span-full');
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
     7. Quiet live GitHub star hydration (cached 15 min, static HTML fallback)
     ----------------------------------------------------------------------- */
  const starNodes = document.querySelectorAll('[data-repo-stars]');
  if (starNodes.length) {
    const CACHE_KEY = 'venomasa-gh-stars-v1';
    const applyStars = (map) => {
      starNodes.forEach((el) => {
        const repo = el.getAttribute('data-repo-stars');
        if (repo && typeof map[repo] === 'number' && map[repo] > 0) {
          const fmt = el.getAttribute('data-star-format') || 'full';
          const n = map[repo];
          el.textContent = fmt === 'compact' ? `★ ${n}` : `${n} ${n === 1 ? 'Star' : 'Stars'}`;
        }
      });
    };

    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.ts < 15 * 60 * 1000 && cached.stars) {
        applyStars(cached.stars);
      } else {
        fetch('https://api.github.com/users/Venomasa/repos?per_page=30', {
          headers: { Accept: 'application/vnd.github+json' },
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((repos) => {
            if (!Array.isArray(repos)) return;
            const stars = {};
            repos.forEach((r) => {
              if (r && r.name) stars[r.name] = r.stargazers_count || 0;
            });
            try {
              sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), stars }));
            } catch { /* ignore */ }
            applyStars(stars);
          })
          .catch(() => { /* static fallback already rendered */ });
      }
    } catch { /* ignore */ }
  }
})();
