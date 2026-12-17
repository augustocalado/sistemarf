import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { MasterMetrics, ReportSummary } from '@/types'
import { formatCurrency, formatCurrencyCompact, formatNumber } from '@/utils/format'

const AXIS_TICK = { fontSize: 11, fill: '#64748b', fontWeight: 500 }
const GRID_COLOR = '#eef2f7'

interface TooltipEntry {
  name?: string | number
  value?: number | string
  color?: string
  dataKey?: string | number
}

interface TooltipProps {
  active?: boolean
  label?: string | number
  payload?: TooltipEntry[]
  formatValue?: (value: number, name: string) => string
}

function ChartTooltip({ active, label, payload, formatValue }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-xs shadow-pop">
      {label !== undefined && <p className="mb-1.5 font-bold text-navy-900">{String(label)}</p>}
      <ul className="space-y-1">
        {payload.map((entry, i) => {
          const value = typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0)
          const name = String(entry.name ?? entry.dataKey ?? '')
          return (
            <li key={`${name}-${i}`} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: entry.color ?? '#0b1f3c' }} />
              <span className="text-slate-500">{name}</span>
              <span className="ml-auto pl-4 font-bold text-navy-900">
                {formatValue ? formatValue(value, name) : formatNumber(value)}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const money = (v: number) => formatCurrency(v)

/* ------------------------------------------------------------------ */
/* Receita x Meta (barras verticais)                                   */
/* ------------------------------------------------------------------ */

export function RevenueBarChart({ data, height = 280 }: { data: MasterMetrics['revenueByMonth']; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={4}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} vertical={false} />
        <XAxis dataKey="month" tick={AXIS_TICK} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={(v: number) => formatCurrencyCompact(v)} width={70} />
        <Tooltip content={<ChartTooltip formatValue={money} />} cursor={{ fill: 'rgba(11,31,60,0.04)' }} />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} />
        <Bar dataKey="receita" name="Receita recebida" fill="#0b1f3c" radius={[6, 6, 0, 0]} maxBarSize={26} />
        <Bar dataKey="meta" name="Meta" fill="#c3d3e9" radius={[6, 6, 0, 0]} maxBarSize={26} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ------------------------------------------------------------------ */
/* Crescimento de corretores x imobiliárias (linhas)                   */
/* ------------------------------------------------------------------ */

export function GrowthLineChart({ data, height = 280 }: { data: MasterMetrics['brokerageGrowth']; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="gradBrokers" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f97316" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gradCompanies" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0b1f3c" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#0b1f3c" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} vertical={false} />
        <XAxis dataKey="month" tick={AXIS_TICK} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} width={40} />
        <Tooltip content={<ChartTooltip />} />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} />
        <Area type="monotone" dataKey="corretores" name="Corretores" stroke="#f97316" strokeWidth={2.5} fill="url(#gradBrokers)" dot={{ r: 3, fill: '#f97316', strokeWidth: 0 }} />
        <Area type="monotone" dataKey="imobiliarias" name="Imobiliárias" stroke="#0b1f3c" strokeWidth={2.5} fill="url(#gradCompanies)" dot={{ r: 3, fill: '#0b1f3c', strokeWidth: 0 }} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/* ------------------------------------------------------------------ */
/* Distribuição de assinaturas por plano (rosca)                       */
/* ------------------------------------------------------------------ */

export function PlanPieChart({ data, height = 250 }: { data: MasterMetrics['planDistribution']; height?: number }) {
  const total = data.reduce((sum, d) => sum + d.value, 0)
  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={3} stroke="none">
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip formatValue={(v) => `${v} assinatura(s)`} />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl leading-none font-extrabold text-navy-900">{total}</span>
        <span className="mt-1 text-[11px] font-semibold text-slate-500">ativas</span>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {data.map((entry) => (
          <li key={entry.name} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: entry.color }} />
            <span className="truncate text-slate-600">{entry.name}</span>
            <span className="ml-auto font-bold text-navy-900">{entry.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Barras horizontais genéricas                                        */
/* ------------------------------------------------------------------ */

export function HorizontalBarChart({
  data,
  color = '#0b1f3c',
  height = 260,
  valueFormatter = formatNumber,
}: {
  data: { name: string; value: number }[]
  color?: string
  height?: number
  valueFormatter?: (value: number) => string
}) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(height, data.length * 38 + 30)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} horizontal={false} />
        <XAxis type="number" tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="name" tick={{ ...AXIS_TICK, fontSize: 12 }} axisLine={false} tickLine={false} width={110} />
        <Tooltip content={<ChartTooltip formatValue={(v) => valueFormatter(v)} />} cursor={{ fill: 'rgba(11,31,60,0.04)' }} />
        <Bar dataKey="value" name="Total" fill={color} radius={[0, 6, 6, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ------------------------------------------------------------------ */
/* Relatório: receita + novas assinaturas                              */
/* ------------------------------------------------------------------ */

export function ReportTrendChart({ data, height = 300 }: { data: ReportSummary['revenueSeries']; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <defs>
          <linearGradient id="gradReport" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f97316" stopOpacity={0.3} />
            <stop offset="100%" stopColor="#f97316" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} vertical={false} />
        <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
        <YAxis yAxisId="left" tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={(v: number) => formatCurrencyCompact(v)} width={70} />
        <YAxis yAxisId="right" orientation="right" tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} width={32} />
        <Tooltip
          content={
            <ChartTooltip
              formatValue={(value, name) => (name === 'Receita' ? formatCurrency(value) : `${value} assinatura(s)`)}
            />
          }
        />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" iconSize={8} />
        <Area yAxisId="left" type="monotone" dataKey="receita" name="Receita" stroke="#f97316" strokeWidth={2.5} fill="url(#gradReport)" />
        <Line yAxisId="right" type="monotone" dataKey="novasAssinaturas" name="Novas assinaturas" stroke="#0b1f3c" strokeWidth={2.5} dot={{ r: 3, fill: '#0b1f3c', strokeWidth: 0 }} />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/* ------------------------------------------------------------------ */
/* Relatório: usuários por perfil (rosca)                              */
/* ------------------------------------------------------------------ */

export function UsersRolePie({ data, height = 220 }: { data: ReportSummary['usersByRole']; height?: number }) {
  const total = data.reduce((sum, d) => sum + d.value, 0)
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="88%" paddingAngle={3} stroke="none">
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip formatValue={(v) => `${v} conta(s)`} />} />
        </PieChart>
      </ResponsiveContainer>
      <ul className="mt-2 space-y-2">
        {data.map((entry) => (
          <li key={entry.name} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: entry.color }} />
            <span className="text-slate-600">{entry.name}</span>
            <span className="ml-auto font-bold text-navy-900">
              {entry.value} <span className="font-medium text-slate-400">({total ? Math.round((entry.value / total) * 100) : 0}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
