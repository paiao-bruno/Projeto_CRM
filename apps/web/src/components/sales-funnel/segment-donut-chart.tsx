"use client";

import { useId } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DATA_VISUALIZATION_PALETTE, dataVizColorAt } from "@/lib/data-visualization-palette";
import {
  ChartSliceGradients,
  chartPieFilter,
  chartSliceFill,
} from "@/components/charts/chart-slice-gradients";

type SegmentDonutChartProps = {
  title: string;
  items: Array<{ key: string; count: number }>;
};

export function SegmentDonutChart({ title, items }: SegmentDonutChartProps) {
  const uid = useId().replace(/:/g, "");
  const data = items.map((item) => ({ name: item.key, value: item.count }));
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const colors = data.map((_, index) => dataVizColorAt(index));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Sem dados para os filtros atuais.
          </p>
        ) : (
          <>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <ChartSliceGradients uid={uid} colors={colors} />
                  <Pie
                    data={data}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={2}
                    filter={chartPieFilter(uid)}
                  >
                    {data.map((entry, index) => (
                      <Cell key={entry.name} fill={chartSliceFill(uid, index)} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "var(--vx-surface)",
                      border: "1px solid var(--vx-border)",
                      borderRadius: 12,
                      color: "var(--vx-text)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 space-y-1">
              {data.slice(0, 5).map((item, index) => (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-slate-400">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: colors[index] ?? DATA_VISUALIZATION_PALETTE[0] }}
                    />
                    {item.name}
                  </span>
                  <span className="font-semibold text-white">{item.value}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
