import type { ComponentPropsWithoutRef } from 'react';

export function DataTable(props: ComponentPropsWithoutRef<'table'>) {
  return (
    <div className="min-w-0 max-w-full overflow-x-auto">
      <table {...props} />
    </div>
  );
}
