$ErrorActionPreference='Stop'
$containerName='supabase_db_casa-drive-rental-agency-prototype'
$sourceDatabase='btm_restore_qa_96e6ac37ebef45b1be1b673e8d91cd1a'
$qaDatabase='btm_public_retry_qa_'+[guid]::NewGuid().ToString('N')
& docker exec $containerName psql -U supabase_admin -d postgres -X -q -v ON_ERROR_STOP=1 -c "CREATE DATABASE $qaDatabase TEMPLATE $sourceDatabase OWNER postgres"
if($LASTEXITCODE -ne 0){throw 'Local-only recovery clone unavailable. Hosted DB untouched.'}
foreach($migration in @('20261014210000_pre_authorize_rental_refunds.sql','20261015090000_public_booking_retries.sql')){
 $containerPath='/tmp/'+$qaDatabase+'-'+$migration
 & docker cp (Join-Path 'supabase/migrations' $migration) ($containerName+':'+$containerPath)
 if($LASTEXITCODE -ne 0){throw 'Local migration copy failed.'}
 & docker exec $containerName psql -U postgres -d $qaDatabase -X -q -v ON_ERROR_STOP=1 -f $containerPath
 if($LASTEXITCODE -ne 0){throw 'Local migration application failed.'}
}
$vehicleId=[guid]::NewGuid().ToString();$requestKey=[guid]::NewGuid().ToString();$requestHash='c'*64
$seed="INSERT INTO public.vehicles(id,slug,brand,model,registration_number,category,transmission,fuel,seats,daily_rate,security_deposit,status) VALUES('$vehicleId','test-$vehicleId','TEST','Concurrent','$vehicleId','SUV','manual','diesel',5,300,2000,'active');"
& docker exec $containerName psql -U postgres -d $qaDatabase -X -q -v ON_ERROR_STOP=1 -c $seed
if($LASTEXITCODE -ne 0){throw 'Local concurrency fixture failed.'}
$request=@{p_vehicle_id=$vehicleId;p_pickup_at=[DateTimeOffset]::UtcNow.AddDays(10).ToString('o');p_return_at=[DateTimeOffset]::UtcNow.AddDays(13).ToString('o');p_pickup_location='agency';p_return_location='agency';p_delivery_address='';p_flight_number='';p_locale='fr';p_payment_mode='full';p_customer_name='TEST PUBLIC CONCURRENT';p_customer_phone='0600000000';p_customer_email='';p_customer_message='LOCAL TEST ONLY';p_daily_rate=300;p_delivery_fee=0;p_total_amount=900;p_required_advance=900;p_selected_options=@();p_pricing_snapshot=@{checkoutMethod='pay_later'};p_hold_expires_at=[DateTimeOffset]::UtcNow.AddMinutes(15).ToString('o')}
$payload=($request|ConvertTo-Json -Depth 5 -Compress).Replace("'","''")
$sql="BEGIN;SET LOCAL ROLE service_role;SELECT reservation_id FROM public.create_public_reservation_once('$requestKey','$requestHash','$payload'::jsonb);SELECT pg_sleep(0.5);COMMIT;"
function Start-LocalQuery([string]$statement){
 $start=[Diagnostics.ProcessStartInfo]::new();$start.FileName='docker';$start.UseShellExecute=$false;$start.CreateNoWindow=$true
 foreach($argument in @('exec','-i',$containerName,'psql','-U','postgres','-d',$qaDatabase,'-X','-q','-At','-v','ON_ERROR_STOP=1')){[void]$start.ArgumentList.Add($argument)}
 $start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true
 $process=[Diagnostics.Process]::new();$process.StartInfo=$start;[void]$process.Start()
 $stdout=$process.StandardOutput.ReadToEndAsync();$stderr=$process.StandardError.ReadToEndAsync()
 $process.StandardInput.WriteLine($statement);$process.StandardInput.Close()
 return @{Process=$process;Output=$stdout;Error=$stderr}
}
$first=Start-LocalQuery $sql;$second=Start-LocalQuery $sql
$identities=@()
foreach($job in @($first,$second)){
 $job.Process.WaitForExit();$result=$job.Output.GetAwaiter().GetResult();$errorText=$job.Error.GetAwaiter().GetResult()
 if($job.Process.ExitCode -ne 0){throw ('Local concurrent query failed: '+$errorText)}
 $identities+=@($result -split "`n"|Where-Object{$_ -match '^[0-9a-f-]{36}$'})
 $job.Process.Dispose()
}
if($identities.Count -ne 2 -or ($identities|Select-Object -Unique).Count -ne 1){throw 'Concurrent retry produced inconsistent identities.'}
$verification="SELECT (SELECT count(*) FROM public.public_booking_requests WHERE request_key='$requestKey')||':'||(SELECT count(*) FROM public.reservations WHERE id IN (SELECT reservation_id FROM public.public_booking_requests WHERE request_key='$requestKey'))||':'||(SELECT count(*) FROM public.reservation_holds WHERE reservation_id IN (SELECT reservation_id FROM public.public_booking_requests WHERE request_key='$requestKey') AND released_at IS NULL)||':'||(SELECT count(*) FROM public.payments WHERE reservation_id IN (SELECT reservation_id FROM public.public_booking_requests WHERE request_key='$requestKey'));"
$counts=& docker exec $containerName psql -U postgres -d $qaDatabase -X -At -v ON_ERROR_STOP=1 -c $verification
if($LASTEXITCODE -ne 0 -or $counts -ne '1:1:0:0'){throw 'Concurrent retry count/hold/payment check failed.'}
Write-Output "PASS two actual concurrent PostgreSQL connections: one booking, one retry identity, no active pay-later hold, no payment. Local database retained: $qaDatabase. Hosted database untouched."
