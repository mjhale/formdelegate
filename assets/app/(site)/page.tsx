import Link from 'next/link';

import FeatureCards from './_components/featureCards';
import HeroArt from './_components/heroArt';
import Pipeline from './_components/pipeline';
import ProductDemo from './_components/productDemo';
import StemsArt from './_components/stemsArt';

export default function IndexPage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <HeroArt />
        <div className="relative mx-auto max-w-[1200px] px-6 pb-24 pt-10 sm:pt-[88px]">
          <div className="max-w-[640px] xl:max-w-[min(660px,50%)]">
            <h1 className="text-[clamp(44px,5.8vw,84px)] font-semibold leading-[0.96] tracking-[-0.045em]">
              <span className="block whitespace-nowrap">HTML forms,</span>
              <span className="block whitespace-nowrap text-brand">
                no backend.
              </span>
            </h1>
            <p className="mt-7 max-w-[460px] text-xl leading-[1.45] text-fd-slate">
              Point your form at one URL. We handle storage, spam and delivery
              to your tools.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex min-h-12 items-center rounded-full bg-fd-navy px-[22px] text-base font-medium text-white transition-colors hover:bg-fd-night"
              >
                Start for free →
              </Link>
              <Link
                href="/pricing"
                className="inline-flex min-h-12 items-center rounded-full border border-[#d5dbe3] bg-white px-[22px] text-base font-medium text-fd-navy transition-colors hover:border-fd-navy"
              >
                See pricing
              </Link>
            </div>
          </div>
          <Pipeline />
        </div>
      </section>

      <section className="relative overflow-hidden bg-fd-cream px-6 pt-28">
        <StemsArt />
        <div className="relative mx-auto max-w-[1200px]">
          <h2 className="mb-12 text-[clamp(30px,3.6vw,44px)] font-medium leading-[1.08] tracking-[-0.03em]">
            One endpoint, every destination.
          </h2>
          <ProductDemo />
          <div className="h-72" />
        </div>
      </section>

      <FeatureCards />
    </>
  );
}
