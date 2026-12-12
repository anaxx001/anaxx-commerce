/* Hero scene controller.
 *
 * The homepage hero uses a muted looping video as a background layer behind the
 * headline. Three rules, in order of importance:
 *
 * 1. Nothing competes with the first paint. The <video> carries preload="none"
 *    and a poster image, and playback only starts after the window load event
 *    (idle callback), so the hero headline paints on the poster, not on a
 *    half-downloaded 100 KB video.
 * 2. prefers-reduced-motion is respected: no autoplay at all, the poster stays
 *    on screen. It also reacts if the user flips the setting while the page is
 *    open.
 * 3. Autoplay is best-effort. If the browser refuses (battery saver, iOS low
 *    power mode), the poster remains and nothing breaks.
 *
 * No dependencies, no build step.
 */
(function () {
  'use strict';

  var video = document.getElementById('hero-video');
  if (!video) return;

  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var started = false;

  function pauseScene() {
    try {
      video.pause();
    } catch (err) {
      /* nothing to do: a paused poster is the desired end state anyway */
    }
  }

  function playScene() {
    if (started) return;
    if (reduce && reduce.matches) {
      pauseScene();
      return;
    }
    var attempt = video.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(function () {
        /* autoplay refused: keep the poster, no console noise */
      });
    }
    started = true;
  }

  if (reduce && reduce.matches) {
    pauseScene();
  } else if (document.readyState === 'complete') {
    schedule();
  } else {
    window.addEventListener('load', schedule, { once: true });
  }

  function schedule() {
    if (reduce && reduce.matches) {
      pauseScene();
      return;
    }
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(playScene, { timeout: 2000 });
    } else {
      window.setTimeout(playScene, 400);
    }
  }

  if (reduce && typeof reduce.addEventListener === 'function') {
    reduce.addEventListener('change', function (event) {
      if (event.matches) {
        pauseScene();
      } else {
        started = false;
        playScene();
      }
    });
  }

  /* Off-screen hero: stop decoding. Saves battery on long pages. */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseScene();
    else if (started) playScene();
  });
})();
