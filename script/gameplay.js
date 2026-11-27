// Localized screenshot selectors, scroll progress, and stage interactions.
(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const root = document.documentElement;
  const topbar = document.querySelector('[data-topbar]');
  const revealNodes = new Set(document.querySelectorAll('[data-reveal]'));

  const reveal = (node) => {
    node.classList.add('is-in');
    revealNodes.delete(node);
    revealObserver?.unobserve(node);
  };
  const revealObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && revealNodes.has(entry.target)) reveal(entry.target);
      }
    }, { threshold: 0.01, rootMargin: '0px 0px 40px 0px' })
    : null;
  if (revealObserver && !motion.matches) {
    root.classList.add('js-reveal');
    for (const node of revealNodes) revealObserver.observe(node);
  }

  const revealIfVisible = () => {
    const visibleEdge = window.innerHeight * 0.98;
    for (const node of revealNodes) {
      if (motion.matches || !revealObserver || node.getBoundingClientRect().top < visibleEdge) reveal(node);
    }
  };

  let scrollFrame = 0;
  const updateScroll = () => {
    scrollFrame = 0;
    revealIfVisible();
    const maxScroll = Math.max(1, root.scrollHeight - window.innerHeight);
    const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    root.style.setProperty('--scroll-p', progress.toFixed(4));
    if (topbar) topbar.dataset.scrolled = String(window.scrollY > 24);
  };
  const requestScrollUpdate = () => {
    if (!scrollFrame) scrollFrame = window.requestAnimationFrame(updateScroll);
  };
  updateScroll();
  for (const event of ['scroll', 'resize', 'hashchange', 'pageshow', 'load']) {
    window.addEventListener(event, requestScrollUpdate, { passive: true });
  }
  motion.addEventListener('change', requestScrollUpdate);
  document.querySelector('[data-language-select]')?.addEventListener('change', (event) => {
    window.location.assign(event.currentTarget.value);
  });
  // Animate deliberate jumps only. A URL opened at an anchor should begin there.
  for (const link of document.querySelectorAll('.pill-action[href^="#"], [data-shape-jump]')) {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      if (window.location.hash !== link.hash) history.pushState(null, '', link.hash);
      target.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'start' });
    });
  }

  const screenshots = new Map();
  const loadScreenshot = (src) => {
    if (!screenshots.has(src)) {
      const loader = new Image();
      loader.src = src;
      const loaded = loader.decode().catch(() => {
        screenshots.delete(src);
        return false;
      });
      screenshots.set(src, loaded);
    }
    return screenshots.get(src);
  };
  const setScreenshot = (img, src, alt) => {
    if (img.getAttribute('src') !== src) img.src = src;
    img.alt = alt;
  };

  const hero = document.querySelector('[data-hero-showcase]');
  if (hero) {
    const image = hero.querySelector('[data-hero-image]');
    const caption = hero.querySelector('[data-hero-caption-shape]');
    const heroGroup = hero.querySelector('.hero-dots');
    const buttons = [...hero.querySelectorAll('[data-hero-index]')];
    let selection = 0;
    const selectHero = async (button) => {
      const request = ++selection;
      const { gameplaySrc, heroAlt, heroIndex, heroLabel } = button.dataset;
      if (await loadScreenshot(gameplaySrc) === false || request !== selection) return;
      setScreenshot(image, gameplaySrc, heroAlt);
      hero.dataset.activeShape = heroIndex;
      caption.textContent = heroLabel;
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
    };
    for (const button of buttons) {
      button.addEventListener('click', () => {
        void selectHero(button);
      });
    }
    heroGroup?.addEventListener('keydown', (event) => {
      const index = buttons.indexOf(event.target);
      if (index === -1) return;
      const rtl = root.dir === 'rtl';
      let next;
      switch (event.key) {
        case 'ArrowUp': next = index - 1; break;
        case 'ArrowDown': next = index + 1; break;
        case 'ArrowLeft': next = index + (rtl ? 1 : -1); break;
        case 'ArrowRight': next = index + (rtl ? -1 : 1); break;
        case 'Home': next = 0; break;
        case 'End': next = buttons.length - 1; break;
        default: return;
      }
      event.preventDefault();
      next = (next + buttons.length) % buttons.length;
      buttons[next].focus();
      void selectHero(buttons[next]);
    });

    // Start after the eager hero has loaded and share decoded captures across both selectors.
    const preload = () => {
      const warm = () => buttons.forEach((button) => void loadScreenshot(button.dataset.gameplaySrc));
      if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 1400 });
      else window.setTimeout(warm, 300);
    };
    if (document.readyState === 'complete') preload();
    else window.addEventListener('load', preload, { once: true });

    const tilt = hero.querySelector('[data-tilt-card]');
    if (finePointer.matches) {
      tilt.addEventListener('pointermove', (event) => {
        if (motion.matches) return;
        const rect = tilt.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        tilt.style.setProperty('--tilt-x', `${(-y * 7).toFixed(2)}deg`);
        tilt.style.setProperty('--tilt-y', `${(x * 8).toFixed(2)}deg`);
      });
      const resetTilt = () => {
        tilt.style.removeProperty('--tilt-x');
        tilt.style.removeProperty('--tilt-y');
      };
      tilt.addEventListener('pointerleave', resetTilt);
      motion.addEventListener('change', resetTilt);
    }
  }

  const gallery = document.querySelector('[data-gameplay-gallery]');
  if (gallery) {
    const image = gallery.querySelector('[data-gameplay-image]');
    const caption = gallery.querySelector('[data-gameplay-caption]');
    const device = gallery.querySelector('.theater-device');
    const group = gallery.querySelector('.capture-choices');
    const buttons = [...group.querySelectorAll('[data-shape-index]')];
    let activeIndex = buttons.findIndex((button) => button.getAttribute('aria-pressed') === 'true');
    let request = 0;
    let manualSelection = false;
    let onScreen = false;
    let hovered = false;
    let focused = false;
    let frame = 0;
    let lastFrame = 0;
    let elapsed = 0;
    const tourMs = 4800;
    const setProgress = (ratio) => buttons[activeIndex].style.setProperty('--choice-progress', ratio);

    const syncTour = () => {
      const shouldRun = onScreen && !hovered && !focused && !manualSelection && !document.hidden && !motion.matches;
      if (shouldRun && !frame) {
        lastFrame = 0;
        frame = window.requestAnimationFrame(tickTour);
      } else if (!shouldRun && frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      if (manualSelection || motion.matches) setProgress(1);
    };
    const select = async (index, manual) => {
      const button = buttons[index];
      const selection = ++request;
      if (manual) {
        manualSelection = true;
        syncTour();
      }
      const { gameplaySrc, gameplayAlt } = button.dataset;
      if (await loadScreenshot(gameplaySrc) === false || selection !== request) return;
      setScreenshot(image, gameplaySrc, gameplayAlt);
      caption.setAttribute('aria-live', manual ? 'polite' : 'off');
      caption.textContent = gameplayAlt;
      gallery.dataset.activeShape = String(index);
      buttons[activeIndex].style.removeProperty('--choice-progress');
      activeIndex = index;
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
      setProgress(manualSelection || motion.matches ? 1 : 0);
    };
    const tickTour = (now) => {
      if (lastFrame) elapsed += now - lastFrame;
      lastFrame = now;
      setProgress(Math.min(elapsed / tourMs, 1).toFixed(3));
      if (elapsed >= tourMs) {
        elapsed = 0;
        void select((activeIndex + 1) % buttons.length, false);
      }
      frame = window.requestAnimationFrame(tickTour);
    };

    for (const [index, button] of buttons.entries()) {
      button.addEventListener('click', async (event) => {
        await select(index, true);
        // The phone and the selected step share the screen where space allows.
        if (!event.detail || !window.matchMedia('(max-width: 1080px)').matches) return;
        const rect = device.getBoundingClientRect();
        const top = topbar?.getBoundingClientRect().bottom ?? 0;
        const visibleHeight = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, top);
        if (visibleHeight < rect.height * 0.6) {
          device.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'start' });
        }
      });
    }

    group.addEventListener('keydown', (event) => {
      const index = buttons.indexOf(event.target);
      if (index === -1) return;
      const rtl = root.dir === 'rtl';
      let next;
      switch (event.key) {
        case 'ArrowUp': next = index - 1; break;
        case 'ArrowDown': next = index + 1; break;
        case 'ArrowLeft': next = index + (rtl ? 1 : -1); break;
        case 'ArrowRight': next = index + (rtl ? -1 : 1); break;
        case 'Home': next = 0; break;
        case 'End': next = buttons.length - 1; break;
        default: return;
      }
      event.preventDefault();
      next = (next + buttons.length) % buttons.length;
      buttons[next].focus();
      void select(next, true);
    });

    for (const link of document.querySelectorAll('[data-shape-jump]')) {
      const jump = () => {
        const index = Number(link.dataset.shapeJump);
        void select(index, true);
        buttons[index].focus({ preventScroll: true });
      };
      link.addEventListener('click', (event) => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) jump();
      });
      link.addEventListener('keydown', (event) => {
        if (event.key === ' ') {
          event.preventDefault();
          link.click();
        }
      });
    }

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        onScreen = entry.intersectionRatio >= 0.4;
        syncTour();
      }, { threshold: 0.4 });
      observer.observe(device);
      gallery.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'touch') return;
        hovered = true;
        syncTour();
      });
      gallery.addEventListener('pointerleave', () => {
        hovered = false;
        syncTour();
      });
      gallery.addEventListener('focusin', () => {
        focused = true;
        syncTour();
      });
      gallery.addEventListener('focusout', (event) => {
        focused = gallery.contains(event.relatedTarget);
        syncTour();
      });
      document.addEventListener('visibilitychange', syncTour);
      motion.addEventListener('change', syncTour);
    }
    if (!motion.matches && 'IntersectionObserver' in window) setProgress(0);
  }

  if (finePointer.matches) {
    for (const card of document.querySelectorAll('.shape-card, .mode-card, .feature')) {
      card.addEventListener('pointermove', (event) => {
        if (motion.matches) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
        card.style.setProperty('--my', `${event.clientY - rect.top}px`);
      });
    }
  }

  for (const panel of document.querySelectorAll('[data-fog-spotlight]')) {
    const pointSpotlight = (event) => {
      if (motion.matches) return;
      const rect = panel.getBoundingClientRect();
      panel.style.setProperty('--fog-x', `${event.clientX - rect.left}px`);
      panel.style.setProperty('--fog-y', `${event.clientY - rect.top}px`);
    };
    panel.addEventListener('pointermove', pointSpotlight);
    panel.addEventListener('pointerdown', pointSpotlight);
  }
})();
