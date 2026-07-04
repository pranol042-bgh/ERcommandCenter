"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ArrivalsHourPoint } from "@/types/er-snapshot";
import { ChartContainer } from "@/components/charts/ChartContainer";

export function ArrivalsVsBaselineChart({ hourly }: { hourly: ArrivalsHourPoint[] }) {
  const data = hourly.map((point) => ({
    ...point,
    hourLabel: `${String(point.hour).padStart(2, "0")}:00`,
  }));

  return (
    <ChartContainer>
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
        <XAxis
          dataKey="hourLabel"
          tick={{ fill: "var(--color-text-muted)", fontSize: 11 }}
          interval={3}
        />
        <YAxis tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
        <Tooltip
          contentStyle={{
            background: "var(--color-bg-surface-raised)",
            border: "1px solid var(--color-border-subtle)",
            borderRadius: 8,
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12, color: "var(--color-text-secondary)" }} />
        <Bar dataKey="arrivals" name="Arrivals" fill="var(--color-accent-teal)" radius={[3, 3, 0, 0]} />
        <Line
          type="monotone"
          dataKey="baseline"
          name="Baseline"
          stroke="var(--color-accent-amber)"
          strokeWidth={2}
          dot={{ r: 3, fill: "var(--color-accent-amber)" }}
        />
      </ComposedChart>
    </ChartContainer>
  );
}
