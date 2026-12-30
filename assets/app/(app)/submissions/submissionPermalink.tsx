'use client';

import { useEffect, useRef, useState } from 'react';
import type Submission from 'types/submission';
import {
  deleteSelected,
  markRead,
  markSelectedAsHam,
  markSelectedAsSpam,
  retryDelivery,
} from './actions';
import { useDeliveryRetry } from './delivery';
import { useSetDetailView } from './detailView';
import type { SubmissionView } from './filterParams';
import { SubmissionDetailsView, useModeration } from './submission';

export default function SubmissionPermalink({
  teamId,
  submission,
  view,
  currentUserId,
}: {
  teamId: string;
  submission: Submission;
  view: SubmissionView;
  currentUserId: number;
}) {
  const setView = useSetDetailView();
  const { moderate, moderating } = useModeration();
  const retry = useDeliveryRetry(retryDelivery.bind(null, teamId));
  const [keptUnread, setKeptUnread] = useState(false);
  const marked = useRef(false);
  useEffect(() => {
    setView(view);
    return () => setView(undefined);
  }, [setView, view]);

  useEffect(() => {
    if (
      view === 'inbox' &&
      submission.read === false &&
      !keptUnread &&
      !marked.current
    ) {
      marked.current = true;
      void markRead(teamId, [submission.id], true);
    }
  }, [teamId, submission.id, submission.read, view, keptUnread]);

  function markUnread() {
    setKeptUnread(true);
    void markRead(teamId, [submission.id], false);
  }

  return (
    <SubmissionDetailsView
      submission={submission}
      retry={retry}
      currentUserId={currentUserId}
      moderating={moderating}
      onApprove={(data) => moderate(markSelectedAsHam.bind(null, teamId), data)}
      onSpam={(data) => moderate(markSelectedAsSpam.bind(null, teamId), data)}
      // Its own page no longer exists afterwards, so the action leaves it.
      onDelete={(data) =>
        moderate(deleteSelected.bind(null, teamId, '/submissions'), data)
      }
      onMarkUnread={view === 'inbox' && !keptUnread ? markUnread : undefined}
    />
  );
}
