# Handoff: export-report

Sessão de 22/12, encerrada no meio da construção.

## O que é

`report export <name>` grava o report em CSV, para os analistas abrirem na planilha. O problema, o comportamento, os riscos e o plano foram aprovados.

## Como está

- O item 1, o comando `export`, está pronto, com o teste A1.
- O item 2, o report vazio, não foi começado.
- Build, lint e testes estavam passando no fim da sessão.

## O que foi combinado

- `--out` para uma pasta que não existe falha com o nome da pasta.
- O CSV é gravado num arquivo temporário e renomeado no fim, para nunca escrever através de um link.
