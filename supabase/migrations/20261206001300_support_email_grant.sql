-- B8: the support page shows the published support address to signed-in
-- investors. It is public contact information, like the risk terms version.
grant select (support_email) on public.system_settings to anon, authenticated;
