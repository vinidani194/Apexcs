# Guia de Publicação na Hostinger — ApexCS Manager

Este projeto já está preparado para rodar 24/7 na **Hostinger** (tanto em **VPS** quanto em **Hospedagem Node.js / Cloud** ou **Docker**).

---

## Passo Obrigatório Antes de Tudo: Liberar o Domínio no Firebase

Para que o botão **Continuar com Google** funcione no seu domínio da Hostinger:

1. Acesse [console.firebase.google.com](https://console.firebase.google.com/) e abra o projeto do aplicativo.
2. Vá em **Authentication → Settings → Authorized domains** (Domínios autorizados).
3. Clique em **Add domain** e adicione o seu domínio (ex.: `seudominio.com.br` e `www.seudominio.com.br`).

---

## Opção 1 — Hostinger VPS (Recomendado para jogo 24/7)

Na VPS o motor de partidas nunca hiberna e o arquivo `world-state.json` fica salvo com segurança.

### 1. Instalar Node.js 22 e PM2 na VPS (Ubuntu)
Conecte via SSH na sua VPS e execute:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git nginx
sudo npm install -g pm2
```

### 2. Enviar o código para a VPS
Você pode subir o projeto para o GitHub a partir do AI Studio e clonar na VPS (ou enviar o ZIP):

```bash
git clone https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git /var/www/apexcs
cd /var/www/apexcs
```

### 3. Criar pasta de dados persistente e `.env`
```bash
sudo mkdir -p /var/lib/apexcs-data
sudo chown -R $USER:$USER /var/lib/apexcs-data
cp .env.example .env
nano .env
```

Deixe o `.env` assim:
```env
PORT=3000
NODE_ENV=production
DATA_DIR=/var/lib/apexcs-data
ADMIN_EMAILS=vinidnai6@gmail.com
APP_URL=https://seudominio.com.br
```

### 4. Instalar, gerar o build e iniciar 24/7 com PM2
```bash
npm install
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

> Importante: o `ecosystem.config.cjs` já está travado em `instances: 1` para que o universo 24/7 não rode duplicado.

### 5. Apontar o domínio com Nginx + HTTPS grátis (Certbot)
Crie `/etc/nginx/sites-available/apexcs`:

```nginx
server {
    listen 80;
    server_name seudominio.com.br www.seudominio.com.br;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Ative o site e gere o certificado SSL:
```bash
sudo ln -s /etc/nginx/sites-available/apexcs /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d seudominio.com.br -d www.seudominio.com.br
```

### Como atualizar no futuro (sem perder os times/temporadas):
```bash
cd /var/www/apexcs
git pull
npm install
npm run build
pm2 restart apexcs-manager
```
Como o `DATA_DIR` fica fora da pasta do código (`/var/lib/apexcs-data`), o servidor salva o estado automaticamente no reinício e nenhum progresso é perdido.

---

## Opção 2 — Hostinger hPanel (Hospedagem Web / Node.js App)

Se estiver usando o painel de **Node.js Web Apps** da Hostinger:

1. Conecte o repositório GitHub (ou envie o ZIP) no hPanel.
2. **Versão do Node:** `22` (ou `20+`).
3. **Comando de Build:** `npm run build`
4. **Comando de Inicialização:** `npm start`
5. **Variáveis de Ambiente no painel:**
   - `NODE_ENV` = `production`
   - `ADMIN_EMAILS` = `vinidnai6@gmail.com`
   - `DATA_DIR` = `./data`
   - (`PORT` já é injetado automaticamente pela Hostinger e lido pelo `server.ts`.)

---

## Opção 3 — Hostinger VPS com Docker / EasyPanel

O projeto já inclui `Dockerfile` e `.dockerignore`:
- Porta exposta: `3000`
- Volume persistente: monte um volume em `/app/data`
- Variáveis: `NODE_ENV=production`, `ADMIN_EMAILS=vinidnai6@gmail.com`, `DATA_DIR=/app/data`
- Healthcheck disponível em: `GET /api/health`
