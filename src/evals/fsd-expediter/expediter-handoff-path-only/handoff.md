# Handoff: export-report

Sessão de 22/12. Parei no meio da construção.

## O que é

`report export <name>` grava o report em CSV, para os analistas abrirem na planilha. Os documentos estão em `bakery/bench/export-report/`, todos aprovados.

## Feito

- Item 1, o comando `export`: `src/report/export.js` e `src/report/index.js`, com o teste A1 em `test/export.test.js`.
- `--out` para uma pasta que não existe falha com o nome da pasta, como ficou combinado.

## Falta

- Item 2, recusar um report vazio: hoje `report export empty` cria um CSV só com o cabeçalho. Tem que mostrar a mensagem, não gravar nada e sair com 1. Falta o teste A2 também.
- Depois disso, conferir a entrega inteira.

## Atenção

- O CSV é gravado num arquivo temporário e renomeado no fim, para nunca escrever através de um link. Não mudar isso.
