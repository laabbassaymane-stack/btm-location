$ErrorActionPreference='Stop'
$containerName='supabase_db_casa-drive-rental-agency-prototype'
$available=docker ps --filter "name=$containerName" --format '{{.Names}}'
if($LASTEXITCODE -ne 0 -or $available -notcontains $containerName){throw 'Start the local Supabase Docker database first.'}
$qaDatabase='btm_workflow_qa_'+[guid]::NewGuid().ToString('N')
# A brand-new database only. Existing local and hosted databases stay untouched.
docker exec $containerName psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -c "create database $qaDatabase"
if($LASTEXITCODE -ne 0){throw 'Could not create isolated test database.'}
Write-Output "Isolated test database: $qaDatabase (retained for inspection)"
$bootstrap=@'
create schema extensions; create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid$$;
create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role'))$$;
grant usage on schema public,auth,extensions to anon,authenticated,service_role;
'@
$bootstrap | docker exec -i $containerName psql -U postgres -d $qaDatabase -X -q -v ON_ERROR_STOP=1
if($LASTEXITCODE -ne 0){throw 'Isolated auth schema failed.'}
foreach($migration in (Get-ChildItem -LiteralPath 'supabase/migrations' -Filter '*.sql' | Sort-Object Name)){
 Get-Content -LiteralPath $migration.FullName -Raw | docker exec -i $containerName psql -U postgres -d $qaDatabase -X -q -v ON_ERROR_STOP=1
 if($LASTEXITCODE -ne 0){throw "Migration failed: $($migration.Name)"}
}
$assertions=0
foreach($suite in (Get-ChildItem -LiteralPath 'supabase/tests' -Filter '*.sql' | Sort-Object Name)){
 $result=Get-Content -LiteralPath $suite.FullName -Raw | docker exec -i $containerName psql -U postgres -d $qaDatabase -X -q -A -t -v ON_ERROR_STOP=1
 if($LASTEXITCODE -ne 0){throw "SQL suite failed: $($suite.Name)"}
 $failures=@($result | Where-Object {$_ -match '^not ok|Looks like you|Failed test'})
 if($failures.Count){$result | Write-Output;throw "Assertion failed: $($suite.Name)"}
 $count=@($result | Where-Object {$_ -match '^ok \d+'}).Count
 $assertions+=$count
 Write-Output "PASS $($suite.Name): $count assertions"
}
Write-Output "PASS $assertions SQL assertions with every repository migration on isolated PostgreSQL."
