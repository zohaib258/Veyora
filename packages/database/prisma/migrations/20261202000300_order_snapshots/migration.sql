CREATE TABLE commerce_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bag_id uuid NOT NULL REFERENCES shopping_bags(id) ON DELETE RESTRICT,
  request_id uuid NOT NULL,
  request_hash varchar(64) NOT NULL,
  market_code varchar(2) NOT NULL REFERENCES markets(code) ON DELETE RESTRICT,
  currency_code varchar(3) NOT NULL REFERENCES currencies(code) ON DELETE RESTRICT,
  total_minor_units bigint NOT NULL CHECK(total_minor_units >= 0),
  shipping_address jsonb NOT NULL,
  delivery_method varchar(40) NOT NULL,
  payment_method varchar(40) NOT NULL,
  payment_status varchar(30) NOT NULL,
  status varchar(30) NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_order_request UNIQUE(bag_id, request_id)
);
CREATE INDEX idx_order_bag_created ON commerce_orders(bag_id,created_at);
CREATE TABLE commerce_order_items (
  order_id uuid NOT NULL REFERENCES commerce_orders(id) ON DELETE RESTRICT,
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  sku varchar(64) NOT NULL,
  title text NOT NULL,
  size_label varchar(30) NOT NULL,
  color_name varchar(50) NOT NULL,
  unit_minor_units bigint NOT NULL CHECK(unit_minor_units >= 0),
  quantity integer NOT NULL CHECK(quantity > 0),
  PRIMARY KEY(order_id,variant_id)
);
