export const themes = [
  { id: "evergreen", name: "Evergreen", swatch: "#214437" },
  { id: "berry", name: "Berry", swatch: "#5a1c3c" },
  { id: "harbor", name: "Harbor", swatch: "#1f3b57" },
] as const;

const KEY = "theme";
export const currentTheme = () => localStorage.getItem(KEY) ?? "evergreen";

export function applyTheme(id = currentTheme()) {
  localStorage.setItem(KEY, id);
  document.documentElement.dataset.theme = id;
  const swatch = themes.find((t) => t.id === id)?.swatch ?? themes[0].swatch;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", swatch);
}
