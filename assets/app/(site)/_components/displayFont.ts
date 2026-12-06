import { Jost } from 'next/font/google';

// The display face, for marketing headlines only. It lives in its
// own module so the signed-in app never loads or preloads it.
const display = Jost({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-display',
});

// Class name that makes `font-display` use Jost. Without it, `font-display`
// falls back to the text face.
export const displayFontVariable = display.variable;
