@echo off
rem Sesame - Windows. Toute la logique est dans demarrer.py (commun avec macOS et Linux).
rem
rem   demarrer.bat                       l'application seule
rem   demarrer.bat --faux                + faux services d'IA et de dictee (demo sans modele)
rem   demarrer.bat --ia                  + vraie IA locale (Granite 4.0 H Micro, 1,9 Go au 1er lancement)
rem   demarrer.bat --voix ggml-base.bin  + vraie dictee locale (whisper-server)
rem   demarrer.bat --help                toutes les options
rem
rem "py" d'abord : "python3" et parfois "python" ne sont sous Windows que des raccourcis vers le Microsoft Store.
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 demarrer.py %*
  goto :eof
)
python demarrer.py %*
if errorlevel 9009 echo Python 3 est introuvable. Installation : winget install Python.Python.3.12
