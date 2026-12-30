const paths = {
  flow: 'M4 5h6v5H4z M14 14h6v5h-6z M7 10v6h7',
  layers: 'm3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  branch:
    'M6 4v11a4 4 0 0 0 4 4h6 M6 13h5a5 5 0 0 0 5-5V4 M13 7l3-3 3 3 M14 16l3 3-3 3',
  box: 'M4 5h16v14H4z M4 10h16',
  bolt: 'm13 2-9 12h7l-1 8 10-13h-8z',
  diamond: 'm12 3 9 9-9 9-9-9z',
  flag: 'M5 21V4h13l-2 4 2 4H5',
  note: 'M5 3h14v12l-5 6H5z M14 21v-6h5 M8 8h8 M8 11h6',
  plus: 'M12 5v14 M5 12h14',
  search: 'm16 16 5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  cursor: 'm5 3 14 10-7 1-3 7z',
  hand: 'M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-1c-3 0-5-3-7-6l-3-4a2 2 0 0 1 3-2z',
  undo: 'm8 4-5 5 5 5 M4 9h9a7 7 0 0 1 7 7v3',
  redo: 'm16 4 5 5-5 5 M20 9h-9a7 7 0 0 0-7 7v3',
  export: 'M12 15V3 M7 8l5-5 5 5 M4 15v5h16v-5',
  down: 'm6 9 6 6 6-6',
  layout: 'M3 9h6v6H3z M15 3h6v6h-6z M15 15h6v6h-6z M9 12h3V6h3 M12 12v6h3',
  grid: 'M8 3v18 M16 3v18 M3 8h18 M3 16h18',
  sliders: 'M3 7h8m4 0h6M3 17h3m4 0h11 M11 4v6 M7 14v6',
  check: 'm4 12 5 5L20 6',
  keyboard: 'M2 5h20v14H2z M5 9h1m2 0h1m2 0h1m2 0h1m2 0h1 M6 14h12',
  folder: 'M3 6h7l2 2h9v12H3z',
  edge: 'M3 18h5c4 0 3-12 8-12h5',
  close: 'm5 5 14 14 M19 5 5 19',
  more: 'M5 12h.1 M12 12h.1 M19 12h.1',
  trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15',
  copy: 'M8 8h13v13H8z M16 8V3H3v13h5',
}
export type IconName = keyof typeof paths
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
