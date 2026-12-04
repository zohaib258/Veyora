-- CreateTable
CREATE TABLE "price_lists" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "market_code" VARCHAR(2) NOT NULL,
    "currency_code" VARCHAR(3) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "valid_from" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_to" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_list_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "price_list_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "amount_minor_units" BIGINT NOT NULL,
    "compare_at_amount_minor_units" BIGINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_list_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "invited_by_user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "accepted_by_user_id" UUID,
    "last_sent_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_invitation_roles" (
    "invitation_id" UUID NOT NULL,
    "role_id" VARCHAR(50) NOT NULL,

    CONSTRAINT "staff_invitation_roles_pkey" PRIMARY KEY ("invitation_id","role_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_price_lists_market_currency" ON "price_lists"("market_code", "currency_code");

-- CreateIndex
CREATE INDEX "idx_price_items_variant" ON "price_list_items"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_price_items_list_variant" ON "price_list_items"("price_list_id", "variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_staff_invitations_token_hash" ON "staff_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "idx_staff_invitations_email" ON "staff_invitations"("email");

-- CreateIndex
CREATE INDEX "idx_staff_invitations_expires" ON "staff_invitations"("expires_at");

-- AddForeignKey
ALTER TABLE "price_lists" ADD CONSTRAINT "price_lists_market_code_fkey" FOREIGN KEY ("market_code") REFERENCES "markets"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_lists" ADD CONSTRAINT "price_lists_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_list_items" ADD CONSTRAINT "price_list_items_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "price_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_list_items" ADD CONSTRAINT "price_list_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_invited_by_user_id_fkey" FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_accepted_by_user_id_fkey" FOREIGN KEY ("accepted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_invitation_roles" ADD CONSTRAINT "staff_invitation_roles_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "staff_invitations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_invitation_roles" ADD CONSTRAINT "staff_invitation_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ==========================================================================
-- Phase 4 business invariants (docs/DATABASE.md §2.11).
-- These checks complement Prisma validation; they remain authoritative for
-- any writer, including raw SQL and future workers.
-- ==========================================================================

-- Price-list validity windows are half-open [valid_from, valid_to).
ALTER TABLE "price_lists"
  ADD CONSTRAINT "chk_price_lists_validity_window"
  CHECK ("valid_to" IS NULL OR "valid_to" > "valid_from");

-- Prices are exact non-negative minor units; a compare-at value, when set,
-- can never be below the charged amount.
ALTER TABLE "price_list_items"
  ADD CONSTRAINT "chk_price_items_amount_non_negative"
  CHECK ("amount_minor_units" >= 0);

ALTER TABLE "price_list_items"
  ADD CONSTRAINT "chk_price_items_compare_at"
  CHECK (
    "compare_at_amount_minor_units" IS NULL
    OR "compare_at_amount_minor_units" >= "amount_minor_units"
  );

-- Invitations are normalized, expire after creation, and can be accepted or
-- revoked but never both. `accepted_by_user_id` cannot appear without an
-- acceptance timestamp.
ALTER TABLE "staff_invitations"
  ADD CONSTRAINT "chk_staff_invitations_email_normalized"
  CHECK ("email" = lower(btrim("email")));

ALTER TABLE "staff_invitations"
  ADD CONSTRAINT "chk_staff_invitations_expiry"
  CHECK ("expires_at" > "created_at");

ALTER TABLE "staff_invitations"
  ADD CONSTRAINT "chk_staff_invitations_terminal_state"
  CHECK ("accepted_at" IS NULL OR "revoked_at" IS NULL);

ALTER TABLE "staff_invitations"
  ADD CONSTRAINT "chk_staff_invitations_accepted_by"
  CHECK ("accepted_at" IS NOT NULL OR "accepted_by_user_id" IS NULL);

-- At most one pending invitation per email. Accepted/revoked rows are kept
-- for audit and do not block a future re-invitation. Expired-but-unrevoked
-- invitations remain pending by design, so administrators must revoke them
-- explicitly before re-inviting the same address.
CREATE UNIQUE INDEX "uq_staff_invitations_pending_email"
  ON "staff_invitations"("email")
  WHERE "accepted_at" IS NULL AND "revoked_at" IS NULL;

