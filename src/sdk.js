// CrazyGames HTML5 SDK v3 wrapper.
// Every call is guarded: outside CrazyGames (local dev, other hosts, SDK blocked)
// the game keeps working with localStorage saves and no ads.
//
// Saving: on CrazyGames progress lives ONLY in the SDK data module (guests: the SDK keeps it
// in its own storage, logged-in users: synced to their account). localStorage is used only
// when the SDK is missing/disabled, or if the data module was not enabled for the game.

const SAVE_KEY = 'snowbiz_save_v1';
const INIT_TIMEOUT = 15000;

const state = {
  sdk: null,
  env: 'none',
  dataOk: false,
  device: null,
  saveBlocked: false,
  user: undefined,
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
      // the data module is preloaded during init, so saves must not be read before this resolves
      await Promise.race([g.SDK.init(), new Promise((_, rej) => setTimeout(() => rej(new Error('SDK init timed out')), INIT_TIMEOUT))]);
    } catch (e) {
      console.warn('[CG] init failed – running standalone', e);
      return;
    }
    state.env = safe(() => g.SDK.environment, 'crazygames');
    if (state.env === 'disabled') {
      console.info('[CG] SDK disabled on this domain');
      return;
    }
    state.sdk = g.SDK;
    // data module: throws dataModuleDisabled if "Progress save" was not set to the data module
    try {
      state.sdk.data.getItem(SAVE_KEY);
      state.dataOk = true;
    } catch (e) {
      state.dataOk = false;
      console.warn('[CG] data module unavailable – using localStorage', e);
    }
    state.device = safe(() => state.sdk.user.systemInfo.device.type, null);
    const s = safe(() => state.sdk.game.settings, null);
    if (s) state.muteAudio = !!s.muteAudio;
    safe(() =>
      state.sdk.game.addSettingsChangeListener((ns) => {
        state.muteAudio = !!(ns && ns.muteAudio);
        state.settingsListeners.forEach((l) => l(ns));
      }),
    );
    // logging in swaps the data module over to the account's save: reload so the game
    // picks it up instead of overwriting it with the guest session still in memory.
    // (logging out refreshes the whole page on its own)
    if (safe(() => state.sdk.user.isUserAccountAvailable, false)) {
      try {
        const u = await Promise.race([state.sdk.user.getUser(), new Promise((r) => setTimeout(() => r(undefined), 3000))]);
        state.user = u === undefined ? undefined : u ? u.username || 'user' : null;
      } catch (e) {
        state.user = undefined;
      }
      safe(() =>
        state.sdk.user.addAuthListener((user) => {
          const name = user ? user.username || 'user' : null;
          if (name === state.user) return;
          state.user = name;
          if (!name || !state.dataOk) return;
          state.saveBlocked = true;
          console.info('[CG] user logged in – reloading their save');
          setTimeout(() => location.reload(), 400);
        }),
      );
    }
  },

  /** 'desktop' | 'tablet' | 'mobile' from CrazyGames system info, or null outside CrazyGames */
  get deviceType() {
    return state.device;
  },
  /** true when progress is saved through the CrazyGames data module */
  get usesDataModule() {
    return !!(state.sdk && state.dataOk);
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
    if (state.saveBlocked) return;
    const str = JSON.stringify(obj);
    if (state.sdk && state.dataOk) {
      try {
        state.sdk.data.setItem(SAVE_KEY, str);
        return;
      } catch (e) {
        console.warn('[CG] data module save failed', e);
        if (!(e && e.code === 'dataModuleDisabled')) return;
        state.dataOk = false; // fall through to localStorage
      }
    }
    try {
      localStorage.setItem(SAVE_KEY, str);
    } catch (e) {
      /* storage may be blocked in iframes */
    }
  },

  load() {
    let str = null;
    if (state.sdk && state.dataOk) {
      str = safe(() => state.sdk.data.getItem(SAVE_KEY), null);
    } else {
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
    if (state.sdk && state.dataOk) safe(() => state.sdk.data.removeItem(SAVE_KEY));
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {
      /* ignore */
    }
  },
};
