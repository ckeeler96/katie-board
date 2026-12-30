import { useState } from "react";
import { backgrounds, changeLook, currentLook, darkFirst, modes, themes } from "./theme";

type Option = { id: string; name: string; swatch?: string };

/** The color, and with `all` also the background and light or dark. */
export function ThemePicker({ all }: { all?: boolean }) {
  const [look, setLook] = useState(currentLook);
  const row = (key: keyof typeof look, label: string, options: Option[]) => (
    <div className="look-row" role="group" aria-label={label}>
      {all && <h3>{label}</h3>}
      <div className="row wrap">
        {options.map((o) => (
          <button key={o.id} type="button" className="button swatch" aria-pressed={look[key] === o.id} onClick={() => setLook(changeLook({ [key]: o.id }))}>
            {o.swatch && <i style={{ background: o.swatch }} />} {o.name}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <>
      {row("theme", "Color", themes)}
      {all && row("background", "Background", backgrounds)}
      {all && row("mode", "Light or dark", modes)}
      {all && look.mode === "auto" && (
        <small>{darkFirst.includes(look.theme) ? `${themes.find((t) => t.id === look.theme)!.name} is dark unless you choose Light.` : "Automatic follows this device: light by day and dark by night, if that's how it's set."}</small>
      )}
    </>
  );
}
