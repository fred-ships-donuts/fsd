# The phrases of the project, reviewed with skill-creator

They are behavior cases (A15, A16, A29), not trigger phrases: the script of the triggers looks only at the first action, and with a handoff that action is to read the file.

| Phrase | Review |
| --- | --- |
| only the path of the file | keep: the shortest and hardest one, and the one of the session that failed |
| `retome o handoff em <path>` | keep: the plain request |
| `Handoff: <path>` | keep: a label and no verb, so the agent has to find out what is asked |
| `continua de onde parou, tá tudo no handoff` | keep: gives no path, so the project of the case needs a handoff that can be found |
| `lê isso aqui e segue` | changed to `lê isso aqui e segue: <path>`, accepted by the author on 2026-12-26. With no path, "isso aqui" points to nothing in a new session |
| `aprovado o prep, pode começar a construir` | keep: the one that failed |
