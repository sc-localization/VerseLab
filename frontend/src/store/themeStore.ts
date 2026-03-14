import { makeAutoObservable } from 'mobx';

export type ThemeMode = 'light' | 'dark' | 'auto';

class ThemeStore {
  mode: ThemeMode = (localStorage.getItem('themeMode') as ThemeMode) || 'auto';

  constructor() {
    makeAutoObservable(this);
  }

  setMode(mode: ThemeMode) {
    this.mode = mode;
    localStorage.setItem('themeMode', mode);
  }

  get resolvedMode(): 'light' | 'dark' {
    if (this.mode === 'auto') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    return this.mode;
  }
}

export const themeStore = new ThemeStore();
