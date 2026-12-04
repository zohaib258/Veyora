'use client';

import { isMockMode } from '@/lib/mock-mode';
import { useState, type FormEvent } from 'react';
import { getErrorMessage } from '@/lib/errors';
import {
  AUDIENCES,
  type Audience,
  type Brand,
  type Category,
  type Product,
  type ProductStatus,
  type SeoMetadata,
  type SizeChart,
} from '@/lib/services/catalogue.service';
import {
  Button,
  Card,
  CheckboxField,
  ErrorBanner,
  Field,
  FormActions,
  FormGrid,
  InfoBanner,
  LinkButton,
  SectionTitle,
  Select,
  TextArea,
  TextInput,
} from '@/components/admin/ui';

export interface ProductFormProps {
  initial?: Product;
  categories: Category[];
  brands: Brand[];
  sizeCharts: SizeChart[];
  submitLabel: string;
  cancelHref: string;
  onSubmit: (body: Partial<Product>) => Promise<void>;
}

export function ProductForm({
  initial,
  categories,
  brands,
  sizeCharts,
  submitLabel,
  cancelHref,
  onSubmit,
}: ProductFormProps) {
  const [titleEn, setTitleEn] = useState(initial?.titleTranslations.en ?? '');
  const [titleUr, setTitleUr] = useState(initial?.titleTranslations.ur ?? '');
  const [descriptionEn, setDescriptionEn] = useState(initial?.descriptionTranslations.en ?? '');
  const [descriptionUr, setDescriptionUr] = useState(initial?.descriptionTranslations.ur ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? '');
  const [brandId, setBrandId] = useState(initial?.brandId ?? '');
  const [sizeChartId, setSizeChartId] = useState(initial?.sizeChartId ?? '');
  const [audience, setAudience] = useState<Audience>(initial?.audience ?? 'UNISEX');
  const [status, setStatus] = useState<ProductStatus>(initial?.status ?? 'DRAFT');
  const [season, setSeason] = useState(initial?.season ?? '');
  const [collection, setCollection] = useState(initial?.collection ?? '');
  const [fabricComposition, setFabricComposition] = useState(initial?.fabricComposition ?? '');
  const [fitType, setFitType] = useState(initial?.fitType ?? '');
  const [careInstructions, setCareInstructions] = useState(initial?.careInstructions ?? '');
  const [seoTitle, setSeoTitle] = useState(initial?.seoMetadata?.title ?? '');
  const [seoDescription, setSeoDescription] = useState(initial?.seoMetadata?.description ?? '');
  const [seoKeywords, setSeoKeywords] = useState((initial?.seoMetadata?.keywords ?? []).join(', '));
  const [seoCanonicalUrl, setSeoCanonicalUrl] = useState(initial?.seoMetadata?.canonicalUrl ?? '');
  const [isActive, setIsActive] = useState(initial?.status === 'ACTIVE');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onStatusToggle = (checked: boolean) => {
    setIsActive(checked);
    setStatus(checked ? 'ACTIVE' : 'DRAFT');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!titleEn.trim()) {
      setError('English product title is required.');
      return;
    }
    if (!descriptionEn.trim()) {
      setError('English product description is required.');
      return;
    }
    if (!categoryId) {
      setError('Select a category.');
      return;
    }
    if (!brandId) {
      setError('Select a brand.');
      return;
    }
    if (seoTitle.trim().length > 70) {
      setError('SEO title must be 70 characters or fewer.');
      return;
    }
    if (seoDescription.trim().length > 160) {
      setError('SEO description must be 160 characters or fewer.');
      return;
    }
    if (seoCanonicalUrl.trim() && !/^https?:\/\//i.test(seoCanonicalUrl.trim())) {
      setError('Canonical URL must be an absolute http(s) URL.');
      return;
    }

    const keywords = seoKeywords
      .split(',')
      .map((keyword) => keyword.trim())
      .filter(Boolean);
    if (keywords.length > 20) {
      setError('SEO keywords are limited to 20 entries.');
      return;
    }

    const seoMetadata: SeoMetadata | null =
      seoTitle.trim() || seoDescription.trim() || keywords.length > 0 || seoCanonicalUrl.trim()
        ? {
            ...(seoTitle.trim() ? { title: seoTitle.trim() } : {}),
            ...(seoDescription.trim() ? { description: seoDescription.trim() } : {}),
            ...(keywords.length > 0 ? { keywords } : {}),
            ...(seoCanonicalUrl.trim() ? { canonicalUrl: seoCanonicalUrl.trim() } : {}),
          }
        : null;

    const body: Partial<Product> = {
      categoryId,
      brandId,
      sizeChartId: sizeChartId || null,
      titleTranslations: {
        en: titleEn.trim(),
        ...(titleUr.trim() ? { ur: titleUr.trim() } : {}),
      },
      descriptionTranslations: {
        en: descriptionEn.trim(),
        ...(descriptionUr.trim() ? { ur: descriptionUr.trim() } : {}),
      },
      audience,
      season: season.trim() || null,
      collection: collection.trim() || null,
      fabricComposition: fabricComposition.trim() || null,
      fitType: fitType.trim() || null,
      careInstructions: careInstructions.trim() || null,
      seoMetadata,
      ...(slug.trim() ? { slug: slug.trim() } : {}),
      ...(initial ? { status } : { status: 'DRAFT' as const }),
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
      {!initial && (
        <InfoBanner>
          Products are created as drafts. Add at least one active variant before activating them.
        </InfoBanner>
      )}

      <Card>
        <SectionTitle title="Identity" description="Localized storefront copy and URL slug." />
        <FormGrid>
          <Field label="English title" htmlFor="product-title-en" required>
            <TextInput
              id="product-title-en"
              value={titleEn}
              onChange={(event) => setTitleEn(event.target.value)}
              maxLength={200}
            />
          </Field>
          <Field label="Urdu title" htmlFor="product-title-ur">
            <TextInput
              id="product-title-ur"
              value={titleUr}
              onChange={(event) => setTitleUr(event.target.value)}
              maxLength={200}
              dir="rtl"
            />
          </Field>
        </FormGrid>
        <Field
          label="Slug"
          htmlFor="product-slug"
          hint="Optional; generated from the English title."
        >
          <TextInput
            id="product-slug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            maxLength={200}
            placeholder="classic-oxford-shirt"
          />
        </Field>
        <FormGrid>
          <Field label="English description" htmlFor="product-description-en" required>
            <TextArea
              id="product-description-en"
              value={descriptionEn}
              onChange={(event) => setDescriptionEn(event.target.value)}
              maxLength={20000}
              rows={5}
            />
          </Field>
          <Field label="Urdu description" htmlFor="product-description-ur">
            <TextArea
              id="product-description-ur"
              value={descriptionUr}
              onChange={(event) => setDescriptionUr(event.target.value)}
              maxLength={20000}
              rows={5}
              dir="rtl"
            />
          </Field>
        </FormGrid>
      </Card>

      <Card style={{ marginTop: '1rem' }}>
        <SectionTitle
          title="Classification"
          description="Where the product appears and who it is for."
        />
        <FormGrid columns={3}>
          <Field label="Category" htmlFor="product-category" required>
            <Select
              id="product-category"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">Select a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nameTranslations.en}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Brand" htmlFor="product-brand" required>
            <Select
              id="product-brand"
              value={brandId}
              onChange={(event) => setBrandId(event.target.value)}
            >
              <option value="">Select a brand</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Audience" htmlFor="product-audience" required>
            <Select
              id="product-audience"
              value={audience}
              onChange={(event) => setAudience(event.target.value as Audience)}
            >
              {AUDIENCES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <FormGrid columns={3}>
          <Field label="Size chart" htmlFor="product-size-chart">
            <Select
              id="product-size-chart"
              value={sizeChartId}
              onChange={(event) => setSizeChartId(event.target.value)}
            >
              <option value="">No size chart</option>
              {sizeCharts.map((chart) => (
                <option key={chart.id} value={chart.id}>
                  {chart.name} ({chart.audience})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Season" htmlFor="product-season">
            <TextInput
              id="product-season"
              value={season}
              onChange={(event) => setSeason(event.target.value)}
              maxLength={50}
              placeholder="Autumn 2026"
            />
          </Field>
          <Field label="Collection" htmlFor="product-collection">
            <TextInput
              id="product-collection"
              value={collection}
              onChange={(event) => setCollection(event.target.value)}
              maxLength={100}
              placeholder="Everyday"
            />
          </Field>
        </FormGrid>
      </Card>

      <Card style={{ marginTop: '1rem' }}>
        <SectionTitle title="Product details" description="Fabric, fit, and care information." />
        <FormGrid columns={3}>
          <Field label="Fabric composition" htmlFor="product-fabric">
            <TextInput
              id="product-fabric"
              value={fabricComposition}
              onChange={(event) => setFabricComposition(event.target.value)}
              maxLength={200}
              placeholder="100% Cotton"
            />
          </Field>
          <Field label="Fit type" htmlFor="product-fit">
            <TextInput
              id="product-fit"
              value={fitType}
              onChange={(event) => setFitType(event.target.value)}
              maxLength={50}
              placeholder="Regular"
            />
          </Field>
        </FormGrid>
        <Field label="Care instructions" htmlFor="product-care">
          <TextArea
            id="product-care"
            value={careInstructions}
            onChange={(event) => setCareInstructions(event.target.value)}
            maxLength={5000}
            rows={3}
          />
        </Field>
      </Card>

      <Card style={{ marginTop: '1rem' }}>
        <SectionTitle title="SEO" description="Optional metadata for search and sharing." />
        <FormGrid>
          <Field label="SEO title" htmlFor="product-seo-title" hint="Maximum 70 characters.">
            <TextInput
              id="product-seo-title"
              value={seoTitle}
              onChange={(event) => setSeoTitle(event.target.value)}
              maxLength={70}
            />
          </Field>
          <Field label="Canonical URL" htmlFor="product-seo-canonical">
            <TextInput
              id="product-seo-canonical"
              value={seoCanonicalUrl}
              onChange={(event) => setSeoCanonicalUrl(event.target.value)}
              maxLength={500}
              placeholder="https://veyora.com/products/…"
            />
          </Field>
        </FormGrid>
        <Field
          label="SEO description"
          htmlFor="product-seo-description"
          hint="Maximum 160 characters."
        >
          <TextArea
            id="product-seo-description"
            value={seoDescription}
            onChange={(event) => setSeoDescription(event.target.value)}
            maxLength={160}
            rows={2}
          />
        </Field>
        <Field label="Keywords" htmlFor="product-seo-keywords" hint="Comma-separated, up to 20.">
          <TextInput
            id="product-seo-keywords"
            value={seoKeywords}
            onChange={(event) => setSeoKeywords(event.target.value)}
            placeholder="oxford, cotton, shirt"
          />
        </Field>
      </Card>

      {initial && (
        <Card style={{ marginTop: '1rem' }}>
          <SectionTitle
            title="Visibility"
            description={
              isMockMode()
                ? 'Activation requires an active variant, category and brand.'
                : 'Publishing requires two photographs per active colour and a current price for every active SKU in each active market. Save as draft to edit variants or media.'
            }
          />
          <CheckboxField
            label="Active"
            description="When active, the product is eligible for public catalogue reads."
            checked={isActive}
            onChange={onStatusToggle}
          />
        </Card>
      )}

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
