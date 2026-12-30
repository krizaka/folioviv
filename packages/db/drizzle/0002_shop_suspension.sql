ALTER TABLE "shops" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "suspended_reason" text;
--> statement-breakpoint
-- The publication gate (isPublicShop in schema.ts) mirrored once in SQL: suspended shop, unverified or suspended owner leave the search table.
CREATE FUNCTION public.shop_is_public(p_shop uuid) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM shops s JOIN accounts a ON a.id = s.owner_id
    WHERE s.id = p_shop AND s.published AND NOT s.slug_held AND s.suspended_at IS NULL AND s.slug IS NOT NULL
      AND a.email_verified_at IS NOT NULL AND a.status = 'ACTIVE')
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.refresh_shop_search(p_shop uuid) RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
  DELETE FROM shop_search WHERE shop_id = p_shop AND NOT shop_is_public(p_shop);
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
  WHERE s.id = p_shop AND shop_is_public(p_shop)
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
--> statement-breakpoint
-- The shops the new gate closes leave the search now, not at their next change (the shop itself is untouched; it comes back when its owner is verified and active).
SELECT public.refresh_shop_search(shop_id) FROM public.shop_search WHERE NOT public.shop_is_public(shop_id);
