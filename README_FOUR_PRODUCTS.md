# Infinity Four Products — versão experimental

Quatro aplicações independentes em HTML, CSS e JavaScript, preparadas para hospedagem estática. Este pacote é incompleto face ao escopo original e não é um lançamento comercial.

- [Polyglot Lab](INFINITY_POLYGLOT_LAB/index.html): transformações JSON e benchmark local; por segurança, execução arbitrária de JavaScript foi desativada, assim como Python, SQL e Rust não estão implementados.
- [Quantum Science](INFINITY_QUANTUM_SCIENCE/index.html): quatro modelos quânticos ideais simulados classicamente, amostragem com semente e exportação. Não é computador quântico. Não contém todos os módulos científicos pedidos.
- [Data Intelligence](INFINITY_DATA_INTELLIGENCE/index.html): importação e perfil CSV/JSON, duplicatas, Pearson, transformações e exportação local. Sem Python, SQL ou Rust.
- [Autonomous Studio](INFINITY_AUTONOMOUS_STUDIO/index.html): editor e motor de fluxo determinístico com rastreamento, estado, JSON e testes. Sem Python, SQL ou Rust.

Leia os READMEs de cada produto para uso e limitações. Para servir localmente, execute `python3 -m http.server` nesta pasta e visite o endereço local; abrir alguns produtos via arquivo local pode falhar devido a módulos ES. Nenhum projeto foi publicado por este pacote.
