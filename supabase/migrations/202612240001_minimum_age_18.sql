-- Treviko is for adults: the Terms, Privacy policy and sign-up require users to be at least 18.
-- Ages under 18 saved under the old 13–120 rule are cleared, not the accounts, so those profiles still save.
begin;
update public.profiles set age = null where age < 18;
alter table public.profiles drop constraint if exists profiles_age_check;
alter table public.profiles add constraint profiles_age_check check (age between 18 and 120);
commit;
