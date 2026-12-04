# GolPulse MarketBoard

Painel de análise de futebol pré-live e ao vivo. **iSports** é a fonte esportiva principal, **Sportmonks** permanece como fonte secundária para conferência e contingência, **Cloudbet** é o único provedor de odds e **OpenAI** gera as análises.

O score mínimo de elegibilidade é **75/100**. Ele mede a qualidade da evidência, não representa uma probabilidade garantida de acerto. O sistema deve bloquear sinais quando dados estiverem atrasados, ausentes ou conflitantes.

## Cloudbet
A integração consulta o feed público autenticado da Cloudbet, lê eventos e mercados disponíveis e cruza partidas pelo nome das duas equipes e horário de início. Mercados interpretados pelo parser atual: 1X2, gols, ambas marcam, handicap asiático e escanteios. A cobertura depende dos eventos e mercados disponibilizados pela Cloudbet.

Documentação: https://www.cloudbet.com/api/
Endpoint: `https://sports-api.cloudbet.com/pub/v2/odds`

## Secrets do servidor
Configure no Lovable Secrets: `ISPORTS_API_KEY`, `CLOUDBET_API_KEY` e as credenciais Sportmonks gerenciadas pela conexão. Nunca exponha credenciais no frontend, em arquivos versionados ou em mensagens públicas.

## Desenvolvimento
```sh
npm install
npm run dev
npm test
npm run lint
npm run build
```
A sincronização do GitHub com Lovable e a publicação são etapas separadas.
