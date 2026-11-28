-- PostgREST never uses TRUNCATE/TRIGGER/REFERENCES, and TRUNCATE bypasses row level security.
-- Remove them from the public-facing roles; row-level policies and normal SELECT/INSERT/UPDATE/DELETE grants are untouched.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;
