"use client"

import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts"

const COLORS: Record<string, string> = {
  new: "#3b82f6",
  open: "#eab308",
  pending: "#a855f7",
  resolved: "#22c55e",
  closed: "#6b7280",
}

type DataPoint = { status: string; count: number }

export function StatusChart({ data }: { data: DataPoint[] }) {
  return (
    <div className="rounded-lg border bg-card p-5">
      <h3 className="mb-4 text-sm font-medium">Tickets by Status</h3>
      <ResponsiveContainer width="100%" height={240}>
        <PieChart>
          <Pie data={data} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={2}>
            {data.map((entry) => (
              <Cell key={entry.status} fill={COLORS[entry.status] ?? "#94a3b8"} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => v.charAt(0).toUpperCase() + v.slice(1)} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}
