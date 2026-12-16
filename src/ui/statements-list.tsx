import { useApp } from '@/app-context';
import { Avatar } from '@/components/base/avatar/avatar';
import { initials } from '@/lib/money';
import { bdt, statement } from '@/lib/statement';
import { StatementButton } from '@/ui/statement-button';

/** Every friend with what's between you two and a PDF button. */
export function StatementsList({ className }: { className?: string }) {
  const { S, P, youName } = useApp();
  const others = S.meta.people.filter((p) => p.id !== P);
  if (!others.length) return <p className="px-5 py-4 text-sm text-tertiary">Add your friends first.</p>;
  return (
    <ul className={className ?? 'flex flex-col divide-y divide-secondary'} data-testid="statements">
      {others.map((p) => {
        const st = statement(S, P, p.id);
        return (
          <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-5">
            <Avatar size="sm" initials={initials(p.name)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-primary">{youName(p.id)}</span>
              <span className="block text-xs text-tertiary tabular-nums">
                {st.due > 0.004 ? `Owes you ${bdt(st.due)}` : st.due < -0.004 ? `You owe ${bdt(st.due)}` : 'Nothing between you'}
                {st.estimates > 0 && ` · ${st.estimates} estimated`}
              </span>
            </span>
            <StatementButton other={p.id} size="sm" />
          </li>
        );
      })}
    </ul>
  );
}
