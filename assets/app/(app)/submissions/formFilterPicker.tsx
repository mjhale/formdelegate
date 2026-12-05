'use client';

import type { FormFilterMetadata } from './formFilterSummary';

import { ChevronDown, Search, X } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { fontVariables } from '../../(site)/_components/fonts';
import { inputClass, textLinkClass } from '../../(site)/_components/formStyles';
import { pillClass, primaryPillClass } from '../_components/appStyles';

export default function FormFilterPicker({
  forms,
  selectedFormIds,
  summary,
  onApply,
  onClear,
}: {
  forms?: FormFilterMetadata[];
  selectedFormIds: string[];
  summary?: string;
  onApply: (formIds: string[]) => void;
  onClear: () => void;
}) {
  const panelId = useId();
  const pickerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [formSearch, setFormSearch] = useState('');
  const [draftSelection, setDraftSelection] = useState(
    () => new Set(selectedFormIds)
  );
  const formNamesById = useMemo(
    () => new Map(forms?.map((form) => [form.id, form.name]) || []),
    [forms]
  );
  const visibleForms = useMemo(() => {
    const s = formSearch.trim().toLocaleLowerCase();
    return s
      ? (forms || []).filter((form) =>
          form.name.toLocaleLowerCase().includes(s)
        )
      : forms || [];
  }, [formSearch, forms]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        !pickerRef.current?.contains(event.target as Node) &&
        !panelRef.current?.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setFormSearch('');
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const positionPanel = () => {
      const trigger = triggerRef.current;
      const panel = panelRef.current;
      if (!trigger || !panel) return;
      const rect = trigger.getBoundingClientRect();
      const margin = 12;
      const width = Math.min(288, window.innerWidth - margin * 2);
      const below = window.innerHeight - rect.bottom - margin - 8;
      const above = rect.top - margin - 8;
      const openAbove = below < 280 && above > below;
      panel.style.width = `${width}px`;
      panel.style.maxHeight = `${Math.max(0, openAbove ? above : below)}px`;
      panel.style.left = `${Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin))}px`;
      panel.style.top = `${openAbove ? Math.max(margin, rect.top - panel.getBoundingClientRect().height - 8) : rect.bottom + 8}px`;
    };
    positionPanel();
    searchRef.current?.focus({ preventScroll: true });
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', positionPanel, true);
    return () => {
      window.removeEventListener('resize', positionPanel);
      window.removeEventListener('scroll', positionPanel, true);
    };
  }, [isOpen]);

  const closePicker = () => {
    setIsOpen(false);
    setFormSearch('');
  };
  const openPicker = () => {
    setDraftSelection(new Set(selectedFormIds));
    setFormSearch('');
    setIsOpen(true);
  };
  const hasFormOptions = Boolean(forms?.length);
  const triggerLabel = forms
    ? hasFormOptions
      ? selectedFormIds.length > 0
        ? 'Add a form'
        : 'All forms'
      : 'No forms available'
    : 'Forms unavailable';

  return (
    <section
      aria-label={summary || 'Submission form filters'}
      className="relative flex min-w-0 flex-wrap items-center gap-2"
    >
      {selectedFormIds.map((formId) => {
        const formName = formNamesById.get(formId) || 'Unavailable form';
        return (
          <span
            className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-1 rounded-full border border-fd-navy bg-fd-navy pl-3.5 pr-1 text-sm font-medium text-white"
            key={formId}
          >
            <span className="truncate">{formName}</span>
            <button
              aria-label={`Remove ${formName} filter`}
              className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fd-coral"
              onClick={() =>
                onApply(
                  selectedFormIds.filter((selectedId) => selectedId !== formId)
                )
              }
              type="button"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </span>
        );
      })}

      <div
        className="relative"
        onBlur={(event) => {
          if (
            event.relatedTarget &&
            !pickerRef.current?.contains(event.relatedTarget as Node) &&
            !panelRef.current?.contains(event.relatedTarget as Node)
          )
            closePicker();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && isOpen) {
            event.preventDefault();
            closePicker();
            triggerRef.current?.focus();
          }
        }}
        ref={pickerRef}
      >
        <button
          aria-controls={panelId}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={
            selectedFormIds.length === 0 && hasFormOptions
              ? `${primaryPillClass} pr-3`
              : `${pillClass} pr-3`
          }
          disabled={!hasFormOptions}
          onClick={() => (isOpen ? closePicker() : openPicker())}
          ref={triggerRef}
          type="button"
        >
          <span>{triggerLabel}</span>
          <ChevronDown aria-hidden="true" />
        </button>
        {isOpen &&
          createPortal(
            <div
              aria-label="Choose forms"
              className={`${fontVariables} absolute left-0 top-[calc(100%_+_8px)] z-20 w-[288px] overflow-hidden rounded-xl border border-fd-line bg-white font-geist text-fd-navy shadow-[0_18px_42px_rgba(19,_32,_58,_0.16)]`}
              id={panelId}
              role="dialog"
              ref={panelRef}
              style={{ position: 'fixed', zIndex: 100, overflowY: 'auto' }}
            >
              <div className="p-3 pb-2">
                <label className="sr-only" htmlFor={`${panelId}-search`}>
                  Search forms
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 z-[1] size-4 -translate-y-1/2 text-fd-slate"
                  />
                  <input
                    className={`${inputClass} rounded-full pl-10`}
                    id={`${panelId}-search`}
                    onChange={(event) => setFormSearch(event.target.value)}
                    placeholder="Search forms"
                    ref={searchRef}
                    type="search"
                    value={formSearch}
                  />
                </div>
              </div>
              <fieldset className="max-h-60 overflow-y-auto px-3 pb-3">
                <legend className="sr-only">Forms</legend>
                {visibleForms.length > 0 ? (
                  visibleForms.map((form) => (
                    <label
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm hover:bg-[#fafbfc]"
                      key={form.id}
                    >
                      <input
                        checked={draftSelection.has(form.id)}
                        className="size-4 accent-fd-navy"
                        onChange={(event) =>
                          setDraftSelection((previousSelection) => {
                            const nextSelection = new Set(previousSelection);
                            event.target.checked
                              ? nextSelection.add(form.id)
                              : nextSelection.delete(form.id);
                            return nextSelection;
                          })
                        }
                        type="checkbox"
                      />
                      <span>{form.name}</span>
                    </label>
                  ))
                ) : (
                  <p className="px-2 py-3 text-sm text-fd-slate">
                    No forms match your search.
                  </p>
                )}
              </fieldset>
              <div className="border-t border-fd-line p-3">
                <button
                  className={`${primaryPillClass} w-full`}
                  onClick={() => {
                    onApply([...draftSelection]);
                    closePicker();
                  }}
                  type="button"
                >
                  Apply filters
                </button>
              </div>
            </div>,
            document.body
          )}
      </div>
      {selectedFormIds.length > 0 && (
        <button
          className={`min-h-11 px-1 text-sm ${textLinkClass}`}
          onClick={onClear}
          type="button"
        >
          Clear all
        </button>
      )}
    </section>
  );
}
