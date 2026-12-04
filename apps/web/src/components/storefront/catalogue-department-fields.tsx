'use client';

import { useState } from 'react';

const departments = [
  ['Men', 'men'],
  ['Women', 'women'],
  ['Kids', 'kids'],
  ['Accessories', 'accessories'],
  ['Lifestyle', 'lifestyle'],
] as const;

export function CatalogueDepartmentFields({
  category,
  categoryTitle,
  family,
}: {
  category: string;
  categoryTitle: string;
  family: string;
}) {
  const [department, setDepartment] = useState(category);
  const [type, setType] = useState(family);
  const hasClothingTypes = department !== 'accessories' && department !== 'lifestyle';

  return (
    <>
      <label>
        Department
        <select
          name="category"
          value={department}
          onChange={(event) => {
            setDepartment(event.target.value);
            setType('');
          }}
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
      {hasClothingTypes && (
        <label>
          Clothing type
          <select name="family" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All clothing</option>
            <optgroup label="Tops & layers">
              <option value="shirts">Shirts & tops</option>
              <option value="layers">Jackets & knitwear</option>
            </optgroup>
            <optgroup label="Bottoms">
              <option value="pants">Pants & chinos</option>
              <option value="jeans">Jeans</option>
              <option value="shorts">Shorts</option>
            </optgroup>
            <optgroup label="Dresses & tailoring">
              <option value="suits">Suits & blazers</option>
              {(department !== 'men' || type === 'dresses') && (
                <option value="dresses">Dresses & skirts</option>
              )}
            </optgroup>
          </select>
        </label>
      )}
    </>
  );
}
