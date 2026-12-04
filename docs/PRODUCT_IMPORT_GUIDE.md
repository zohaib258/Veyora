# Local development catalogue import

The import command only accepts the verified localhost development database. Build the database package, run the manifest and photo checks, then apply the manifest.

```powershell
pnpm.cmd --filter @veyora/database build
pnpm.cmd catalogue:check
pnpm.cmd catalogue:import
```

The manifest lives at `packages/database/catalogue/v1.json`. The script checks SKUs, colour labels, stock, six market prices, size-chart measurements and local JPEG files. Each product has a stable identifier. Its transaction writes product data, SKU media, opening stock movements and the import audit event. A retry skips a product with the same recorded manifest and image checksum. Any conflict or changed checksum requires review before editing the existing catalogue.
