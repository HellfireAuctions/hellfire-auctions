# Runs every test file and the production build. Never touches a real database (DATABASE_URL points nowhere).
$env:DATABASE_URL = 'postgresql://x:y@127.0.0.1:1/none'
Remove-Item Env:NEON_DATABASE_URL -ErrorAction SilentlyContinue
Set-Location C:\hellfire-auctions
$pass = 0; $fail = @()
foreach ($t in Get-ChildItem tests -Filter *.test.mjs | Sort-Object Name) {
  $p = Start-Process node -ArgumentList $t.FullName -NoNewWindow -Wait -PassThru -RedirectStandardOutput "$env:TEMP\t-out.txt" -RedirectStandardError "$env:TEMP\t-err.txt"
  if ($p.ExitCode -eq 0) { $pass++ } else { $fail += $t.Name; "---- FAIL $($t.Name)"; Get-Content "$env:TEMP\t-err.txt" -Tail 15; Get-Content "$env:TEMP\t-out.txt" -Tail 5 }
}
"unit tests passed: $pass  failed: $($fail.Count) $($fail -join ', ')"
$p = Start-Process node -ArgumentList 'tests/cards/run.cjs' -NoNewWindow -Wait -PassThru -RedirectStandardOutput "$env:TEMP\c-out.txt" -RedirectStandardError "$env:TEMP\c-err.txt"
"browser card test exit: $($p.ExitCode)"; Get-Content "$env:TEMP\c-out.txt" -Tail 3
$p = Start-Process cmd -ArgumentList '/c','npm run build' -NoNewWindow -Wait -PassThru -RedirectStandardOutput "$env:TEMP\b-out.txt" -RedirectStandardError "$env:TEMP\b-err.txt"
"build exit: $($p.ExitCode)"; Get-Content "$env:TEMP\b-out.txt" -Tail 4; Get-Content "$env:TEMP\b-err.txt" -Tail 8
"ALLDONE"
