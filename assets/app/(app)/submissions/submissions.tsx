'use client';

import type { FormFilterMetadata } from './formFilterSummary';
import type SubmissionType from 'types/submission';

import { useState } from 'react';

import { markSelectedAsHam, markSelectedAsSpam } from './actions';
import InboxReader from './inboxReader';
import SubmissionsToolbar from './toolbar';

export default function Submissions({
  teamName,
  positionOffset = 0,
  submissions,
  pagination,
  formFilterSummary,
  forms,
  repliesEnabled = false,
}: {
  teamName?: string;
  positionOffset?: number;
  repliesEnabled?: boolean;
  submissions: SubmissionType[];
  pagination: { limit: number; total: number; offset: number };
  formFilterSummary?: string;
  forms?: FormFilterMetadata[];
}) {
  const [selectedSubmissionList, setSelectedSubmissionList] = useState<
    Set<string>
  >(new Set());
  const allSelected =
    submissions.length > 0 &&
    selectedSubmissionList.size === submissions.length;

  const toggleAll = () => {
    setSelectedSubmissionList(
      allSelected
        ? new Set<string>()
        : new Set(submissions.map((submission) => submission.id))
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <SubmissionsToolbar
        teamName={teamName}
        selectedSubmissionList={selectedSubmissionList}
        setSelectedSubmissionList={setSelectedSubmissionList}
        paginationMetadata={pagination}
        formFilterSummary={formFilterSummary}
        forms={forms}
      />
      <InboxReader
        repliesEnabled={repliesEnabled}
        positionOffset={positionOffset}
        onApprove={markSelectedAsHam}
        onJunk={markSelectedAsSpam}
        total={pagination.total}
        submissions={submissions}
        selected={selectedSubmissionList}
        onSelection={setSelectedSubmissionList}
        allSelected={allSelected}
        toggleAll={toggleAll}
      />
    </div>
  );
}
