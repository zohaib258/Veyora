# Development catalogue

The first manifest contains the Pocket Oxford Button-Down, a cotton Oxford shirt in Navy and Ecru, with six sizes per colour. Each colour has its own front and back images. Every SKU has six fixed market prices and a stock balance at the Lahore warehouse. The size guide gives chest circumference and back length in centimetres with garment measuring instructions.

The studio photos and Lahore campaign were created with built-in ImageGen for this project. The studio prompt requested four equal panels showing one pocket Oxford laid flat on ivory, with navy and ecru front and back views. The campaign prompt requested an editorial portrait of a model wearing the navy Oxford in a sunlit Lahore sandstone courtyard. Both prompts specified unbranded garments. The saved assets are in `apps/web/public/images/catalogue/oxford-pocket/` and `apps/web/public/images/campaigns/everyday-form-lahore.jpg`.

Only Pakistan is active. GBP, USD, AED, SAR and EUR prices are stored for their corresponding markets and do not determine market activation. Manifest v11 brings the development catalogue to 59 products, 366 SKUs and 136 distinct image files. The publication target of 1,000 remains open.

Create or edit variants while a product is in draft. A SKU stays fixed once created. New variants start with zero on-hand stock at active warehouses. Record any quantity change from Inventory so it has a movement and audit event.

Place reviewed catalogue images under the web public `images` directory, then link their local paths and write alt text in the Media tab. Add at least two photographs representing each active colour. Set current prices for all active SKUs in each active market before enabling the product's Active status. Saving a published product as draft removes it from public discovery while staff change its variants or media.

Drafts also accept JPEG, PNG and WebP uploads up to 3 MiB. The API decodes and re-encodes static images as WebP, strips metadata and stores immutable bytes by content digest. Replacing an image keeps its gallery position and SKU association. Retiring an image hides the attachment while preserving the record and image URL. Catalogue admins have no hard-delete operation for historical media.

Use Attributes for closure, material, capacity and other details that apply to the design. Use Measurements to enter a centimetre table with a row for every active size. A saved table becomes the product's current chart and leaves the previous version intact.

Manifest v2 adds a linen wrap dress, kids' cotton overshirt, canvas sneaker, washed twill cap, canvas tote and fringed throw. Their 24 original studio images were generated with built-in ImageGen as paired colour and view studies. Each product's source brief described its construction, fabric, colours and camera views. The reviewed JPEGs are stored under the style's directory in `apps/web/public/images/catalogue/`. The importer rejects identical file bytes used across photos and keeps fixed price lists for all six currencies.

```powershell
pnpm.cmd catalogue:check
node packages/database/catalogue/import.mjs --dry-run --require-target
node packages/database/catalogue/import.mjs --apply --limit=25
node packages/database/catalogue/import.mjs --apply --start-after=veranda-fringed-linen-throw --limit=25
```

The last command resumes after a known successful slug. Each product is one transaction and the immutable import audit checksum allows repeat runs to skip previously imported records.

## Veyora branding review

Manifests v9–v11 complete the 50-style branded expansion with 28 additional products, 152 SKUs and 56 catalogue images. The built-in ImageGen prompts specified original materials, garment construction, colour and physical VEYORA marks on a neutral studio background. Matching secondary images used the approved front image as a reference. Most galleries show front and rear views. Footwear uses front and rear angles, and the check scarf has a detail image of the woven label and fringe. Files live in each associated product directory under `apps/web/public/images/catalogue/`. Prices are fixed separately for all six markets. Opening stock is audited at the Lahore warehouse.

Manifest v8 fills clothing-type gaps with 12 branded styles across Men, Women and Kids. The ImageGen prompts specified the garment construction, fabric, colour and visible VEYORA label on a warm neutral studio background. Each matching rear view used its front image as a reference. The batch has 72 SKUs and 24 reviewed JPEGs. The separate account backdrop in `apps/web/public/images/campaigns/veyora-account-atelier.webp` was generated as a wide Lahore studio image with sandstone windows, timber and neutral linen.

Manifest v7 adds men's Charcoal Two-Piece Wool Suit, women's Rinse Indigo Straight Jeans and Kids Sage Twill Shorts. ImageGen prompts specified a charcoal suit with a woven chest label, dark indigo denim with a coin-pocket tab, and sage pull-on shorts with a hem patch. Each rear view used its front image as a reference. The six reviewed JPEGs are in the corresponding product folders under `apps/web/public/images/catalogue/`. All three products have centimetre measurement tables, six sizes, fixed prices for six markets and warehouse opening stock.

Manifest v6 adds a children's sky-blue poplin shirt with a woven chest tab and tobacco twill chinos with a cream waistband label. The built-in ImageGen prompts specified the full front of each labelled garment and a matching rear view under the same studio lighting. Catalogue JPEGs are under each product's directory. Separate WebP campaign art shows a model in the winter fleece, a model in the summer resort shirt, and a seated model in a landscape-format account portrait. Those three images are in `apps/web/public/images/campaigns/`.

Manifest v5 adds three photographed styles. Each has a readable VEYORA chest mark, a matching rear view, six sizes, six market prices and its own category. The Lifestyle menu links to seasonal selections, while the catalogue exposes Formal, Smart casual and Casual filters for products with an Occasion attribute.

- Winter Pine Pile Half-Zip in Forest Green. The ImageGen prompt specified dense pile, an ivory zipper and chest embroidery. The companion image shows the plain back in the same studio.
- Summer Ivory Resort Shirt. The prompts specified a lightweight flax shirt with an open camp collar, brown buttons, a visible woven VEYORA chest label and a matching rear view.
- Formal Charcoal Notch Blazer. The prompts specified shaped charcoal tailoring with notch lapels and a VEYORA welt tab, with a matching rear view and centre vent.

Manifest v4 adds the Atelier Indigo Canvas Jacket and Lounge Quarter-Zip Fleece. The front images show a readable VEYORA chest label or embroidery. The matching rear images preserve each garment's cut, colour, and fabric. The four catalogue images and the separate staff atelier photo were generated with ImageGen. Product photography is stored under each product's local catalogue folder. The staff image is an editorial asset and is excluded from the product galleries.

- The canvas jacket prompt specified a straight-on front view of deep indigo canvas with cream contrast stitching, five buttons, three patch pockets and a woven VEYORA chest label against pale sandstone. Its rear reference prompt kept the same canvas, stitching and scale while showing the plain back and upper yoke.
- The fleece prompt specified a front view of a charcoal quarter-zip with dropped shoulders, balloon sleeves, ribbed trim and cream VEYORA embroidery on a pale stone backdrop. Its rear reference prompt retained the cut, fleece and ribbing with a plain back.
- The staff image prompt specified a portrait of a quiet Lahore atelier with a branded indigo jacket against warm stone and a neutral garment rail. Find it in `apps/web/public/images/campaigns/veyora-staff-atelier.webp`.
