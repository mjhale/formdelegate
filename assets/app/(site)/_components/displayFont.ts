import { Jost } from 'next/font/google';

// The display face for marketing headlines and Postbox headings.
const display = Jost({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-display',
});

// Class name that makes `font-display` use Jost. Without it, `font-display`
// falls back to the text face.
export const displayFontVariable = display.variable;
