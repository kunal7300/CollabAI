export type ThemePreference = "light" | "dark";

const key = "collabai-theme";
const changeEvent = "collabai-theme-change";

export function readTheme(): ThemePreference {
  try {
    return localStorage.getItem(key) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function saveTheme(theme: ThemePreference): void {
  try {
    localStorage.setItem(key, theme);
    window.dispatchEvent(new Event(changeEvent));
  } catch {
    // The current page can still use the selected theme without storage.
  }
}

export function subscribeTheme(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function themeIsDark(): boolean {
  return readTheme() === "dark";
}

export function serverThemeIsDark(): boolean {
  return false;
}
