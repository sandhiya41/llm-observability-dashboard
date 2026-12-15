import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js'

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend
)

export function getChartColors(isDark) {
  return {
    grid: isDark ? 'rgba(148, 163, 184, 0.1)' : 'rgba(15, 23, 42, 0.08)',
    text: isDark ? '#94a3b8' : '#475569',
    tooltipBg: isDark ? '#0f172a' : '#ffffff',
    tooltipBorder: isDark ? '#334155' : '#e2e8f0',
    tooltipText: isDark ? '#f8fafc' : '#0f172a',
  }
}

export function baseChartOptions(isDark, extra = {}) {
  const c = getChartColors(isDark)
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        labels: {
          color: c.text,
          usePointStyle: true,
          boxWidth: 8,
          font: { family: 'Inter, sans-serif', size: 11 },
        },
      },
      tooltip: {
        backgroundColor: c.tooltipBg,
        titleColor: c.tooltipText,
        bodyColor: c.tooltipText,
        borderColor: c.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        cornerRadius: 10,
      },
      ...extra.plugins,
    },
    scales: extra.noScales
      ? undefined
      : {
          x: {
            grid: { color: c.grid, drawBorder: false },
            ticks: { color: c.text, font: { size: 11 }, maxRotation: 0, autoSkip: true },
            ...extra.x,
          },
          y: {
            grid: { color: c.grid, drawBorder: false },
            ticks: { color: c.text, font: { size: 11 } },
            ...extra.y,
          },
        },
  }
}
