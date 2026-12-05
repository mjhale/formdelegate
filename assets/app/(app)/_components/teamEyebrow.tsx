import { Suspense } from 'react';

import { getProfileContext } from 'utils/profile';

async function TeamName() {
  const { selectedTeam } = await getProfileContext();
  return selectedTeam.name;
}

// The selected workspace's name, for a page header's eyebrow. It streams in
// so the rest of the header doesn't wait for the profile.
export default function TeamEyebrow() {
  return (
    <Suspense fallback={null}>
      <TeamName />
    </Suspense>
  );
}
