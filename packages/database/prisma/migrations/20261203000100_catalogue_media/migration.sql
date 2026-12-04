CREATE TABLE catalogue_media (
  digest varchar(64) PRIMARY KEY CHECK (digest ~ '^[0-9a-f]{64}$'),
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 3145728),
  created_at timestamptz(6) NOT NULL DEFAULT now()
);

ALTER TABLE product_images ADD COLUMN retired_at timestamptz(6);
