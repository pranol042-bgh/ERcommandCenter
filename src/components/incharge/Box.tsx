import { Button } from "./Button";

interface Props {
  /** The bed, or where else the patient is. Large, so the nurse sees whom the box is about. */
  place?: { label: string; empty?: boolean };
  title: React.ReactNode;
  children: React.ReactNode;
  /** Under the title: who and what this is. */
  subtitle?: React.ReactNode;
  footer?: React.ReactNode;
  onClose?: () => void;
}

/**
 * The frame of everything on the right: title and actions stay put, only the
 * middle scrolls. Under the plan on an upright tablet, the actions sit beside
 * the title to save height.
 */
export function Box({ place, title, subtitle, footer, onClose, children }: Props) {
  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-lg bg-live-card md:max-lg:grid-cols-[minmax(0,1fr)_auto] md:max-lg:grid-rows-[auto_minmax(0,1fr)]">
      <header className={`flex items-start gap-2.5 border-b border-live-line px-3 py-2 ${footer ? "" : "md:max-lg:col-span-2"}`}>
        {place ? (
          <span
            className={`grid h-11 min-w-11 shrink-0 place-items-center rounded-md px-1.5 text-center leading-tight font-bold ${
              place.label.length > 3 ? "max-w-16 text-sm" : "text-2xl"
            } ${place.empty ? "border-2 border-dashed border-live-accent text-live-accent" : "bg-live-ink text-live-page"}`}
          >
            {place.label}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-snug font-bold">{title}</h2>
          {subtitle}
        </div>
        {onClose ? (
          <Button onClick={onClose} aria-label="ปิด" className="w-11 shrink-0 !px-0">
            ✕
          </Button>
        ) : null}
      </header>
      <div className="min-h-0 overflow-y-auto p-2 md:max-lg:order-last md:max-lg:col-span-2">{children}</div>
      {footer ? (
        <footer className="grid auto-cols-fr grid-flow-col gap-2.5 border-t border-live-line p-2 *:min-h-12 md:max-lg:border-t-0 md:max-lg:border-b">
          {footer}
        </footer>
      ) : null}
    </div>
  );
}

interface SectionProps {
  title: string;
  note?: string;
  urgent?: boolean;
  children: React.ReactNode;
}

export function Section({ title, note, urgent = false, children }: SectionProps) {
  return (
    <section
      aria-label={title}
      className={`mb-2 flex break-inside-avoid flex-col gap-1.5 rounded-lg bg-live-page px-3 py-2 last:mb-0 ${
        urgent ? "ring-2 ring-live-accent ring-inset" : ""
      }`}
    >
      <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 font-bold">
        {title}
        {note ? <span className="text-[0.8125rem] font-normal text-live-soft">{note}</span> : null}
      </h3>
      {children}
    </section>
  );
}
