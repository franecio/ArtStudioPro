@echo off
cd /d "%~dp0"
set PORT=4174
echo ArtStudio Pro: http://localhost:%PORT%
start "" "http://localhost:%PORT%"
where py >nul 2>nul && (py -m http.server %PORT% & goto :eof)
where python >nul 2>nul && (python -m http.server %PORT% & goto :eof)
where npx >nul 2>nul && (npx --yes serve -l %PORT% . & goto :eof)
echo Python/Node nao encontrado. Instale Python ou Node.
pause
