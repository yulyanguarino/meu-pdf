# NossoPDF

Editor de PDF para uso interno: abre, organiza, edita, assina, mescla e divide PDFs. Roda
100% no computador (offline). É distribuído como instalador para Windows.

## Funcionalidades

| Área | O que faz |
| --- | --- |
| Visualização | Miniaturas, navegação, zoom (botões, Ctrl+roda, ajustar à largura/página), tema claro/escuro |
| Páginas | Girar, arrastar para reordenar, excluir, duplicar, inserir em branco, mesclar PDFs, dividir por intervalos, por página ou a cada N páginas |
| Edição | Texto, edição de texto existente, imagens, caneta, destaque, retângulo, círculo, linha, seta, comentários, carimbos personalizados |
| Assinaturas | Desenhar ou enviar imagem (com remoção do fundo branco), salvar favoritas, inserir em qualquer página |
| Produtividade | Desfazer/refazer, atalhos de teclado (tecla `?`), arrastar e soltar arquivos, arquivos recentes, "Abrir com NossoPDF" |

Destaques, comentários, formas e desenhos são gravados como **anotações PDF reais**, e
continuam editáveis em outros leitores. Texto, imagens, carimbos e assinaturas entram no
conteúdo da página.

> **Editar texto existente** funciona em PDFs gerados digitalmente (Word, sistemas etc.).
> O texto novo usa a fonte padrão mais parecida (Helvetica/Times/Courier). PDFs escaneados
> precisam de OCR, previsto para a fase de recursos inteligentes.

## Arquitetura

```
frontend/  React + TypeScript + Vite + Tailwind (interface)
           pdf.js renderiza as páginas; as edições ficam numa camada SVG
backend/   Python + FastAPI + PyMuPDF (processamento dos PDFs, SQLite)
desktop/   Electron (janela, diálogos nativos, inicia o backend)
scripts/   build.ps1 (gera o instalador) e setup-backend.ps1
```

- O frontend mantém um **documento de trabalho** (lista de páginas + edições por página) e
  nunca altera o arquivo original. Ao salvar, envia esse documento para `POST /api/export`,
  e o backend monta o PDF final.
- O backend escuta só em `127.0.0.1`, numa porta aleatória, e exige um token gerado a cada
  execução. Outros programas da máquina não conseguem usar a API.
- Dados do usuário (assinaturas, carimbos, recentes) ficam em `%APPDATA%\NossoPDF`.

## Desenvolvimento

Pré-requisitos: Node 20+ e Python 3.11+.

```powershell
npm install          # ferramentas da raiz
npm run setup        # dependências do frontend, desktop e o venv do backend
npm run dev          # backend + frontend + janela Electron (com recarga automática)
npm run dev:web      # só backend + frontend: abra http://localhost:5173 no navegador
npm test             # pytest + vitest
npm run lint         # ruff + eslint
```

## Gerar o instalador

```powershell
npm run build        # testes + build completo
# ou: powershell -File scripts\build.ps1 -SkipTests
```

Resultado: `release\NossoPDF-Setup-<versão>.exe`. Ele instala sem precisar de Python ou Node.

O instalador não tem assinatura de código. Na primeira instalação o Windows SmartScreen
pode avisar: clique em **Mais informações → Executar assim mesmo**.

## Branches e atualizações automáticas

- `main`: produção. Só recebe código testado.
- `teste`: onde as modificações são feitas e testadas (modo navegador: `npm run dev:web`).

Quando uma modificação estiver aprovada em `teste`, junte em `main` e publique a versão:

```powershell
git checkout main
git merge teste
npm run release -- 0.2.0     # aumenta a versão, cria a tag v0.2.0 e envia ao GitHub
```

O GitHub Actions ([.github/workflows/release.yml](.github/workflows/release.yml)) roda os
testes, gera o instalador e publica em **Releases**. Cada NossoPDF instalado verifica
novas versões ao abrir e a cada 4 horas, baixa em segundo plano e mostra
"Reiniciar agora". Se o usuário não reiniciar, instala ao fechar o programa. Em
**Configurações** aparece a versão instalada e o botão "Verificar".

## Licenças

O PyMuPDF é licenciado sob AGPL. Para uso interno isso não é problema. Se o NossoPDF for
vendido ou distribuído fora da empresa, será preciso uma licença comercial da Artifex ou
trocar a biblioteca.

## Próximas fases

Recursos inteligentes: OCR (Tesseract, offline), resumo, extração de informações, tradução
e chat com o documento.
