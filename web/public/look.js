// Runs before anything is drawn, so a dark board never flashes white. src/theme.ts has the full version.
(function () {
  var page = document.documentElement.dataset, saved = function (key) { try { return localStorage.getItem(key); } catch (e) { return null; } };
  var mode = saved("look-mode");
  page.theme = saved("look") || "peony";
  page.bg = saved("look-background") || "";
  page.mode = mode === "light" || mode === "dark" ? mode : matchMedia("(prefers-color-scheme: dark)").matches || page.theme === "hacker" || page.theme === "rider" ? "dark" : "light";
})();
