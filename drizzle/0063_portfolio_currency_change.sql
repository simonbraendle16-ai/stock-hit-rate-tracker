CREATE TABLE IF NOT EXISTS public.portfolio_currency_change (
 id bigserial PRIMARY KEY, portfolio_id integer NOT NULL, owner_id text NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now(), details jsonb NOT NULL
);
CREATE OR REPLACE FUNCTION public.change_portfolio_currency(
 owner_key text, pid int, from_code text, to_code text, factor float8, new_capital float8,
 confirmation text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SET lock_timeout = '2s' SET search_path = pg_catalog, public AS $$
DECLARE
 p public.portfolio%ROWTYPE;
 t public.trade%ROWTYPE;
 items jsonb := '[]';
 details jsonb;
 multiplier float8;
 stamp text;
BEGIN
 IF from_code IS NULL OR to_code IS NULL OR from_code=to_code OR to_code NOT IN ('USD','EUR','CHF','GBP')
 OR NOT coalesce(factor>0 AND factor<1e8 AND new_capital>0 AND new_capital<1e15,false)
 THEN RETURN jsonb_build_object('error','Zielwährung, Kurs und Startkapital prüfen.'); END IF;
 SELECT * INTO p FROM public.portfolio WHERE id=pid AND "userId"=owner_key AND currency=from_code AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','Depot geändert oder nicht verfügbar.'); END IF;
 IF confirmation IS NOT NULL THEN
   LOCK TABLE public.trade, public.trade_event IN SHARE ROW EXCLUSIVE MODE;
 END IF;
 FOR t IN SELECT * FROM public.trade WHERE "portfolioId"=pid ORDER BY id LOOP
   IF t."userId" IS DISTINCT FROM owner_key OR t."accountCurrency" IS DISTINCT FROM from_code
   OR t."quoteCurrency" IS NULL OR NOT coalesce(t."quoteToAccountRate">0 AND t."quoteToAccountRate"<1e8,false)
   OR t."externalSource" IS NOT NULL OR t."contractInitialMargin" IS NOT NULL
   OR EXISTS (SELECT FROM public.trade_event e WHERE e."tradeId"=t.id AND
     (e.type NOT IN ('eroeffnet','notiz','stop_verschoben','ziel_geaendert') OR coalesce(e.fee,0)<>0))
   OR t.status NOT IN ('aktiv','geplant')
   THEN RETURN jsonb_build_object('error','Trade #'||t.id||' benötigt eine Einzelprüfung (Abrechnung, Import, Gebühren oder fehlender Kurs). Keine Änderung.'); END IF;
   multiplier := CASE WHEN t."quoteCurrency"=to_code THEN 1/t."quoteToAccountRate" ELSE factor END;
   items := items || jsonb_build_array(jsonb_build_object('id',t.id,'version',t.version,'factor',multiplier,
    'before',t."investedAmount",'after',t."investedAmount"*multiplier,'rate',t."quoteToAccountRate",
    'snapshot',t."fxSnapshotId",'at',t."fxRateAt",'entry',t."feeEntry",'exit',t."feeExit"));
 END LOOP;
 details:=jsonb_build_object('from',from_code,'to',to_code,'oldCapital',p."startCapital",'capital',new_capital,
 'factor',factor,'entry',p."defaultFeeEntry",'exit',p."defaultFeeExit",'rates',p."fxRates",'ratesAt',p."fxRatesAt",'items',items);
 stamp:=md5(details::text);
 IF confirmation IS NULL THEN RETURN details || jsonb_build_object('stamp',stamp); END IF;
 IF confirmation<>stamp THEN RETURN jsonb_build_object('error','Daten geändert. Bitte Vorschau neu laden.'); END IF;
 INSERT INTO public.portfolio_currency_change(portfolio_id,owner_id,details) VALUES(pid,owner_key,details);
 UPDATE public.trade tr SET "accountCurrency"=to_code,"investedAmount"=i.after_amount,
 "feeEntry"=tr."feeEntry"*i.mult,"feeExit"=tr."feeExit"*i.mult,
 "quoteToAccountRate"=CASE WHEN tr."quoteCurrency"=to_code THEN 1 ELSE tr."quoteToAccountRate"*i.mult END,
 "fxSnapshotId"=NULL,"fxRateAt"=CASE WHEN tr."quoteCurrency"=to_code THEN NULL ELSE now() END,version=tr.version+1
 FROM (SELECT (j->>'id')::int AS tid,(j->>'after')::float8 AS after_amount,(j->>'factor')::float8 AS mult FROM jsonb_array_elements(items) j) i
 WHERE tr.id=i.tid AND tr."portfolioId"=pid AND tr."userId"=owner_key;
 UPDATE public.portfolio SET currency=to_code,"startCapital"=new_capital,
 "defaultFeeEntry"="defaultFeeEntry"*factor,"defaultFeeExit"="defaultFeeExit"*factor,
 "fxRates"=NULL,"fxRatesAt"=NULL WHERE id=pid AND "userId"=owner_key;
 RETURN jsonb_build_object('changed',true,'count',jsonb_array_length(items));
END $$;