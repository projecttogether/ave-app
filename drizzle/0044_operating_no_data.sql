-- Existing blanks remain unanswered. Keep the numeric columns nullable so the
-- calculation policy continues to see missing measurements as NULL.
ALTER TABLE indicator_data
  ADD COLUMN no_data_fields text[] NOT NULL DEFAULT '{}',
  ADD COLUMN monthly_draft boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT operating_no_data_fields CHECK (
    no_data_fields <@ array_remove(ARRAY[
      CASE WHEN total_food_spend IS NULL THEN 'totalFoodSpend' END,
      CASE WHEN meat_spend IS NULL THEN 'meatSpend' END,
      CASE WHEN fish_spend IS NULL THEN 'fishSpend' END,
      CASE WHEN dairy_spend IS NULL THEN 'dairySpend' END,
      CASE WHEN egg_spend IS NULL THEN 'eggSpend' END,
      CASE WHEN mixed_product_spend IS NULL THEN 'mixedProductSpend' END,
      CASE WHEN organic_spend IS NULL THEN 'organicSpend' END,
      CASE WHEN coffee_spend IS NULL THEN 'coffeeSpend' END,
      CASE WHEN cocoa_spend IS NULL THEN 'cocoaSpend' END,
      CASE WHEN bananas_spend IS NULL THEN 'bananasSpend' END,
      CASE WHEN cocoa_mixed_spend IS NULL THEN 'cocoaMixedSpend' END,
      CASE WHEN fair_trade_coffee_spend IS NULL THEN 'fairTradeCoffeeSpend' END,
      CASE WHEN fair_trade_cocoa_spend IS NULL THEN 'fairTradeCocoaSpend' END,
      CASE WHEN fair_trade_bananas_spend IS NULL THEN 'fairTradeBananasSpend' END,
      CASE WHEN fair_trade_cocoa_mixed_spend IS NULL THEN 'fairTradeCocoaMixedSpend' END,
      CASE WHEN food_waste_amount IS NULL THEN 'foodWasteAmount' END
    ], NULL)
  );

-- A marker-only row still belongs to a reporting mode and has a revision.
CREATE OR REPLACE FUNCTION app_private.has_operating_values(value jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_array_length(coalesce(value->'no_data_fields', '[]')) > 0
    OR EXISTS (SELECT 1 FROM jsonb_each(value) e WHERE e.key IN (
    'total_food_spend','meat_spend','fish_spend','dairy_spend','egg_spend','mixed_product_spend','organic_spend',
    'coffee_spend','cocoa_spend','bananas_spend','cocoa_mixed_spend','fair_trade_coffee_spend','fair_trade_cocoa_spend',
    'fair_trade_bananas_spend','fair_trade_cocoa_mixed_spend','food_waste_amount') AND e.value != 'null'::jsonb);
$$;
