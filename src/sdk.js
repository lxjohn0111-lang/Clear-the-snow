// CrazyGames HTML5 SDK v3 wrapper.
// Every call is guarded: outside CrazyGames (local dev, other hosts, SDK blocked)
// the game keeps working with localStorage saves and no ads.

const SAVE_KEY = 'snowbiz_save_v1';

const state = {
  sdk: null,
  env: 'none',
  inGameplay: false,
  adPlaying: false,
  muteAudio: false,
  settingsListeners: [],
  adListeners: [],
};

function safe(fn, fallback) {
  try {
    return fn();
  } catch (e) {
    console.warn('[CG]', e);
    return fallback;
  }
}

export const CG = {
  get env() {
    return state.env;
  },
  get available() {
    return !!state.sdk;
  },
  get adPlaying() {
    return state.adPlaying;
  },
  get muteAudio() {
    return state.muteAudio;
  },

  async init() {
    const g = window.CrazyGames;
    if (!g || !g.SDK) {
      console.info('[CG] SDK script not present – running standalone');
      return;
    }
    try {
      await g.SDK.init();
      state.env = g.SDK.environment;
      if (state.env === 'disabled') {
        console.info('[CG] SDK disabled on this domain');
        return;
      }
      state.sdk = g.SDK;
      const s = safe(() => state.sdk.game.settings, null);
      if (s) state.muteAudio = !!s.muteAudio;
      safe(() =>
        state.sdk.game.addSettingsChangeListener((ns) => {
          state.muteAudio = !!(ns && ns.muteAudio);
          state.settingsListeners.forEach((l) => l(ns));
        }),
      );
    } catch (e) {
      console.warn('[CG] init failed', e);
      state.sdk = null;
    }
  },

  onSettings(fn) {
    state.settingsListeners.push(fn);
  },
  onAd(fn) {
    state.adListeners.push(fn);
  },

  loadingStart() {
    if (state.sdk) safe(() => state.sdk.game.loadingStart());
  },
  loadingStop() {
    if (state.sdk) safe(() => state.sdk.game.loadingStop());
  },
  gameplayStart() {
    if (state.inGameplay) return;
    state.inGameplay = true;
    if (state.sdk) safe(() => state.sdk.game.gameplayStart());
  },
  gameplayStop() {
    if (!state.inGameplay) return;
    state.inGameplay = false;
    if (state.sdk) safe(() => state.sdk.game.gameplayStop());
  },
  happytime() {
    if (state.sdk) safe(() => state.sdk.game.happytime());
  },

  /**
   * Request an ad. type: 'midgame' | 'rewarded'.
   * Resolves true when a rewarded ad finished (reward should be granted).
   * Midgame resolves true/false but callers just continue.
   */
  requestAd(type) {
    return new Promise((resolve) => {
      if (!state.sdk) {
        // Standalone: rewarded "ads" grant immediately so the feature is testable.
        resolve(type === 'rewarded' && state.env === 'none' ? 'dev' : false);
        return;
      }
      if (state.adPlaying) {
        resolve(false);
        return;
      }
      const wasGameplay = state.inGameplay;
      const done = (ok) => {
        if (state.adPlaying) {
          state.adPlaying = false;
          state.adListeners.forEach((l) => l(false));
        }
        if (wasGameplay) CG.gameplayStart();
        resolve(ok);
      };
      safe(
        () =>
          state.sdk.ad.requestAd(type, {
            adStarted: () => {
              state.adPlaying = true;
              CG.gameplayStop();
              state.adListeners.forEach((l) => l(true));
            },
            adFinished: () => done(true),
            adError: (err) => {
              console.info('[CG] ad error', err);
              done(false);
            },
          }),
        null,
      ) === null && done(false);
    });
  },

  save(obj) {
    const str = JSON.stringify(obj);
    if (state.sdk && state.sdk.data) safe(() => state.sdk.data.setItem(SAVE_KEY, str));
    try {
      localStorage.setItem(SAVE_KEY, str);
    } catch (e) {
      /* storage may be blocked in iframes */
    }
  },

  load() {
    let str = null;
    if (state.sdk && state.sdk.data) str = safe(() => state.sdk.data.getItem(SAVE_KEY), null);
    if (!str) {
      try {
        str = localStorage.getItem(SAVE_KEY);
      } catch (e) {
        str = null;
      }
    }
    if (!str) return null;
    try {
      return JSON.parse(str);
    } catch (e) {
      return null;
    }
  },

  wipe() {
    if (state.sdk && state.sdk.data) safe(() => state.sdk.data.removeItem(SAVE_KEY));
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {
      /* ignore */
    }
  },
};
