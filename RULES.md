# Caso comando: Revisar (ou caso não dê comando)
- Avaliar padrão atual de projeto por specs anteriores
- Rever spec atual
- Encontrar incoerências no context.md e tasks.md
- Corrigir incoerências óbvias
- Perguntar caso incoerência seja mais complexa
- Corrigir no context.md e tasks.md

# Caso comando: Executar
- Comece a executar as fases sendo uma branch feat/<> por fase e um commit por task dessa fase
- Faça perguntas se necessário
- No backend use TDD criando a suíte de testes antes da aplicação no código
- Ao fim das fases faça o merge das feats em uma branch release/<nome-da-spec>
- Suba a branch em localhost 4200 caso front e 3000 caso backend
- Abra o Chrome e faça testes nas funcionalidades adicionadas, removidas ou alteradas

# Caso encontrar discrepância no context.md ou nas tasks.md
- Executar caminho lógico focado em manutenção fácil e escalabilidade
- Destacar decisões tomadas no topo do PR aberto

# Caso de fix.md
- Ler fix.md atual
- Caso spec encerrada e mergeada na main, abrir branch fix/<bug-name> e abrir PR contra a main
- Caso PR ainda aberto contra a main, salvar correção em um commit fix na branch dona do PR aberto
- Iniciar correção
- Caso encontrar incoerências no fix.md, corrigir as incoerências e destacar as alterações tomadas no PR

# Caso comando: Formatar
- Reescreva o context.md de toda a spec pra que se mantenha o mesmo, porém escrito seguindo a linguagem markdown
- Pergunte se necessário pra que o context seja específico e objetivo

# Caso comando: Spec
- Crie a nova pasta da nova spec em [Specs](specs/)
- Entenda o que os requisitos no prompt afetam
- Escreva o context.md de toda a spec pra que se mantenha o mesmo, porém escrito seguindo a linguagem markdown
- Pergunte se necessário pra que o context seja específico e objetivo
