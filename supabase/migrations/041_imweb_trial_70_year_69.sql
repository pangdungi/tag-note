-- 태그노트 상품: 70 체험권(3일), 69 1년권.
-- 가입만으로 7일을 주지 않는다. 70 또는 69를 결제한 이메일만 가입된다.

create or replace function public.imweb_trial_prod_no()
  returns bigint
  language sql
  immutable
as $$
  select 70::bigint;
$$;

create or replace function public.imweb_year_prod_no()
  returns bigint
  language sql
  immutable
as $$
  select 69::bigint;
$$;

create or replace function public.imweb_target_prod_no()
  returns bigint
  language sql
  immutable
as $$
  select public.imweb_year_prod_no();
$$;

create or replace function public.imweb_is_grant_prod(p_prod bigint)
  returns boolean
  language sql
  immutable
as $$
  select p_prod in (
    public.imweb_trial_prod_no(),
    public.imweb_year_prod_no()
  );
$$;

create or replace function public.imweb_extract_grant_prod_no(p_payload jsonb)
  returns bigint
  language plpgsql
  stable
  set search_path = public
as $$
declare
  v_prod bigint;
  v_top bigint;
begin
  select coalesce(
    nullif(item -> 'productInfo' ->> 'prodNo', ''),
    nullif(item ->> 'prodNo', '')
  )::bigint
  into v_prod
  from jsonb_array_elements(coalesce(p_payload -> 'sections', '[]'::jsonb)) sec,
    jsonb_array_elements(
      coalesce(sec -> 'sectionItems', sec -> 'orderSectionItems', '[]'::jsonb)
    ) item
  where public.imweb_is_grant_prod(
    coalesce(
      nullif(item -> 'productInfo' ->> 'prodNo', ''),
      nullif(item ->> 'prodNo', '')
    )::bigint
  )
  order by case
    when coalesce(
      nullif(item -> 'productInfo' ->> 'prodNo', ''),
      nullif(item ->> 'prodNo', '')
    )::bigint = public.imweb_year_prod_no() then 0
    else 1
  end
  limit 1;

  if v_prod is not null then
    return v_prod;
  end if;

  v_top := nullif(
    trim(coalesce(p_payload ->> 'prodNo', p_payload ->> 'prod_no', '')),
    ''
  )::bigint;

  if public.imweb_is_grant_prod(v_top) then
    return v_top;
  end if;

  return null;
end;
$$;

/** 1년권이 남아 있으면 날짜를 그대로 둔다. 체험 중이면 3일을 더 붙이지 않는다. 그 외에는 오늘부터 3일. */
create or replace function public.grant_trial_access_for_user(
  p_user_id uuid,
  p_email text default null
)
  returns timestamptz
  language plpgsql
  security definer
  set search_path = public, auth
as $$
declare
  v_status text;
  v_end timestamptz;
  v_until timestamptz;
begin
  if p_user_id is null then
    raise exception 'invalid user id' using errcode = '22023';
  end if;

  select s.subscription_status, s.period_end
  into v_status, v_end
  from public.user_subscriptions s
  where s.user_id = p_user_id;

  if not found then
    raise exception 'user_subscriptions not found' using errcode = 'P0002';
  end if;

  if v_end > now() and lower(coalesce(v_status, '')) = 'active' then
    update public.user_subscriptions s
    set email = lower(trim(coalesce(nullif(trim(p_email), ''), s.email)))
    where s.user_id = p_user_id;
    return v_end;
  end if;

  if v_end > now() and lower(coalesce(v_status, '')) = 'inactive' then
    update public.user_subscriptions s
    set email = lower(trim(coalesce(nullif(trim(p_email), ''), s.email)))
    where s.user_id = p_user_id;
    return v_end;
  end if;

  v_until := now() + interval '3 days';

  update public.user_subscriptions s
  set
    subscription_status = 'inactive',
    period_start = now(),
    period_end = v_until,
    email = lower(trim(coalesce(nullif(trim(p_email), ''), s.email)))
  where s.user_id = p_user_id;

  return v_until;
end;
$$;

revoke all on function public.grant_trial_access_for_user(uuid, text) from public;
grant execute on function public.grant_trial_access_for_user(uuid, text) to service_role;

create or replace function public.apply_pending_imweb_grants_for_email(p_email text)
  returns integer
  language plpgsql
  security definer
  set search_path = public, auth
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user_id uuid;
  v_row public.imweb_order_grants%rowtype;
  v_until timestamptz;
  v_count integer := 0;
begin
  if v_email = '' then
    return 0;
  end if;

  select u.id
  into v_user_id
  from auth.users u
  where lower(trim(coalesce(u.email, ''))) = v_email
  limit 1;

  if v_user_id is null then
    return 0;
  end if;

  for v_row in
    select g.*
    from public.imweb_order_grants g
    where lower(g.orderer_email) = v_email
      and g.grant_applied_at is null
      and coalesce(g.grant_status, 'pending') = 'pending'
      and public.imweb_is_grant_prod(g.prod_no)
    order by g.created_at asc, g.order_no asc
    for update of g
  loop
    if v_row.prod_no = public.imweb_year_prod_no() then
      v_until := public.grant_one_year_access_for_user(v_user_id, v_email);
    else
      v_until := public.grant_trial_access_for_user(v_user_id, v_email);
    end if;

    update public.imweb_order_grants g
    set
      grant_applied_at = now(),
      user_id = v_user_id,
      access_until_after = v_until,
      grant_status = 'applied',
      ignore_reason = null
    where g.order_no = v_row.order_no;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.apply_pending_imweb_grants_for_email(text) from public;
grant execute on function public.apply_pending_imweb_grants_for_email(text) to service_role;

create or replace function public.process_imweb_order_webhook(p_payload jsonb)
  returns jsonb
  language plpgsql
  security definer
  set search_path = public, auth
as $$
declare
  v_order_no bigint;
  v_email text;
  v_site_code text;
  v_event_type text;
  v_matched_prod bigint;
  v_prod_ok boolean := false;
  v_user_id uuid;
  v_until timestamptz;
  v_existing public.imweb_order_grants%rowtype;
begin
  v_order_no := nullif(trim(coalesce(p_payload ->> 'orderNo', '')), '')::bigint;
  v_email := lower(trim(coalesce(
    nullif(p_payload ->> 'ordererEmail', ''),
    nullif(p_payload ->> 'memberUid', ''),
    ''
  )));
  v_site_code := nullif(trim(coalesce(p_payload ->> 'siteCode', '')), '');
  v_event_type := nullif(trim(coalesce(
    p_payload ->> 'event_type',
    p_payload ->> 'eventType',
    ''
  )), '');

  if v_order_no is null or v_email = '' or v_email !~ '@' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_payload');
  end if;

  v_matched_prod := public.imweb_extract_grant_prod_no(p_payload);
  v_prod_ok := v_matched_prod is not null;

  select g.*
  into v_existing
  from public.imweb_order_grants g
  where g.order_no = v_order_no;

  if found and v_existing.grant_applied_at is not null then
    return jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'order_no', v_order_no,
      'prod_no', v_existing.prod_no,
      'access_until', v_existing.access_until_after
    );
  end if;

  insert into public.imweb_order_grants (
    order_no,
    orderer_email,
    prod_no,
    site_code,
    event_type,
    raw_payload,
    grant_status,
    ignore_reason
  )
  values (
    v_order_no,
    v_email,
    coalesce(v_matched_prod, 0),
    v_site_code,
    v_event_type,
    p_payload,
    case when not v_prod_ok then 'ignored' else 'pending' end,
    case when not v_prod_ok then 'not_target_product' else null end
  )
  on conflict (order_no) do update
  set
    orderer_email = excluded.orderer_email,
    prod_no = excluded.prod_no,
    site_code = coalesce(excluded.site_code, public.imweb_order_grants.site_code),
    event_type = coalesce(excluded.event_type, public.imweb_order_grants.event_type),
    raw_payload = excluded.raw_payload,
    grant_status = excluded.grant_status,
    ignore_reason = excluded.ignore_reason
  where public.imweb_order_grants.grant_applied_at is null;

  if not v_prod_ok then
    return jsonb_build_object(
      'ok', true,
      'ignored', true,
      'reason', 'not_target_product',
      'order_no', v_order_no,
      'logged', true
    );
  end if;

  select u.id
  into v_user_id
  from auth.users u
  where lower(trim(coalesce(u.email, ''))) = v_email
  limit 1;

  if v_user_id is not null then
    if v_matched_prod = public.imweb_year_prod_no() then
      v_until := public.grant_one_year_access_for_user(v_user_id, v_email);
    else
      v_until := public.grant_trial_access_for_user(v_user_id, v_email);
    end if;

    update public.imweb_order_grants g
    set
      grant_applied_at = now(),
      user_id = v_user_id,
      access_until_after = v_until,
      grant_status = 'applied',
      ignore_reason = null
    where g.order_no = v_order_no;

    return jsonb_build_object(
      'ok', true,
      'applied', true,
      'order_no', v_order_no,
      'prod_no', v_matched_prod,
      'user_id', v_user_id,
      'access_until', v_until
    );
  end if;

  update public.imweb_order_grants g
  set grant_status = 'pending'
  where g.order_no = v_order_no;

  return jsonb_build_object(
    'ok', true,
    'pending', true,
    'order_no', v_order_no,
    'prod_no', v_matched_prod,
    'email', v_email
  );
end;
$$;

revoke all on function public.process_imweb_order_webhook(jsonb) from public;
grant execute on function public.process_imweb_order_webhook(jsonb) to service_role;

create or replace function public.reject_signup_without_imweb_purchase()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(new.email, '')));
  v_found boolean;
begin
  if v_email = '' or v_email !~ '@' then
    raise exception '체험권 또는 1년권을 결제한 이메일만 가입할 수 있습니다.';
  end if;

  select exists (
    select 1
    from public.imweb_order_grants g
    where lower(g.orderer_email) = v_email
      and public.imweb_is_grant_prod(g.prod_no)
      and g.grant_applied_at is null
      and coalesce(g.grant_status, 'pending') = 'pending'
  )
  into v_found;

  if not v_found then
    raise exception '체험권 또는 1년권을 결제한 이메일만 가입할 수 있습니다.';
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_require_imweb_purchase on auth.users;
create trigger on_auth_user_require_imweb_purchase
  before insert on auth.users
  for each row
  execute function public.reject_signup_without_imweb_purchase();

create or replace function public.handle_new_user_subscription()
  returns trigger
  language plpgsql
  security definer
  set search_path = public, auth
as $$
declare
  v_applied integer;
begin
  insert into public.user_subscriptions (
    user_id,
    email,
    subscription_status,
    period_start,
    period_end
  )
  values (
    new.id,
    lower(trim(coalesce(new.email, ''))),
    'inactive',
    coalesce(new.created_at, now()),
    coalesce(new.created_at, now())
  )
  on conflict (user_id) do nothing;

  v_applied := public.apply_pending_imweb_grants_for_email(
    lower(trim(coalesce(new.email, '')))
  );

  if coalesce(v_applied, 0) < 1 then
    raise exception '체험권 또는 1년권을 결제한 이메일만 가입할 수 있습니다.';
  end if;

  return new;
end;
$$;
