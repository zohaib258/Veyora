CREATE TABLE shopping_bags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
  guest_hash varchar(64),
  market_code varchar(2) NOT NULL REFERENCES markets(code) ON DELETE RESTRICT,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT chk_bag_owner CHECK ((user_id IS NULL) <> (guest_hash IS NULL)),
  CONSTRAINT uq_bag_user_market UNIQUE(user_id, market_code),
  CONSTRAINT uq_bag_guest_market UNIQUE(guest_hash, market_code)
);
CREATE TABLE shopping_bag_items (
  bag_id uuid NOT NULL REFERENCES shopping_bags(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (bag_id, variant_id)
);
CREATE TABLE wishlist_items (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, product_id)
);
