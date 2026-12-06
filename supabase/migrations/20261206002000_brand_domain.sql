-- Brand domain is aurexcapitol.com: new default support address, and the
-- stored value moves too unless an admin already set a custom one.
alter table public.system_settings
  alter column support_email set default 'support@aurexcapitol.com';

update public.system_settings
set support_email = 'support@aurexcapitol.com'
where support_email = 'support@aurexcapital.com';
