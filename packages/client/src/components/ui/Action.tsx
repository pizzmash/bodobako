import clsx from "clsx";
import type { ComponentProps } from "react";

type ActionProps = ComponentProps<"button"> & {
  kind?: "primary" | "soft" | "icon" | "text" | "danger" | "google";
  small?: boolean;
};

/** 見た目が小さいボタンも44px以上の操作領域を確保する。 */
export function Action({ kind = "primary", small, className, children, ...props }: ActionProps) {
  return (
    <button
      type="button"
      className={clsx("bb-action", className)}
      data-kind={kind}
      data-small={small || undefined}
      {...props}
    >
      <span className="bb-face">{children}</span>
    </button>
  );
}
