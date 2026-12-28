import type { SVGProps } from 'react';

/**
 * Rounded bold magnifying-glass icon matching Flaticon UIcons Rounded Bold style
 * used across the floating bottom bar.
 */
export function SearchUicon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="10.75" cy="10.75" r="7" />
      <path d="M16 16l4.75 4.75" />
    </svg>
  );
}
