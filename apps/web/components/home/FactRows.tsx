/**
 * Facts as whole sentences between hairlines. krizaka-internal#8032 decides whether @krizaka/ui takes it (`List` cuts its title
 * to one line inside a card, `DescriptionList` needs a term).
 */
export function FactRows({ rows }: Readonly<{ rows: readonly string[] }>) {
  return (
    <ul className="m-0 list-none divide-y divide-border-default border-y border-border-default p-0">
      {rows.map((row) => (
        <li key={row} className="py-4 text-body-md text-fg md:py-5 md:text-body-lg">
          <span className="block max-w-[60ch] text-balance">{row}</span>
        </li>
      ))}
    </ul>
  );
}
