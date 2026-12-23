import { useId } from 'react';

/** The Kori mark: a cowrie, the shell once spent as small change in Bengal. Same drawing as public/icons/icon.svg. */
export function KoriMark({ className, title }: { className?: string; title?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={id + 'g'} x1="6" y1="0" x2="58" y2="64" gradientUnits="userSpaceOnUse"><stop stopColor="#A980F7" /><stop offset=".5" stopColor="#7F56D9" /><stop offset="1" stopColor="#4E3496" /></linearGradient>
        <linearGradient id={id + 's'} x1="-12" y1="-22" x2="12" y2="24" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" /><stop offset="1" stopColor="#DCC6FD" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${id}g)`} />
      <g transform="translate(32 32) rotate(24) scale(.96)">
        <path fill={`url(#${id}s)`} d="M0 -24C12.87 -24 19.5 -13.68 19.5 -1.68C19.5 12.72 11.11 24 0 24C-11.11 24 -19.5 12.72 -19.5 -1.68C-19.5 -13.68 -12.87 -24 0 -24Z" />
        <path fill="#472D8C" d="M-3.35 -20.64L-2.88 -20.6L-2.43 -20.46L-1.99 -20.24L-1.56 -19.94L-1.15 -19.54L-0.75 -19.07L-0.36 -18.51L0.02 -17.87L0.4 -17.16L0.78 -16.37L1.17 -15.52L1.56 -14.59L1.96 -13.61L2.38 -12.56L2.81 -11.47L3.26 -10.32L3.73 -9.13L4.21 -7.9L4.71 -6.63L5.22 -5.34L5.73 -4.03L6.23 -2.69L6.73 -1.35L7.2 0L7.64 1.35L8.04 2.69L8.4 4.03L8.69 5.34L8.93 6.63L9.09 7.9L9.19 9.13L9.21 10.32L9.17 11.47L9.05 12.56L8.87 13.61L8.62 14.59L8.33 15.52L7.98 16.37L7.6 17.16L7.18 17.87L6.73 18.51L6.26 19.07L5.78 19.54L5.29 19.94L4.8 20.24L4.31 20.46L3.82 20.6L3.35 20.64L3.35 20.64L2.88 20.6L2.43 20.46L1.99 20.24L1.56 19.94L1.15 19.54L0.75 19.07L0.36 18.51L-0.02 17.87L-0.4 17.16L-0.78 16.37L-1.17 15.52L-1.56 14.59L-1.96 13.61L-2.38 12.56L-2.81 11.47L-3.26 10.32L-3.73 9.13L-4.21 7.9L-4.71 6.63L-5.22 5.34L-5.73 4.03L-6.23 2.69L-6.73 1.35L-7.2 0L-7.64 -1.35L-8.04 -2.69L-8.4 -4.03L-8.69 -5.34L-8.93 -6.63L-9.09 -7.9L-9.19 -9.13L-9.21 -10.32L-9.17 -11.47L-9.05 -12.56L-8.87 -13.61L-8.62 -14.59L-8.33 -15.52L-7.98 -16.37L-7.6 -17.16L-7.18 -17.87L-6.73 -18.51L-6.26 -19.07L-5.78 -19.54L-5.29 -19.94L-4.8 -20.24L-4.31 -20.46L-3.82 -20.6L-3.35 -20.64Z" />
        <path stroke={`url(#${id}s)`} strokeWidth="3.2" strokeLinecap="round" d="M-10.31 -13.87H-6.14M3.35 -13.87H-0.81M-10.47 -6.94H-5.15M6.09 -6.94H0.76M-8.7 0H-3.04M8.7 0H3.04M-6.09 6.94H-0.76M10.47 6.94H5.15M-3.35 13.87H0.81M10.31 13.87H6.14" />
      </g>
    </svg>
  );
}
