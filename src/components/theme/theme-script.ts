/** localStorage key for the landing page's explicit light/dark choice. */
export const THEME_KEY = "aurex.theme";

/**
 * Runs in <head> before first paint so a saved choice never flashes the
 * wrong theme. With no saved choice the page follows prefers-color-scheme.
 */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
