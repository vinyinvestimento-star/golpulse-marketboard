# GolPulse MarketBoard — roadmap

## Concluído nesta etapa
- [x] Chave da The Odds API adicionada e conexão vinculada ao projeto; credencial Cloudbet excluída (sem módulos Cloudbet presentes no código atual).
- [x] Correção do horário na abertura do radar, configuração opcional de autenticação nas consultas públicas e caracteres indevidos nos filtros.
- [x] Sportmonks como reserva automática da iSports, com normalização, comparação e bloqueio de divergências.
- [x] iSports como fonte principal de futebol ao vivo.
- [x] Remoção da API-Football; Sportmonks reativada a pedido do usuário.
- [x] Normalização de placar, período, minuto e estatísticas via iSports.
- [x] Bloqueio de sinais abaixo de 70/100 ou com dados desatualizados.
- [x] Cache, limite por instância, retry e indicador de saúde do iSports.
- [x] Exibição da fonte real e horário da última atualização no painel.
- [x] Requisições iSports por HTTPS.

## Próximas etapas
- [ ] Conectar radar pré-live à The Odds API, com odds reais, cache e testes de integração.
- [ ] Executar testes, lint e build no ambiente do projeto.
- [ ] Configurar ISPORTS_API_KEY nos Secrets do servidor.
- [ ] Concluir histórico de resultados e métricas de desempenho.
- [ ] Melhorar filtros por campeonato, país e status.
- [ ] Publicar no Lovable após sincronização e validação.
