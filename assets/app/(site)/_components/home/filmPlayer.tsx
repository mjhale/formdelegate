import type { CSSProperties } from 'react';
import type { Film } from './films';
import type { SampleForm } from './sampleData';

import clsx from 'clsx';
import {
  Captions,
  List,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import Transcript, { clock } from './transcript';

const buttonClass =
  'inline-flex appearance-none items-center justify-center gap-2';
const playerButtonClass = clsx(
  buttonClass,
  'fx-btn size-[44px] flex-none rounded-full aria-pressed:text-(--warm) [&:hover]:bg-[#ffffff20]'
);
const iconClass =
  'pointer-events-none inline-block size-[22px] flex-none align-middle';
const timeClass =
  'min-w-[34px] text-center text-[14px] font-[530] max-[656px]:text-[13px]';

export type Playback = {
  film: Film;
  at?: number;
  poster?: string;
  opener: HTMLButtonElement;
  compact: boolean;
};

type InlineVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

export default function FilmPlayer({
  film,
  at = 0,
  poster,
  opener,
  compact,
  onClose,
}: Playback & {
  onClose: (sample?: SampleForm) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLDivElement>(null);
  const video = useRef<InlineVideo>(null);
  const start = useRef<HTMLButtonElement>(null);
  const zoom = useRef<HTMLButtonElement>(null);
  const [time, setTime] = useState(at);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(film.spoken);
  const [cues, setCues] = useState<VTTCue[]>([]);
  const subtitle = cues.find(
    (cue) => cue.startTime <= time && time < cue.endTime
  )?.text;
  const [fullscreen, setFullscreen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reading, setReading] = useState<'closed' | 'open' | 'prompt'>(
    'closed'
  );
  const base =
    '/demo/' + (compact && film.file === 'workshop' ? 'compact' : film.file);
  const active = film.scenes.findLastIndex(([at]) => time >= at);
  const showTranscript = reading !== 'closed';

  function play() {
    const clip = video.current!;
    if (clip.ended) clip.currentTime = 0;
    clip.play().catch((error) => {
      // Autoplay may be blocked on a phone. Keep the play control available.
      if (error.name !== 'AbortError' && error.name !== 'NotAllowedError')
        setFailed(true);
    });
  }
  function toggle() {
    if (video.current?.paused) play();
    else video.current?.pause();
  }
  function seek(seconds: number, pause = false) {
    const clip = video.current!;
    clip.currentTime = Math.max(0, Math.min(film.duration, seconds));
    if (pause) clip.pause();
    else play();
  }
  function sound() {
    const clip = video.current!;
    clip.muted = !clip.muted;
  }
  async function expand() {
    const clip = video.current!;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (player.current?.requestFullscreen)
        await player.current.requestFullscreen();
      else clip.webkitEnterFullscreen?.();
    } catch {
      clip.webkitEnterFullscreen?.();
    }
  }

  useEffect(() => {
    const modal = dialog.current!;
    const clip = video.current!;
    const source = clip.querySelector('track')!;
    const track = source.track;
    const loadCues = () => setCues(Array.from(track.cues ?? []) as VTTCue[]);
    const caption = () => setTime(clip.currentTime);
    const onFullscreenChange = () => {
      const expanded = document.fullscreenElement === player.current;
      setFullscreen(expanded);
      const control = expanded ? start : zoom;
      control.current?.focus({ preventScroll: true });
    };
    source.addEventListener('load', loadCues);
    track.mode = 'hidden';
    track.addEventListener('cuechange', caption);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    modal.showModal();
    start.current?.focus({ preventScroll: true });
    play();
    return () => {
      source.removeEventListener('load', loadCues);
      track.removeEventListener('cuechange', caption);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      clip.pause();
    };
  }, []);

  useEffect(() => {
    // Native iPhone full screen excludes the caption strip below the picture.
    const clip = video.current!;
    const track = clip.textTracks[0];
    const enter = () => {
      track.mode = captions ? 'showing' : 'hidden';
    };
    const exit = () => {
      track.mode = 'hidden';
    };
    clip.addEventListener('webkitbeginfullscreen', enter);
    clip.addEventListener('webkitendfullscreen', exit);
    return () => {
      clip.removeEventListener('webkitbeginfullscreen', enter);
      clip.removeEventListener('webkitendfullscreen', exit);
    };
  }, [captions]);

  const PlaybackIcon = playing ? Pause : Play;
  const RestartIcon = ended ? RotateCcw : Play;
  const SoundIcon = muted ? VolumeX : Volume2;
  const ZoomIcon = fullscreen ? Minimize : Maximize;
  return (
    <dialog
      id="cinema"
      ref={dialog}
      className={clsx(
        'fixed inset-0 m-auto max-h-dvh w-fit max-w-full overflow-auto overscroll-contain border-0 bg-transparent p-0 text-[15px] leading-[1.4] font-[450] text-white [font-synthesis:none]',
        'backdrop:bg-[rgba(4,11,24,0.89)] backdrop:backdrop-blur-[10px] [&_:is(input,button,a)]:[-webkit-tap-highlight-color:transparent]',
        showTranscript && 'reading'
      )}
      data-film={film.file}
      data-shape={compact || film.file === 'showcase' ? 'square' : 'wide'}
      data-captions={captions}
      aria-labelledby="fx-name"
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      onClose={(e) => {
        const sample = e.currentTarget.returnValue === 'inbox';
        if (!sample) opener.focus({ preventScroll: true });
        onClose(sample ? film.request : undefined);
      }}
      onKeyDown={(e) => {
        if (e.altKey || e.metaKey || e.ctrlKey) return;
        const key = e.key.toLowerCase();
        if (key === 'k') toggle();
        else if (key === 'c') setCaptions(!captions);
        else if (key === 'm') sound();
        else if (key === 'f') void expand();
        else if (
          !(e.target instanceof HTMLInputElement) &&
          (key === 'arrowleft' || key === 'arrowright')
        ) {
          const clip = video.current!;
          clip.currentTime = Math.max(
            0,
            Math.min(
              film.duration,
              clip.currentTime + (key === 'arrowleft' ? -5 : 5)
            )
          );
        } else return;
        e.preventDefault();
      }}
    >
      <div className="fx-cap min-w-0 overflow-hidden rounded-[18px] border border-[#ffffff1f] bg-[#111e35] max-[656px]:rounded-xl max-[656px]:border-x-0">
        <div
          inert={fullscreen}
          className="fx-top flex h-(--head) items-center gap-[11px] pr-[9px] pl-[19px] max-[656px]:gap-[5px] max-[656px]:pr-1.5 max-[656px]:pl-3.5"
        >
          <span
            id="fx-marker"
            className="size-2.5 flex-none rounded-full bg-(--marker) max-[656px]:hidden"
          />
          <h2
            id="fx-name"
            className="mr-px min-w-0 truncate text-[19px] font-[590] tracking-[-0.03em] max-[656px]:text-[17px] max-[366px]:text-[16px]"
          >
            {film.name}
          </h2>
          <span
            id="fx-company"
            className="truncate text-[14px] text-[#c5cdda] max-[976px]:hidden [@media(max-height:730px)]:hidden"
          >
            {film.company}
          </span>
          <button
            type="button"
            id="fx-text"
            className={clsx(
              buttonClass,
              'ml-auto min-h-11 rounded-[20px] border border-[#ffffff21] bg-[#ffffff0a] px-[13px] text-[14px] leading-[1.2] font-[520]',
              'aria-expanded:bg-[#ffffff20] [&:hover]:bg-[#ffffff20] max-[656px]:gap-1.5 max-[656px]:border-0 max-[656px]:bg-transparent max-[656px]:px-1.5 max-[656px]:text-[13px]'
            )}
            aria-label={
              (showTranscript ? 'Hide' : 'Show') + ' transcript and direction'
            }
            aria-expanded={showTranscript}
            aria-controls={showTranscript ? 'fx-script' : undefined}
            onClick={() =>
              setReading(
                showTranscript
                  ? 'closed'
                  : film.prompt && Math.abs(time - film.prompt.at) < 2.3
                    ? 'prompt'
                    : 'open'
              )
            }
          >
            <List
              aria-hidden="true"
              className="pointer-events-none size-[17px] flex-none"
            />
            <span>Transcript</span>
          </button>
          <button
            type="button"
            className={playerButtonClass}
            title="Close film"
            aria-label="Close film"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden="true" className={iconClass} />
          </button>
        </div>
        <div className="relative max-w-full">
          <div
            id="fx-player"
            className="@container relative isolate flex w-[calc(100%-var(--side))] min-w-0 flex-col bg-[#080f1e]"
            ref={player}
          >
            <div className="fx-screen relative flex aspect-(--ratio) max-h-(--picture) w-full items-center justify-center overflow-hidden bg-[#090f1e]">
              <video
                id="fx-video"
                className="absolute inset-0 block size-full min-w-0 cursor-pointer bg-[#080f1e] object-contain"
                ref={video}
                playsInline
                preload="metadata"
                src={base + '.mp4'}
                poster={poster || base + '.jpg'}
                aria-label={film.name + '. ' + film.summary}
                onClick={toggle}
                onPlaying={() => {
                  setPlaying(true);
                  setEnded(false);
                  setWaiting(false);
                }}
                onPause={() => {
                  setPlaying(false);
                  setWaiting(false);
                }}
                onEnded={() => setEnded(true)}
                onSeeked={(e) => setEnded(e.currentTarget.ended)}
                onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                onWaiting={() => setWaiting(true)}
                onCanPlay={() => setWaiting(false)}
                onLoadedMetadata={(e) => {
                  if (at > 0) e.currentTarget.currentTime = at;
                }}
                onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
                onError={() => setFailed(true)}
              >
                <track
                  kind="captions"
                  label="English"
                  srcLang="en"
                  src={base + '.vtt'}
                />
              </video>
              {!failed && !playing && (ended || time === at) && (
                <button
                  type="button"
                  id="fx-big"
                  className={clsx(
                    buttonClass,
                    'absolute top-1/2 left-1/2 size-[clamp(56px,6vw,85px)] -translate-1/2 rounded-full border border-white/40 bg-[#0d1c36e3] shadow-[0_2px_14px_#0003] [&:hover]:bg-fd-navy'
                  )}
                  aria-label={ended ? 'Replay film' : 'Play film'}
                  onClick={() => {
                    start.current?.focus({ preventScroll: true });
                    play();
                  }}
                >
                  <RestartIcon
                    className="pointer-events-none size-[42%] flex-none"
                    aria-hidden="true"
                  />
                </button>
              )}
              {(failed || waiting) && (
                <span
                  role="status"
                  id="fx-wait"
                  className="absolute top-[65%] left-1/2 -translate-1/2 rounded-lg bg-[#080f1ee6] px-[13px] py-[7px] text-[15px] font-[550]"
                >
                  {failed ? 'Video unavailable.' : 'Loading…'}
                </span>
              )}
            </div>
            <div
              id="fx-caption"
              className="grid h-(--bar) min-h-(--bar) place-items-center bg-[#080f1e] px-3 text-center text-[clamp(16px,2.15cqi,24px)] leading-[1.17] font-[480] text-balance empty:p-0"
              aria-hidden="true"
              hidden={!captions}
            >
              {subtitle}
            </div>
            <div className="fx-track flex h-(--track) min-h-(--track) items-center gap-1 bg-[#080f1e] px-[9px] tabular-nums max-[656px]:gap-0 max-[656px]:px-1">
              <button
                type="button"
                ref={start}
                className={playerButtonClass}
                title={playing ? 'Pause' : 'Play'}
                aria-label={playing ? 'Pause' : 'Play'}
                onClick={toggle}
              >
                <PlaybackIcon className={iconClass} aria-hidden="true" />
              </button>
              <span className={timeClass}>{clock(time)}</span>
              <input
                type="range"
                aria-label="Video position"
                id="fx-position"
                className="mx-3 h-[44px] min-w-[44px] flex-1 cursor-pointer touch-manipulation appearance-none border-0 bg-transparent p-0 max-[656px]:mx-2"
                min={0}
                max={film.duration}
                step={0.05}
                value={time}
                aria-valuetext={clock(time) + ' of ' + clock(film.duration)}
                style={
                  {
                    '--pct': (100 * time) / film.duration + '%',
                  } as CSSProperties
                }
                onChange={(e) => {
                  const value = e.currentTarget.valueAsNumber;
                  video.current!.currentTime = value;
                  setTime(value);
                }}
              />
              <span
                id="fx-total"
                className={clsx(
                  timeClass,
                  'max-[656px]:mr-1 max-[366px]:hidden'
                )}
              >
                {clock(film.duration)}
              </span>
              <button
                type="button"
                className={playerButtonClass}
                title={muted ? 'Unmute' : 'Mute'}
                aria-label={muted ? 'Unmute' : 'Mute'}
                onClick={sound}
              >
                <SoundIcon className={iconClass} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={playerButtonClass}
                title={
                  captions ? 'Hide English captions' : 'Show English captions'
                }
                aria-pressed={captions}
                aria-label="English captions"
                onClick={() => setCaptions(!captions)}
              >
                <Captions className={iconClass} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={playerButtonClass}
                ref={zoom}
                title={fullscreen ? 'Exit full screen' : 'Full screen'}
                aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
                onClick={expand}
              >
                <ZoomIcon className={iconClass} aria-hidden="true" />
              </button>
            </div>
          </div>
          {showTranscript && (
            <Transcript
              film={film}
              compact={compact}
              cues={cues}
              active={active}
              inert={fullscreen}
              readPrompt={reading === 'prompt'}
              seek={seek}
            />
          )}
        </div>
        <div
          inert={fullscreen}
          className="fx-foot flex h-(--foot) items-center justify-center gap-3 px-[15px]"
        >
          {failed && (
            <a
              className={clsx(
                buttonClass,
                'min-h-11 text-[14px] font-[550] underline'
              )}
              href={base + '.mp4'}
            >
              Open the video directly
            </a>
          )}
          <button
            type="button"
            className={clsx(
              buttonClass,
              'min-h-11 text-[14px] font-[550] [&:hover]:text-(--marker)'
            )}
            onClick={() => dialog.current?.close('inbox')}
          >
            {film.link}{' '}
            <span className="text-[19px] text-(--marker)" aria-hidden="true">
              →
            </span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
