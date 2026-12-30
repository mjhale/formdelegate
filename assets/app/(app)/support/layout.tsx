// Settings pages use a narrower column than the work pages.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-[1080px]">{children}</div>;
}
