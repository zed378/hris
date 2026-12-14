'use client';

import { use } from 'react';
import { AppShell } from '@/components/app-shell.tsx';
import { RefusedState } from '@/components/refused-state.tsx';
import { useSession } from '@/lib/session.tsx';

export default function LockedModulePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { hasModule, bootstrap } = useSession();
  return (
    <AppShell>
      <RefusedState
        detail
        active={hasModule(code)}
        refusal={{ status: 402, code }}
        menu={bootstrap?.menu ?? []}
      />
    </AppShell>
  );
}
