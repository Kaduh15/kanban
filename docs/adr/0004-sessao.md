# Sessão por navegador

Status: aceita na entrevista da #7.

Cadastro com entrada imediata. Senhas de 15 a 128 caracteres, Argon2id e limite de tentativas. Sessões opacas em PostgreSQL com cookie HttpOnly permitem revogação imediata no servidor acessível, ao contrário de tokens autônomos. Persistem entre reinícios, sem expiração curta por inatividade. Sair afeta só o navegador atual. Offline, bloquear localmente até revogar.
