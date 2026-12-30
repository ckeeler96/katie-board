export const themes = [
  { id: "peony", name: "Peony", swatch: "#f58fb0" },
  { id: "lilac", name: "Lilac", swatch: "#b79be6" },
  { id: "cherry", name: "Cherry", swatch: "#9b1737" },
  { id: "matcha", name: "Strawberry matcha", swatch: "#a9c48f" },
  { id: "sage", name: "Sage", swatch: "linear-gradient(135deg, #cfd1ce 50%, #6f9a7d 50%)" },
  { id: "sky", name: "Sky", swatch: "#86bbe8" },
  { id: "peach", name: "Peach", swatch: "#ffb48c" },
  { id: "chicken", name: "Chick-fil-A", swatch: "linear-gradient(135deg, #c8102e 50%, #fff8ee 50%)" },
  { id: "hacker", name: "Hack The Box", swatch: "linear-gradient(135deg, #111927 50%, #9fef00 50%)" },
  { id: "rider", name: "Rider", swatch: "linear-gradient(135deg, #17111f 50%, #8b5cd6 50% 78%, #e5b54a 78%)" },
];
export const backgrounds = [
  { id: "", name: "Matches the color", swatch: "" },
  { id: "gray", name: "Gray", swatch: "#cbcdca" },
  { id: "blush", name: "Blush", swatch: "#ffc4d4" },
  { id: "lavender", name: "Lavender", swatch: "#cfc0f2" },
  { id: "sky", name: "Sky", swatch: "#b3d8f6" },
  { id: "mint", name: "Mint", swatch: "#b4dfc1" },
  { id: "butter", name: "Butter", swatch: "#f7de8c" },
];
export const modes = [
  { id: "auto", name: "Automatic" },
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
];

/** These are dark unless she says otherwise. */
export const darkFirst = ["hacker", "rider"];

/** Each device remembers its own. public/look.js reads the same three before the page is drawn, so keep the two in step. */
const KEYS = { theme: "look", background: "look-background", mode: "look-mode" };
const pick = (key: string, from: { id: string }[]) => {
  const saved = localStorage.getItem(key);
  return from.some((t) => t.id === saved) ? saved! : from[0].id;
};
export type Look = { theme: string; background: string; mode: string };
export const currentLook = (): Look => ({
  theme: pick(KEYS.theme, themes), background: pick(KEYS.background, backgrounds), mode: pick(KEYS.mode, modes),
});

export const macIsDark = matchMedia("(prefers-color-scheme: dark)");

export function applyLook({ theme, background, mode } = currentLook()) {
  const page = document.documentElement;
  page.dataset.theme = theme;
  page.dataset.bg = background;
  page.dataset.mode = mode !== "auto" ? mode : macIsDark.matches || darkFirst.includes(theme) ? "dark" : "light";
  // The bar around the page on phones matches the sidebar, in light and dark.
  const side = getComputedStyle(page).getPropertyValue("--side").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", side);
}

export function changeLook(change: Partial<Look>): Look {
  const next = { ...currentLook(), ...change };
  localStorage.setItem(KEYS.theme, next.theme);
  localStorage.setItem(KEYS.background, next.background);
  localStorage.setItem(KEYS.mode, next.mode);
  applyLook(next);
  return next;
}
