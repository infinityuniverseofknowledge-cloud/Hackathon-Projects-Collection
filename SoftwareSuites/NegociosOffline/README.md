# Kit de ferramentas de negócios offline

Cinco aplicativos independentes, em português, para apoiar prestadores de serviços e pequenos negócios:

1. **Precificação de serviços:** custo e preço estimado a partir de horas, despesas e margem desejada.
2. **Fluxo de caixa:** lançamentos datados, saldo projetado e CSV.
3. **Quadro de entregas:** organização de tarefas, prioridades e prazos.
4. **Assinaturas:** controle de serviços e custos mensais e anuais por moeda.
5. **Matriz de decisão:** comparação de alternativas com critérios e pesos.

Abra cada arquivo HTML em um navegador compatível. Funcionam sem instalar bibliotecas; os dados ficam no navegador, não são sincronizados e podem ser perdidos ao limpar os dados do navegador ou trocar de dispositivo. Use as opções de backup dos aplicativos que as oferecem e mantenha cópias seguras. Os navegadores podem restringir armazenamento para arquivos locais.

Estimativas são ferramentas de apoio, não garantia de lucro nem orientação financeira, tributária ou jurídica. Valide preços, impostos, taxas e decisões para a sua situação. Testes e limitações estão em [TESTES.md](TESTES.md). Não há resultados comerciais ou vendas comprovados.

**Compatibilidade:** os arquivos 02 e 05 são invólucros gzip autocontidos para transporte. Exigem `DecompressionStream` gzip e navegador moderno. O carregador foi verificado em Node contra o HTML original byte a byte, mas ainda não foi validado em navegador. Os testes interativos documentados usam as versões originais descompactadas.
