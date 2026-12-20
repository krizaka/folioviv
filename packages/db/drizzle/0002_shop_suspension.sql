ALTER TABLE "shops" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "suspended_reason" text;
--> statement-breakpoint
-- The publication gate (isPublicShop in schema.ts) mirrored in the search refresh: suspended shop, unverified or suspended owner leave the search table.
CREATE OR REPLACE FUNCTION public.refresh_shop_search(p_shop uuid) RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
  DELETE FROM shop_search WHERE shop_id = p_shop
    AND NOT EXISTS (SELECT 1 FROM shops WHERE id = p_shop AND published AND NOT slug_held AND suspended_at IS NULL AND EXISTS (SELECT 1 FROM accounts a WHERE a.id = shops.owner_id AND a.email_verified_at IS NOT NULL AND a.status = 'ACTIVE') AND slug IS NOT NULL);
  INSERT INTO shop_search (shop_id, kind, timezone, slug, name, name_norm, area, tagline_en, tagline_fr, quartiers, lat, lng, search)
  SELECT s.id, s.kind, s.timezone, s.slug, s.name, f_unaccent(lower(s.name)), s.area, s.tagline_en, s.tagline_fr,
         COALESCE(z.names, '{}'), z.lat, z.lng,
         to_tsvector('simple', f_unaccent(concat_ws(' ', s.name, s.area, s.tagline_fr, s.tagline_en, array_to_string(z.names, ' '), v.names)))
  FROM shops s
  LEFT JOIN LATERAL (
    SELECT array_agg(name ORDER BY position, name) AS names,
           (array_agg(lat ORDER BY position, name) FILTER (WHERE NOT (lat IS NULL OR lng IS NULL)))[1] AS lat,
           (array_agg(lng ORDER BY position, name) FILTER (WHERE lat IS NOT NULL AND lng IS NOT NULL))[1] AS lng
    FROM shop_zones WHERE shop_id = s.id AND active) z ON true
  LEFT JOIN LATERAL (SELECT string_agg(name_fr || ' ' || name_en, ' ') AS names FROM services WHERE shop_id = s.id AND active) v ON true
  WHERE s.id = p_shop AND s.published AND NOT s.slug_held AND s.suspended_at IS NULL AND s.slug IS NOT NULL
    AND EXISTS (SELECT 1 FROM accounts a WHERE a.id = s.owner_id AND a.email_verified_at IS NOT NULL AND a.status = 'ACTIVE')
  ON CONFLICT (shop_id) DO UPDATE SET kind = EXCLUDED.kind, timezone = EXCLUDED.timezone, slug = EXCLUDED.slug, name = EXCLUDED.name,
    name_norm = EXCLUDED.name_norm, area = EXCLUDED.area, tagline_en = EXCLUDED.tagline_en, tagline_fr = EXCLUDED.tagline_fr,
    search = EXCLUDED.search, quartiers = EXCLUDED.quartiers, lat = EXCLUDED.lat, lng = EXCLUDED.lng;
END $$;
--> statement-breakpoint
DROP TRIGGER shop_search_shop_upd ON public.shops;
--> statement-breakpoint
CREATE TRIGGER shop_search_shop_upd AFTER UPDATE OF name, kind, area, tagline_fr, tagline_en, timezone, slug, published, slug_held, suspended_at, owner_id ON public.shops FOR EACH ROW EXECUTE FUNCTION public.shop_search_of_shop();
--> statement-breakpoint
CREATE FUNCTION public.shop_search_of_owner() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN PERFORM refresh_shop_search(s.id) FROM shops s WHERE s.owner_id = NEW.id; RETURN NULL; END $$;
--> statement-breakpoint
CREATE TRIGGER shop_search_owner_upd AFTER UPDATE OF email_verified_at, status ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.shop_search_of_owner();
