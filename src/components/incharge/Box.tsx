import { Button } from "./Button";

interface Props {
  /** The bed, or where else the patient is. Large, so the nurse sees whom the box is about. */
  place?: { label: string; empty?: boolean };
  title: React.ReactNode;
  children: React.ReactNode;
  /** Under the title: who and what this is. */
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  onClose?: () => void;
}

/**
 * The frame of everything on the right: title and actions stay put, only the
 * rest scrolls. On a phone the actions are at the bottom, within reach.
 */
export function Box({ place, title, subtitle, actions, onClose, children }: Props) {
  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_auto] overflow-hidden rounded-lg bg-live-card max-md:grid-rows-[auto_minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_auto_auto] md:grid-rows-[auto_minmax(0,1fr)]">
      <header className="flex min-w-0 items-start gap-2.5 py-2 pl-3">
        {place ? (
          <span
            className={`grid h-13 min-w-13 shrink-0 place-items-center rounded-md px-1.5 text-center leading-tight font-bold ${
              place.label.length > 3 ? "max-w-16 text-sm" : "text-3xl"
            } ${place.empty ? "border-2 border-dashed border-live-accent text-live-accent" : "bg-live-ink text-live-page"}`}
          >
            {place.label}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="text-xl leading-snug font-bold">{title}</h2>
          {subtitle}
        </div>
      </header>
      {actions ? (
        <div className="grid auto-cols-fr grid-flow-col items-start gap-2 p-2 max-md:order-last max-md:col-span-full max-md:border-t max-md:border-live-line max-md:*:min-h-12 md:pr-0">
          {actions}
        </div>
      ) : null}
      {onClose ? (
        <div className="p-2">
          <Button onClick={onClose} aria-label="ปิด" className="w-11 !px-0">
            ✕
          </Button>
        </div>
      ) : null}
      <div className="col-span-full min-h-0 overflow-y-auto border-t border-live-line p-2.5">{children}</div>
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
      className={`mb-2 flex flex-col gap-1.5 rounded-lg bg-live-page px-3 py-2 last:mb-0 ${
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
