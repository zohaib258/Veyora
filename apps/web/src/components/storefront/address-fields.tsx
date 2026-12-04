import { MarketCode } from '@veyora/types';
import { requiresPostalCode, type DeliveryAddress } from '@/lib/services/demo-checkout.service';

const fields: {
  key: keyof DeliveryAddress;
  label: string;
  autocomplete: string;
  limit: number;
  optional?: boolean;
}[] = [
  { key: 'name', label: 'Recipient name', autocomplete: 'name', limit: 120 },
  { key: 'phone', label: 'Phone', autocomplete: 'tel', limit: 24 },
  { key: 'line1', label: 'Street address', autocomplete: 'address-line1', limit: 160 },
  {
    key: 'line2',
    label: 'Apartment or unit',
    autocomplete: 'address-line2',
    limit: 80,
    optional: true,
  },
  { key: 'city', label: 'City', autocomplete: 'address-level2', limit: 80 },
  { key: 'region', label: 'State, province or region', autocomplete: 'address-level1', limit: 80 },
  { key: 'postalCode', label: 'Postal code', autocomplete: 'postal-code', limit: 15 },
];

export function AddressFields({
  value,
  onChange,
  market,
}: {
  value: DeliveryAddress;
  onChange: (value: DeliveryAddress) => void;
  market: MarketCode;
}) {
  return (
    <div className="store-form-grid">
      {fields
        .filter((field) => market !== MarketCode.AE || field.key !== 'postalCode')
        .map(({ key, label, autocomplete, limit, optional }) => {
          const required = key === 'postalCode' ? requiresPostalCode(market) : !optional;
          return (
            <label key={key}>
              {key === 'region' && market === MarketCode.US ? 'Two-letter state code' : label}
              {!required && ' (optional)'}
              <input
                value={value[key]}
                type={key === 'phone' ? 'tel' : 'text'}
                autoComplete={autocomplete}
                maxLength={limit}
                required={required}
                onChange={(event) => onChange({ ...value, [key]: event.target.value })}
              />
            </label>
          );
        })}
    </div>
  );
}
