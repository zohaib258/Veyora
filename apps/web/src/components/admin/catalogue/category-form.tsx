'use client';

import { isCatalogueImageUrl } from '@/lib/catalogue-utils';

import { useState, type FormEvent } from 'react';
import { categoryOptions } from '@/lib/catalogue-utils';
import { getErrorMessage } from '@/lib/errors';
import { AUDIENCES, type Audience, type Category } from '@/lib/services/catalogue.service';
import {
  Button,
  Card,
  CheckboxField,
  ErrorBanner,
  Field,
  FormActions,
  FormGrid,
  LinkButton,
  Select,
  TextArea,
  TextInput,
} from '@/components/admin/ui';

export interface CategoryFormProps {
  initial?: Category;
  categories: Category[];
  submitLabel: string;
  cancelHref: string;
  onSubmit: (body: Partial<Category>) => Promise<void>;
}

export function CategoryForm({
  initial,
  categories,
  submitLabel,
  cancelHref,
  onSubmit,
}: CategoryFormProps) {
  const [nameEn, setNameEn] = useState(initial?.nameTranslations.en ?? '');
  const [nameUr, setNameUr] = useState(initial?.nameTranslations.ur ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [descriptionEn, setDescriptionEn] = useState(initial?.descriptionTranslations?.en ?? '');
  const [descriptionUr, setDescriptionUr] = useState(initial?.descriptionTranslations?.ur ?? '');
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '');
  const [parentId, setParentId] = useState(initial?.parentId ?? '');
  const [audience, setAudience] = useState<Audience>(initial?.audience ?? 'UNISEX');
  const [displayOrder, setDisplayOrder] = useState(String(initial?.displayOrder ?? 0));
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = categoryOptions(categories, initial?.id);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = nameEn.trim();
    if (!trimmedName) {
      setError('English category name is required.');
      return;
    }
    if (trimmedName.length > 150) {
      setError('English category name must be 150 characters or fewer.');
      return;
    }
    if (descriptionUr.trim() && !descriptionEn.trim()) {
      setError('English description is required when an Urdu description is provided.');
      return;
    }
    const order = Number(displayOrder);
    if (!Number.isInteger(order) || order < 0 || order > 10000) {
      setError('Display order must be an integer between 0 and 10000.');
      return;
    }

    if (imageUrl.trim() && !isCatalogueImageUrl(imageUrl.trim())) {
      setError('Enter an HTTP(S) image URL or a bundled image path.');
      return;
    }

    const body: Partial<Category> = {
      parentId: parentId || null,
      nameTranslations: {
        en: trimmedName,
        ...(nameUr.trim() ? { ur: nameUr.trim() } : {}),
      },
      descriptionTranslations:
        descriptionEn.trim() || descriptionUr.trim()
          ? {
              en: descriptionEn.trim(),
              ...(descriptionUr.trim() ? { ur: descriptionUr.trim() } : {}),
            }
          : null,
      imageUrl: imageUrl.trim() || null,
      audience,
      displayOrder: order,
      isActive,
      ...(slug.trim() ? { slug: slug.trim() } : {}),
    };

    setBusy(true);
    try {
      await onSubmit(body);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <Card>
        <FormGrid>
          <Field label="English name" htmlFor="category-name-en" required>
            <TextInput
              id="category-name-en"
              value={nameEn}
              onChange={(event) => setNameEn(event.target.value)}
              maxLength={150}
              placeholder="Men — Shirts"
            />
          </Field>
          <Field label="Urdu name" htmlFor="category-name-ur" hint="Optional translation.">
            <TextInput
              id="category-name-ur"
              value={nameUr}
              onChange={(event) => setNameUr(event.target.value)}
              maxLength={150}
              dir="rtl"
            />
          </Field>
          <Field
            label="Slug"
            htmlFor="category-slug"
            hint="Leave blank to generate from the English name."
          >
            <TextInput
              id="category-slug"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              maxLength={150}
              placeholder="men-shirts"
            />
          </Field>
          <Field label="Parent category" htmlFor="category-parent">
            <Select
              id="category-parent"
              value={parentId}
              onChange={(event) => setParentId(event.target.value)}
            >
              <option value="">Root category</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Audience" htmlFor="category-audience" required>
            <Select
              id="category-audience"
              value={audience}
              onChange={(event) => setAudience(event.target.value as Audience)}
            >
              {AUDIENCES.map((value) => (
                <option key={value} value={value}>
                  {value.charAt(0) + value.slice(1).toLowerCase()}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Display order"
            htmlFor="category-order"
            hint="0–10000; lower appears first."
          >
            <TextInput
              id="category-order"
              type="number"
              min={0}
              max={10000}
              step={1}
              value={displayOrder}
              onChange={(event) => setDisplayOrder(event.target.value)}
            />
          </Field>

          <Field
            label="Category image URL"
            htmlFor="category-image-url"
            hint="Optional image used by storefront/category cards."
          >
            <TextInput
              id="category-image-url"
              value={imageUrl}
              onChange={(event) => setImageUrl(event.target.value)}
              maxLength={500}
              placeholder="https://..."
            />
          </Field>
        </FormGrid>

        <FormGrid>
          <Field label="English description" htmlFor="category-description-en">
            <TextArea
              id="category-description-en"
              value={descriptionEn}
              onChange={(event) => setDescriptionEn(event.target.value)}
              maxLength={5000}
              rows={4}
            />
          </Field>
          <Field label="Urdu description" htmlFor="category-description-ur">
            <TextArea
              id="category-description-ur"
              value={descriptionUr}
              onChange={(event) => setDescriptionUr(event.target.value)}
              maxLength={5000}
              rows={4}
              dir="rtl"
            />
          </Field>
        </FormGrid>

        <CheckboxField
          label="Active"
          description="Inactive categories remain visible to administrators but are hidden from the storefront."
          checked={isActive}
          onChange={setIsActive}
        />
      </Card>

      <FormActions>
        <LinkButton href={cancelHref} variant="secondary">
          Cancel
        </LinkButton>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
      </FormActions>
    </form>
  );
}
