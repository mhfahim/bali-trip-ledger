import { Check, Plus, XClose } from '@untitledui/icons';
import { initials } from '@/lib/money';
import { cx } from '@/utils/cx';

const base = 'inline-flex h-8 items-center gap-1.5 rounded-full text-sm font-medium transition duration-100 ease-linear outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2';

/**
 * One chip per person. In the split: a filled chip with ×. Left out: a
 * dashed chip with +. Tap either to switch.
 */
export function PeopleChips({ people, selected, onChange, label }: {
  people: { id: string; name: string; label: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
  label: string;
}) {
  const on = new Set(selected);
  const toggle = (id: string) => onChange(people.map((p) => p.id).filter((x) => (x === id ? !on.has(x) : on.has(x))));
  const allOn = people.every((p) => on.has(p.id));
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      {people.map((p) => {
        const inSplit = on.has(p.id);
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={inSplit}
            aria-label={`${inSplit ? 'Remove' : 'Add'} ${p.label}`}
            onClick={() => toggle(p.id)}
            className={cx(
              base,
              inSplit
                ? 'bg-secondary pr-2.5 pl-1 text-primary ring-1 ring-secondary ring-inset hover:bg-tertiary'
                : 'border border-dashed border-primary px-2.5 text-tertiary hover:bg-primary_hover hover:text-secondary',
            )}
          >
            {inSplit ? (
              <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-secondary ring-1 ring-secondary">{initials(p.name)}</span>
            ) : (
              <Plus aria-hidden className="size-3.5" />
            )}
            {p.label}
            {inSplit && <XClose aria-hidden className="size-3.5 text-fg-quaternary" />}
          </button>
        );
      })}
      {!allOn && (
        <button type="button" onClick={() => onChange(people.map((p) => p.id))} className="text-sm font-medium text-tertiary underline-offset-2 hover:text-secondary hover:underline">
          Everyone
        </button>
      )}
    </div>
  );
}

/** Pick one of a few options, as pill chips. */
export function ChoiceChips<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const sel = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={sel}
            onClick={() => onChange(o.id)}
            className={cx(
              base, 'px-3',
              sel ? 'bg-secondary text-primary ring-1 ring-primary ring-inset' : 'text-tertiary ring-1 ring-secondary ring-inset hover:bg-primary_hover hover:text-secondary',
            )}
          >
            {sel && <Check aria-hidden className="size-3.5" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Turn a picked set of people back into the stored split. */
export function splitFrom(all: string[], picked: string[]): { mode: 'all' | 'only' | 'except'; ids: string[] } {
  const sel = all.filter((id) => picked.includes(id));
  if (sel.length === all.length) return { mode: 'all', ids: [] };
  const out = all.filter((id) => !sel.includes(id));
  return out.length <= sel.length ? { mode: 'except', ids: out } : { mode: 'only', ids: sel };
}
