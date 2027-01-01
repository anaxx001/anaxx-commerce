alter table public.store_reviews drop constraint if exists store_reviews_quote_length;
alter table public.store_reviews add constraint store_reviews_quote_length check (char_length(btrim(quote)) between 1 and 1500);
