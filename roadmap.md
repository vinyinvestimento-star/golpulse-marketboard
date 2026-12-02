# GolPulse MarketBoard — roadmap

## Concluído nesta etapa
- [x] iSports como fonte principal de futebol ao vivo.
- [x] Sportmonks como fonte secundária/fallback.
- [x] Remoção do conector API-Football do fluxo de dados.
- [x] Normalização e reconciliação de placar, período e minuto.
- [x] Bloqueio de sinais abaixo de 70/100 ou com dados desatualizados/conflitantes.
- [x] Cache, limite por instância, retry e indicadores de saúde das APIs.
- [x] Exibição da fonte real e horário da última atualização no painel.
- [x] Requisições iSports por HTTPS.
- [x] Testes de normalização Sportmonks e reconciliação das fontes.

## Próximas etapas
- [ ] Executar testes, lint e build no ambiente do projeto.
- [ ] Configurar ISPORTS_API_KEY e SPORTMONKS_API_TOKEN nos Secrets do servidor.
- [ ] Validar a cobertura do plano Sportmonks para livescores/inplay.
- [ ] Concluir histórico de resultados e métricas de desempenho.
- [ ] Melhorar filtros por campeonato, país e status.
- [ ] Publicar no Lovable após sincronização e validação.
