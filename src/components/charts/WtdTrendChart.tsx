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
import type { LaggingTrendPoint } from "@/types/er-snapshot";
import { ChartContainer } from "@/components/charts/ChartContainer";

export function WtdTrendChart({ series }: { series: LaggingTrendPoint[] }) {
  return (
    <ChartContainer>
      <ComposedChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
        <XAxis dataKey="label" tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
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
        <Bar dataKey="erVisits" name="ER visits" fill="var(--color-accent-amber)" radius={[3, 3, 0, 0]} />
        <Line
          type="monotone"
          dataKey="medianErTimeMinutes"
          name="Median ER time (min)"
          stroke="var(--color-accent-teal)"
          strokeWidth={2}
          dot={{ r: 3, fill: "var(--color-accent-teal)" }}
        />
      </ComposedChart>
    </ChartContainer>
  );
}
