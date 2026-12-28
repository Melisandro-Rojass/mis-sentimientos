(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ========================================================================
     1. Hydrate Editable Letter Content
     ======================================================================== */
  function renderLetterContent() {
    const data = window.LETTER_CONTENT;
    if (!data) return;

    const recipientEl = document.getElementById("envelope-recipient");
    const dateEl = document.getElementById("letter-date");
    const greetingEl = document.getElementById("letter-greeting");
    const bodyEl = document.getElementById("letter-body");
    const closingEl = document.getElementById("letter-closing");
    const signatureEl = document.getElementById("letter-signature");
    const proposalTextEl = document.getElementById("proposal-question-text");

    if (recipientEl && data.envelopeRecipient) {
      recipientEl.textContent = data.envelopeRecipient;
    }
    if (dateEl) dateEl.textContent = data.date || "";
    if (greetingEl) greetingEl.textContent = data.greeting || "";
    if (closingEl) closingEl.textContent = data.closing || "";
    if (signatureEl) signatureEl.textContent = data.signature || "";
    if (proposalTextEl) proposalTextEl.textContent = data.proposalQuestion || "";

    if (bodyEl && Array.isArray(data.paragraphs)) {
      const fragment = document.createDocumentFragment();
      data.paragraphs.forEach((text) => {
        const p = document.createElement("p");
        p.textContent = text;
        fragment.appendChild(p);
      });
      bodyEl.replaceChildren(fragment);
    }

    // Photo setup with graceful fallback if the user hasn't added the file yet
    const photoEl = document.getElementById("danny-photo");
    const placeholderEl = document.getElementById("photo-placeholder");
    const captionEl = document.getElementById("photo-caption");

    if (data.photo && photoEl) {
      if (captionEl) captionEl.textContent = data.photo.caption || "";
      photoEl.alt = data.photo.alt || "Fotografía de Danny";

      photoEl.addEventListener(
        "error",
        () => {
          photoEl.hidden = true;
          if (placeholderEl) placeholderEl.hidden = false;
        },
        { once: true }
      );

      photoEl.addEventListener(
        "load",
        () => {
          photoEl.hidden = false;
          if (placeholderEl) placeholderEl.hidden = true;
        },
        { once: true }
      );

      photoEl.src = data.photo.src;
    }
  }

  /* ========================================================================
     2. Envelope Opening, Internal Scroll & Close Lifecycle
     ======================================================================== */
  function initEnvelopeInteraction() {
    const sealBtn = document.getElementById("heart-seal-btn");
    const sealHint = document.getElementById("seal-hint");
    const envelopeScene = document.getElementById("envelope-scene");
    const envelope = document.getElementById("envelope");
    const letterScene = document.getElementById("letter-scene");
    const letterInner = document.getElementById("letter-inner");
    const closeBtn = document.getElementById("letter-close-btn");

    if (!sealBtn || !envelopeScene || !envelope || !letterScene || !letterInner) return;

    let state = "idle"; // "idle" | "opening" | "opened" | "closing"
    let timers = [];

    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const schedule = (fn, delay) => {
      const id = window.setTimeout(fn, delay);
      timers.push(id);
    };

    const resetLetterScroll = () => {
      letterInner.scrollTop = 0;
    };

    function revealLetter() {
      resetLetterScroll();
      envelopeScene.classList.add("is-receding");
      letterScene.classList.add("is-visible");
      letterScene.setAttribute("aria-hidden", "false");

      // Ensure scroll starts at absolute top once painted
      window.requestAnimationFrame(resetLetterScroll);
    }

    function openLetter() {
      if (state !== "idle") return;
      clearTimers();
      state = "opening";
      sealBtn.disabled = true;

      if (sealHint) sealHint.classList.add("is-hidden");

      if (prefersReducedMotion.matches) {
        sealBtn.classList.add("is-breaking");
        revealLetter();
        schedule(() => {
          envelopeScene.classList.add("is-hidden");
          state = "opened";
        }, 300);
        return;
      }

      // Step 1: Heart seal pulses
      sealBtn.classList.add("is-pulsing");

      // Step 2: Heart seal detaches & fades
      schedule(() => {
        sealBtn.classList.remove("is-pulsing");
        sealBtn.classList.add("is-breaking");
      }, 240);

      // Step 3: Top flap opens in 3D
      schedule(() => {
        envelope.classList.add("is-flap-open");
      }, 520);

      // Step 4: Letter slowly rises out of the envelope
      schedule(() => {
        envelope.classList.add("is-letter-rising");
      }, 1050);

      // Step 5: Envelope recedes while full letter unfolds into view
      schedule(() => {
        revealLetter();
      }, 1780);

      // Step 6: Clean up hidden envelope from layout flow
      schedule(() => {
        envelopeScene.classList.add("is-hidden");
        state = "opened";
      }, 2800);
    }

    function closeLetter() {
      if (state !== "opened") return;
      clearTimers();
      state = "closing";

      letterScene.classList.remove("is-visible");
      letterScene.setAttribute("aria-hidden", "true");

      // Reset envelope & seal back to initial closed state
      envelope.classList.remove("is-letter-rising", "is-flap-open");
      sealBtn.classList.remove("is-pulsing", "is-breaking");
      sealBtn.disabled = false;
      if (sealHint) sealHint.classList.remove("is-hidden");

      const finishDelay = prefersReducedMotion.matches ? 250 : 750;
      schedule(() => {
        resetLetterScroll();
        envelopeScene.classList.remove("is-hidden");
        window.requestAnimationFrame(() => {
          envelopeScene.classList.remove("is-receding");
          state = "idle";
        });
      }, finishDelay);
    }

    sealBtn.addEventListener("click", openLetter);
    if (closeBtn) {
      closeBtn.addEventListener("click", closeLetter);
    }

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state === "opened") {
        closeLetter();
      }
    });

    // Block accidental background touch-scrolling on iOS Safari & Android Chrome
    document.addEventListener(
      "touchmove",
      (event) => {
        if (state !== "opened" || !letterInner.contains(event.target)) {
          event.preventDefault();
        }
      },
      { passive: false }
    );

    window.addEventListener(
      "beforeunload",
      () => {
        clearTimers();
      },
      { once: true }
    );
  }

  /* ========================================================================
     3. Floating Red & Pink Hearts Canvas (Pre-rendered Offscreen Sprites)
     ======================================================================== */
  function initFloatingHearts() {
    const canvas = document.getElementById("hearts-canvas");
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    // Palette: cherry red & soft/dusty pink
    const COLORS = [
      { r: 201, g: 42, b: 66 },  // Cherry red
      { r: 176, g: 28, b: 56 },  // Deep rose red
      { r: 235, g: 130, b: 152 }, // Soft pink
      { r: 244, g: 172, b: 188 }  // Pastel pink
    ];

    // Pre-render heart sprites at 3 blur levels for 60fps on mobile
    const SPRITE_SIZE = 64;
    const BLUR_LEVELS = [0, 2.2, 4.8];
    const sprites = [];

    function drawHeartPath(targetCtx, cx, cy, size) {
      const topCurveHeight = size * 0.3;
      targetCtx.beginPath();
      targetCtx.moveTo(cx, cy + topCurveHeight);
      targetCtx.bezierCurveTo(
        cx,
        cy,
        cx - size / 2,
        cy,
        cx - size / 2,
        cy + topCurveHeight
      );
      targetCtx.bezierCurveTo(
        cx - size / 2,
        cy + (size + topCurveHeight) / 2,
        cx,
        cy + (size + topCurveHeight) / 1.45,
        cx,
        cy + size
      );
      targetCtx.bezierCurveTo(
        cx,
        cy + (size + topCurveHeight) / 1.45,
        cx + size / 2,
        cy + (size + topCurveHeight) / 2,
        cx + size / 2,
        cy + topCurveHeight
      );
      targetCtx.bezierCurveTo(
        cx + size / 2,
        cy,
        cx,
        cy,
        cx,
        cy + topCurveHeight
      );
      targetCtx.closePath();
    }

    function buildSprites() {
      COLORS.forEach((col) => {
        const group = [];
        BLUR_LEVELS.forEach((blur) => {
          const off = document.createElement("canvas");
          off.width = SPRITE_SIZE;
          off.height = SPRITE_SIZE;
          const octx = off.getContext("2d");
          if (octx) {
            if (blur > 0 && "filter" in octx) {
              octx.filter = `blur(${blur}px)`;
            }
            octx.fillStyle = `rgb(${col.r}, ${col.g}, ${col.b})`;
            drawHeartPath(octx, SPRITE_SIZE / 2, SPRITE_SIZE * 0.22, SPRITE_SIZE * 0.56);
            octx.fill();
          }
          group.push(off);
        });
        sprites.push(group);
      });
    }

    buildSprites();

    let width = 0;
    let height = 0;
    let dpr = 1;
    let hearts = [];
    let rafId = null;
    let lastTime = 0;

    function targetHeartCount() {
      const area = width * height;
      const base = Math.round(area / 36000);
      return Math.max(18, Math.min(38, base));
    }

    function createHeart(randomY = false) {
      const depthLayer = Math.random(); // 0 = far/blurred, 1 = near/sharp
      const blurIdx = depthLayer < 0.35 ? 2 : depthLayer < 0.7 ? 1 : 0;
      const colorIdx = Math.floor(Math.random() * COLORS.length);
      const size = 14 + depthLayer * 26;

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * (height + 80) - 40 : height + 30 + Math.random() * 60,
        size,
        speedY: 16 + depthLayer * 22 + Math.random() * 10,
        swayAmp: 8 + Math.random() * 18,
        swayFreq: 0.4 + Math.random() * 0.7,
        swayPhase: Math.random() * Math.PI * 2,
        rotation: (Math.random() - 0.5) * 0.35,
        alpha: 0.16 + depthLayer * 0.26,
        sprite: sprites[colorIdx][blurIdx]
      };
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const desired = targetHeartCount();
      if (hearts.length === 0) {
        for (let i = 0; i < desired; i++) {
          hearts.push(createHeart(true));
        }
      } else if (hearts.length < desired) {
        while (hearts.length < desired) hearts.push(createHeart(true));
      } else if (hearts.length > desired) {
        hearts.length = desired;
      }
    }

    function drawStatic() {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < hearts.length; i++) {
        const h = hearts[i];
        ctx.save();
        ctx.globalAlpha = h.alpha;
        ctx.translate(h.x, h.y);
        ctx.rotate(h.rotation);
        ctx.drawImage(h.sprite, -h.size / 2, -h.size / 2, h.size, h.size);
        ctx.restore();
      }
    }

    function tick(now) {
      if (!lastTime) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      const timeSec = now * 0.001;
      for (let i = 0; i < hearts.length; i++) {
        const h = hearts[i];
        h.y -= h.speedY * dt;

        if (h.y < -h.size - 20) {
          hearts[i] = createHeart(false);
          continue;
        }

        const swayX = Math.sin(timeSec * h.swayFreq + h.swayPhase) * h.swayAmp;

        ctx.save();
        ctx.globalAlpha = h.alpha;
        ctx.translate(h.x + swayX, h.y);
        ctx.rotate(h.rotation + Math.sin(timeSec * 0.6 + h.swayPhase) * 0.06);
        ctx.drawImage(h.sprite, -h.size / 2, -h.size / 2, h.size, h.size);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    }

    function startAnimation() {
      if (prefersReducedMotion.matches) {
        drawStatic();
        return;
      }
      if (rafId === null) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function stopAnimation() {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    resize();
    startAnimation();

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resize();
        if (prefersReducedMotion.matches) drawStatic();
      }, 150);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopAnimation();
      } else {
        startAnimation();
      }
    });

    prefersReducedMotion.addEventListener("change", () => {
      stopAnimation();
      startAnimation();
    });
  }

  /* ========================================================================
     4. Bootstrap
     ======================================================================== */
  document.addEventListener("DOMContentLoaded", () => {
    renderLetterContent();
    initEnvelopeInteraction();
    initFloatingHearts();
  });
})();
