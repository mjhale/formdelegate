import { Inter, JetBrains_Mono } from 'next/font/google';

// The text face for the site and the app. Weight axis only, which keeps the
// file small; tabular figures come from the `tabular-nums` utility.
const sans = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
});

// Code, endpoints, IDs and field keys only. Not preloaded, because nothing
// above the fold depends on it.
const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  preload: false,
});

// Class names that make `font-sans` and `font-mono` available.
export const fontVariables = `${sans.variable} ${mono.variable}`;
