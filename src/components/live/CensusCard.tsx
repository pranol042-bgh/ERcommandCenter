import type { Board } from "@/lib/live/board";

export function CensusCard({ board }: { board: Board }) {
  const { census } = board;
  const items = [
    { label: "ผู้ป่วยใน ER", value: census.total, note: board.opd.length ? `+OPD ${board.opd.length}` : null },
    { label: "เตียงที่ใช้", value: board.occupiedBeds, of: board.bedCount, note: board.occupiedExtraBeds ? `+เสริม ${board.occupiedExtraBeds}` : null },
    { label: "รอคัดกรอง", value: census.awaitingTriage },
    { label: "รอเตียง admit", value: census.boarding },
    { label: "อยู่เกิน 4 ชม.", value: census.longStay },
  ];
  return (
    <section className="grid grid-cols-5 rounded-lg bg-live-card py-2.5">
      {items.map((item) => (
        <div key={item.label} className="border-l border-live-line px-4 first:border-l-0">
          <div className="text-base leading-normal text-live-soft whitespace-nowrap">{item.label}</div>
          <div className="mt-1 text-5xl font-bold leading-none">
            {item.value}
            {item.of ? <span className="text-2xl font-semibold text-live-soft">/{item.of}</span> : null}
          </div>
          {item.note ? <div className="mt-1 text-base leading-tight font-semibold text-live-soft">{item.note}</div> : null}
        </div>
      ))}
    </section>
  );
}
