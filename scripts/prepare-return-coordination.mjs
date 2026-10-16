// Mechanical packaging only. No database/network access or migration execution.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
const version='20261016090000',name='coordinate_return_and_extensions'
const migration=readFileSync(`supabase/migrations/${version}_${name}.sql`,'utf8').replaceAll('\r\n','\n')
const source=readFileSync('supabase/migrations/20261014100000_signed_rental_extensions.sql','utf8').replaceAll('\r\n','\n')
const legacyBody=source.match(/create function public\.manage_signed_extension\([\s\S]*?as \$\$([\s\S]*?)\$\$;/i)?.[1]
if(!legacyBody)throw Error('Missing reviewed extension function')
const functions=[...migration.matchAll(/create function public\.(\w+)\([\s\S]*?as \$\$([\s\S]*?)\$\$;/gi)]
if(functions.length!==3||migration.includes('$return_migration$'))throw Error('Unexpected migration shape')
const hash=text=>createHash('sha256').update(text).digest('hex')
const checks=[
 ['function_sources_match',functions.map(([,fn,body])=>`EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='${fn}' AND encode(sha256(convert_to(replace(p.prosrc,chr(13),''),'UTF8')),'hex')='${hash(body)}')`).join(' AND ')],
 ['functions_hardened',`(SELECT count(*)=3 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('reserve_rental_return','guard_extension_after_return','guard_rental_after_return') AND p.prosecdef AND p.proconfig @> ARRAY['search_path=""'])`],
 ['table_rls_enabled',`EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass('public.rental_return_fences') AND relrowsecurity)`],
 ['role_permissions_correct',`coalesce(has_function_privilege('service_role',to_regprocedure('public.reserve_rental_return(uuid,uuid,uuid,jsonb,text)'),'EXECUTE'),false) AND NOT coalesce(has_function_privilege('anon',to_regprocedure('public.reserve_rental_return(uuid,uuid,uuid,jsonb,text)'),'EXECUTE'),true) AND NOT coalesce(has_function_privilege('authenticated',to_regprocedure('public.reserve_rental_return(uuid,uuid,uuid,jsonb,text)'),'EXECUTE'),true) AND NOT coalesce(has_table_privilege('anon',to_regclass('public.rental_return_fences'),'SELECT'),true) AND NOT coalesce(has_table_privilege('authenticated',to_regclass('public.rental_return_fences'),'SELECT'),true) AND NOT coalesce(has_table_privilege('service_role',to_regclass('public.rental_return_fences'),'INSERT,UPDATE,DELETE'),true)`],
 ['guards_enabled',`(SELECT count(*)=2 FROM pg_trigger WHERE NOT tgisinternal AND tgenabled='O' AND (tgname='signed_extensions_return_guard' AND tgrelid=to_regclass('public.signed_rental_extensions') AND tgfoid=to_regprocedure('public.guard_extension_after_return()') OR tgname='reservations_return_fence_guard' AND tgrelid=to_regclass('public.reservations') AND tgfoid=to_regprocedure('public.guard_rental_after_return()')))`],
 ['existing_extension_source_unchanged',`EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.manage_signed_extension(uuid,text,jsonb,jsonb)') AND encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')='${hash(legacyBody)}')`],
 ['migration_recorded',`EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='${version}' AND name='${name}' AND encode(sha256(convert_to(replace(statements[1],chr(13),''),'UTF8')),'hex')='${hash(migration)}')`],
]
const status='SELECT\n'+checks.map(([key,expression])=>` (${expression}) AS ${key}`).join(',\n')+';\n'
const ddl=migration.replace(/^begin;\s*/i,'').replace(/commit;\s*$/i,'')
const preflight=`DO $preflight$ BEGIN
 IF to_regclass('public.rental_return_fences') IS NOT NULL OR to_regprocedure('public.reserve_rental_return(uuid,uuid,uuid,jsonb,text)') IS NOT NULL
 OR EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='${version}') THEN RAISE EXCEPTION 'already_present_do_not_rerun_use_status'; END IF;
 IF NOT (${checks.find(x=>x[0]==='existing_extension_source_unchanged')[1]}) THEN RAISE EXCEPTION 'existing_extension_source_drift'; END IF;
 IF NOT EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version='20261015090000') THEN RAISE EXCEPTION 'booking_retry_prerequisite_missing'; END IF;
END $preflight$;`
const verify=`DO $verify$ BEGIN IF NOT (${checks.map(x=>`(${x[1]})`).join(' AND ')}) THEN RAISE EXCEPTION 'coordination_verification_failed'; END IF; END $verify$;`
const activation=`-- Run ONLY after a fresh verified Supabase backup. Target btm-location / anjrgkoysmaifbizqyhi.
-- No UPDATE/DELETE of existing business records. One transaction; no website deployment.
BEGIN;
SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='30s';
SELECT pg_advisory_xact_lock(hashtextextended('btm-return-coordination-activation',0));
${preflight}
CREATE TEMP TABLE btm_return_existing_functions ON COMMIT DROP AS SELECT p.oid,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f';
${ddl}
INSERT INTO supabase_migrations.schema_migrations(version,name,statements) VALUES('${version}','${name}',ARRAY[$return_migration$${migration}$return_migration$]);
${verify}
DO $unchanged$ BEGIN
 IF EXISTS(SELECT 1 FROM btm_return_existing_functions p WHERE pg_get_functiondef(p.oid) IS DISTINCT FROM p.definition) THEN RAISE EXCEPTION 'existing_function_changed'; END IF;
 IF EXISTS(SELECT 1 FROM public.rental_return_fences) THEN RAISE EXCEPTION 'unexpected_existing_intents'; END IF;
END $unchanged$;
COMMIT;
SELECT 'applied_and_verified' AS return_coordination_activation;
`
const output=resolve('..','output','return-coordination-activation');mkdirSync(output,{recursive:true})
writeFileSync(resolve(output,'activate.sql'),activation)
writeFileSync(resolve(output,'status.sql'),status)
writeFileSync(resolve(output,'manifest.json'),JSON.stringify({projectRef:'anjrgkoysmaifbizqyhi',projectName:'btm-location',version,migrationSha256:hash(migration),activationSha256:hash(activation),statusSha256:hash(status)},null,2)+'\n')
console.log('Prepared guarded activation and SELECT-only status SQL. No network/database access. Output: '+output)
