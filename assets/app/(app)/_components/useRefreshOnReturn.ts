import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function useRefreshOnReturn() {
  const router = useRouter();
  // Users often switch to their mail app or website to finish setup.
  // Refresh server data without resetting the editor's local draft.
  useEffect(() => {
    function recheck() {
      if (document.visibilityState === 'visible') router.refresh();
    }
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [router]);
}
