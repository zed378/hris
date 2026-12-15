'use client';

import { useCallback, useEffect, useId, useState, type ReactElement, type ReactNode } from 'react';
import { mapValidation, messageFor, type ApiError } from '@/lib/messages.ts';

export function Live({ children, error = false, className, quiet = false }: {
  children: ReactNode;
  error?: boolean | undefined;
  className?: string;
  quiet?: boolean;
}) {
  if (quiet) return <span className={className}>{children}</span>;
  return <Announcement key={String(error)} error={error} className={className}>{children}</Announcement>;
}

function Announcement({ children, error, className }: {
  children: ReactNode;
  error: boolean;
  className: string | undefined;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Give the empty live region a paint before inserting an initial result.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setReady(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return <>
    {!ready && <span className={className} aria-hidden="true">{children}</span>}
    <span role={error ? 'alert' : 'status'} aria-atomic="true" className={className}>{ready && children}</span>
  </>;
}

type Failure = { messages: Map<string, string>; first?: string | undefined };

export function useFields() {
  const group = useId();
  const [failure, setFailure] = useState<Failure>();
  const clearFields = useCallback(() => setFailure(undefined), []);
  const report = useCallback((error: ApiError, scope = '', permissions?: Parameters<typeof messageFor>[1]) => {
    const fallback = messageFor(error, permissions);
    if (error.code !== 'VALIDATION_FAILED') return fallback;
    const controls = Array.from(document.querySelectorAll<HTMLElement>(`[data-fields="${group}"]`))
      .filter(control => control.dataset.scope === scope);
    const { fields, summary } = mapValidation(error, controls.map(control => control.dataset.field!));
    const messages = new Map<string, string>();
    for (const control of controls) {
      const text = fields.get(control.dataset.field!);
      if (text) messages.set(control.id, text);
    }
    setFailure({ messages, first: messages.keys().next().value });
    return error.reason ? fallback : summary;
  }, [group]);
  useEffect(() => {
    if (failure?.first) document.getElementById(failure.first)?.focus();
  }, [failure]);
  return { fields: { group, failure }, report, clearFields };
}

export function Field({ children, label, name, scope = '', fields }: {
  children: ReactElement<React.HTMLAttributes<HTMLElement>, 'input' | 'select' | 'textarea'>;
  label?: string;
  name: string;
  scope?: string;
  fields?: ReturnType<typeof useFields>['fields'];
}) {
  const generated = useId();
  const id = children.props.id ?? generated;
  const error = fields?.failure?.messages.get(id);
  const describedBy = [children.props['aria-describedby'], error && `${id}-issue`].filter(Boolean).join(' ');
  const Control = children.type;
  return <>
    {label && <label htmlFor={id} className="sr-only">{label}</label>}
    <Control {...children.props} id={id} data-fields={fields?.group} data-field={name} data-scope={scope}
      aria-invalid={error ? true : undefined} aria-describedby={describedBy || undefined} />
    {error && <span id={`${id}-issue`} aria-hidden="true" className="block text-xs text-red-700 dark:text-red-300">{error}</span>}
  </>;
}
