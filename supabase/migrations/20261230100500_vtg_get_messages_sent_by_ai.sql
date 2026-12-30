-- Adds sent_by_ai to vtg_get_messages so the chat can label messages written by the VTG AI Agent.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.vtg_get_messages'::regproc);
  if position('sent_by_ai' in d) = 0 then
    d := replace(d, '''forwarded'', m.forwarded,', '''forwarded'', m.forwarded, ''sent_by_ai'', m.sent_by_ai,');
    execute d;
  end if;
end $$;
