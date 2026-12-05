import Link from 'next/link';

const clothingTypes = [
  ['', 'All clothing'],
  ['shirts', 'Shirts & tops'],
  ['layers', 'Jackets & knitwear'],
  ['pants', 'Pants & chinos'],
  ['jeans', 'Jeans'],
  ['shorts', 'Shorts'],
  ['suits', 'Suits & blazers'],
  ['dresses', 'Dresses & skirts'],
] as const;

export function DepartmentClothingLinks({
  department,
  search,
}: {
  department: string;
  search: URLSearchParams;
}) {
  if (!['men', 'women', 'kids'].includes(department)) return null;
  const active = search.get('family') ?? '';
  return (
    <nav aria-label="Shop by clothing type" className="store-clothing-links">
      {clothingTypes
        .filter(([value]) => department !== 'men' || value !== 'dresses')
        .map(([value, label]) => {
          const query = new URLSearchParams(search);
          query.delete('page');
          if (value) query.set('family', value);
          else query.delete('family');
          return (
            <Link
              key={value}
              href={'/shop?' + query}
              aria-current={active === value ? 'page' : undefined}
            >
              {label}
            </Link>
          );
        })}
    </nav>
  );
}
