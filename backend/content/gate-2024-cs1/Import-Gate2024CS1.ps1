#Requires -Version 7.0
[CmdletBinding()]
param([switch]$ValidateOnly, [pscredential]$Credential)

$ErrorActionPreference = 'Stop'
$api = 'https://edumind-ai-18pi.onrender.com'
$site = 'https://edu-mind-ai-pearl.vercel.app'
$paper = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'questions.json') -Raw | ConvertFrom-Json -AsHashtable
$questions = $paper.questions
$label = '^\(PYQ\) GATE 2024 CS1 · Q(\d{2})\b'
if ($paper.examId -ne 'gate_cs' -or $questions.Count -ne 65) {
    throw 'This import must contain the complete GATE CS1 paper.'
}
for ($i = 0; $i -lt $questions.Count; $i++) {
    $question = $questions[$i]
    if ($question.questionText -notmatch $label -or [int]$Matches[1] -ne ($i + 1)) {
        throw "Invalid or duplicate question label at row $($i + 1)."
    }
    if ($question.imageFile) {
        if ($question.imageFile -notmatch '^images/gate-2024-cs1-q\d{2}\.png$') {
            throw "Invalid image filename at row $($i + 1)."
        }
        $file = Get-Item -LiteralPath (Join-Path $PSScriptRoot $question.imageFile)
        if ($file.Length -eq 0 -or $file.Length -gt 8MB) {
            throw "Invalid file size for $($file.Name)."
        }
    }
}
if ($ValidateOnly) {
    $numberOfImages = @($questions | Where-Object imageFile).Count
    Write-Host "Validated $($questions.Count) questions and $numberOfImages images."
    return
}

if ($Credential) {
    $email = $Credential.UserName
    $securePassword = $Credential.Password.Copy()
} else {
    $email = Read-Host 'EduMind admin email'
    $securePassword = Read-Host 'EduMind admin password' -AsSecureString
}
$password = [System.Net.NetworkCredential]::new('', $securePassword).Password
$headers = @{ 'X-Admin-Password' = [uri]::EscapeDataString($password) }
$bankUrl = "$api/api/admin/questions?examId=gate_cs&limit=150&search=GATE%202024%20CS1"

function Get-PaperIndex {
    $result = Invoke-RestMethod -Uri $bankUrl -WebSession $session -TimeoutSec 120
    if (-not $result.success -or $result.total -gt @($result.questions).Count) {
        throw 'Could not verify all existing GATE 2024 CS1 records.'
    }
    $existing = @{}
    foreach ($record in $result.questions) {
        if ($record.question -match $label) {
            $number = [int]$Matches[1]
            if ($existing.ContainsKey($number)) { throw "Multiple existing rows match Q$number." }
            $existing[$number] = $record
        }
    }
    return $existing
}

try {
    $health = Invoke-RestMethod -Uri "$api/api/health" -TimeoutSec 120
    if ($health.storage -ne 'mysql') { throw 'The live backend is not using MySQL.' }
    $loginBody = @{ email = $email; password = $password } | ConvertTo-Json -Compress
    try {
        $login = Invoke-RestMethod -Uri "$api/api/auth/admin/login" -Method Post -SessionVariable session `
            -TimeoutSec 120 -ContentType 'application/json; charset=utf-8' -Body $loginBody
    } finally {
        $loginBody = $null
        $password = $null
        $securePassword.Dispose()
    }
    if (-not $login.success -or $login.user.role -ne 'admin') {
        throw 'An EduMind admin account is required.'
    }

    $existing = Get-PaperIndex
    $pending = @($questions | Where-Object { -not $existing.ContainsKey([int]$_.sourceNumber) })
    foreach ($question in $pending) {
        if ($question.imageFile) {
            $file = Get-Item -LiteralPath (Join-Path $PSScriptRoot $question.imageFile)
            $upload = Invoke-RestMethod -Uri "$api/api/admin/question-images" -Method Post `
                -WebSession $session -Headers $headers -TimeoutSec 120 -Form @{ file = $file }
            if ($upload.storage -ne 'mysql') {
                throw 'The durable image uploader is not live yet. No questions were inserted.'
            }
            if ($upload.imageUrl -notmatch '^/api/examprep/images/[a-f0-9-]{36}\.png$') {
                throw "Image upload failed for Q$($question.sourceNumber)."
            }
            $question.imageUrl = $upload.imageUrl
            Write-Host "Uploaded image for Q$($question.sourceNumber)."
        }
    }
    if ($pending.Count -gt 0) {
        $body = @{ examId = $paper.examId; questions = $pending } | ConvertTo-Json -Depth 12 -Compress
        $added = Invoke-RestMethod -Uri "$api/api/admin/questions/bulk" -Method Post -WebSession $session `
            -Headers $headers -TimeoutSec 120 -ContentType 'application/json; charset=utf-8' -Body $body
        if (-not $added.success -or $added.addedCount -ne $pending.Count) {
            throw 'Unexpected result from the bulk insert. Re-run the importer to check saved question labels.'
        }
    }
    $verified = Get-PaperIndex
    foreach ($question in $questions) {
        $record = $verified[[int]$question.sourceNumber]
        if (-not $record -or $record.correctAnswer -cne $question.correctAnswer -or
            $record.questionType -cne $question.questionType -or $record.difficulty -cne $question.difficulty -or $record.topic -cne $question.topic -or
            [decimal]$record.marks -ne [decimal]$question.marks -or
            [decimal]$record.negativeMarks -ne [decimal]$question.negativeMarks) {
            throw "The saved record for Q$($question.sourceNumber) differs from the answer key or import."
        }
        if ($question.imageFile) {
            if ($record.imageUrl -notmatch '^/api/examprep/images/[a-f0-9-]{36}\.png$') {
                throw "Missing image for Q$($question.sourceNumber)."
            }
            $response = Invoke-WebRequest -Method Head -Uri "$site$($record.imageUrl)" -TimeoutSec 120
            if ($response.Headers['Content-Type'] -notlike 'image/png*') {
                throw "The learner site did not return the image for Q$($question.sourceNumber)."
            }
        }
    }
    Write-Host "Verified $($verified.Count) GATE 2024 CS1 PYQs in production. Added $($pending.Count) in this run."
} finally {
    $headers.Clear()
    $password = $null
    $securePassword.Dispose()
}
