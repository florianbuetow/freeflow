export const STICKY_NOTE_SWATCHES = [
  { name: 'Amber', hex: '#fef3c7' },
  { name: 'Blue', hex: '#dbeafe' },
  { name: 'Rose', hex: '#ffe4e6' },
  { name: 'Lime', hex: '#ecfccb' },
  { name: 'Slate', hex: '#1e293b' },
] as const

export function contrastTextColor(hexColor: string): '#0f172a' | '#ffffff' {
  const cleaned = hexColor.trim().replace(/^#/, '')
  const expanded =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((char) => char + char)
          .join('')
      : cleaned
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    throw new Error(`Invalid hex color: "${hexColor}"`)
  }
  const r = Number.parseInt(expanded.slice(0, 2), 16) / 255
  const g = Number.parseInt(expanded.slice(2, 4), 16) / 255
  const b = Number.parseInt(expanded.slice(4, 6), 16) / 255
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
  return luminance > 0.36 ? '#0f172a' : '#ffffff'
}
