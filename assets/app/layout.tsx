import type { Metadata, Viewport } from 'next';

import { fontVariables } from './(site)/_components/fonts';
import './globals.css';

export const metadata: Metadata = {
  applicationName: 'Form Delegate',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#13203a',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${fontVariables} bg-fd-cream font-sans selection:bg-fd-peach selection:text-fd-navy`}
    >
      <body className="group/app min-w-[320px] antialiased data-[menu-open=true]:overflow-hidden">
        {children}
      </body>
    </html>
  );
}
