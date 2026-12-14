'use client';

import { useCallback, useState } from 'react';
import { useSession } from './session.tsx';

export type Refusal = { status: 402 | 403; code: string };

export function usePageSession(code: string) {
  const session = useSession();
  const { api: rawApi } = session;
  const [refusal, setRefusal] = useState<Refusal>();

  const capture = useCallback(
    (response: Response) => {
      const { status } = response;
      if (status !== 402 && status !== 403) return false;
      // Parallel loads can fail in either order. Subscription takes precedence.
      setRefusal((current) => (current?.status === 402 ? current : { status, code }));
      return true;
    },
    [code],
  );

  const api = useCallback(
    async (path: string, init?: RequestInit) => {
      const response = await rawApi(path, init);
      if ((init?.method ?? 'GET').toUpperCase() === 'GET') capture(response);
      return response;
    },
    [capture, rawApi],
  );

  return { ...session, api, rawApi, refusal, capture };
}
