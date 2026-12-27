import { useId, type ReactNode } from "react";

interface TabsProps<T extends string> {
  label: string;
  items: { id: T; label: string; count?: number }[];
  value: T;
  onSelect: (id: T) => void;
  children: ReactNode;
}

export function Tabs<T extends string>({ label, items, value, onSelect, children }: TabsProps<T>) {
  const group = useId();
  const panel = `${group}-panel`;

  return (
    <>
      <div className="bb-tabs" role="tablist" aria-label={label}>
        {items.map(({ id, label, count }, index) => (
          <button
            type="button"
            key={id}
            id={`${group}-${id}`}
            role="tab"
            tabIndex={value === id ? 0 : -1}
            aria-selected={value === id}
            aria-controls={panel}
            onClick={() => onSelect(id)}
            onKeyDown={e => {
              const next = {
                ArrowRight: (index + 1) % items.length,
                ArrowLeft: (index + items.length - 1) % items.length,
                Home: 0,
                End: items.length - 1,
              }[e.key];
              if (next == null) return;
              e.preventDefault();
              const target = items[next].id;
              document.getElementById(`${group}-${target}`)?.focus();
              onSelect(target);
            }}
          >
            {label}
            {!!count && <span className="ml-1 tabular-nums">{count}</span>}
          </button>
        ))}
      </div>
      <div id={panel} role="tabpanel" aria-labelledby={`${group}-${value}`}>
        {children}
      </div>
    </>
  );
}
