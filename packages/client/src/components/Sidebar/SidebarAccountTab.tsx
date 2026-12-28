import { Camera, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { MAX_APP_DISPLAY_NAME_LENGTH } from "../../lib/constants";
import { API_BASE } from "../../lib/socket";
import { Z } from "../../styles/tokens";
import { Action } from "../ui/Action";
import { Avatar } from "../ui/Avatar";
import { Spinner } from "../ui/Spinner";
import { CardStyleSection } from "./CardStyleSection";

async function cropAndResizeAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - size) / 2;
  const sy = (bitmap.height - size) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, 128, 128);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("画像の変換に失敗しました"))),
      "image/jpeg",
      0.85,
    );
  });
}

export function SidebarAccountTab() {
  const { firebaseUser, appDisplayName, profilePhotoURL, updateDisplayName, updateAvatar, deleteAvatar, signOut, cardStyle, updateCardStyle } = useAuth();
  const [nameDraft, setNameDraft] = useState(appDisplayName ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const photoButton = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const hasCustomAvatar = profilePhotoURL !== null && profilePhotoURL.startsWith(API_BASE);

  const isDirty = nameDraft.trim() !== "" && nameDraft.trim() !== appDisplayName;

  useEffect(() => {
    if (appDisplayName !== null) setNameDraft(appDisplayName);
  }, [appDisplayName]);

  useEffect(() => {
    if (!showMenu) return;
    const handleClick = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setShowMenu(false);
    };
    document.addEventListener("pointerdown", handleClick);
    return () => document.removeEventListener("pointerdown", handleClick);
  }, [showMenu]);

  const handleSave = async () => {
    const trimmed = nameDraft.trim();
    if (!trimmed || trimmed === appDisplayName || isSaving) return;
    setSaveError(null);
    setSaveSuccess(false);
    setIsSaving(true);
    try {
      await updateDisplayName(trimmed);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "更新に失敗しました");
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhoto = async (file?: File) => {
    setShowMenu(false);
    setUploadError(null);
    setIsUploading(true);
    try {
      if (file) {
        const blob = await cropAndResizeAvatar(file);
        await updateAvatar(new File([blob], "avatar.jpg", { type: "image/jpeg" }));
      } else {
        await deleteAvatar();
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "写真の変更に失敗しました");
    } finally {
      setIsUploading(false);
    }
  };

  if (!firebaseUser) return null;
  return (
    <>
      <div className="flex items-center gap-4 py-6">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void handlePhoto(file);
          }}
          aria-label="アバター画像をアップロード"
        />
        <div
          ref={menuRef}
          className="relative shrink-0"
          onKeyDown={e => {
            if (e.key === "Escape" && showMenu) {
              e.preventDefault();
              setShowMenu(false);
              photoButton.current?.focus();
            }
          }}
          onBlur={e => {
            if (!e.currentTarget.contains(e.relatedTarget)) setShowMenu(false);
          }}
        >
          <button
            ref={photoButton}
            type="button"
            className="relative flex rounded-full"
            onClick={() => setShowMenu((v) => !v)}
            disabled={isUploading}
            aria-label="アバター画像を変更"
            aria-expanded={showMenu}
          >
            <Avatar
              variant="account"
              photoURL={profilePhotoURL ?? firebaseUser.photoURL ?? ""}
              displayName={firebaseUser.displayName ?? firebaseUser.email ?? "?"}
              size={64}
            />
            <span
              className="absolute -bottom-0.5 -right-0.5 grid size-6 place-items-center rounded-full bg-[var(--ink)] text-[var(--panel)] ring-2 ring-[var(--panel)]"
              aria-hidden="true"
            >
              {isUploading ? <Spinner size={14} colorClass="border-transparent border-t-current" /> : <Camera size={14} />}
            </span>
          </button>
          {showMenu && (
            <div className="bb-photo-menu" style={{ zIndex: Z.headerPopover }} role="group" aria-label="プロフィール写真">
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  fileInputRef.current?.click();
                }}
              >
                <Camera size={16} aria-hidden />写真を変更
              </button>
              {hasCustomAvatar && (
                <button type="button" className="bb-error" onClick={() => void handlePhoto()}>
                  <Trash2 size={16} aria-hidden />デフォルトに戻す
                </button>
              )}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="font-semibold">{firebaseUser.displayName}</div>
          <div className="bb-note">{firebaseUser.email}</div>
        </div>
      </div>
      {uploadError && <p className="bb-error mb-3" role="alert">{uploadError}</p>}

      <div className="pb-6">
        <label className="bb-label" htmlFor="sidebar-display-name">アプリ表示名</label>
        <form onSubmit={(e) => { e.preventDefault(); void handleSave(); }}>
          <input
            id="sidebar-display-name"
            className="bb-input"
            value={nameDraft}
            onChange={(e) => {
              setNameDraft(e.target.value);
              setSaveError(null);
              setSaveSuccess(false);
            }}
            maxLength={MAX_APP_DISPLAY_NAME_LENGTH}
            placeholder="表示名を入力"
            autoComplete="nickname"
            type="text"
          />
          <Action type="submit" small disabled={!isDirty || isSaving} aria-busy={isSaving} aria-label="表示名を保存する">
            {isSaving ? "保存中…" : "保存する"}
          </Action>
        </form>
        {saveError && <p className="bb-error mt-2" role="alert">{saveError}</p>}
        {saveSuccess && <p className="bb-saved mt-2" role="status">保存しました</p>}
      </div>

      <CardStyleSection
        appDisplayName={appDisplayName}
        currentCardStyle={cardStyle}
        onSave={updateCardStyle}
        photoURL={profilePhotoURL ?? firebaseUser.photoURL ?? undefined}
      />
      <div className="bb-divider pt-3">
        <Action kind="danger" small onClick={signOut} className="w-full">サインアウト</Action>
      </div>
      {import.meta.env.VITE_BMC_USERNAME && (
        <div className="mt-4 flex justify-center">
          <a
            href={`https://www.buymeacoffee.com/${import.meta.env.VITE_BMC_USERNAME}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="開発者にコーヒーを贈る"
            className="inline-flex min-h-11 items-center"
          >
            <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" className="h-[38px] w-auto" />
          </a>
        </div>
      )}
    </>
  );
}
