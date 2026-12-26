# Permissões

Os perfis autorizados ficam em `usuarios/{uid}`, com `papel` igual a `admin` ou `professor`. Apenas administradores podem alterar perfis ou alunos. Cada usuário pode consultar seu próprio perfil; apenas administradores podem listar todos os perfis.

Administradores e professores podem ler alunos, inclusive isenções e motivos médicos, consultar saídas e contadores e gerar ou enviar relatórios gerais. Professores podem registrar saídas, mas não editar nem excluir registros. Saídas e contadores não aceitam gravações diretas dos clientes: a função `registrarSaida` registra ambos em uma transação e identifica o professor pelo perfil autenticado.

O cadastro de professores usa a função `cadastrarProfessor`, autorizada somente para administradores, sem trocar a sessão de quem cadastra. As funções de relatórios também verificam o papel. As regras do Firestore não restringem operações feitas pelo Admin SDK: funções e contas de serviço precisam ser protegidas separadamente.

Após o login, administradores e professores acessam a tela da turma. Administradores podem abrir a administração pelo botão **Administração** e retornar à tela da turma pelo botão **Minha turma**.

## Testes locais

Com as dependências instaladas, Java e Firebase CLI disponíveis, execute `npm run test:permissions` e `npm run build`. Os testes de permissões usam exclusivamente o projeto de demonstração `demo-bathroom-control` e os emuladores locais de Authentication, Firestore e Functions; não enviam e-mails. O Firebase CLI pode avisar que o segredo de e-mail não está disponível no emulador.

## Antes de publicar

- Confira todos os perfis e confirme que somente pessoas autorizadas têm papel de administrador. As regras atuais permitem que qualquer usuário autenticado altere perfis; as novas regras não corrigem papéis indevidos que já existam. Confirme também que há ao menos um administrador válido.
- Publique as novas funções, depois a aplicação e, por fim, as regras. Atualize as abas antigas: versões anteriores do aplicativo gravam saídas diretamente e deixam de funcionar após as novas regras.
- Confirme o cadastro de professores, o registro de saídas e os relatórios no ambiente de destino. Testes locais não atualizam nem verificam o código publicado.
- A importação existente solicita uma planilha CSV pública e pode recorrer a proxies externos. Avalie esse fluxo antes de usá-lo com dados de alunos ou informações médicas.
