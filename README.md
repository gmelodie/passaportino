# passaportino

Extensão não oficial para Chrome/Edge que ajuda a agendar **o seu** primeiro passaporte italiano no Prenot@mi.
Sem vínculo com o consulado. Versão 0.1: testada só contra um portal simulado.

## Instalar
1. Clone este repositório numa pasta que você não vá apagar.
2. Abra `chrome://extensions`, ligue o **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
3. Escolha a pasta `passaportino`. A página **Meus dados** abre sozinha: preencha e salve.

## No dia
1. Entre no Prenot@mi uns 10 minutos antes, com o e-mail do código aberto em outra aba.
2. Vá para a aba **Prenota** e espere a contagem. O botão certo fica com borda verde.
3. Clique. O formulário é preenchido; o que ficou laranja é com você.
4. Confira tudo, siga até o calendário e confirme. Em São Paulo o sistema não permite cancelar.

Só quer mapear as telas? Deixe o gravador ligado, abra o formulário e **não envie**.

## O que ela não faz, de propósito
Não clica, não envia, não recarrega, não consulta vagas, não resolve captcha, não lê o e-mail, não guarda a senha
e não disfarça automação. Preencher por script ainda pode ser detectado: o risco de bloqueio é menor, não zero.
Para só ter a contagem e os destaques, desligue o preenchimento em **Meus dados**.

## Código
| Arquivo | Função |
|---|---|
| `src/dom.js` | seletores e leitura do portal (mexa aqui se o site mudar) |
| `src/match.js` | pergunta → resposta, pelo texto |
| `src/schedule.js` | cálculo da próxima abertura |
| `src/recorder.js` | grava a estrutura das telas, com dados ocultados |
| `src/content.js` | painel, preenchimento e destaques |
| `src/background.js` | avisos antes da abertura |
| `src/options.*` | página Meus dados |

Testes: `pip install playwright && playwright install chromium && python test/test_extension.py`

Os seletores vieram da leitura de projetos públicos (tito, botPrenotami, prenotami-booker, SlotRadar). Nenhum código foi copiado.
