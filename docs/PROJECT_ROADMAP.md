# Veyora local roadmap

| Milestone | Verified state | Remaining work |
| --- | --- | --- |
| Catalogue workflows | Connected draft publication, SKU editing, audited warehouse stock, six market price lists, versioned measurements, attribute editing and immutable media storage. | Object-storage or backup strategy for hosted environments, and managed media export. |
| Catalogue scale | Nine reviewed products across all seven cohorts, with 82 SKUs and two distinct views per colour. | Review and add 991 distinct styles. The importer reports cohort deficits and rejects reused photo bytes. |
| Staff access | Local operator bootstrap, connected invitation acceptance, assignable role changes and audited session revocation. | First local operator to complete email verification and MFA, then staff browser acceptance. |
| Local acceptance | Connected catalogue and commerce flows use PostgreSQL. Checkout records unpaid development orders. | Full customer and staff browser acceptance, production payment and shipping integrations, and refunds. |

The catalogue gate requires 250 men's clothing, 300 women's clothing, 150 kidswear, 100 footwear, 100 accessories, 50 bags and 50 seasonal and lifestyle products. Run `node packages/database/catalogue/import.mjs --dry-run --require-target` to check the distribution, photographed styles and the 1,000-unit stock floor.
