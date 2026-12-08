-- pnlpro.fit, phase 2 fix: links validation.
-- PostgreSQL regular expressions allow at most 255 repetitions, so the previous
-- '{3,290}' pattern failed with "invalid repetition count(s)" for any non-empty
-- link list. This version checks the characters and the length separately.
-- Run once in the Supabase SQL Editor. Safe to re-run.

create or replace function public.valid_links(l text[]) returns boolean
language sql immutable as $$
  select l is null or (cardinality(l) <= 5
     and coalesce((select bool_and(x ~ '^https://[^\s<>"]+$' and char_length(x) between 11 and 300)
                   from unnest(l) as x), true));
$$;
