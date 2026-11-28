@echo off
rem ui-loop launcher: call it from any directory
rem Prefer run.mjs next to this script, then a fixed fallback; prefer node on PATH.
setlocal
set "HERE=%~dp0"
if exist "%HERE%run.mjs" (set "ENTRY=%HERE%run.mjs") else (set "ENTRY=D:\deepseek work\ui-loop\run.mjs")
where node >nul 2>nul
if %errorlevel%==0 (
  node "%ENTRY%" %*
) else (
  "C:\Users\Admin\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" "%ENTRY%" %*
)