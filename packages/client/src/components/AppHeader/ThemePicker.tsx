import { Check, Moon, Sun, SunMoon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useState } from "react";

const STORAGE_KEY = "bodobako:theme";
const themes = {
  system: { label: "自動", icon: SunMoon },
  light: { label: "ライト", icon: Sun },
  dark: { label: "ダーク", icon: Moon },
};
type Theme = keyof typeof themes;

function preference(value: string | null | undefined): Theme {
  return value === "dark" || value === "light" ? value : "system";
}

export function ThemePicker() {
  const id = useId();
  // index.html で初回描画前に反映した設定を引き継ぐ。
  const [theme, setTheme] = useState(() => preference(document.documentElement.dataset.theme));
  const { label, icon: Icon } = themes[theme];

  useLayoutEffect(() => {
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) setTheme(preference(event.newValue));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function select(next: Theme) {
    setTheme(next);
    try {
      if (next === "system") localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 保存できなくても、開いているタブでは切り替える。
    }
  }

  return (
    <>
      <button
        type="button"
        className="bb-bar-icon bb-theme-trigger"
        popoverTarget={id}
        aria-label={`表示テーマを変更（現在は${label}）`}
        title={`表示テーマ（${label}）`}
      >
        <Icon size={19} aria-hidden />
      </button>
      <div id={id} popover="auto" className="bb-theme-picker" role="group" aria-label="表示テーマ">
        <p className="bb-muted px-3 py-2 text-xs font-semibold">表示テーマ</p>
        {(Object.keys(themes) as Theme[]).map(key => {
          const { label, icon: OptionIcon } = themes[key];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={key === theme}
              popoverTarget={id}
              popoverTargetAction="hide"
              onClick={() => select(key)}
            >
              <OptionIcon size={18} aria-hidden />
              <span>{label}{key === "system" && <span className="bb-muted ml-2 text-xs">端末に合わせる</span>}</span>
              {key === theme && <Check size={17} className="ml-auto" aria-hidden />}
            </button>
          );
        })}
      </div>
    </>
  );
}
