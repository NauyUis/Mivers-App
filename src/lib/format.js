// Dates in plain words, in my own time zone.
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (number) => String(number).padStart(2, '0')

// "Updated 7 Dec, 14:10"
export function updatedLabel(iso) {
  const date = new Date(iso)
  return `Updated ${date.getDate()} ${MONTHS[date.getMonth()]}, ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// "2026-12-07" → "7 Dec"
export function shortDay(day) {
  const [, month, date] = day.split('-').map(Number)
  return `${date} ${MONTHS[month - 1]}`
}
