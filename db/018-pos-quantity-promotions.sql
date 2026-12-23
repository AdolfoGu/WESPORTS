-- RC4.3: esquema candidato. Compose de laboratorio; migrar el origen sólo tras respaldo verificado.
BEGIN;
SET LOCAL search_path TO wesports,pg_catalog;
DO $version$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=17) OR EXISTS(SELECT 1 FROM schema_version WHERE version>18) THEN
  RAISE EXCEPTION 'Se requiere esquema 17 o 18';
 END IF;
END $version$;
-- Las revisiones RC4.2 conservan su porcentaje y se identifican como percent.
ALTER TABLE pos_promotion_revisions ADD COLUMN IF NOT EXISTS rule_kind text NOT NULL DEFAULT 'percent';
ALTER TABLE pos_promotion_revisions ADD COLUMN IF NOT EXISTS group_qty integer;
ALTER TABLE pos_promotion_revisions ADD COLUMN IF NOT EXISTS pay_qty integer;
ALTER TABLE pos_receipts ADD COLUMN IF NOT EXISTS pricing_version smallint NOT NULL DEFAULT 4;
ALTER TABLE pos_receipt_lines ADD COLUMN IF NOT EXISTS quantity_segment text;
DO $constraints$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM schema_version WHERE version=18) THEN
  ALTER TABLE pos_promotion_revisions ADD CONSTRAINT pos_promotion_rule_kind CHECK(
   (rule_kind='percent' AND group_qty IS NULL AND pay_qty IS NULL)
   OR (rule_kind='bundle' AND group_qty IS NOT NULL AND group_qty BETWEEN 2 AND 1000 AND pay_qty IS NOT NULL AND pay_qty BETWEEN 1 AND group_qty-1 AND discount_bps=10000)
   OR (rule_kind IN ('nth','volume') AND group_qty IS NOT NULL AND group_qty BETWEEN 2 AND 1000 AND pay_qty IS NULL));
  ALTER TABLE pos_receipts ADD CONSTRAINT pos_receipt_pricing_version CHECK(pricing_version IN (4,5));
  ALTER TABLE pos_receipt_lines DROP CONSTRAINT pos_line_promotion_complete;
  ALTER TABLE pos_receipt_lines ADD CONSTRAINT pos_line_promotion_complete CHECK(
   (promotion_id IS NULL AND promotion_revision IS NULL AND promotion_bps IS NULL AND quantity_segment IS NULL)
   OR (promotion_id IS NOT NULL AND promotion_revision IS NOT NULL AND promotion_bps IS NOT NULL AND original_price_cents IS NOT NULL AND
       ((quantity_segment IS NULL AND promotion_bps BETWEEN 1 AND 10000)
        OR (quantity_segment IS NOT NULL AND quantity_segment='regular' AND promotion_bps=0)
        OR (quantity_segment IS NOT NULL AND quantity_segment='discounted' AND promotion_bps BETWEEN 1 AND 10000))));
 END IF;
END $constraints$;
-- V4 conserva el contrato histórico. V5 permite hasta dos segmentos por SKU, 40 SKU.
-- No modificar ventas históricas, ni promediar importes unitarios.
CREATE OR REPLACE FUNCTION wesports.check_pos_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path=wesports,pg_catalog AS $receipt$
DECLARE rid entity_id; r pos_receipts%ROWTYPE; n bigint; sku_count bigint; actual numeric; invalid bigint;
BEGIN
 IF TG_TABLE_NAME='pos_receipts' THEN rid:=NEW.id; ELSE rid:=NEW.receipt_id; END IF;
 SELECT * INTO r FROM pos_receipts WHERE id=rid;
 SELECT count(*),count(DISTINCT s.inventory_id),coalesce(sum(s.cantidad::numeric*s.price_cents),0),
 count(*) FILTER(WHERE s.user_id<>r.user_id OR s.status<>'confirmed' OR s.price_cents IS NULL OR s.inventory_id IS NULL
 OR (r.discount_bps>0 AND (l.original_price_cents IS NULL OR l.promotion_id IS NOT NULL))
 OR (r.pricing_version=4 AND l.quantity_segment IS NOT NULL)
 OR (r.pricing_version=5 AND l.original_price_cents IS NULL)
 OR (l.promotion_id IS NOT NULL AND (p.promotion_id IS NULL OR NOT p.enabled OR r.registered_at<p.starts_at OR r.registered_at>=p.ends_at
 OR (l.quantity_segment IS NULL AND (p.rule_kind<>'percent' OR p.discount_bps IS DISTINCT FROM l.promotion_bps))
 OR (l.quantity_segment IS NOT NULL AND (p.rule_kind='percent' OR (l.quantity_segment='discounted' AND p.discount_bps IS DISTINCT FROM l.promotion_bps)))))
 OR (l.original_price_cents IS NOT NULL AND s.price_cents IS DISTINCT FROM (l.original_price_cents::bigint*(10000-coalesce(l.promotion_bps,r.discount_bps))+5000)/10000))
 INTO n,sku_count,actual,invalid FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id
 LEFT JOIN pos_promotion_revisions p ON p.promotion_id=l.promotion_id AND p.revision=l.promotion_revision WHERE l.receipt_id=rid;
 IF n NOT BETWEEN 1 AND (CASE WHEN r.pricing_version=5 THEN 80 ELSE 40 END)
 OR sku_count NOT BETWEEN 1 AND 40 OR actual<>r.total_cents OR invalid<>0 THEN
  RAISE EXCEPTION 'Operacion POS sin partidas validas o importe descuadrado' USING ERRCODE='23514';
 END IF;
 IF r.pricing_version=5 AND EXISTS(
  WITH grouped AS (
   SELECT s.inventory_id,count(*) AS n,count(l.quantity_segment) AS segmented,
    count(*) FILTER(WHERE l.quantity_segment='regular') AS regular_n,
    count(*) FILTER(WHERE l.quantity_segment='discounted') AS discounted_n,
    sum(s.cantidad::numeric) AS qty,
    coalesce(sum(s.cantidad::numeric) FILTER(WHERE l.quantity_segment='discounted'),0) AS discounted_qty,
    count(DISTINCT l.promotion_id) AS ids,count(DISTINCT l.promotion_revision) AS revisions,
    count(DISTINCT l.original_price_cents) AS originals,
    count(DISTINCT s.modelo) AS codes,count(DISTINCT s.cost_cents) AS costs,count(s.cost_cents) AS known_costs,
    min(p.rule_kind) AS kind,min(p.group_qty) AS group_qty,min(p.pay_qty) AS pay_qty
   FROM pos_receipt_lines l JOIN sales s ON s.id=l.sale_id
   LEFT JOIN pos_promotion_revisions p ON p.promotion_id=l.promotion_id AND p.revision=l.promotion_revision
   WHERE l.receipt_id=rid GROUP BY s.inventory_id
  )
  SELECT 1 FROM grouped g WHERE
   (g.segmented=0 AND g.n<>1)
   OR (g.segmented>0 AND (
    g.segmented<>g.n OR g.n>2 OR g.regular_n>1 OR g.discounted_n<>1
    OR g.ids<>1 OR g.revisions<>1 OR g.originals<>1 OR g.codes<>1
    OR g.costs>1 OR (g.known_costs<>0 AND g.known_costs<>g.n)
    OR g.qty>9007199254740991 OR g.group_qty IS NULL OR g.qty<g.group_qty
    OR g.discounted_qty IS DISTINCT FROM CASE g.kind
      WHEN 'bundle' THEN div(g.qty,g.group_qty::numeric)*(g.group_qty-g.pay_qty)
      WHEN 'nth' THEN div(g.qty,g.group_qty::numeric)
      WHEN 'volume' THEN g.qty
      ELSE NULL END
   ))
 ) THEN RAISE EXCEPTION 'Segmentos de promocion por cantidad incompatibles' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $receipt$;
INSERT INTO schema_version(version) VALUES(18) ON CONFLICT DO NOTHING;
COMMIT;
