-- Test only. Synthetic fixture and all operations are rolled back inside a subtransaction.
DO $test$
DECLARE
 u uuid:='f0000000-0000-4000-8000-000020261224';
 root text:='users/f0000000-0000-4000-8000-000020261224';
 b numeric; start_bal numeric:=100000; price numeric; h jsonb; result jsonb; session jsonb; t text; old_q jsonb; n int; cfg jsonb; prices jsonb;
BEGIN
 IF EXISTS(SELECT 1 FROM auth.users WHERE id=u) OR EXISTS(SELECT 1 FROM public.academic_documents WHERE path LIKE root||'/%') THEN RAISE EXCEPTION 'Synthetic test ID already exists; no changes made'; END IF;
 BEGIN
  INSERT INTO auth.users(id,email,raw_app_meta_data,raw_user_meta_data) VALUES(u,'zainnet-payment-test@example.invalid','{"academic_role":"reseller"}','{}');
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','email','zainnet-payment-test@example.invalid','app_metadata',jsonb_build_object('academic_role','reseller'))::text,true);
  PERFORM public.academic_put(root||'/data/wallet',jsonb_build_object('balance',start_bal));
  PERFORM public.academic_put(root||'/data/quotas','{}');
  PERFORM public.academic_put(root||'/data/reseller_trials','{}');
  -- No free claim, no loyalty claim, and no no-charge completion.
  BEGIN PERFORM public.academic_claim_trial('art-7','synthetic-device'); RAISE EXCEPTION 'TEST_FAIL trial allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.academic_claim_reward('art-7'); RAISE EXCEPTION 'TEST_FAIL reward allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  session:=jsonb_build_object('id','zain-test-unpaid','userId',u,'toolId','art-7','toolTitle','Synthetic test');
  BEGIN
   PERFORM public.academic_complete_session(session,'no quota test');
   RAISE EXCEPTION 'TEST_FAIL no-payment session allowed';
  EXCEPTION WHEN raise_exception THEN
   IF SQLERRM NOT LIKE 'Kuota tidak tersedia.%' THEN RAISE; END IF;
  END;
  SELECT payload INTO prices FROM public.academic_documents WHERE path='settings/prices';
  SELECT payload INTO cfg FROM public.academic_documents WHERE path='settings/roles_config';
  SELECT round(coalesce((prices->'itemPrices'->>'art-7')::numeric,c.price)*(100-greatest(0,least(100,coalesce((cfg->>'resellerDiscountPercentage')::numeric,50))))/100) INTO price FROM public.academic_catalog c WHERE c.tool_id='art-7';
  IF price IS NULL OR price<=0 THEN RAISE EXCEPTION 'TEST_FAIL no valid Link7 price'; END IF;
  h:=public.academic_link7_hold(price);
  IF (h->>'balance')::numeric<>start_bal-price THEN RAISE EXCEPTION 'TEST_FAIL hold debit'; END IF;
  session:=jsonb_build_object('id','zain-test-paid-link7','userId',u,'toolId','art-7','toolTitle','Synthetic test');
  result:=public.academic_link7_finish((h->>'id')::uuid, session, 'synthetic test');
  IF (result->>'balance')::numeric<>start_bal-price THEN RAISE EXCEPTION 'TEST_FAIL final balance'; END IF;
  result:=public.academic_link7_finish((h->>'id')::uuid, session, 'idempotent retry');
  IF (result->>'balance')::numeric<>start_bal-price THEN RAISE EXCEPTION 'TEST_FAIL duplicate charge'; END IF;
  -- Already-purchased quotas are consumed once, not charged again.
  PERFORM public.academic_put(root||'/data/quotas','{"art-7":1}');
  session:=jsonb_build_object('id','zain-test-prepaid','userId',u,'toolId','art-7','toolTitle','Synthetic prepaid quota');
  result:=public.academic_complete_session(session,'prepaid test');
  IF coalesce((result->'quotas'->>'art-7')::int,-1)<>0 THEN RAISE EXCEPTION 'TEST_FAIL prepaid quota'; END IF;
  result:=public.academic_complete_session(session,'retry prepaid');
  IF coalesce((result->>'duplicate')::bool,false)<>true THEN RAISE EXCEPTION 'TEST_FAIL prepaid duplicate'; END IF;
  SELECT (payload->>'balance')::numeric INTO b FROM public.academic_documents WHERE path=root||'/data/wallet';
  IF b<>start_bal-price THEN RAISE EXCEPTION 'TEST_FAIL prepaid charged again'; END IF;
  -- All seven shared tools must permit a positive paid hold, no legacy trial block.
  FOR t IN SELECT unnest(ARRAY['num-2','num-3','foto-1','label-103','gabung-1','split-3','plag-2']) LOOP
   SELECT round(coalesce((prices->'itemPrices'->>t)::numeric,c.price)*(100-greatest(0,least(100,coalesce((cfg->>'resellerDiscountPercentage')::numeric,50))))/100) INTO price FROM public.academic_catalog c WHERE c.tool_id=t;
   IF price IS NULL OR price<=0 THEN RAISE EXCEPTION 'TEST_FAIL invalid price on %',t; END IF;
   SELECT (payload->>'balance')::numeric INTO b FROM public.academic_documents WHERE path=root||'/data/wallet';
   h:=public.academic_tool_hold(t,price);
   IF (h->>'balance')::numeric<>b-price THEN RAISE EXCEPTION 'TEST_FAIL paid hold on %',t; END IF;
   PERFORM public.academic_tool_cancel((h->>'id')::uuid);
   IF (SELECT (payload->>'balance')::numeric FROM public.academic_documents WHERE path=root||'/data/wallet')<>b THEN RAISE EXCEPTION 'TEST_FAIL refund on %',t; END IF;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZZ001',MESSAGE='ROLLBACK_SYNTHETIC_TEST_OK';
 EXCEPTION WHEN SQLSTATE 'ZZ001' THEN
  IF SQLERRM<>'ROLLBACK_SYNTHETIC_TEST_OK' THEN RAISE; END IF;
 END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id=u) OR EXISTS(SELECT 1 FROM public.academic_documents WHERE path LIKE root||'/%') OR EXISTS(SELECT 1 FROM public.academic_link7_holds WHERE user_id=u) OR EXISTS(SELECT 1 FROM public.academic_tool_holds WHERE user_id=u) OR EXISTS(SELECT 1 FROM public.academic_completions WHERE user_id=u) THEN RAISE EXCEPTION 'Synthetic rollback verification failed'; END IF;
END
$test$;
SELECT 'PASS: trial/reward rejection, unpaid rejection, paid Link7 debit and idempotency, prepaid quota, all 7 shared paid holds/refunds, synthetic rollback' AS result;
