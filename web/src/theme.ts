export const themes = [
  { id: "peony", name: "Peony", swatch: "#f58fb0" },
  { id: "lilac", name: "Lilac", swatch: "#b79be6" },
  { id: "cherry", name: "Cherry", swatch: "#9b1737" },
  { id: "matcha", name: "Strawberry matcha", swatch: "#a9c48f" },
] as const;

const KEY = "look";
export const currentTheme = () => {
  const saved = localStorage.getItem(KEY);
  return themes.some((t) => t.id === saved) ? saved! : "peony";
};

export function applyTheme(id = currentTheme()) {
  document.documentElement.dataset.theme = id;
  // The bar around the page on phones matches the sidebar, in light and dark.
  const side = getComputedStyle(document.documentElement).getPropertyValue("--side").trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", side);
}

export function chooseTheme(id: string) {
  localStorage.setItem(KEY, id);
  applyTheme(id);
}
