// Every marketing page, grouped. The footer and the phone menu list all of
// it, so a new page is added here once and appears in both.
export type SiteNavLink = { name: string; href: string };

export const siteNav: { title: string; links: SiteNavLink[] }[] = [
  {
    title: 'Product',
    links: [
      { name: 'Pricing', href: '/pricing' },
      { name: 'FAQ', href: '/faq' },
    ],
  },
  {
    title: 'Company',
    links: [
      { name: 'Contact', href: '/contact' },
      { name: 'GitHub', href: 'https://github.com/mjhale/formdelegate' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { name: 'Privacy Policy', href: '/privacy' },
      { name: 'Terms of Service', href: '/tos' },
    ],
  },
];

// The few links that also sit in the desktop header, in display order. Keep
// this short: everything else is reached from the menu and the footer.
export const headerLinks: SiteNavLink[] = [
  { name: 'FAQ', href: '/faq' },
  { name: 'Pricing', href: '/pricing' },
];

export const isExternal = (href: string) => href.startsWith('http');
