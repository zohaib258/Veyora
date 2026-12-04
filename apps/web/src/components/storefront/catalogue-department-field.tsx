'use client';

import { useState } from 'react';

const departments = [
  ['Men', 'men'],
  ['Women', 'women'],
  ['Kids', 'kids'],
  ['Accessories', 'accessories'],
  ['Lifestyle', 'lifestyle'],
] as const;

export function CatalogueDepartmentField({
  category,
  categoryTitle,
  family,
}: {
  category: string;
  categoryTitle: string;
  family: string;
}) {
  const [department, setDepartment] = useState(category);
  return (
    <>
      <label>
        Department
        <select
          name="category"
          value={department}
          onChange={(event) => setDepartment(event.target.value)}
        >
          <option value="">All departments</option>
          {departments.map(([name, value]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
          {category && !departments.some(([, value]) => value === category) && (
            <option value={category}>{categoryTitle}</option>
          )}
        </select>
      </label>
      {family && department === category && <input type="hidden" name="family" value={family} />}
    </>
  );
}
