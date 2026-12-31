-- Community private messaging foundation.
-- Stores only public device keys and encrypted message payloads.
-- The client must encrypt/decrypt before data reaches this API.

begin;

create table if not exists public.community_dm_conversations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.community_dm_members (
  conversation_id uuid not null references public.community_dm_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create index if not exists community_dm_members_user_idx
  on public.community_dm_members (user_id, conversation_id);

create table if not exists public.community_dm_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_name text not null default 'Android device'
    check (char_length(btrim(device_name)) between 1 and 60),
  registration_id integer not null check (registration_id between 1 and 16380),
  identity_key text not null check (char_length(identity_key) between 20 and 512),
  signed_prekey_id integer not null check (signed_prekey_id > 0),
  signed_prekey text not null check (char_length(signed_prekey) between 20 and 512),
  signed_prekey_signature text not null check (char_length(signed_prekey_signature) between 20 and 512),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_dm_devices_user_idx
  on public.community_dm_devices (user_id);

create table if not exists public.community_dm_one_time_prekeys (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.community_dm_devices(id) on delete cascade,
  key_id integer not null check (key_id > 0),
  public_key text not null check (char_length(public_key) between 20 and 512),
  created_at timestamptz not null default now(),
  unique (device_id, key_id)
);

create index if not exists community_dm_prekeys_device_idx
  on public.community_dm_one_time_prekeys (device_id, created_at);

create table if not exists public.community_dm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.community_dm_conversations(id) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  sender_device_id uuid not null references public.community_dm_devices(id) on delete restrict,
  ciphertext text not null check (char_length(ciphertext) between 1 and 32768),
  created_at timestamptz not null default now()
);

create index if not exists community_dm_messages_conversation_idx
  on public.community_dm_messages (conversation_id, created_at desc);

-- SECURITY DEFINER helpers avoid recursive RLS checks between conversations and members.
create or replace function public.is_community_dm_member(target_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.community_dm_members m
    where m.conversation_id = target_conversation_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_community_dm_creator(target_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.community_dm_conversations c
    where c.id = target_conversation_id
      and c.created_by = (select auth.uid())
  );
$$;

revoke all on function public.is_community_dm_member(uuid) from public;
revoke all on function public.is_community_dm_creator(uuid) from public;
grant execute on function public.is_community_dm_member(uuid) to authenticated;
grant execute on function public.is_community_dm_creator(uuid) to authenticated;

alter table public.community_dm_conversations enable row level security;
alter table public.community_dm_members enable row level security;
alter table public.community_dm_devices enable row level security;
alter table public.community_dm_one_time_prekeys enable row level security;
alter table public.community_dm_messages enable row level security;

create policy "DM members can read their conversations"
  on public.community_dm_conversations for select to authenticated
  using (public.is_community_dm_member(id));

create policy "Authenticated users create conversations"
  on public.community_dm_conversations for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "DM members can read membership"
  on public.community_dm_members for select to authenticated
  using (public.is_community_dm_member(conversation_id));

create policy "Conversation creators add members"
  on public.community_dm_members for insert to authenticated
  with check (public.is_community_dm_creator(conversation_id));

create policy "Members can leave conversations"
  on public.community_dm_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_community_dm_creator(conversation_id));

-- Identity keys and prekeys are public-key material, never private keys.
create policy "Authenticated users can discover public device keys"
  on public.community_dm_devices for select to authenticated
  using (true);

create policy "Users register their own devices"
  on public.community_dm_devices for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users update their own devices"
  on public.community_dm_devices for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users remove their own devices"
  on public.community_dm_devices for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Conversation members can read available prekeys"
  on public.community_dm_one_time_prekeys for select to authenticated
  using (
    exists (
      select 1
      from public.community_dm_devices d
      join public.community_dm_members m on m.user_id = d.user_id
      where d.id = device_id
        and m.user_id = (select auth.uid())
    )
  );

create policy "Users publish prekeys for their own devices"
  on public.community_dm_one_time_prekeys for insert to authenticated
  with check (
    exists (
      select 1 from public.community_dm_devices d
      where d.id = device_id and d.user_id = (select auth.uid())
    )
  );

create policy "Conversation members read encrypted messages"
  on public.community_dm_messages for select to authenticated
  using (public.is_community_dm_member(conversation_id));

create policy "Members send ciphertext from their own device"
  on public.community_dm_messages for insert to authenticated
  with check (
    sender_user_id = (select auth.uid())
    and public.is_community_dm_member(conversation_id)
    and exists (
      select 1 from public.community_dm_devices d
      where d.id = sender_device_id
        and d.user_id = (select auth.uid())
    )
  );

-- Atomically consume one one-time prekey for a device in a conversation.
create or replace function public.claim_community_dm_prekey(
  target_conversation_id uuid,
  target_device_id uuid
)
returns table (key_id integer, public_key text)
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed public.community_dm_one_time_prekeys%rowtype;
  target_user_id uuid;
begin
  if auth.uid() is null
     or not public.is_community_dm_member(target_conversation_id) then
    raise exception 'not_a_conversation_member' using errcode = '42501';
  end if;

  select d.user_id into target_user_id
  from public.community_dm_devices d
  join public.community_dm_members m
    on m.user_id = d.user_id
   and m.conversation_id = target_conversation_id
  where d.id = target_device_id;

  if target_user_id is null then
    raise exception 'device_not_in_conversation' using errcode = '42501';
  end if;

  delete from public.community_dm_one_time_prekeys p
  where p.id = (
    select p2.id
    from public.community_dm_one_time_prekeys p2
    where p2.device_id = target_device_id
    order by p2.created_at
    limit 1
    for update skip locked
  )
  returning p.* into claimed;

  if claimed.id is not null then
    return query select claimed.key_id, claimed.public_key;
  end if;
end;
$$;

revoke all on function public.claim_community_dm_prekey(uuid, uuid) from public;
grant execute on function public.claim_community_dm_prekey(uuid, uuid) to authenticated;

grant select, insert on public.community_dm_conversations to authenticated;
grant select, insert, delete on public.community_dm_members to authenticated;
grant select, insert, update, delete on public.community_dm_devices to authenticated;
grant select, insert on public.community_dm_one_time_prekeys to authenticated;
grant select, insert on public.community_dm_messages to authenticated;

commit;
