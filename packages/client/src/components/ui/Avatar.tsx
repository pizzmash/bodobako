import { useState, type CSSProperties } from "react";

interface AvatarProps {
  photoURL?: string;
  displayName: string;
  /** ピクセル単位のサイズ（デフォルト: 32） */
  size?: number;
  variant?: "account" | "game";
}

const PersonIcon = ({ size }: { size: number }) => (
  <svg
    width={size * 0.6}
    height={size * 0.6}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.582-7 8-7s8 3 8 7" />
  </svg>
);

/**
 * プロフィール画像が未設定のときや読み込めなかったときは共通の人物アイコンを表示する。
 */
export function Avatar({ photoURL, displayName, size = 32, variant = "game" }: AvatarProps) {
  const [failedURL, setFailedURL] = useState<string>();
  const avatarStyle = {
    "--avatar-size": `${size}px`,
  } as CSSProperties;

  return (
    <span
      style={avatarStyle}
      className={`flex h-[var(--avatar-size)] w-[var(--avatar-size)] shrink-0 items-center justify-center overflow-hidden rounded-full ${
        variant === "account" ? "bg-[#e8e8ed] text-[#454549]" : "border border-indigo-300/35 bg-white/90 text-indigo-500"
      }`}
    >
      {photoURL && photoURL !== failedURL ? (
        <img
          src={photoURL}
          alt={displayName}
          onError={() => setFailedURL(photoURL)}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover rounded-full"
        />
      ) : (
        <PersonIcon size={size} />
      )}
    </span>
  );
}
