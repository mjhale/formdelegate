import { Geist, Geist_Mono } from 'next/font/google';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
});

// Class names that make `font-geist` and `font-geist-mono` available.
export const fontVariables = `${geist.variable} ${geistMono.variable}`;
