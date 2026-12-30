'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import type { SubmissionView } from './filterParams';

// A permalink has no view parameter. Its submission determines the current
// section and can move between sections without a URL change.
const DetailView = createContext<SubmissionView | undefined>(undefined);
const SetDetailView = createContext<(view?: SubmissionView) => void>(() => {});

export function DetailViewProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<SubmissionView>();
  return (
    <SetDetailView value={setView}>
      <DetailView value={view}>{children}</DetailView>
    </SetDetailView>
  );
}

export const useDetailView = () => useContext(DetailView);
export const useSetDetailView = () => useContext(SetDetailView);
