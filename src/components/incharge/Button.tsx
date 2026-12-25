import type { ComponentProps } from "react";

const TONES = {
  primary: "bg-live-ink text-live-page font-bold",
  plain: "border border-live-line bg-live-raised text-live-ink font-semibold",
};

/** At least 44px tall: this is used on a tablet, sometimes with gloves on. */
export function Button({
  tone = "plain",
  className = "",
  ...props
}: ComponentProps<"button"> & { tone?: keyof typeof TONES }) {
  return (
    <button
      type="button"
      className={`min-h-11 cursor-pointer rounded-md px-3 py-1.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-live-accent disabled:cursor-default disabled:opacity-50 ${TONES[tone]} ${className}`}
      {...props}
    />
  );
}
