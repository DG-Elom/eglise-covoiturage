-- v56 : profiles_public et profiles_contacts en lecture seule pour anon et authenticated.
-- v48 a retiré les droits de public et anon, puis donné SELECT à authenticated, sans lui retirer
-- les droits d'écriture accordés par défaut par Supabase. Ces vues sont simples (donc modifiables)
-- et tournent avec les droits de postgres : écrire par elles contournait la RLS de profiles.
-- L'app ne fait que les lire. service_role n'est pas touché. Rejouable sans effet.
revoke insert, update, delete, truncate
  on public.profiles_public, public.profiles_contacts
  from anon, authenticated;

-- Contrôle : la migration échoue si un droit d'écriture reste, ou si authenticated ne peut plus lire.
do $$
declare r text; v text;
begin
  foreach v in array array['public.profiles_public', 'public.profiles_contacts'] loop
    foreach r in array array['anon', 'authenticated'] loop
      if has_table_privilege(r, v, 'INSERT, UPDATE, DELETE, TRUNCATE') then
        raise exception 'v56 : % peut encore écrire dans %', r, v;
      end if;
    end loop;
    if not has_table_privilege('authenticated', v, 'SELECT') then
      raise exception 'v56 : authenticated ne peut plus lire %', v;
    end if;
  end loop;
end;
$$;

-- Retour arrière (rouvre la faille) :
-- grant insert, update, delete, truncate on public.profiles_public, public.profiles_contacts to authenticated;
