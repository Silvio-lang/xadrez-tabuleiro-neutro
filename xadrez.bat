@echo off
echo Energizando o servidor local do Tabuleiro de Xadrez...
start /b node server.js
timeout /t 2 >nul
start http://localhost:3000