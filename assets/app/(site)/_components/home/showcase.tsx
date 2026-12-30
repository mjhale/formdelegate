import clsx from 'clsx';
import Image from 'next/image';
import { ArrowDown, Play } from 'lucide-react';
import { useRef } from 'react';

import {
  actionSizeClass,
  darkPillClass,
  focusClass,
  linkClass,
  pillClass,
  smallActionClass,
  wrapClass,
} from './styles';

import { Flower } from './marks';

export default function Showcase({
  watch,
  open,
}: {
  watch: (opener: HTMLButtonElement, poster?: string) => void;
  open: () => void;
}) {
  const poster = useRef<HTMLImageElement>(null);
  function play(opener: HTMLButtonElement) {
    watch(opener, poster.current?.currentSrc);
  }
  return (
    <section
      id="showcase"
      className="bg-white focus:outline-none"
      tabIndex={-1}
      aria-labelledby="stems-title"
    >
      <div
        className={clsx(
          wrapClass,
          'grid grid-cols-[45%_47%] grid-rows-[1fr_auto_auto_1fr] items-center justify-between py-[clamp(62px,6.5vw,98px)]',
          'max-[1101px]:grid-cols-[44%_49%] max-[831px]:grid-cols-[43%_51%]',
          'max-[720px]:flex max-[720px]:max-w-[530px] max-[720px]:flex-col max-[720px]:pt-12 max-[720px]:pb-[52px]'
        )}
      >
        <div className="col-start-2 row-start-2 flex flex-col max-[720px]:w-full">
          <h2
            id="stems-title"
            className={clsx(
              'text-balance font-display text-[clamp(40px,4.05vw,59px)] leading-[1.06] font-medium tracking-[-0.035em]',
              'max-[1101px]:text-[clamp(38px,4.35vw,48px)] max-[831px]:text-[4.65vw]',
              'max-[720px]:text-[clamp(34px,9.5vw,48px)] max-[720px]:leading-[1.08] max-[486px]:text-[clamp(30px,9.1vw,44px)]'
            )}
          >
            Two dozen poppies.
            <br />
            <span className="text-brand">One inquiry.</span>
          </h2>
          <p
            className={clsx(
              '-order-1 mb-[22px] flex items-center gap-2.5 text-[14px] font-semibold tracking-[0.035em]',
              'max-[976px]:mb-[15px] max-[831px]:mb-[13px]',
              'max-[720px]:order-0 max-[720px]:mt-3 max-[720px]:mb-5 max-[720px]:gap-2 max-[720px]:text-[13px]'
            )}
          >
            <Flower className="flex-none max-[720px]:size-[26px]" />
            Customer case{' '}
            <span className="text-brand" aria-hidden="true">
              /
            </span>{' '}
            Florist
          </p>
        </div>
        <div className="relative col-start-1 row-[1/-1] flex w-full items-center justify-center">
          <button
            type="button"
            aria-label="Play 24 Stems, the 24-second florist showcase"
            className={clsx(
              focusClass,
              'group relative isolate block aspect-square w-full max-w-[450px] overflow-hidden rounded-xl bg-[#ffa2c6] max-[720px]:max-w-full max-[720px]:rounded-[10px]'
            )}
            onClick={(e) => play(e.currentTarget)}
            aria-haspopup="dialog"
          >
            <Image
              className="block aspect-square w-full object-cover"
              ref={poster}
              sizes="(max-width: 530px) 90vw, (max-width: 719px) 482px, (max-width: 1050px) 43vw, 450px"
              src="/demo/showcase.jpg"
              loading="lazy"
              width={900}
              height={900}
              alt=""
            />
            <span
              className={clsx(
                'absolute right-[5%] bottom-[5%] grid size-14 place-items-center rounded-full bg-fd-navy text-fd-cream max-[486px]:size-[52px]',
                'transition-[color,background-color] duration-200 ease-[ease]',
                'group-[:hover]:bg-fd-cream group-[:hover]:text-fd-navy group-focus-visible:bg-fd-cream group-focus-visible:text-fd-navy'
              )}
            >
              <Play
                className="ml-[3px]"
                size={24}
                fill="currentColor"
                aria-hidden="true"
              />
            </span>
          </button>
        </div>
        <div className="col-start-2 row-start-3 max-[720px]:w-full">
          <p
            className={clsx(
              'mt-[23px] mb-[30px] max-w-[472px] text-[19px] leading-[1.55] text-pretty text-fd-muted',
              'max-[1101px]:text-[18px] max-[976px]:mt-[18px] max-[976px]:mb-[22px] max-[976px]:text-[17px]',
              'max-[831px]:mt-[15px] max-[831px]:mb-4 max-[831px]:text-[16px]',
              'max-[720px]:mt-5 max-[720px]:mb-5 max-[720px]:max-w-[445px] max-[720px]:text-[17px]'
            )}
          >
            At Stem Club, customers build their own bouquets. Every choice lands
            in the florist’s inbox, right down to the blue gingham bow.
          </p>
          <div className="flex flex-wrap items-center gap-3.5 max-[976px]:gap-[7px] max-[720px]:gap-x-2.5 max-[720px]:gap-y-1.5 max-[390px]:gap-2">
            <button
              type="button"
              className={clsx(
                pillClass,
                darkPillClass,
                focusClass,
                actionSizeClass,
                smallActionClass,
                'max-[831px]:px-3.5 max-[831px]:text-[14px]',
                'max-[720px]:gap-[7px] max-[720px]:px-[17px] max-[720px]:text-[15px]'
              )}
              onClick={(e) => play(e.currentTarget)}
              aria-haspopup="dialog"
              aria-label="Watch 24 Stems 0:24"
            >
              <Play size={15} fill="currentColor" aria-hidden="true" />
              Watch 24 Stems{' '}
              <span className="pl-[5px] text-[14px] font-[440] tabular-nums opacity-[0.82] max-[831px]:hidden max-[720px]:inline max-[486px]:hidden">
                0:24
              </span>
            </button>
            <button
              type="button"
              className={clsx(
                linkClass,
                focusClass,
                'max-[976px]:text-[14px] max-[831px]:px-1 max-[720px]:text-[15px]',
                'max-[486px]:px-0.5 max-[390px]:text-[14px] max-[356px]:text-[13px]'
              )}
              onClick={open}
            >
              See the inquiry <ArrowDown aria-hidden="true" size={16} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
