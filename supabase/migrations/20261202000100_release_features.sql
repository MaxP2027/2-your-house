-- AI-assisted migration. Supabase policies scope each object to its owner and the participants of the record it belongs to.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('visit-photos','visit-photos',false,5242880,array['image/jpeg','image/png','image/webp']),
       ('technician-licenses','technician-licenses',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
alter table public.service_requests add column photo_path text;
alter table public.messages add column photo_path text;
alter table public.technician_profiles add column credential_status text not null default 'unverified';
create table public.license_submissions (
 technician_id uuid primary key references public.technician_profiles(id) on delete cascade,
 photo_path text not null, submitted_at timestamptz not null default now()
);
create table public.user_updates (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 request_id uuid references public.service_requests(id) on delete cascade,
 conversation_id uuid references public.conversations(id) on delete cascade,
 check (num_nonnulls(request_id,conversation_id)=1)
);
create index user_updates_recipient on public.user_updates(user_id);
alter table public.user_updates enable row level security;
alter table public.license_submissions enable row level security;
revoke all on public.user_updates,public.license_submissions from public,anon,authenticated;
create policy "Members stage their own image" on storage.objects for insert to authenticated
with check (bucket_id in ('visit-photos','technician-licenses') and (select public.current_user_is_confirmed())
 and split_part(name,'/',1)=(select auth.uid())::text and name ~ '^[a-f0-9-]+/[a-f0-9-]+[.](jpg|png|webp)$');
create policy "Visit participants view shared images" on storage.objects for select to authenticated using
(bucket_id='visit-photos' and (select public.current_user_is_confirmed()) and
 (exists(select 1 from public.service_requests r where r.photo_path=storage.objects.name)
 or exists(select 1 from public.messages m where m.photo_path=storage.objects.name)));
create policy "License images visible to owner and designated reviewer" on storage.objects for select to authenticated using
(bucket_id='technician-licenses' and (select public.current_user_is_confirmed())
 and (split_part(name,'/',1)=(select auth.uid())::text or (select auth.jwt())->'app_metadata'->>'credential_reviewer'='true'));
create or replace function public.marketplace_mutate(payload jsonb) returns jsonb language plpgsql
security definer set search_path='' as $$
declare
 actor public.profiles := public.marketplace_actor();
 operation text := payload->>'action';
 slot public.availability_slots;
 req public.service_requests;
 conv public.conversations;
 slot_uuid uuid;
 target uuid;
 start_time timestamptz;
 end_time timestamptz;
 new_status text;
 text_value text;
 lat numeric;
 lng numeric;
begin
 if payload is null or jsonb_typeof(payload)<>'object' then raise exception 'Invalid request' using errcode='22023'; end if;
 if operation in ('request','message','submitLicense') and (payload ? 'photo_path' or operation='submitLicense') then
   if split_part(payload->>'photo_path','/',1) is distinct from actor.id::text or not exists(
      select 1 from storage.objects where name=payload->>'photo_path' and bucket_id=case when operation='submitLicense' then 'technician-licenses' else 'visit-photos' end)
   then raise exception 'Upload unavailable' using errcode='22023'; end if;
 end if;
 if operation='readUpdates' then
   delete from public.user_updates where user_id=actor.id and id in (select value::uuid from jsonb_array_elements_text(payload->'ids'));
   return jsonb_build_object('ok',true);
 elsif operation='submitLicense' then
   if actor.role<>'technician' or not exists(select 1 from public.technician_profiles where id=actor.id) then
     raise exception 'Publish your technician profile first' using errcode='22023'; end if;
   insert into public.license_submissions(technician_id,photo_path) values(actor.id,payload->>'photo_path')
     on conflict(technician_id) do update set photo_path=excluded.photo_path,submitted_at=now();
   update public.technician_profiles set credential_status='pending' where id=actor.id;
   return jsonb_build_object('ok',true);
 elsif operation='reviewLicense' then
   target := (payload->>'technician_id')::uuid;
   if (auth.jwt()->'app_metadata'->>'credential_reviewer') is distinct from 'true' or target=actor.id then
     raise exception 'Reviewer required' using errcode='42501'; end if;
   if payload->>'decision' not in ('approved','rejected') or payload->>'decision' is null then raise exception 'Invalid decision' using errcode='22023'; end if;
   perform 1 from public.license_submissions where technician_id=target and photo_path=payload->>'submission_path' for update;
   if not found then raise exception 'Submission changed' using errcode='23505'; end if;
   update public.technician_profiles set credential_status=payload->>'decision' where id=target and credential_status='pending';
   if not found then raise exception 'Submission changed' using errcode='23505'; end if;
   return jsonb_build_object('ok',true);
 end if;
 if operation='saveProfile' then
   if actor.role<>'technician' then raise exception 'Technician account required' using errcode='42501'; end if;
   if coalesce(char_length(btrim(payload->>'display_name')),0) not between 1 and 100
    or coalesce(char_length(btrim(payload->>'city')),0) not between 1 and 100
    or coalesce(char_length(btrim(payload->>'services')),0) not between 1 and 500
    or char_length(coalesce(payload->>'bio',''))>1000
    or jsonb_typeof(payload->'accepting_requests') is distinct from 'boolean' then
     raise exception 'Invalid profile' using errcode='22023';
   end if;
   insert into public.technician_profiles(id,display_name,city,bio,services,accepting_requests)
   values(actor.id,btrim(payload->>'display_name'),btrim(payload->>'city'),coalesce(payload->>'bio',''),btrim(payload->>'services'),(payload->>'accepting_requests')::boolean)
   on conflict(id) do update set display_name=excluded.display_name,city=excluded.city,bio=excluded.bio,
    services=excluded.services,accepting_requests=excluded.accepting_requests;
 elsif operation='addSlot' then
   if actor.role<>'technician' then raise exception 'Technician account required' using errcode='42501'; end if;
   if not exists(select 1 from public.technician_profiles where id=actor.id) then
     raise exception 'Publish your technician profile first' using errcode='22023';
   end if;
   start_time := (payload->>'starts_at')::timestamptz;
   end_time := (payload->>'ends_at')::timestamptz;
   if start_time is null or end_time is null or start_time<=now() or end_time<=start_time or end_time>start_time+interval '8 hours'
    or start_time>now()+interval '1 year' then raise exception 'Invalid appointment times' using errcode='22023'; end if;
   insert into public.availability_slots(technician_id,starts_at,ends_at) values(actor.id,start_time,end_time);
 elsif operation='removeSlot' then
   select * into slot from public.availability_slots where id=(payload->>'slot_id')::uuid for update;
   if not found or actor.role<>'technician' or slot.technician_id<>actor.id then raise exception 'Slot unavailable' using errcode='42501'; end if;
   if exists(select 1 from public.service_requests where slot_id=slot.id and status in ('pending','accepted')) then
     raise exception 'Reserved slots cannot be removed' using errcode='23505'; end if;
   update public.availability_slots set active=false where id=slot.id;
 elsif operation='request' then
   if actor.role<>'customer' then raise exception 'Customer account required' using errcode='42501'; end if;
   text_value := btrim(payload->>'description');
   lat := (payload->>'latitude')::numeric; lng := (payload->>'longitude')::numeric;
   if coalesce(char_length(text_value),0) not between 10 and 2000
    or coalesce(char_length(btrim(payload->>'address')),0) not between 5 and 300
    or lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'Invalid service request' using errcode='22023'; end if;
   select * into slot from public.availability_slots where id=(payload->>'slot_id')::uuid for update;
   if not found or not slot.active or slot.starts_at<=now() then raise exception 'Slot unavailable' using errcode='23505'; end if;
   -- Lock the listing as well so disabling new requests has an atomic boundary.
   perform 1 from public.technician_profiles where id=slot.technician_id and accepting_requests for share;
   if not found then raise exception 'Technician unavailable' using errcode='23505'; end if;
   insert into public.service_requests(customer_id,technician_id,slot_id,description,photo_path,approx_lat,approx_lng)
    values(actor.id,slot.technician_id,slot.id,text_value,payload->>'photo_path',round(lat,2),round(lng,2)) returning id into target;
   insert into public.user_updates(user_id,request_id) values(slot.technician_id,target);
   insert into public.request_locations(request_id,address,latitude,longitude)
    values(target,btrim(payload->>'address'),lat,lng);
   insert into public.conversations(customer_id,technician_id) values(actor.id,slot.technician_id)
    on conflict(customer_id,technician_id) do nothing;
 elsif operation='requestAction' then
   select slot_id into slot_uuid from public.service_requests where id=(payload->>'request_id')::uuid
     and (customer_id=actor.id or technician_id=actor.id);
   if not found then raise exception 'Request unavailable' using errcode='42501'; end if;
   -- Every state transition locks slot first, matching the reservation lock order.
   select * into slot from public.availability_slots where id=slot_uuid for update;
   select * into req from public.service_requests where id=(payload->>'request_id')::uuid for update;
   new_status := payload->>'status';
   if new_status in ('accepted','declined') and req.technician_id=actor.id and actor.role='technician' and req.status='pending' then
     if new_status='accepted' and slot.starts_at<=now() then raise exception 'Appointment is in the past' using errcode='23505'; end if;
   elsif new_status='cancelled' and ((req.customer_id=actor.id and req.status in ('pending','accepted')) or (req.technician_id=actor.id and req.status='accepted')) then
     null;
   elsif new_status='completed' and req.technician_id=actor.id and actor.role='technician' and req.status='accepted' and slot.starts_at<=now() then
     null;
   else raise exception 'Request state cannot be changed' using errcode='23505';
   end if;
   insert into public.user_updates(user_id,request_id) values(case when actor.id=req.customer_id then req.technician_id else req.customer_id end,req.id);
   update public.service_requests set status=new_status,updated_at=now() where id=req.id;
 elsif operation='conversation' then
   if actor.role<>'customer' then raise exception 'Customer account required' using errcode='42501'; end if;
   target := (payload->>'technician_id')::uuid;
   if not exists(select 1 from public.technician_profiles where id=target and accepting_requests) then
     raise exception 'Technician unavailable' using errcode='22023'; end if;
   insert into public.conversations(customer_id,technician_id) values(actor.id,target)
    on conflict(customer_id,technician_id) do nothing;
 elsif operation='message' then
   text_value := btrim(payload->>'body');
   if coalesce(char_length(text_value),0) not between 1 and 2000 then raise exception 'Invalid message' using errcode='22023'; end if;
   -- Global per-sender lock makes the message limit consistent across conversations.
   perform 1 from public.profiles where id=actor.id for update;
   select * into conv from public.conversations where id=(payload->>'conversation_id')::uuid
    and (customer_id=actor.id or technician_id=actor.id);
   if not found then raise exception 'Conversation unavailable' using errcode='42501'; end if;
   if (select count(*) from public.messages where sender_id=actor.id and created_at>now()-interval '1 minute')>=30 then
     raise exception 'Message rate limit reached' using errcode='P0429'; end if;
   insert into public.messages(conversation_id,sender_id,body,photo_path) values(conv.id,actor.id,text_value,payload->>'photo_path');
   insert into public.user_updates(user_id,conversation_id) values(case when actor.id=conv.customer_id then conv.technician_id else conv.customer_id end,conv.id);
 else raise exception 'Unknown action' using errcode='22023';
 end if;
 return jsonb_build_object('ok',true);
end;
$$;

create or replace function public.marketplace_snapshot() returns jsonb language plpgsql
security definer set search_path='' as $$
declare actor public.profiles := public.marketplace_actor(); result jsonb;
begin
 select jsonb_build_object(
  'updates',coalesce((select jsonb_agg(to_jsonb(u)-'user_id') from public.user_updates u where user_id=actor.id),'[]'::jsonb),
  'licenses',coalesce((select jsonb_agg(jsonb_build_object('technician_id',l.technician_id,'name',t.display_name,'photo_path',l.photo_path,'status',t.credential_status))
  from public.license_submissions l join public.technician_profiles t on t.id=l.technician_id
  where l.technician_id=actor.id or (auth.jwt()->'app_metadata'->>'credential_reviewer'='true' and t.credential_status='pending')),'[]'::jsonb),
  'role',actor.role,'userId',actor.id,
  'technicians',coalesce((select jsonb_agg(to_jsonb(t) order by t.display_name,t.id) from public.technician_profiles t),'[]'::jsonb),
  'ownTechnician',(select to_jsonb(t) from public.technician_profiles t where t.id=actor.id),
  'slots',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'technician_id',s.technician_id,'starts_at',s.starts_at,'ends_at',s.ends_at) order by s.starts_at,s.id)
    from public.availability_slots s join public.technician_profiles t on t.id=s.technician_id
    where s.active and s.starts_at>now() and (s.technician_id=actor.id or
      (t.accepting_requests and not exists(select 1 from public.service_requests r where r.slot_id=s.id and r.status in ('pending','accepted'))))),'[]'::jsonb),
  'requests',coalesce((select jsonb_agg(
    jsonb_build_object('id',r.id,'customer_id',r.customer_id,'technician_id',r.technician_id,'slot_id',r.slot_id,'description',r.description,'photo_path',r.photo_path,
    'status',r.status,'approx_lat',r.approx_lat,'approx_lng',r.approx_lng,'starts_at',s.starts_at,'ends_at',s.ends_at,
    'customer_name',p.full_name,'technician_name',t.display_name)
    || case when r.customer_id=actor.id or r.status in ('accepted','completed') then
      jsonb_build_object('address',l.address,'latitude',l.latitude,'longitude',l.longitude) else '{}'::jsonb end
    order by s.starts_at,r.id)
    from public.service_requests r join public.availability_slots s on s.id=r.slot_id
    join public.profiles p on p.id=r.customer_id join public.technician_profiles t on t.id=r.technician_id
    join public.request_locations l on l.request_id=r.id
    where r.customer_id=actor.id or r.technician_id=actor.id),'[]'::jsonb),
  'conversations',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'customer_id',c.customer_id,'technician_id',c.technician_id,
    'customer_name',p.full_name,'technician_name',t.display_name) order by c.created_at,c.id)
    from public.conversations c join public.profiles p on p.id=c.customer_id join public.technician_profiles t on t.id=c.technician_id
    where c.customer_id=actor.id or c.technician_id=actor.id),'[]'::jsonb),
  'messages',coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at,m.id)
    from public.messages m join public.conversations c on c.id=m.conversation_id
    where c.customer_id=actor.id or c.technician_id=actor.id),'[]'::jsonb)
 ) into result;
 return result;
end;
$$;

