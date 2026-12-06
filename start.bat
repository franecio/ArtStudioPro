@echo off
cd /d "%~dp0"
echo ArtStudio Pro em http://localhost:4174
python -m http.server 4174
