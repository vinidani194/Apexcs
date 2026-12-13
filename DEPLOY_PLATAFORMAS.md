# Guia Rápido de Deploy — Railway, Render, Square Cloud e Discloud

Todos os arquivos de configuração já foram gerados na raiz do projeto. Antes de tudo, lembre-se do passo obrigatório após colocar o site no ar em **qualquer** plataforma:

> **Liberar Login Google:** vá em **console.firebase.google.com → Authentication → Settings → Authorized domains** e adicione o domínio gerado pela plataforma (sem `https://`).

---

## 1. Railway (`railway.com`) — Arquivo: `railway.json` + `Dockerfile`
1. Acesse [railway.com](https://railway.com) e entre com sua conta do **GitHub**.
2. Clique em **New Project → Deploy from GitHub Repo** e selecione o repositório do jogo.
3. Em **Variables**, adicione:
   - `NODE_ENV` = `production`
   - `DATA_DIR` = `/app/data`
   - `ADMIN_EMAILS` = `vinidnai6@gmail.com`
4. Em **Volumes → Add Volume**, monte em `/app/data` (para não perder o estado 24/7 ao atualizar).
5. Em **Settings → Networking → Generate Domain**, gere o link público e adicione esse domínio no Firebase.

---

## 2. Square Cloud (`squarecloud.app`) — Arquivo: `squarecloud.app`
1. Se o subdomínio `apexcsmanager` já estiver em uso, altere a linha `SUBDOMAIN=` no arquivo `squarecloud.app` para outro nome único (seu site ficará em `https://SEUSUBDOMINIO.squareweb.app`).
2. Compacte os arquivos da **raiz** do projeto em um `.zip` **sem** a pasta `node_modules` e **sem** pasta externa envolvendo os arquivos (`squarecloud.app` e `package.json` devem estar na raiz do `.zip`).
3. Envie o `.zip` no painel da Square Cloud (plano com pelo menos **1024 MB** de RAM recomendado para rodar o build + servidor 24/7).
4. O comando `START=npm run start:square` já faz o build e inicia automaticamente na porta `80` exigida pela Square Cloud.
5. Adicione `SEUSUBDOMINIO.squareweb.app` nos **Authorized domains** do Firebase.

---

## 3. Render (`render.com`) — Arquivo: `render.yaml`
1. Acesse [render.com](https://render.com) e entre com o **GitHub**.
2. Clique em **New → Blueprint** e escolha o repositório do jogo.
3. O Render lerá o `render.yaml` automaticamente (já configurado com Docker, disco persistente em `/app/data` e `ADMIN_EMAILS`).
4. Assim que publicar, copie o domínio `.onrender.com` gerado e adicione nos **Authorized domains** do Firebase.

---

## 4. Discloud (`discloud.com`) — Arquivo: `discloud.config`
1. Se o subdomínio `apexcsmanager` já estiver em uso, altere a linha `ID=` no arquivo `discloud.config` (seu site ficará em `https://SEUID.discloud.app`).
2. Envie o `.zip` do projeto (sem `node_modules`) no painel da Discloud (planos que suportam `TYPE=site` com `1024MB` de RAM).
3. O comando `START=npm run start:discloud` já gera o build e sobe automaticamente na porta `8080` exigida pela Discloud.
4. Adicione `SEUID.discloud.app` nos **Authorized domains** do Firebase.
