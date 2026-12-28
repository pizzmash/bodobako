import { BG_PATTERNS, PRESET_ACCENT_COLORS, getBgPatternLabel, isSvgBgPattern, type BgPattern, type PlayerCardStyle } from "@bodobako/shared";
import { MoreHorizontal, Shuffle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { withAlpha } from "../../lib/color";
import { buildCssPatternStyle, svgPatternOverlayStyle } from "../../lib/patternStyle";
import { Z } from "../../styles/tokens";
import { PlayerCard } from "../GameSidebar/PlayerCard";
import { Action } from "../ui/Action";
import { Modal } from "../ui/Modal";

const PRIMARY_PATTERNS: BgPattern[] = ["none", "dots", "stripes", "grid", "crosshatch"];
const colorNames: Record<string, string> = {
  "#6366f1": "インディゴ", "#8b5cf6": "バイオレット", "#a855f7": "パープル",
  "#ec4899": "ピンク", "#f43f5e": "ローズ", "#f97316": "オレンジ",
  "#f59e0b": "アンバー", "#84cc16": "ライム", "#10b981": "エメラルド",
  "#14b8a6": "ティール", "#0ea5e9": "スカイブルー", "#64748b": "グレー",
};

function PatternButton({ pattern, color, selected, onSelect }: {
  pattern: BgPattern;
  color: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const style = isSvgBgPattern(pattern)
    ? svgPatternOverlayStyle(pattern)
    : buildCssPatternStyle(pattern, withAlpha(color, 0.35));
  return (
    <button type="button" className="bb-pattern" aria-pressed={selected} onClick={onSelect}>
      <span className="bb-pattern-sample">
        {style && <span className="absolute inset-0" style={{ ...style, opacity: 0.7 }} />}
      </span>
      {getBgPatternLabel(pattern)}
    </button>
  );
}

interface CardStyleSectionProps {
  appDisplayName: string | null;
  currentCardStyle: PlayerCardStyle | null;
  onSave: (style: PlayerCardStyle) => Promise<void>;
  photoURL?: string;
}

export function CardStyleSection({ appDisplayName, currentCardStyle, onSave, photoURL }: CardStyleSectionProps) {
  const [selectedColor, setSelectedColor] = useState(currentCardStyle?.accentColor);
  const [selectedPattern, setSelectedPattern] = useState<BgPattern>(currentCardStyle?.bgPattern ?? "none");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    setSelectedColor(currentCardStyle?.accentColor);
    setSelectedPattern(currentCardStyle?.bgPattern ?? "none");
  }, [currentCardStyle]);

  const previewColor = selectedColor ?? "#6366f1";
  const isDirty = selectedColor !== currentCardStyle?.accentColor ||
    selectedPattern !== (currentCardStyle?.bgPattern ?? "none");
  const extended = !PRIMARY_PATTERNS.includes(selectedPattern);

  const handleSave = async () => {
    setSaveError(null);
    setSaveSuccess(false);
    setIsSaving(true);
    try {
      await onSave({
        ...(selectedColor ? { accentColor: selectedColor } : {}),
        bgPattern: selectedPattern,
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setIsSaving(false);
    }
  };

  const patternButton = (pattern: BgPattern) => (
    <PatternButton
      key={pattern}
      pattern={pattern}
      color={previewColor}
      selected={pattern === selectedPattern}
      onSelect={() => {
        setSelectedPattern(pattern);
        setSaveError(null);
        setSaveSuccess(false);
        setIsModalOpen(false);
      }}
    />
  );

  return (
    <section className="bb-divider py-6" aria-labelledby="card-style-title">
      <h3 className="mb-4 text-lg font-semibold" id="card-style-title">プレイヤーカード</h3>
      <PlayerCard
        playerId="preview"
        playerName={appDisplayName || "あなた"}
        colorIndex={0}
        accentColor={previewColor}
        bgPattern={selectedPattern}
        isMe
        isCurrentPlayer={null}
        photoURL={photoURL}
      />

      <fieldset className="mt-5 min-w-0">
        <legend className="bb-label">カラー
          <span className="bb-muted ml-2 font-normal">
            {selectedColor ? colorNames[selectedColor] ?? selectedColor : "自動"}
          </span>
        </legend>
        <div className="bb-palette">
          {[undefined, ...PRESET_ACCENT_COLORS].map((color) => {
            const label = color ? `カラー ${colorNames[color] ?? color}` : "カラー自動（デフォルト）";
            return (
              <label className="bb-swatch" key={color ?? "auto"} title={color ? colorNames[color] : "自動"}>
                <input
                  type="radio"
                  name="card-color"
                  aria-label={label}
                  checked={selectedColor === color}
                  onChange={() => {
                    setSelectedColor(color);
                    setSaveError(null);
                    setSaveSuccess(false);
                  }}
                />
                <span aria-hidden>
                  <span style={{ backgroundColor: color }}>{!color && <Shuffle size={16} />}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <h4 className="bb-label mt-5">背景パターン
        <span className="bb-muted ml-2 font-normal">{getBgPatternLabel(selectedPattern)}</span>
      </h4>
      <div className="bb-patterns">
        {PRIMARY_PATTERNS.map(patternButton)}
        <button
          type="button"
          className="bb-pattern"
          aria-label={`その他のパターン${extended ? `（${getBgPatternLabel(selectedPattern)}選択中）` : ""}`}
          aria-pressed={extended}
          aria-expanded={isModalOpen}
          aria-haspopup="dialog"
          onClick={() => setIsModalOpen(true)}
        >
          <span className="bb-pattern-sample"><MoreHorizontal size={20} /></span>
          その他
        </button>
      </div>

      <Action
        className="mt-5 w-full"
        disabled={!isDirty || isSaving}
        onClick={handleSave}
        aria-label="プレイヤーカードを保存する"
        aria-busy={isSaving}
      >
        {isSaving ? "保存中…" : "保存する"}
      </Action>
      {saveError && <p className="bb-error mt-2" role="alert">{saveError}</p>}
      {saveSuccess && <p className="bb-saved mt-2" role="status">保存しました</p>}

      {isModalOpen && (
        <Modal title="背景パターンを選ぶ" className="bb-picker" onClose={() => setIsModalOpen(false)}>
          <div className="bb-modal-head" style={{ zIndex: Z.header }}>
            <h2>背景パターンを選ぶ</h2>
            <Action kind="icon" aria-label="閉じる" onClick={() => setIsModalOpen(false)}><X size={18} /></Action>
          </div>
          <div className="bb-patterns">{BG_PATTERNS.map(patternButton)}</div>
        </Modal>
      )}
    </section>
  );
}
