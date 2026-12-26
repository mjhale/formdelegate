import type { Film } from './films';

import clsx from 'clsx';
import { useEffect, useRef } from 'react';

export function clock(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ':' +
    String(Math.floor(seconds % 60)).padStart(2, '0')
  );
}

// Use the same WebVTT track for the transcript and both caption displays.
function lines(cues: VTTCue[], start: number, end: number) {
  const text: string[] = [];
  for (const cue of cues) {
    if (cue.startTime < start || cue.startTime >= end) continue;
    if (
      !text.length ||
      cue.text.startsWith('[') ||
      text.at(-1)?.startsWith('[')
    )
      text.push(cue.text);
    else text[text.length - 1] += ' ' + cue.text;
  }
  return text.map((line) =>
    line.startsWith('[') ? (
      <em className="mt-1 block text-[13px] text-[#c5cdda]" key={line}>
        {line}
      </em>
    ) : (
      <q className="mt-1.5 block font-[580] text-white" key={line}>
        {line.replace(/^“(.*)”$/, '$1')}
      </q>
    )
  );
}

export default function Transcript({
  film,
  compact,
  active,
  cues,
  inert,
  readPrompt,
  seek,
}: {
  film: Film;
  compact: boolean;
  active: number;
  cues: VTTCue[];
  inert: boolean;
  readPrompt: boolean;
  seek: (time: number, pause?: boolean) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const prompt = useRef<HTMLDetailsElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const box = panel.current;
    const row = current.current;
    if (
      !box ||
      !row ||
      prompt.current?.open ||
      box.contains(document.activeElement)
    )
      return;
    const rect = row.getBoundingClientRect();
    const bounds = box.getBoundingClientRect();
    if (rect.bottom > bounds.bottom || rect.top < bounds.top)
      box.scrollTop += rect.top - bounds.top - 7;
  }, [active, cues]);

  return (
    <section
      className={clsx(
        'absolute inset-y-0 right-0 min-h-0 w-(--side) flex-none scroll-py-2 overflow-y-auto overscroll-contain border-l border-[#ffffff20] bg-[#14213b]',
        '[scrollbar-color:#71819b_transparent] [scrollbar-width:thin]'
      )}
      id="fx-script"
      ref={panel}
      inert={inert}
      aria-label="Transcript and direction"
    >
      <p className="border-b border-[#ffffff18] p-5 text-[15px] text-[#d3dce7]">
        {film.summary}
      </p>
      {film.prompt && (
        <details
          className="border-b border-[#ffffff19] bg-[#213454] px-[17px] py-[13px] leading-[1.45] text-[#f8e8d6]"
          ref={prompt}
          open={readPrompt}
          onToggle={(event) => {
            if (!event.currentTarget.open || !film.prompt) return;
            seek(film.prompt.at, true);
            const box = panel.current;
            if (box)
              box.scrollTop +=
                event.currentTarget.getBoundingClientRect().top -
                box.getBoundingClientRect().top;
          }}
        >
          <summary className="min-h-11 cursor-pointer text-[15px] leading-[1.3] font-[550] text-[#fff2df]">
            {film.prompt.label}
          </summary>
          <pre className="mt-[15px] mb-2 font-mono text-[14px] leading-[1.47] font-[430] whitespace-pre-wrap wrap-anywhere text-white">
            {film.prompt.text}
          </pre>
          <p className="text-[13px] text-[#f8cba9]">
            Replace the bracketed text with the endpoint copied from your form.
          </p>
        </details>
      )}
      <div id="fx-actions">
        {film.scenes.map(([at, direction, portrait], i) => (
          <button
            key={at}
            type="button"
            ref={i === active ? current : null}
            className={clsx(
              'fx-row flex w-full appearance-none items-start justify-start gap-[13px] border-b border-[#ffffff14] px-3 py-[13px] text-left text-[14px] leading-[1.48] font-[420]',
              '[&:hover]:bg-[#273854] [&:hover]:text-white',
              i === active ? 'bg-[#273854] text-white' : 'text-[#c8d1df]'
            )}
            aria-current={i === active || undefined}
            onClick={() => {
              if (prompt.current) prompt.current.open = false;
              seek(at);
            }}
          >
            <time className="flex-none text-[13px] leading-[1.65] font-[530] text-(--warm) tabular-nums">
              {clock(at)}
            </time>
            <span>
              {compact && portrait ? portrait : direction}
              {lines(cues, at, film.scenes[i + 1]?.[0] ?? film.duration)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
