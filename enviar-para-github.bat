@echo off
REM 1) Cria primeiro um repositório VAZIO no GitHub (ex.: Marco1805/hotel), sem README.
REM 2) Duplo clique neste ficheiro dentro da pasta do projeto.
cd /d "%~dp0"
if not exist .git git init
git add .
git commit -m "Casa Foz Hotel & Spa: plataforma de reservas"
git branch -M main
git remote remove origin 2>nul
git remote add origin https://github.com/Marco1805/hotel.git
git push -u origin main
pause
