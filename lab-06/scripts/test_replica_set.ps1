# =============================================================================
# Лабораторна робота №6 (Рівень 3, завдання 5)
# Скрипт: test_replica_set.ps1
# Мета: Розгортання локального 3-вузлового Replica Set (rs0) на портах
#       27018-27020, перевірка реплікації та автоматичного failover.
# УВАГА: Не зачіпає основну службу Windows MongoDB на порту 27017!
# =============================================================================

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$mongodExe = "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe"
$mongoshExe = "C:\Users\markg\AppData\Local\Programs\mongosh\mongosh.exe"

$baseDir = Join-Path $env:TEMP "mongo_rs_lab06"
$ports = @(27018, 27019, 27020)
$procs = @()

if (Test-Path $baseDir) {
    Remove-Item -Path $baseDir -Recurse -Force -ErrorAction SilentlyContinue
}

try {
    Write-Output "=== 1. Підготовка каталогів та запуск 3 вузлів mongod (rs0) ==="
    for ($i = 0; $i -lt $ports.Count; $i++) {
        $port = $ports[$i]
        $dbPath = Join-Path $baseDir "rs$($i+1)\data"
        $logFile = Join-Path $baseDir "rs$($i+1)\mongod.log"
        New-Item -ItemType Directory -Path $dbPath -Force | Out-Null

        $argList = @(
            "--replSet", "rs0",
            "--port", "$port",
            "--bind_ip", "127.0.0.1",
            "--dbpath", "`"$dbPath`"",
            "--logpath", "`"$logFile`""
        )
        $p = Start-Process -FilePath $mongodExe -ArgumentList $argList -WindowStyle Hidden -PassThru
        $procs += $p
        Write-Output "Запущено вузол rs$($i+1) на порту $port (PID: $($p.Id))"
    }

    # Очікування готовності портів
    foreach ($port in $ports) {
        $ready = $false
        for ($attempt = 0; $attempt -lt 30; $attempt++) {
            $out = & $mongoshExe --host 127.0.0.1 --port $port --quiet --eval "db.runCommand({ ping: 1 }).ok" 2>$null
            if ($LASTEXITCODE -eq 0 -and ($out -match "1")) {
                $ready = $true
                break
            }
            Start-Sleep -Milliseconds 500
        }
        if (-not $ready) {
            throw "Вузол на порту $port не відповів вчасно."
        }
    }
    Write-Output "Усі 3 вузли готові до ініціалізації."

    Write-Output "`n=== 2. Ініціалізація Replica Set rs0 ==="
    $initJs = @"
rs.initiate({
  _id: 'rs0',
  members: [
    { _id: 0, host: '127.0.0.1:27018', priority: 2 },
    { _id: 1, host: '127.0.0.1:27019', priority: 1 },
    { _id: 2, host: '127.0.0.1:27020', priority: 1 }
  ]
});
"@
    & $mongoshExe --host 127.0.0.1 --port 27018 --quiet --eval $initJs

    # Очікування виборів PRIMARY та синхронізації двох SECONDARY
    $elected = $false
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        $statusStr = & $mongoshExe --host 127.0.0.1 --port 27018 --quiet --eval "JSON.stringify(rs.status().members.map(m => ({ name: m.name, stateStr: m.stateStr })))" 2>$null
        if ($statusStr -match '"PRIMARY"' -and ([regex]::Matches($statusStr, '"SECONDARY"').Count -eq 2)) {
            $elected = $true
            Write-Output "Стан кластера після виборів: $statusStr"
            break
        }
        Start-Sleep -Milliseconds 500
    }
    if (-not $elected) {
        throw "Не вдалося обрати PRIMARY та два SECONDARY."
    }

    Write-Output "`n=== 3. Запис на PRIMARY та читання репліки з SECONDARY ==="
    $rsUri = "mongodb://127.0.0.1:27018,127.0.0.1:27019,127.0.0.1:27020/?replicaSet=rs0"
    $writeJs = @"
const testDb = db.getSiblingDB('library_repl_test');
const res = testDb.books.insertOne({
  title: 'Кобзар (Replica Test)',
  author: 'Тарас Шевченко',
  replicated_at: new Date()
}, { writeConcern: { w: 'majority' } });
print('Записано на PRIMARY (w: majority), insertedId:', res.insertedId);
"@
    & $mongoshExe $rsUri --quiet --eval $writeJs

    Start-Sleep -Seconds 1
    $readSecJs = @"
db.getMongo().setReadPref('secondary');
const doc = db.getSiblingDB('library_repl_test').books.findOne({}, { _id: 0, title: 1, author: 1 });
const hello = db.runCommand({ hello: 1 });
print('Читання з SECONDARY (port 27019, secondary:', hello.secondary, '):', JSON.stringify(doc));
"@
    & $mongoshExe "mongodb://127.0.0.1:27019/?directConnection=true" --quiet --eval $readSecJs

    Write-Output "`n=== 4. Перевірка автоматичного failover (вимкнення PRIMARY 27018) ==="
    & $mongoshExe --host 127.0.0.1 --port 27018 --quiet --eval "try { db.adminCommand({ shutdown: 1 }); } catch(e) {}" 2>$null
    Write-Output "Вузол 127.0.0.1:27018 зупинено. Очікування перевиборів нового PRIMARY..."

    $newPrimary = $null
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        $st = & $mongoshExe --host 127.0.0.1 --port 27019 --quiet --eval "JSON.stringify(rs.status().members.map(m => ({ name: m.name, stateStr: m.stateStr, health: m.health })))" 2>$null
        if ($st -match '"PRIMARY"') {
            $newPrimary = $st
            break
        }
        Start-Sleep -Milliseconds 500
    }
    if (-not $newPrimary) {
        throw "Новий PRIMARY не був обраний після failover."
    }
    Write-Output "Стан кластера після failover: $newPrimary"

    $postFailoverJs = @"
const testDb = db.getSiblingDB('library_repl_test');
const countBefore = testDb.books.countDocuments();
testDb.books.insertOne({ title: 'Лісова пісня (Post-Failover)', author: 'Леся Українка', created_at: new Date() });
const countAfter = testDb.books.countDocuments();
print('Кількість документів до/після запису на новому PRIMARY:', countBefore, '->', countAfter);
"@
    & $mongoshExe "mongodb://127.0.0.1:27019,127.0.0.1:27020/?replicaSet=rs0" --quiet --eval $postFailoverJs
}
finally {
    Write-Output "`n=== 5. Завершення тестових вузлів і очищення тимчасових файлів ==="
    foreach ($port in $ports) {
        & $mongoshExe --host 127.0.0.1 --port $port --quiet --eval "try { db.adminCommand({ shutdown: 1, force: true }); } catch(e) {}" 2>$null | Out-Null
    }
    Start-Sleep -Seconds 2
    foreach ($p in $procs) {
        if ($p -and -not $p.HasExited) {
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Seconds 1
    if (Test-Path $baseDir) {
        Remove-Item -Path $baseDir -Recurse -Force -ErrorAction SilentlyContinue
    }
    Write-Output "Тестові процеси Replica Set зупинено, тимчасові каталоги очищено."
}
