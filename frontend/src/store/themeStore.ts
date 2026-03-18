import { makeAutoObservable } from 'mobx';

export type ThemeMode = 'light' | 'dark';

class ThemeStore {
  mode: ThemeMode =
    (localStorage.getItem('themeMode') as ThemeMode | null) ?? 'dark';

  constructor() {
    makeAutoObservable(this);
  }

  setMode = (mode: ThemeMode) => {
    this.mode = mode;
    localStorage.setItem('themeMode', mode);
  };

  toggle = () => {
    this.setMode(this.mode === 'dark' ? 'light' : 'dark');
  };

  get resolvedMode(): ThemeMode {
    return this.mode;
  }
}

export const themeStore = new ThemeStore();
