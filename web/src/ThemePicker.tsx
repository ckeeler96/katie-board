import { useState } from "react";
import { chooseTheme, currentTheme, themes } from "./theme";

export function ThemePicker() {
  const [theme, setTheme] = useState(currentTheme);
  return (
    <div className="row wrap">
      {themes.map((t) => (
        <button
          key={t.id}
          type="button"
          className="button swatch"
          aria-pressed={theme === t.id}
          onClick={() => {
            chooseTheme(t.id);
            setTheme(t.id);
          }}
        >
          <i style={{ background: t.swatch }} /> {t.name}
        </button>
      ))}
    </div>
  );
}
