import { useEffect } from 'react';
import { useExternalLinkTarget } from '@/lib/useExternalLinkTarget';

export const ExternalLinkTarget = (): null => {
  const target = useExternalLinkTarget();

  useEffect(() => {
    if (target !== '_self') {
      return;
    }

    const stripBlankTargets = () => {
      document.querySelectorAll('a[target="_blank"]').forEach((anchor) => {
        anchor.removeAttribute('target');
      });
    };

    stripBlankTargets();

    const observer = new MutationObserver(stripBlankTargets);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
    };
  }, [target]);

  return null;
};
