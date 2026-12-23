import type { FC } from 'react';
import { BookOpen01, ChevronSelectorVertical, Plane, Plus, Wallet02 } from '@untitledui/icons';
import { Button as AriaButton } from 'react-aria-components';
import { useApp } from '@/app-context';
import { Dropdown } from '@/components/base/dropdown/dropdown';
import type { Kind } from '@/lib/money';

export const KIND: Record<Kind, { label: string; icon: FC<{ className?: string }>; hint: string; name: string }> = {
  daily: { label: 'Daily', icon: Wallet02, hint: 'Everyday spending, month by month.', name: 'Daily' },
  trip: { label: 'Trip', icon: Plane, hint: 'One journey from start to end. Add friends to split costs.', name: 'Thailand trip' },
  other: { label: 'Other', icon: BookOpen01, hint: 'Anything else: a wedding, a flat, an office party.', name: 'New flat' },
};

/** The open book's name. Tap it to change book or start a new one. */
export function BookSwitcher({ name }: { name: string }) {
  const { S, book, openBook, newBook, isOwner } = useApp();
  if (!isOwner && S.books.length < 2) return <p className="truncate text-md font-semibold text-primary">{name}</p>;
  return (
    <Dropdown.Root>
      <AriaButton aria-label={`Book: ${name}. Change book`} className="-ml-1.5 flex max-w-full cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-md font-semibold text-primary outline-focus-ring transition duration-100 hover:bg-primary_hover focus-visible:outline-2">
        <span className="truncate">{name}</span>
        <ChevronSelectorVertical aria-hidden className="size-4 shrink-0 text-fg-quaternary" />
      </AriaButton>
      <Dropdown.Popover placement="bottom left" className="w-64">
        <Dropdown.Menu aria-label="Books" selectionMode="single" disallowEmptySelection selectedKeys={[book]} onAction={(k) => (k === '+new' ? newBook() : openBook(String(k)))}>
          <Dropdown.Section>
            {S.books.map((b) => <Dropdown.Item key={b.id} id={b.id} textValue={b.name} icon={KIND[b.kind].icon}>{b.name}</Dropdown.Item>)}
          </Dropdown.Section>
          {isOwner && <Dropdown.Separator />}
          {isOwner && (
            <Dropdown.Section selectionMode="none">
              <Dropdown.Item id="+new" textValue="New book" icon={Plus}>New book</Dropdown.Item>
            </Dropdown.Section>
          )}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );
}
