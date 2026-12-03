# GolPulse MarketBoard — roadmap

## Concluído
- [x] iSports como fonte principal de futebol ao vivo.
- [x] Sportmonks como segunda fonte automática, com normalização, comparação e bloqueio de divergências.
- [x] Remoção da API-Football.
- [x] Normalização de placar, período, minuto e estatísticas via iSports.
- [x] Score mínimo de elegibilidade elevado para 75/100.
- [x] Cache, limite por instância, retry e indicador de saúde do iSports.
- [x] Exibição da fonte real e horário da última atualização no painel.
- [x] Requisições iSports por HTTPS.

## Em andamento
- [ ] Substituir a integração de mercados Polymarket pela Cloudbet Feed API.
- [ ] Adaptar odds 1X2, totais e handicap ao modelo de mercados atual sem inventar liquidez ou volume.
- [ ] Validar cobertura de mercados e eventos disponíveis na conta Cloudbet.

## Próximas etapas
- [ ] Configurar `CLOUDBET_API_KEY` novo nos Secrets do servidor Lovable.
- [ ] Executar testes, lint e build no ambiente do projeto.
- [ ] Validar pré-live e ao vivo com odds reais.
- [ ] Publicar a aplicação no Lovable após sincronização e validação.
