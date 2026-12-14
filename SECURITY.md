# Segurança

- A chave do provedor (`FAL_KEY`) vive só no servidor, em variável de ambiente fora do git.
- Webhooks são aceitos apenas com assinatura Ed25519 válida (JWKS oficial, ±300s).
- Arquivos de geração são servidos com dono autenticado ou link público com token;
  tudo é excluído automaticamente após o prazo de retenção.
- Relatos: abra uma issue sem dados sensíveis.
