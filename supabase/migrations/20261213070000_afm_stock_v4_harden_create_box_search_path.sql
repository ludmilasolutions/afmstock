-- Harden the SECURITY DEFINER box creation RPC against object shadowing.
-- All referenced objects and built-ins are schema-qualified in the routine.
alter function public.rpc_create_box(jsonb, text, boolean) set search_path = '';
