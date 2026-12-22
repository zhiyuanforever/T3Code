/** 线性图标集（24×24，stroke 风格） */
import type { SVGProps } from 'react';

const paths: Record<string, string> = {
  scope: 'M3 5h18v12H3zM7 21h10M12 17v4M5 13l3-5 3 7 3-9 2 5h3',
  spectrum: 'M4 20V10M8 20V4M12 20v-8M16 20V7M20 20v-5M3 20h18',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  sampling: 'M3 12c3-8 6-8 9 0s6 8 9 0M5 12v.01M9 6v.01M13 13v.01M17 18v.01M21 12v.01',
  pid: 'M4 12h3l2-5 3 10 2-5h6M17 8a4 4 0 1 1 0 8',
  bode: 'M3 3v18h18M6 8h5c3 0 4 3 6 7l2 4',
  pendulum: 'M12 2v12M12 14a3 3 0 1 0 0.01 0M4 21h16M7 21l2-4h6l2 4',
  circuit: 'M2 12h4l2-3 2 6 2-6 2 6 2-3h2M18 8v8M21 9v6M18 12h3',
  sensor: 'M12 3a3 3 0 0 0-3 3v8.5a4.5 4.5 0 1 0 6 0V6a3 3 0 0 0-3-3zM12 9v8',
  records: 'M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h8M8 8h4',
  home: 'M3 11l9-8 9 8M5 9v12h14V9',
  sun: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 1 0 0.01 0',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z',
  book: 'M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h4v16H7zM14 4h4v16h-4z',
  reset: 'M4 4v6h6M4.5 15a8 8 0 1 0 1.9-8.3L4 10',
  save: 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  close: 'M6 6l12 12M18 6 6 18',
  menu: 'M4 6h16M4 12h16M4 18h16',
  report: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h6',
  camera: 'M4 7h4l2-3h4l2 3h4v13H4zM12 10a4 4 0 1 0 0.01 0',
  chevron: 'M9 6l6 6-6 6',
  info: 'M12 8v.01M11 12h1v5h1M12 3a9 9 0 1 0 0.01 0',
  upload: 'M12 21V9M7 14l5-5 5 5M4 3h16',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  target: 'M12 3a9 9 0 1 0 0.01 0M12 7a5 5 0 1 0 0.01 0M12 11a1 1 0 1 0 0.01 0',
  check: 'M4 12l5 5L20 6',
  cpu: 'M7 7h10v10H7zM10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4',
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 18, ...rest }: { name: IconName | string; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      <path d={paths[name] ?? paths.info} />
    </svg>
  );
}
