# 🚻 Controle de Banheiro Escolar

Sistema web em tempo real para controle de saídas ao banheiro em escolas, desenvolvido com React + Firebase + Vercel.

![Deploy](https://img.shields.io/badge/deploy-Vercel-black?logo=vercel)
![Firebase](https://img.shields.io/badge/backend-Firebase-orange?logo=firebase)
![React](https://img.shields.io/badge/frontend-React-blue?logo=react)
![License](https://img.shields.io/badge/license-MIT-green)

---

## 📋 Sobre o projeto

Desenvolvido para a **Escola Agrícola Municipal Carlos Heins Funke** (Joinville/SC), o sistema permite que professores registrem e acompanhem em tempo real as saídas dos alunos ao banheiro durante as aulas. Todos os professores da escola conseguem visualizar simultaneamente quantas vezes cada aluno se ausentou no dia.

### Funcionalidades

- ✅ Login por e-mail com persistência de sessão (sem precisar logar toda vez)
- ✅ Registro de saídas ao banheiro com um toque
- ✅ Horário da última saída de cada aluno
- ✅ Painel geral com todas as turmas em **tempo real**
- ✅ Importação de turmas via **Google Sheets** (CSV público)
- ✅ Marcação de **isenção médica** (visível para todos os professores)
- ✅ Botões de relatório **Semanal** e **Mensal** no painel geral
- ✅ Geração de **PDF** com gráficos de barras por turma, com download direto
- ✅ Envio **manual** do relatório por **e-mail**, escolhendo o período no painel (não há mais envio automático)
- ✅ **Reset automático** dos contadores de madrugada via Cloud Function
- ✅ Painel administrativo com gestão de professores e isenções médicas

---

## 🖥️ Telas do sistema

### Login
Autenticação por e-mail institucional via Firebase Auth. Sessão persistente — o usuário só precisa logar uma vez.

### Tela do Professor
- Seleção da turma atual
- Lista de alunos com contador de saídas e horário da última saída
- Botão **+** para registrar saída com confirmação em modal
- Log das últimas saídas do dia
- Acesso ao painel geral

### Painel Geral
- Visão consolidada de todas as turmas em tempo real
- Filtro por turma e busca por nome
- Coluna de última saída por aluno
- Feed de saídas em tempo real
- Botões **📊 Semanal** e **📈 Mensal**: escolha o período e **baixe o PDF** ou **envie por e-mail** na hora

### Administração
- **Planilha**: importar turmas do Google Sheets e configurar reset automático
- **Professores**: cadastrar novos professores com e-mail e senha
- **Isenções médicas**: gerenciar alunos com isenção (sinalizados para todos)
- **Relatório**: relatório diário do dia com exportação CSV

---

## 🛠️ Tecnologias

| Camada | Tecnologia |
|--------|------------|
| Frontend | React 18 + React Router v6 |
| Estilo | CSS puro com variáveis (design system próprio) |
| Autenticação | Firebase Authentication (e-mail/senha) |
| Banco de dados | Firebase Firestore (tempo real) |
| Funções serverless | Firebase Cloud Functions (Node.js 22) |
| Geração de PDF | PDFKit |
| Envio de e-mail | Nodemailer + Gmail |
| Hospedagem | Vercel (frontend) |
| Fonte de dados | Google Sheets (CSV público) |

---

## 🗂️ Estrutura do projeto

```
bathroom-control/
├── public/
│   └── index.html
├── src/
│   ├── firebase.js              ← configuração Firebase (editar!)
│   ├── App.jsx                  ← rotas e autenticação
│   ├── App.css                  ← estilos globais
│   ├── index.jsx                ← entry point
│   ├── hooks/
│   │   ├── useAuth.js           ← contexto de autenticação
│   │   └── useBanheiro.js       ← dados em tempo real + registrar saída
│   ├── pages/
│   │   ├── Login.jsx            ← tela de login com redirect automático
│   │   ├── Professor.jsx        ← dashboard do professor
│   │   ├── Painel.jsx           ← painel geral (todas as turmas)
│   │   └── Admin.jsx            ← administração
│   ├── components/
│   │   ├── BarraSuperior.jsx    ← cabeçalho com navegação
│   │   ├── CartaoAluno.jsx      ← card do aluno com botão de saída
│   │   ├── ModalConfirmar.jsx   ← confirmação de saída
│   │   └── LogSaidas.jsx        ← lista de saídas do dia
│   └── utils/
│       └── importarSheets.js    ← importação do Google Sheets
├── functions/
│   ├── index.js                 ← Cloud Functions (e-mail remetente e nome da escola)
│   └── package.json
├── firestore.rules              ← regras de segurança
├── firebase.json                ← configuração do Firebase CLI
└── package.json
```

---

## 🗃️ Estrutura do Firestore

```
usuarios/{uid}
  nome, email, papel (admin|professor), turmaPadrao

alunos/{turma_numero}
  turma, nome, numero, isencaoMedica, motivoMedico, ativo

saidas/{id}
  alunoId, nomeAluno, turma, numero, isencaoMedica,
  professor, diaKey, hora, criadoEm (timestamp)

contadores/{alunoId_diaKey}
  alunoId, nomeAluno, turma, diaKey, total, ultimaHora, isencaoMedica
```

---

## 🚀 Como instalar e rodar

### Pré-requisitos
- Node.js 18+
- Firebase CLI: `npm install -g firebase-tools`
- Vercel CLI: `npm install -g vercel`

### 1. Configurar o Firebase

1. Acesse [console.firebase.google.com](https://console.firebase.google.com) e crie um projeto
2. Ative **Authentication → E-mail/senha**
3. Ative **Firestore Database** (região: `southamerica-east1`)
4. Em **Configurações do projeto → Seus apps → </>**, copie o `firebaseConfig`
5. Cole em `src/firebase.js`

### 2. Configurar o e-mail para relatórios

Edite as constantes de remetente e escola em `functions/index.js`:

```js
const EMAIL_REMETENTE = "seuemail@gmail.com";
const NOME_ESCOLA = "Nome da Escola";
```

A **senha de app** do Google não fica no código: ela é um segredo do Firebase (`EMAIL_SENHA_APP`).

```bash
firebase functions:secrets:set EMAIL_SENHA_APP
```

> Para gerar a senha de app: [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
> Nunca coloque a senha, tokens ou arquivos `.env` no repositório.

### 3. Instalar dependências e rodar localmente

```bash
npm install
npm start
```

### 4. Deploy

```bash
# Build e deploy do frontend (Vercel)
npm run build
vercel --prod

# Deploy das Cloud Functions (Firebase)
cd functions
npm install
cd ..
firebase deploy --only functions
```

### 5. Cadastrar o primeiro administrador

1. No Firebase → **Authentication** → **Adicionar usuário** → informe e-mail e senha
2. Copie o **UID** gerado
3. No **Firestore** → coleção `usuarios` → novo documento com ID = UID:
   ```
   nome: "Administrador"
   email: "admin@escola.edu.br"
   papel: "admin"
   ```

---

## 📊 Formato da planilha Google Sheets

| turma | nome_aluno | numero | isencao_medica | motivo_medico |
|-------|------------|--------|----------------|---------------|
| 6A | Ana Clara Souza | 1 | nao | |
| 6A | Bruno Lima | 2 | nao | |
| 6B | Carlos Mendes | 1 | sim | Diabetes tipo 1 |

**Como publicar como CSV:**
1. No Google Sheets → **Arquivo → Compartilhar → Publicar na web**
2. Selecione a aba → formato **CSV** → **Publicar**
3. Copie a URL e cole no painel Admin → aba Planilha

---

## ⏰ Cloud Functions

| Função | Tipo | Descrição |
|--------|------|-----------|
| `resetDiario` | Agendada, todo dia às 03:00 (Brasília) | Remove os contadores do dia anterior |
| `gerarPDFManual` | Chamada pelo painel | Gera o PDF do período escolhido para download |
| `enviarRelatorioManual` | Chamada pelo painel | Gera o PDF do período escolhido e envia por e-mail |

Os relatórios semanal e mensal **não são mais enviados automaticamente**; use os botões do painel geral.

---

## 📄 Licença

MIT © Lindomar Andrade Gertrudes
