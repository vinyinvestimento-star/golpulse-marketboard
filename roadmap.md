# GolPulse MarketBoard — roadmap

## Concluído
- [x] iSports como fonte principal de futebol ao vivo.
- [x] Sportmonks como segunda fonte automática, com normalização, comparação e bloqueio de divergências.
- [x] Remoção da API-Football.
- [x] Normalização de placar, período, minuto e estatísticas via iSports.
- [x] Score mínimo de elegibilidade elevado para 75/100.
- [x] Cache, limite por instância, retry e indicador de saúde do iSports.
- [x] Exibição da fonte real e horário da última atualização no painel.
- [x] Adaptador server-side Cloudbet Feed para eventos, odds decimais e seleções habilitadas.
- [x] Integração de odds Cloudbet no contexto da IA por correspondência exata dos nomes dos times.
- [x] Bloqueio de dicas acionáveis com confiança inferior a 75/100.

## Em andamento
- [x] Substituir a tela principal por radar Black com odds Cloudbet, filtros pré-live/ao vivo e placares esportivos.
- [x] Exibir 1X2, totais e handicap usando odds decimais, sem inventar volume, liquidez ou spread.
- [ ] Remover módulos legados de Polymarket que ficaram sem uso no painel principal.
- [ ] Validar cobertura e disponibilidade de mercados com chave Cloudbet ativa.

## Próximas etapas
- [ ] Configurar `CLOUDBET_API_KEY` novo nos Secrets do servidor Lovable.
- [ ] Executar testes, lint e build no ambiente do projeto.
- [ ] Validar pré-live e ao vivo com odds reais.
- [ ] Publicar a aplicação no Lovable após sincronização e validação.
