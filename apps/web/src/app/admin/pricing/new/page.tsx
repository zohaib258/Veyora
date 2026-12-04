'use client';

import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/admin/ui';
import {
  PriceListForm,
  type PriceListFormValues,
} from '@/components/admin/pricing/price-list-form';
import { createPriceList } from '@/lib/services/pricing.service';

export default function NewPriceListPage() {
  const router = useRouter();

  const onSubmit = async (values: PriceListFormValues) => {
    const list = await createPriceList(values);
    router.push(`/admin/pricing/${list.id}`);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Pricing"
        title="New price list"
        description="Create the single price list for a market/currency pair, then add variant prices."
      />
      <PriceListForm
        submitLabel="Create price list"
        cancelHref="/admin/pricing"
        onSubmit={onSubmit}
      />
    </div>
  );
}
